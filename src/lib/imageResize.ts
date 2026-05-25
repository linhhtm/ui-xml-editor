/**
 * Resize a PNG (given as base64) to exactly targetW × targetH by stretching.
 * Returns base64 string (no data-URL prefix).
 */
export function resizePngFit(
  base64: string,
  targetW: number,
  targetH: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = targetW
      canvas.height = targetH
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0, targetW, targetH)

      const dataUrl = canvas.toDataURL('image/png')
      resolve(dataUrl.replace(/^data:image\/png;base64,/, ''))
    }
    img.onerror = () => reject(new Error('Failed to load image for resize'))
    img.src = `data:image/png;base64,${base64}`
  })
}
