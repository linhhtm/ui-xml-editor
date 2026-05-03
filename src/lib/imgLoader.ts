// ── Image loader (calls Electron IPC → convert API) ──────────────────────────

declare global {
  interface Window {
    electronAPI: {
      openFile: () => Promise<{ filePath: string; content: string } | null>
      saveFile: (filePath: string, content: string) => Promise<string | null>
      pickImg: () => Promise<string | null>
      loadImg: (imgRelPath: string, basePath: string) => Promise<string | null>
      onMenuOpen: (cb: () => void) => () => void
      onMenuSave: (cb: () => void) => () => void
      onMenuSaveAs: (cb: () => void) => () => void
      onMenuUndo: (cb: () => void) => () => void
      onMenuRedo: (cb: () => void) => () => void
    }
  }
}

const cache = new Map<string, string>()
const pending = new Set<string>()

/**
 * Load an .img file (relative path like \face\profile\hp.img) and return
 * a data: URL of the first PNG frame. Returns null on failure.
 * Results are cached; concurrent requests for the same key are deduplicated.
 */
export async function loadImg(
  imgRelPath: string,
  basePath: string
): Promise<string | null> {
  const key = `${basePath}|${imgRelPath}`
  if (cache.has(key)) return cache.get(key)!
  if (pending.has(key)) return null   // already in-flight

  pending.add(key)
  try {
    const dataUrl = await window.electronAPI.loadImg(imgRelPath, basePath)
    if (dataUrl) cache.set(key, dataUrl)
    return dataUrl ?? null
  } catch {
    return null
  } finally {
    pending.delete(key)
  }
}

export function clearImgCache(): void {
  cache.clear()
  pending.clear()
}
