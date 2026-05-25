// ── UiNode model ──────────────────────────────────────────────────────────────

export interface UiNode {
  id: string
  tagName: string
  attrs: Record<string, string>   // preserves insertion order
  children: UiNode[]
  commented: boolean              // wrapped in <!-- --> in source XML
}

// ── ID generator ──────────────────────────────────────────────────────────────
let _seq = 0
export function generateId(): string {
  return `n${++_seq}_${Date.now().toString(36)}`
}

// ── Attribute helpers ─────────────────────────────────────────────────────────
export function getNum(node: UiNode, key: string, def = 0): number {
  const v = parseFloat(node.attrs[key] ?? '')
  return isNaN(v) ? def : v
}

// ── Tree helpers ──────────────────────────────────────────────────────────────
export function findById(root: UiNode, id: string): UiNode | null {
  if (root.id === id) return root
  for (const c of root.children) {
    const found = findById(c, id)
    if (found) return found
  }
  return null
}

export function updateById(
  root: UiNode,
  id: string,
  fn: (n: UiNode) => UiNode
): UiNode {
  if (root.id === id) return fn(root)
  return { ...root, children: root.children.map((c) => updateById(c, id, fn)) }
}

export function removeById(root: UiNode, id: string): UiNode {
  return {
    ...root,
    children: root.children
      .filter((c) => c.id !== id)
      .map((c) => removeById(c, id)),
  }
}

export function flatten(node: UiNode): UiNode[] {
  return [node, ...node.children.flatMap(flatten)]
}

// ── Visual node check (has position/size on canvas) ──────────────────────────
const VISUAL_TAGS = new Set([
  'KmUiNode', 'KmUiLabel', 'KmUiButton', 'KmUiBlood',
  'KmUiImage', 'KmUiCheck', 'KmUiEdit', 'KmUiScroll',
  'KmUiList', 'KmUiCombo', 'RECT',
])

export function isVisual(node: UiNode): boolean {
  return (
    VISUAL_TAGS.has(node.tagName) ||
    (node.attrs.W !== undefined && node.attrs.H !== undefined) ||
    (node.attrs.LEFT !== undefined && node.attrs.RIGHT !== undefined)
  )
}

// ── Geometry helpers (normalise RECT ↔ standard X/Y/W/H) ─────────────────────

/** Returns {x, y, w, h} in game-units regardless of element type. */
export function getGeom(node: UiNode): { x: number; y: number; w: number; h: number } {
  if (node.tagName === 'RECT' || (node.attrs.LEFT !== undefined && node.attrs.RIGHT !== undefined)) {
    const l = getNum(node, 'LEFT')
    const t = getNum(node, 'TOP')
    const r = getNum(node, 'RIGHT')
    const b = getNum(node, 'BOTTOM')
    return { x: l, y: t, w: r - l, h: b - t }
  }
  return { x: getNum(node, 'X'), y: getNum(node, 'Y'), w: getNum(node, 'W'), h: getNum(node, 'H') }
}

/** Returns updated attrs after moving a node to (nx, ny). */
export function applyMove(node: UiNode, nx: number, ny: number): Record<string, string> {
  if (node.tagName === 'RECT' || (node.attrs.LEFT !== undefined && node.attrs.RIGHT !== undefined)) {
    const { w, h } = getGeom(node)
    return { ...node.attrs, LEFT: String(nx), TOP: String(ny), RIGHT: String(nx + w), BOTTOM: String(ny + h) }
  }
  return { ...node.attrs, X: String(nx), Y: String(ny) }
}

/** Returns updated attrs after resizing a node to (x, y, w, h). */
export function applyResize(node: UiNode, x: number, y: number, w: number, h: number): Record<string, string> {
  if (node.tagName === 'RECT' || (node.attrs.LEFT !== undefined && node.attrs.RIGHT !== undefined)) {
    return { ...node.attrs, LEFT: String(x), TOP: String(y), RIGHT: String(Math.round(x + w)), BOTTOM: String(Math.round(y + h)) }
  }
  return { ...node.attrs, X: String(x), Y: String(y), W: String(Math.round(w)), H: String(Math.round(h)) }
}

// ── Node type → accent color ──────────────────────────────────────────────────
export function nodeColor(tagName: string): string {
  switch (tagName) {
    case 'KmUiNode':   return '#4fc3f7'
    case 'KmUiButton': return '#81c784'
    case 'KmUiLabel':  return '#ffb74d'
    case 'KmUiBlood':  return '#ef5350'
    case 'KmUiImage':  return '#ba68c8'
    case 'RECT':       return '#f48fb1'
    default:           return '#90a4ae'
  }
}
