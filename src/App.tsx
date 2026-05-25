import { useCallback, useEffect, useRef, useState } from 'react'
import { UiNode, findById, updateById, removeById, applyMove, getGeom } from './types/UiNode'
import { parseXml, serializeXml, serializeIncludeXml } from './lib/xmlParser'
import { parseResolution } from './lib/coordinator'
import { clearImgCache, loadImg } from './lib/imgLoader'
import { loadFontDefs, FontDefMap } from './lib/fontLoader'
import { loadLangMap, LangMap } from './lib/langLoader'
import Toolbar from './components/Toolbar'
import NodeTree from './components/NodeTree'
import Canvas from './components/Canvas'
import PropertiesPanel from './components/PropertiesPanel'
import ImageConverter from './components/ImageConverter'
import ComponentPalette from './components/ComponentPalette'

interface Snapshot {
  rootNode: UiNode
  confAttrs: Record<string, string>
}

export default function App() {
  const [filePath, setFilePath] = useState<string | null>(null)
  const [resolution, setResolution] = useState<{ w: number; h: number } | null>(null)
  const [rootNode, setRootNode] = useState<UiNode | null>(null)
  const [confAttrs, setConfAttrs] = useState<Record<string, string>>({})
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [tool, setTool] = useState<'move' | 'select'>('move')
  const [history, setHistory] = useState<Snapshot[]>([])
  const [historyIndex, setHistoryIndex] = useState(-1)
  const [zoom, setZoom] = useState(1)
  const [gridSize, setGridSize] = useState(1)
  const [imageCache, setImageCache] = useState<Record<string, string>>({})
  const [resourceBasePath, setResourceBasePath] = useState('C:\\Linh\\TDK\\gameres_mobile')
  const [fontDefs, setFontDefs] = useState<FontDefMap>({})
  const [langMap, setLangMap] = useState<LangMap>({})
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [mirrorSaveSuccess, setMirrorSaveSuccess] = useState(false)
  const [showConverter, setShowConverter] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(true)
  /** Non-null when the currently open file uses the <Include> override pattern */
  const [includeRef, setIncludeRef] = useState<{ w: number; h: number } | null>(null)
  /** confAttrs of the Include-type file (used when saving back in override format) */
  const [includeFileAttrs, setIncludeFileAttrs] = useState<Record<string, string>>({})
  const saveSuccessTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ── Pending image loads ────────────────────────────────────────────────────
  const imagePendingRef = useRef(new Set<string>())
  // Refs to always have latest rootNode/confAttrs for commitHistory
  const rootNodeRef = useRef<UiNode | null>(null)
  const confAttrsRef = useRef<Record<string, string>>({})
  useEffect(() => { rootNodeRef.current = rootNode }, [rootNode])
  useEffect(() => { confAttrsRef.current = confAttrs }, [confAttrs])

  // ── History ────────────────────────────────────────────────────────────────
  const undo = useCallback(() => {
    setHistoryIndex((i) => {
      if (i <= 0) return i
      const snap = history[i - 1]
      setRootNode(snap.rootNode)
      setConfAttrs(snap.confAttrs)
      return i - 1
    })
  }, [history])

  const redo = useCallback(() => {
    setHistoryIndex((i) => {
      if (i >= history.length - 1) return i
      const snap = history[i + 1]
      setRootNode(snap.rootNode)
      setConfAttrs(snap.confAttrs)
      return i + 1
    })
  }, [history])

  // ── Node update (live, no history push) ───────────────────────────────────
  const updateNode = useCallback(
    (id: string, updater: (n: UiNode) => UiNode) => {
      setRootNode((prev) => (prev ? updateById(prev, id, updater) : prev))
    },
    []
  )

  // ── Batch update multiple nodes (for multi-drag) ───────────────────────────
  const batchUpdateNodes = useCallback(
    (updates: Array<{ id: string; x: number; y: number }>) => {
      setRootNode((prev) => {
        if (!prev) return prev
        let next = prev
        for (const { id, x, y } of updates) {
          next = updateById(next, id, (n) => ({
            ...n,
            attrs: applyMove(n, x, y),
          }))
        }
        return next
      })
    },
    []
  )

  // ── Multi-select ───────────────────────────────────────────────────────────
  const selectMultiple = useCallback((ids: string[]) => {
    setSelectedIds(ids)
    setSelectedId(ids[0] ?? null)
  }, [])

  // ── Commit drag / resize / property edit to history ───────────────────────
  const commitHistory = useCallback(() => {
    const current = rootNodeRef.current
    const currentAttrs = confAttrsRef.current
    if (!current) return
    setHistory((prev) => {
      const trimmed = prev.slice(0, historyIndex + 1)
      return [...trimmed, { rootNode: current, confAttrs: currentAttrs }]
    })
    setHistoryIndex((i) => i + 1)
  }, [historyIndex])

  // ── Image cache update ────────────────────────────────────────────────────
  const cacheImage = useCallback((key: string, dataUrl: string) => {
    setImageCache((prev) => ({ ...prev, [key]: dataUrl }))
  }, [])

  // ── Open file ─────────────────────────────────────────────────────────────
  const openFile = useCallback(async () => {
    const result = await window.electronAPI.openFile()
    if (!result) return
    try {
      let { rootNode: parsed, confAttrs: attrs, includeRef: iRef, overrideAttrs } = parseXml(result.content)
      let resolvedIncludeRef: { w: number; h: number } | null = null
      let resolvedIncludeFileAttrs: Record<string, string> = {}

      if (iRef) {
        // Derive base file path by replacing the resolution folder segment
        const basePath = result.filePath.replace(/([\\/])\d+_\d+([\\/])/,
          (_, s1, s2) => `${s1}${iRef.w}_${iRef.h}${s2}`)
        const baseContent = await window.electronAPI.readTextFile(basePath)
        if (baseContent) {
          const { rootNode: baseRoot, confAttrs: baseAttrs } = parseXml(baseContent)
          // Apply X, Y (and any other) overrides onto the base DefaultProject
          parsed = overrideAttrs ? { ...baseRoot, attrs: { ...baseRoot.attrs, ...overrideAttrs } } : baseRoot
          attrs = baseAttrs
          resolvedIncludeRef = iRef
          resolvedIncludeFileAttrs = parseXml(result.content).confAttrs
        }
      }

      const res = parseResolution(result.filePath)
      clearImgCache()
      imagePendingRef.current.clear()
      setFilePath(result.filePath)
      setResolution(res)
      setRootNode(parsed)
      setConfAttrs(attrs)
      setSelectedId(null)
      setHistory([{ rootNode: parsed, confAttrs: attrs }])
      setHistoryIndex(0)
      setImageCache({})
      setIncludeRef(resolvedIncludeRef)
      setIncludeFileAttrs(resolvedIncludeFileAttrs)
      // Derive the resource base path: walk up from the XML until we find the folder containing 'conf'
      const parts = result.filePath.replace(/\\/g, '/').split('/')
      const confIdx = parts.lastIndexOf('conf')
      const dir = confIdx > 0
        ? parts.slice(0, confIdx).join('\\')
        : result.filePath.replace(/[/\\][^/\\]+$/, '')
      setResourceBasePath(dir)
      // Load font definitions and lang strings for the new resource path
      loadFontDefs(dir).then(setFontDefs)
      loadLangMap(dir).then(setLangMap)
    } catch (err) {
      alert('Failed to parse XML: ' + (err as Error).message)
    }
  }, [])

  // ── Quick open: XML file picker starting at conf/chs/ui ───────────────────
  const openFileInUiDir = useCallback(async () => {
    const dir = resourceBasePath + '\\conf\\chs\\ui'
    const result = await window.electronAPI.openXmlInDir(dir)
    if (!result) return
    try {
      let { rootNode: parsed, confAttrs: attrs, includeRef: iRef, overrideAttrs } = parseXml(result.content)
      let resolvedIncludeRef: { w: number; h: number } | null = null
      let resolvedIncludeFileAttrs: Record<string, string> = {}

      if (iRef) {
        const basePath = result.filePath.replace(/([\\/])\d+_\d+([\\/])/,
          (_, s1, s2) => `${s1}${iRef.w}_${iRef.h}${s2}`)
        const baseContent = await window.electronAPI.readTextFile(basePath)
        if (baseContent) {
          const { rootNode: baseRoot, confAttrs: baseAttrs } = parseXml(baseContent)
          parsed = overrideAttrs ? { ...baseRoot, attrs: { ...baseRoot.attrs, ...overrideAttrs } } : baseRoot
          attrs = baseAttrs
          resolvedIncludeRef = iRef
          resolvedIncludeFileAttrs = parseXml(result.content).confAttrs
        }
      }

      const res = parseResolution(result.filePath)
      clearImgCache()
      imagePendingRef.current.clear()
      setFilePath(result.filePath)
      setResolution(res)
      setRootNode(parsed)
      setConfAttrs(attrs)
      setSelectedId(null)
      setHistory([{ rootNode: parsed, confAttrs: attrs }])
      setHistoryIndex(0)
      setImageCache({})
      setIncludeRef(resolvedIncludeRef)
      setIncludeFileAttrs(resolvedIncludeFileAttrs)
      const parts = result.filePath.replace(/\\/g, '/').split('/')
      const confIdx = parts.lastIndexOf('conf')
      const dir2 = confIdx > 0
        ? parts.slice(0, confIdx).join('\\')
        : result.filePath.replace(/[/\\][^/\\]+$/, '')
      setResourceBasePath(dir2)
      loadFontDefs(dir2).then(setFontDefs)
      loadLangMap(dir2).then(setLangMap)
    } catch (err) {
      alert('Failed to parse XML: ' + (err as Error).message)
    }
  }, [resourceBasePath])

  // ── Quick pick image for selected node from a sub-folder ──────────────────
  const pickImgForNodeInDir = useCallback(async (subDir: string) => {
    if (!selectedId) return
    const dir = resourceBasePath + '\\' + subDir.replace(/\//g, '\\')
    const absPath = await window.electronAPI.pickImgInDir(dir)
    if (!absPath) return
    const base = resourceBasePath.replace(/\\/g, '/')
    const abs = absPath.replace(/\\/g, '/')
    let rel = abs.startsWith(base) ? abs.slice(base.length) : abs
    if (!rel.startsWith('\\') && !rel.startsWith('/')) rel = '\\' + rel
    rel = rel.replace(/\//g, '\\')
    updateNode(selectedId, (n) => ({ ...n, attrs: { ...n.attrs, IMG: rel } }))
    commitHistory()
    const key = `${resourceBasePath}|${rel}`
    const isPng = absPath.toLowerCase().endsWith('.png')
    if (isPng) {
      const dataUrl = await window.electronAPI.readFileAsDataUrl(absPath)
      if (dataUrl) cacheImage(key, dataUrl)
    } else {
      const dataUrl = await loadImg(rel, resourceBasePath)
      if (dataUrl) cacheImage(key, dataUrl)
    }
  }, [resourceBasePath, selectedId, updateNode, commitHistory, cacheImage])

  // ── Refresh file (reload from disk) ───────────────────────────────────────
  const refreshFile = useCallback(async () => {
    if (!filePath) return
    try {
      const result = await window.electronAPI.openFile(filePath)
      if (!result) return
      let { rootNode: parsed, confAttrs: attrs, includeRef: iRef, overrideAttrs } = parseXml(result.content)
      let resolvedIncludeRef: { w: number; h: number } | null = null
      let resolvedIncludeFileAttrs: Record<string, string> = {}

      if (iRef) {
        const basePath = result.filePath.replace(/([\\/])\d+_\d+([\\/])/,
          (_, s1, s2) => `${s1}${iRef.w}_${iRef.h}${s2}`)
        const baseContent = await window.electronAPI.readTextFile(basePath)
        if (baseContent) {
          const { rootNode: baseRoot, confAttrs: baseAttrs } = parseXml(baseContent)
          parsed = overrideAttrs ? { ...baseRoot, attrs: { ...baseRoot.attrs, ...overrideAttrs } } : baseRoot
          attrs = baseAttrs
          resolvedIncludeRef = iRef
          resolvedIncludeFileAttrs = parseXml(result.content).confAttrs
        }
      }

      const res = parseResolution(result.filePath)
      clearImgCache()
      imagePendingRef.current.clear()
      setResolution(res)
      setRootNode(parsed)
      setConfAttrs(attrs)
      setSelectedId(null)
      setHistory([{ rootNode: parsed, confAttrs: attrs }])
      setHistoryIndex(0)
      setImageCache({})
      setIncludeRef(resolvedIncludeRef)
      setIncludeFileAttrs(resolvedIncludeFileAttrs)
    } catch (err) {
      alert('Failed to reload XML: ' + (err as Error).message)
    }
  }, [filePath])

  // ── Save file ─────────────────────────────────────────────────────────────
  const triggerSaveSuccess = useCallback(() => {
    setSaveSuccess(true)
    if (saveSuccessTimerRef.current) clearTimeout(saveSuccessTimerRef.current)
    saveSuccessTimerRef.current = setTimeout(() => setSaveSuccess(false), 3000)
  }, [])

  const saveFile = useCallback(async () => {
    if (!rootNode) return
    const xml = includeRef
      ? serializeIncludeXml(includeRef, { Name: rootNode.attrs.Name ?? 'DefaultProject', X: rootNode.attrs.X ?? '0', Y: rootNode.attrs.Y ?? '0' }, includeFileAttrs)
      : serializeXml(rootNode, confAttrs)
    const saved = await window.electronAPI.saveFile(filePath ?? '', xml)
    if (saved) { setFilePath(saved); triggerSaveSuccess() }
  }, [rootNode, confAttrs, filePath, includeRef, includeFileAttrs, triggerSaveSuccess])
  // ── Save As ───────────────────────────────────────────────────────────────
  const saveFileAs = useCallback(async () => {
    if (!rootNode) return
    const xml = includeRef
      ? serializeIncludeXml(includeRef, { Name: rootNode.attrs.Name ?? 'DefaultProject', X: rootNode.attrs.X ?? '0', Y: rootNode.attrs.Y ?? '0' }, includeFileAttrs)
      : serializeXml(rootNode, confAttrs)
    // Pass empty string so the main process always opens a Save dialog
    const saved = await window.electronAPI.saveFile('', xml)
    if (saved) { setFilePath(saved); triggerSaveSuccess() }
  }, [rootNode, confAttrs, includeRef, includeFileAttrs, triggerSaveSuccess])

  // ── Save to both current file and mirror in TDKm_dev ─────────────────────
  const mirrorSaveSuccessTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveMirrorFile = useCallback(async () => {
    if (!rootNode || !filePath) return
    const xml = includeRef
      ? serializeIncludeXml(includeRef, { Name: rootNode.attrs.Name ?? 'DefaultProject', X: rootNode.attrs.X ?? '0', Y: rootNode.attrs.Y ?? '0' }, includeFileAttrs)
      : serializeXml(rootNode, confAttrs)
    // Save current file first
    const saved = await window.electronAPI.saveFile(filePath, xml)
    if (!saved) { alert('Save failed for current file'); return }
    // Save mirror to TDKm_dev
    const result = await window.electronAPI.saveMirrorFile(filePath, xml, resourceBasePath)
    if (result?.success) {
      setMirrorSaveSuccess(true)
      if (mirrorSaveSuccessTimerRef.current) clearTimeout(mirrorSaveSuccessTimerRef.current)
      mirrorSaveSuccessTimerRef.current = setTimeout(() => setMirrorSaveSuccess(false), 3000)
    } else {
      alert('Mirror save failed: ' + (result?.error ?? 'unknown error'))
    }
  }, [rootNode, confAttrs, filePath, includeRef, includeFileAttrs, resourceBasePath])
  // ── Menu IPC ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const off1 = window.electronAPI.onMenuOpen(openFile)
    const off2 = window.electronAPI.onMenuSave(saveFile)
    const off3 = window.electronAPI.onMenuSaveAs(saveFileAs)
    const off4 = window.electronAPI.onMenuUndo(undo)
    const off5 = window.electronAPI.onMenuRedo(redo)
    return () => { off1(); off2(); off3(); off4(); off5() }
  }, [openFile, saveFile, saveFileAs, undo, redo])

  // ── Add child node (from palette drag-drop) ─────────────────────────────
  const addChildNode = useCallback((parentId: string, newNode: import('./types/UiNode').UiNode) => {
    setRootNode((prev) => {
      if (!prev) return prev
      const next = updateById(prev, parentId, (n) => ({ ...n, children: [...n.children, newNode] }))
      setHistory((h) => {
        const trimmed = h.slice(0, historyIndex + 1)
        return [...trimmed, { rootNode: next, confAttrs: confAttrsRef.current }]
      })
      setHistoryIndex((i) => i + 1)
      return next
    })
    setSelectedId(newNode.id)
  }, [historyIndex])

  // ── Delete selected node ──────────────────────────────────────────────
  const deleteNode = useCallback((id: string) => {
    setRootNode((prev) => {
      if (!prev || prev.id === id) return prev   // never delete root
      const next = removeById(prev, id)
      setHistory((h) => {
        const trimmed = h.slice(0, historyIndex + 1)
        return [...trimmed, { rootNode: next, confAttrs: confAttrsRef.current }]
      })
      setHistoryIndex((i) => i + 1)
      return next
    })
    setSelectedId(null)
    setSelectedIds([])
  }, [historyIndex])

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo() }
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); redo() }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'S') { e.preventDefault(); saveFileAs() }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 's') { e.preventDefault(); saveFile() }
      if ((e.ctrlKey || e.metaKey) && e.key === 'o') { e.preventDefault(); openFile() }
      // Tool shortcuts (no modifier)
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
        if (e.key === 'm' || e.key === 'M') setTool('move')
        if (e.key === 's' || e.key === 'S') setTool('select')
      }
      // Arrow key nudge
      if (selectedId && rootNode && !e.ctrlKey) {
        const delta = e.shiftKey ? 10 : 1
        let dx = 0, dy = 0
        if (e.key === 'ArrowLeft')  { dx = -delta; e.preventDefault() }
        if (e.key === 'ArrowRight') { dx =  delta; e.preventDefault() }
        if (e.key === 'ArrowUp')    { dy = -delta; e.preventDefault() }
        if (e.key === 'ArrowDown')  { dy =  delta; e.preventDefault() }
        if (dx !== 0 || dy !== 0) {
          updateNode(selectedId, (n) => {
            const { x, y } = getGeom(n)
            return { ...n, attrs: applyMove(n, x + dx, y + dy) }
          })
        }
        // Delete / Backspace: remove selected node (skip when typing in an input)
        if ((e.key === 'Delete' || e.key === 'Backspace') && !e.shiftKey) {
          const tag = (e.target as HTMLElement).tagName
          if (tag !== 'INPUT' && tag !== 'TEXTAREA' && !(e.target as HTMLElement).isContentEditable) {
            e.preventDefault()
            deleteNode(selectedId)
          }
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [undo, redo, saveFile, saveFileAs, openFile, selectedId, rootNode, updateNode, deleteNode])

  const selectedNode = selectedId && rootNode ? findById(rootNode, selectedId) : null

  // ── Toggle comment state ─────────────────────────────────────────────────
  const toggleComment = useCallback((id: string) => {
    setRootNode((prev) => {
      if (!prev) return prev
      const next = updateById(prev, id, (n) => ({ ...n, commented: !n.commented }))
      // Snapshot for undo — confAttrs won't change, so read from ref
      setHistory((h) => {
        const trimmed = h.slice(0, historyIndex + 1)
        return [...trimmed, { rootNode: next, confAttrs: confAttrsRef.current }]
      })
      setHistoryIndex((i) => i + 1)
      return next
    })
  }, [historyIndex])

  return (
    <div className="app-layout">
      <Toolbar
        tool={tool}
        onToolChange={setTool}
        filePath={filePath}
        resolution={resolution}
        zoom={zoom}
        gridSize={gridSize}
        canUndo={historyIndex > 0}
        canRedo={historyIndex < history.length - 1}
        onOpen={openFile}
        onOpenUiFolder={openFileInUiDir}
        onPickFaceMain={() => pickImgForNodeInDir('face/main')}
        onPickFace={() => pickImgForNodeInDir('face')}
        hasSelectedNode={!!selectedId}
        onRefresh={refreshFile}
        onSave={saveFile}
        onSaveAs={saveFileAs}
        saveSuccess={saveSuccess}
        onSaveMirror={saveMirrorFile}
        mirrorSaveSuccess={mirrorSaveSuccess}
        onUndo={undo}
        onRedo={redo}
        onZoomChange={setZoom}
        onGridChange={setGridSize}
        onOpenConverter={() => setShowConverter(true)}
      />
      <div className="app-body">
        <div className="left-panel">
          <ComponentPalette open={paletteOpen} onToggle={() => setPaletteOpen((v) => !v)} />
          <NodeTree
            rootNode={rootNode}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onAddChild={addChildNode}
          />
        </div>
        <Canvas
          rootNode={rootNode}
          resolution={resolution}
          selectedId={selectedId}
          zoom={zoom}
          gridSize={gridSize}
          imageCache={imageCache}
          resourceBasePath={resourceBasePath}
          fontDefs={fontDefs}
          langMap={langMap}
          onSelect={(id) => { setSelectedId(id); setSelectedIds(id ? [id] : []) }}
          onNodeUpdate={updateNode}
          onBatchNodeUpdate={batchUpdateNodes}
          onCommit={commitHistory}
          onImageLoaded={cacheImage}
          onZoomChange={setZoom}
          tool={tool}
          selectedIds={selectedIds}
          onSelectMultiple={selectMultiple}
          onAddChild={addChildNode}
        />
        <PropertiesPanel
          node={selectedNode}
          resourceBasePath={resourceBasePath}
          imageCache={imageCache}
          fontDefs={fontDefs}
          onUpdate={(id, updater) => { updateNode(id, updater); }}
          onCommit={commitHistory}
          onImageLoaded={cacheImage}
          onToggleComment={toggleComment}
        />
      </div>
      <ImageConverter open={showConverter} onClose={() => setShowConverter(false)} />
    </div>
  )
}
