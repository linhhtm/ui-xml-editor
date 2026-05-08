import { useCallback, useEffect, useRef } from 'react'
import { UiNode, isVisual, nodeColor, getNum } from '../types/UiNode'
import { rootScreenRect, childScreenRect, snap } from '../lib/coordinator'
import { NodeTemplate, buildNodeFromTemplate } from './ComponentPalette'
import { loadImg } from '../lib/imgLoader'
import { FontDefMap } from '../lib/fontLoader'
import { LangMap, resolveText } from '../lib/langLoader'

// ── Pending mousedown (resolved on move-threshold = drag, or mouseup = click) ─
interface PendingState {
  startClientX: number
  startClientY: number
  gx: number
  gy: number
  hits: NodeRect[]
}
const DRAG_THRESHOLD = 4

const CANVAS_PAD = 20
const ZOOM_MIN = 0.1
const ZOOM_MAX = 4
const ZOOM_FACTOR = 1.12

interface CanvasProps {
  rootNode: UiNode | null
  resolution: { w: number; h: number } | null
  selectedId: string | null
  selectedIds: string[]
  tool: 'move' | 'select'
  zoom: number
  gridSize: number
  imageCache: Record<string, string>
  resourceBasePath: string
  fontDefs: FontDefMap
  langMap: LangMap
  onSelect: (id: string) => void
  onSelectMultiple: (ids: string[]) => void
  onNodeUpdate: (id: string, updater: (n: UiNode) => UiNode) => void
  onBatchNodeUpdate: (updates: Array<{ id: string; x: number; y: number }>) => void
  onCommit: () => void
  onImageLoaded: (key: string, dataUrl: string) => void
  onZoomChange: (zoom: number) => void
  onAddChild?: (parentId: string, node: UiNode) => void
}

// ── Click cycle state ───────────────────────────────────────────────────────
interface CycleState {
  x: number
  y: number
  ids: string[]
  index: number
}

// ── Drag state (ref — no re-render on mousemove) ──────────────────────────────
interface DragState {
  type: 'move' | 'resize' | 'multi-move'
  nodeId: string
  handle?: string
  startMouseX: number
  startMouseY: number
  startNodeX: number
  startNodeY: number
  startNodeW: number
  startNodeH: number
  // multi-move only
  startPositions?: Record<string, { x: number; y: number }>
}

// ── Computed position for every rendered node ─────────────────────────────────
interface NodeRect {
  node: UiNode
  x: number
  y: number
  w: number
  h: number
  depth: number
}

function buildRects(
  node: UiNode,
  parentX: number,
  parentY: number,
  isRoot: boolean,
  depth: number,
  out: NodeRect[]
) {
  if (!isVisual(node)) return
  const nx = getNum(node, 'X')
  const ny = getNum(node, 'Y')
  const nw = getNum(node, 'W')
  const nh = getNum(node, 'H')

  const rect = isRoot
    ? rootScreenRect(nx, ny, nw, nh)
    : childScreenRect(parentX, parentY, nx, ny, nw, nh)

  out.push({ node, x: rect.x, y: rect.y, w: rect.w, h: rect.h, depth })

  for (const child of node.children) {
    buildRects(child, rect.x, rect.y, false, depth + 1, out)
  }
}

// ── Hit test: all rects containing point, sorted outer→inner ─────────────────────
function hitTest(rects: NodeRect[], gx: number, gy: number): NodeRect[] {
  return rects
    .filter((r) => r.w > 0 && r.h > 0 && gx >= r.x && gx < r.x + r.w && gy >= r.y && gy < r.y + r.h)
    .sort((a, b) => a.depth - b.depth)
}

