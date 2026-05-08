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
  'KmUiList', 'KmUiCombo',
])

export function isVisual(node: UiNode): boolean {
  return (
    VISUAL_TAGS.has(node.tagName) ||
    (node.attrs.W !== undefined && node.attrs.H !== undefined)
  )
}

// ── Node type → accent color ──────────────────────────────────────────────────
export function nodeColor(tagName: string): string {
  switch (tagName) {
    case 'KmUiNode':   return '#4fc3f7'
    case 'KmUiButton': return '#81c784'
    case 'KmUiLabel':  return '#ffb74d'
    case 'KmUiBlood':  return '#ef5350'
    case 'KmUiImage':  return '#ba68c8'
    default:           return '#90a4ae'
  }
}
