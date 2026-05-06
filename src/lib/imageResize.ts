/**
 * Resize a PNG (given as base64) to fit within targetW × targetH while
 * preserving aspect ratio. The canvas is padded with transparency.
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
      const scale = Math.min(targetW / img.width, targetH / img.height)
      const scaledW = Math.round(img.width * scale)
      const scaledH = Math.round(img.height * scale)
      const offsetX = Math.floor((targetW - scaledW) / 2)
      const offsetY = Math.floor((targetH - scaledH) / 2)

      const canvas = document.createElement('canvas')
      canvas.width = targetW
      canvas.height = targetH
      const ctx = canvas.getContext('2d')!
      ctx.clearRect(0, 0, targetW, targetH)
      ctx.drawImage(img, offsetX, offsetY, scaledW, scaledH)

      const dataUrl = canvas.toDataURL('image/png')
      resolve(dataUrl.replace(/^data:image\/png;base64,/, ''))
    }
    img.onerror = () => reject(new Error('Failed to load image for resize'))
    img.src = `data:image/png;base64,${base64}`
  })
}
