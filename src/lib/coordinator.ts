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
// DefaultProject X,Y = top-left position in the game viewport directly.
// Children are positioned relative to their parent's screen top-left origin.

export interface ScreenRect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Compute the screen rect of the root KmUiNode (DefaultProject).
 * X and Y are the top-left position directly (same as children).
 */
export function rootScreenRect(
  xmlX: number,
  xmlY: number,
  xmlW: number,
  xmlH: number
): ScreenRect {
  return { x: xmlX, y: xmlY, w: xmlW, h: xmlH }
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