// ── Image loading trigger ──────────────────────────────────────────────────────
function triggerImgLoad(
  imgRelPath: string,
  basePath: string,
  imageCache: Record<string, string>,
  onImageLoaded: (key: string, dataUrl: string) => void
) {
  const key = `${basePath}|${imgRelPath}`
  if (imageCache[key]) return   // already in React state
  // loadImg handles in-flight deduplication internally
  loadImg(imgRelPath, basePath).then((dataUrl) => {
    if (dataUrl) onImageLoaded(key, dataUrl)
  })
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function Canvas({
  rootNode, resolution, selectedId, selectedIds, tool, zoom, gridSize,
  imageCache, resourceBasePath, fontDefs, langMap,
  onSelect, onSelectMultiple, onNodeUpdate, onBatchNodeUpdate, onCommit, onImageLoaded, onZoomChange,
  onAddChild,
}: CanvasProps) {
  const dragRef = useRef<DragState | null>(null)
  const cycleRef = useRef<CycleState | null>(null)
  const pendingRef = useRef<PendingState | null>(null)
  const selectedIdRef = useRef(selectedId)
  const selectedIdsRef = useRef(selectedIds)
  useEffect(() => { selectedIdRef.current = selectedId }, [selectedId])
  useEffect(() => { selectedIdsRef.current = selectedIds }, [selectedIds])
  // Marquee: stored in refs + direct DOM manipulation (no re-render on mousemove)
  const marqueeRef = useRef<HTMLDivElement>(null)
  const marqueeDataRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const sizerRef = useRef<HTMLDivElement>(null)
  // Stores the desired scroll position after a zoom change triggered by wheel
  const pendingScrollRef = useRef<{ left: number; top: number } | null>(null)
  // Extra canvas space (in game units) for elements outside the resolution bounds
  const overflowLeftRef = useRef(0)
  const overflowTopRef  = useRef(0)

  // Build flat list of visible node rects
  const rects: NodeRect[] = []
  if (rootNode) buildRects(rootNode, 0, 0, true, 0, rects)

  // Trigger image loads for nodes with IMG attrs
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!rootNode) return
    rects.forEach(({ node }) => {
      const img = node.attrs.IMG
      if (img) triggerImgLoad(img, resourceBasePath, imageCache, onImageLoaded)
    })
  // Re-run when the node tree or base path changes, or when imageCache updates (to pick up newly opened files)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootNode, resourceBasePath])

  // ── Mouse event helpers ───────────────────────────────────────────────────
  // Converts client coords → game coords (can be negative for elements left/above viewport)
  const toGameCoords = useCallback(
    (clientX: number, clientY: number) => {
      const el = sizerRef.current
      if (!el) return { gx: 0, gy: 0 }
      const r = el.getBoundingClientRect()
      // pixel offset inside sizer, then subtract the viewport offset (vpLeft/vpTop) and unscale
      return {
        gx: (clientX - r.left - CANVAS_PAD - overflowLeftRef.current * zoom) / zoom,
        gy: (clientY - r.top  - CANVAS_PAD - overflowTopRef.current  * zoom) / zoom,
      }
    },
    [zoom]
  )

  // ── Viewport mousedown: marquee start (select tool) or pending drag (move tool)
  const handleViewportMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return
      const { gx, gy } = toGameCoords(e.clientX, e.clientY)

      if (tool === 'select') {
        // If clicked on a selected node → treat as multi-move drag (pending)
        const hits = hitTest(rects, gx, gy)
        const hitOnSelected = hits.find((h) => selectedIdsRef.current.includes(h.node.id))
        if (hitOnSelected) {
          pendingRef.current = { startClientX: e.clientX, startClientY: e.clientY, gx, gy, hits }
          return
        }
        // Otherwise start a marquee selection
        marqueeDataRef.current = { x1: gx, y1: gy, x2: gx, y2: gy }
        const el = marqueeRef.current
        if (el) {
          el.style.display = 'block'
          el.style.left = gx + 'px'; el.style.top = gy + 'px'
          el.style.width = '0px'; el.style.height = '0px'
        }
        return
      }

      const hits = hitTest(rects, gx, gy)
      if (hits.length === 0) {
        onSelect('')
        cycleRef.current = null
        pendingRef.current = null
        return
      }
      pendingRef.current = { startClientX: e.clientX, startClientY: e.clientY, gx, gy, hits }
    },
    [rects, toGameCoords, onSelect, tool]
  )

  // ── Resize handle mousedown ───────────────────────────────────────────────
  const handleHandleMouseDown = useCallback(
    (e: React.MouseEvent, nodeId: string, handle: string) => {
      if (e.button !== 0) return
      e.stopPropagation()

      const rect = rects.find((r) => r.node.id === nodeId)
      if (!rect) return
      const { gx, gy } = toGameCoords(e.clientX, e.clientY)

      dragRef.current = {
        type: 'resize',
        nodeId,
        handle,
        startMouseX: gx,
        startMouseY: gy,
        startNodeX: getNum(rect.node, 'X'),
        startNodeY: getNum(rect.node, 'Y'),
        startNodeW: getNum(rect.node, 'W'),
        startNodeH: getNum(rect.node, 'H'),
      }
    },
    [rects, toGameCoords]
  )

  // ── global mousemove ──────────────────────────────────────────────────────
  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      // ── Marquee update (select tool) ────────────────────────────────────
      if (marqueeDataRef.current) {
        const { gx, gy } = toGameCoords(e.clientX, e.clientY)
        marqueeDataRef.current.x2 = gx
        marqueeDataRef.current.y2 = gy
        const el = marqueeRef.current
        if (el) {
          const { x1, y1, x2, y2 } = marqueeDataRef.current
          const pxOL = CANVAS_PAD + overflowLeftRef.current * zoom
          const pxOT = CANVAS_PAD + overflowTopRef.current  * zoom
          el.style.left   = (pxOL + Math.min(x1, x2) * zoom) + 'px'
          el.style.top    = (pxOT + Math.min(y1, y2) * zoom) + 'px'
          el.style.width  = Math.abs(x2 - x1) * zoom + 'px'
          el.style.height = Math.abs(y2 - y1) * zoom + 'px'
        }
        return
      }

      // Resolve pending into a drag once movement exceeds threshold
      if (pendingRef.current) {
        const p = pendingRef.current
        if (Math.abs(e.clientX - p.startClientX) > DRAG_THRESHOLD ||
            Math.abs(e.clientY - p.startClientY) > DRAG_THRESHOLD) {
          pendingRef.current = null
          const { gx, gy, hits } = p
          const hitIds = hits.map((h) => h.node.id)
          const selIdx = hitIds.indexOf(selectedIdRef.current ?? '')
          const targetIndex = selIdx !== -1 ? selIdx : 0
          const targetRect = hits[targetIndex]
          cycleRef.current = { x: gx, y: gy, ids: hitIds, index: targetIndex }
          if (targetRect.node.id !== selectedIdRef.current) onSelect(targetRect.node.id)

          const curIds = selectedIdsRef.current
          const isMulti = curIds.length > 1 && curIds.includes(targetRect.node.id)

          if (isMulti) {
            const startPositions: Record<string, { x: number; y: number }> = {}
            for (const id of curIds) {
              const r = rects.find((r) => r.node.id === id)
              if (r) startPositions[id] = { x: getNum(r.node, 'X'), y: getNum(r.node, 'Y') }
            }
            dragRef.current = {
              type: 'multi-move', nodeId: targetRect.node.id,
              startMouseX: gx, startMouseY: gy,
              startNodeX: getNum(targetRect.node, 'X'), startNodeY: getNum(targetRect.node, 'Y'),
              startNodeW: getNum(targetRect.node, 'W'), startNodeH: getNum(targetRect.node, 'H'),
              startPositions,
            }
          } else {
            dragRef.current = {
              type: 'move', nodeId: targetRect.node.id,
              startMouseX: gx, startMouseY: gy,
              startNodeX: getNum(targetRect.node, 'X'), startNodeY: getNum(targetRect.node, 'Y'),
              startNodeW: getNum(targetRect.node, 'W'), startNodeH: getNum(targetRect.node, 'H'),
            }
          }
        }
      }

      const ds = dragRef.current
      if (!ds) return
      const { gx, gy } = toGameCoords(e.clientX, e.clientY)
      const rawDx = gx - ds.startMouseX
      const rawDy = gy - ds.startMouseY

      if (ds.type === 'multi-move') {
        const updates = Object.entries(ds.startPositions ?? {}).map(([id, start]) => ({
          id,
          x: snap(start.x + rawDx, gridSize),
          y: snap(start.y + rawDy, gridSize),
        }))
        onBatchNodeUpdate(updates)
      } else if (ds.type === 'move') {
        const nx = snap(ds.startNodeX + rawDx, gridSize)
        const ny = snap(ds.startNodeY + rawDy, gridSize)
        onNodeUpdate(ds.nodeId, (n) => ({
          ...n,
          attrs: { ...n.attrs, X: String(nx), Y: String(ny) },
        }))
      } else {
        // Resize
        const h = ds.handle ?? 'se'
        let { startNodeX: x, startNodeY: y, startNodeW: w, startNodeH: hh } = ds
        const dx = rawDx; const dy = rawDy
        if (h.includes('n')) { y = snap(ds.startNodeY + dy, gridSize); hh = Math.max(1, ds.startNodeH - dy) }
        if (h.includes('s')) { hh = Math.max(1, snap(ds.startNodeH + dy, gridSize)) }
        if (h.includes('w')) { x = snap(ds.startNodeX + dx, gridSize); w = Math.max(1, ds.startNodeW - dx) }
        if (h.includes('e')) { w = Math.max(1, snap(ds.startNodeW + dx, gridSize)) }
        onNodeUpdate(ds.nodeId, (n) => ({
          ...n,
          attrs: { ...n.attrs, X: String(x), Y: String(y), W: String(Math.round(w)), H: String(Math.round(hh)) },
        }))
      }
    },
    [toGameCoords, gridSize, onNodeUpdate, onBatchNodeUpdate, onSelect, rects]
  )

  // ── global mouseup ────────────────────────────────────────────────────────
  const handleMouseUp = useCallback(() => {
    // Marquee complete: select all nodes inside the box
    if (marqueeDataRef.current) {
      const { x1, y1, x2, y2 } = marqueeDataRef.current
      marqueeDataRef.current = null
      const el = marqueeRef.current
      if (el) el.style.display = 'none'
      const minX = Math.min(x1, x2); const maxX = Math.max(x1, x2)
      const minY = Math.min(y1, y2); const maxY = Math.max(y1, y2)
      const selected = rects
        .filter((r) => !r.node.commented &&
          r.x < maxX && r.x + r.w > minX &&
          r.y < maxY && r.y + r.h > minY)
        .map((r) => r.node.id)
      onSelectMultiple(selected)
      return
    }
    // Pure click (no drag): cycle
    if (pendingRef.current) {
      const { gx, gy, hits } = pendingRef.current
      pendingRef.current = null
      const hitIds = hits.map((h) => h.node.id)
      const prev = cycleRef.current
      const isSameSpot =
        prev !== null &&
        Math.abs(gx - prev.x) < 4 && Math.abs(gy - prev.y) < 4 &&
        prev.ids.length === hitIds.length &&
        prev.ids.every((id, i) => id === hitIds[i])
      const targetIndex = isSameSpot ? (prev.index + 1) % hitIds.length : 0
      cycleRef.current = { x: gx, y: gy, ids: hitIds, index: targetIndex }
      onSelect(hitIds[targetIndex])
    }
    if (dragRef.current) {
      dragRef.current = null
      onCommit()
    }
  }, [onSelect, onSelectMultiple, onCommit, rects])

  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [handleMouseMove, handleMouseUp])

  // ── Ctrl+wheel: zoom toward cursor ────────────────────────────────────────
  useEffect(() => {
    const wrapper = wrapperRef.current
    if (!wrapper || !resolution) return

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()

      const rect = wrapper.getBoundingClientRect()
      const mouseX = e.clientX - rect.left   // cursor in visible area
      const mouseY = e.clientY - rect.top

      // Cursor position in game space
      const contentX = mouseX + wrapper.scrollLeft
      const contentY = mouseY + wrapper.scrollTop
      const vpL = CANVAS_PAD + overflowLeftRef.current * zoom
      const vpT = CANVAS_PAD + overflowTopRef.current  * zoom
      const gameX = (contentX - vpL) / zoom
      const gameY = (contentY - vpT) / zoom

      // New zoom level
      const factor = e.deltaY < 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR
      const newZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom * factor))

      // After zoom DOM update, scroll so that gameX/gameY stays under cursor
      pendingScrollRef.current = {
        left: CANVAS_PAD + overflowLeftRef.current * newZoom + gameX * newZoom - mouseX,
        top:  CANVAS_PAD + overflowTopRef.current  * newZoom + gameY * newZoom - mouseY,
      }

      onZoomChange(newZoom)
    }

    wrapper.addEventListener('wheel', onWheel, { passive: false })
    return () => wrapper.removeEventListener('wheel', onWheel)
  }, [zoom, resolution, onZoomChange])

  // Apply pending scroll once zoom DOM update is committed
  useEffect(() => {
    if (!pendingScrollRef.current || !wrapperRef.current) return
    const { left, top } = pendingScrollRef.current
    pendingScrollRef.current = null
    wrapperRef.current.scrollLeft = Math.max(0, left)
    wrapperRef.current.scrollTop  = Math.max(0, top)
  }, [zoom])


  // ── Render ────────────────────────────────────────────────────────────────
  if (!rootNode || !resolution) {
    return (
      <div className="canvas-wrapper canvas-wrapper--empty">
        <div className="canvas-empty">Open an XML file to start editing</div>
      </div>
    )
  }

  // ── Compute overflow (game units) for elements outside the resolution ──────
  let overflowLeft = 0, overflowTop = 0, overflowRight = 0, overflowBottom = 0
  if (rects.length > 0) {
    const minX = Math.min(0, ...rects.map(r => r.x))
    const minY = Math.min(0, ...rects.map(r => r.y))
    const maxX = Math.max(resolution.w, ...rects.map(r => r.x + r.w))
    const maxY = Math.max(resolution.h, ...rects.map(r => r.y + r.h))
    overflowLeft  = Math.max(0, -minX)
    overflowTop   = Math.max(0, -minY)
    overflowRight  = Math.max(0, maxX - resolution.w)
    overflowBottom = Math.max(0, maxY - resolution.h)
  }
  overflowLeftRef.current = overflowLeft
  overflowTopRef.current  = overflowTop
  const vpLeft = CANVAS_PAD + overflowLeft * zoom
  const vpTop  = CANVAS_PAD + overflowTop  * zoom

  return (
    <div className="canvas-wrapper" ref={wrapperRef}>
      {/* Sizer div: gives the scroll container the correct dimensions */}
      <div
        ref={sizerRef}
        style={{
          width:  CANVAS_PAD * 2 + (overflowLeft + resolution.w + overflowRight)  * zoom,
          height: CANVAS_PAD * 2 + (overflowTop  + resolution.h + overflowBottom) * zoom,
          position: 'relative',
          flexShrink: 0,
          cursor: tool === 'select' ? 'crosshair' : 'default',
        }}
        onMouseDown={handleViewportMouseDown}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('application/x-ui-node-template')) {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }
        }}
        onDrop={(e) => {
          const raw = e.dataTransfer.getData('application/x-ui-node-template')
          if (!raw || !onAddChild || !rootNode) return
          e.preventDefault()
          const template: NodeTemplate = JSON.parse(raw)
          const { gx, gy } = toGameCoords(e.clientX, e.clientY)
          // Find the deepest KmUiNode container under the drop point
          const containers = rects
            .filter((r) => r.node.tagName === 'KmUiNode' && gx >= r.x && gx < r.x + r.w && gy >= r.y && gy < r.y + r.h)
            .sort((a, b) => b.depth - a.depth)
          const parentRect = containers[0] ?? null
          const parentId = parentRect?.node.id ?? rootNode.id
          const rx = Math.round(parentRect ? gx - parentRect.x : gx)
          const ry = Math.round(parentRect ? gy - parentRect.y : gy)
          onAddChild(parentId, buildNodeFromTemplate(template, rx, ry))
        }}
      >
        {/* Marquee selection box — pixel coords relative to sizer */}
        <div
          ref={marqueeRef}
          className="marquee-box"
          style={{ display: 'none', position: 'absolute' }}
        />
        <div
          ref={viewportRef}
          className="canvas-viewport"
          style={{
            width: resolution.w,
            height: resolution.h,
            transform: `scale(${zoom})`,
            transformOrigin: '0 0',
            position: 'absolute',
            top: vpTop,
            left: vpLeft,
          }}
        >
        {rects.map(({ node, x, y, w, h }) => {
          const color = nodeColor(node.tagName)
          const isSelected = node.id === selectedId
          const isMultiSelected = !isSelected && selectedIds.includes(node.id)
          const imgKey = node.attrs.IMG ? `${resourceBasePath}|${node.attrs.IMG}` : null
          const imgSrc = imgKey ? imageCache[imgKey] : null
          const imgPending = imgKey && !imgSrc

          // ── Text rendering ─────────────────────────────────────────────
          const rawText = node.attrs.TEXT
          const displayText = rawText ? resolveText(rawText, langMap) : null

          // Font from first <Font Name="Font"> child
          const fontChild = node.children.find(
            (c) => c.tagName === 'Font' && (c.attrs.Name === 'Font' || !c.attrs.Name)
          )
          const fontPreset = fontChild?.attrs.FONT ?? ''
          const fontColor = fontChild?.attrs.COLOR ?? '#ffffff'
          const fontDef = fontDefs[fontPreset]
          const fontSize = fontDef ? fontDef.fontSize : 13
          const alignRaw = (node.attrs.ALIGN ?? 'Left').toLowerCase()
          const justifyContent =
            alignRaw === 'center' ? 'center' : alignRaw === 'right' ? 'flex-end' : 'flex-start'

          return (
            <div
              key={node.id}
              className={`node-overlay${node.commented ? ' commented' : ''}${isMultiSelected ? ' multi-selected' : ''}`}
              style={{
                left: x,
                top: y,
                width: Math.max(w, 2),
                height: Math.max(h, 2),
                zIndex: isSelected ? 9999 : 10,
                pointerEvents: 'none',
              }}
            >
              {/* Image background */}
              {imgSrc && (
                <img className="node-img" src={imgSrc} alt="" draggable={false} />
              )}
              {/* Loading shimmer while image is pending */}
              {imgPending && !node.commented && (
                <div className="node-img-loading" />
              )}

              {/* Text label */}
              {displayText && (
                <div
                  className="node-text-label"
                  style={{
                    fontSize,
                    color: fontColor,
                    justifyContent,
                    lineHeight: 1.2,
                  }}
                >
                  {displayText}
                </div>
              )}

              {/* Colored border overlay */}
              <div
                className="node-overlay-inner"
                style={{
                  borderColor: color,
                  borderStyle: node.commented ? 'dashed' : 'solid',
                  opacity: isSelected ? 0 : 0.6,
                }}
              />

              {/* Node label — always visible on selected node */}
              <span
                className="node-label"
                style={{ background: color, color: '#000', opacity: isSelected ? 1 : 0 }}
              >
                {node.tagName.replace('KmUi', '')} {node.attrs.Name}
              </span>

              {/* Selection + resize handles */}
              {isSelected && !node.commented && (
                <>
                  <div className="selection-border" />
                  {(['nw','n','ne','w','e','sw','s','se'] as const).map((dir) => (
                    <div
                      key={dir}
                      className={`resize-handle ${dir}`}
                      style={{ pointerEvents: 'all' }}
                      onMouseDown={(e) => handleHandleMouseDown(e, node.id, dir)}
                    />
                  ))}
                </>
              )}
            </div>
          )
        })}
        </div>
      </div>
    </div>
  )
}
