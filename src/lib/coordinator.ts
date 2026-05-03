// ── Resolution from file path ─────────────────────────────────────────────────

export interface Resolution {
  w: number
  h: number
}

/** Extract resolution from a path like  …/conf/chs/ui/1024_768/xxx.xml */
export function parseResolution(filePath: string): Resolution | null {
  const m = filePath.replace(/\\/g, '/').match(/\/(\d+)_(\d+)\//)
  if (!m) return null
  return { w: parseInt(m[1], 10), h: parseInt(m[2], 10) }
}

// ── Screen position computation ───────────────────────────────────────────────
//
// Formula (from formula.md):
//   DefaultProject "X" = right edge of the panel in the game viewport.
//   panelLeft  = DefaultProject.X  - DefaultProject.W
//   panelTop   = DefaultProject.Y
//
//   Child.screenX = panelLeft + Child.X
//   Child.screenY = panelTop  + Child.Y
//
// For nested nodes beyond DefaultProject, children are positioned relative
// to their immediate parent's screen position.

export interface ScreenRect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Compute the screen rect of the root KmUiNode (DefaultProject).
 * X is treated as the RIGHT edge per the formula.
 */
export function rootScreenRect(
  xmlX: number,
  xmlY: number,
  xmlW: number,
  xmlH: number
): ScreenRect {
  return { x: xmlX - xmlW, y: xmlY, w: xmlW, h: xmlH }
}

/**
 * Compute the screen rect of a child node given its parent's screen origin.
 */
export function childScreenRect(
  parentOriginX: number,
  parentOriginY: number,
  xmlX: number,
  xmlY: number,
  xmlW: number,
  xmlH: number
): ScreenRect {
  return {
    x: parentOriginX + xmlX,
    y: parentOriginY + xmlY,
    w: xmlW,
    h: xmlH,
  }
}

/** Snap a value to the nearest grid step. */
export function snap(val: number, grid: number): number {
  if (grid <= 1) return Math.round(val)
  return Math.round(val / grid) * grid
}
