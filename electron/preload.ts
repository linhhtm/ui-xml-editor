import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  openFile: (filePath?: string) => ipcRenderer.invoke('dialog:openFile', filePath),
  saveFile: (filePath: string, content: string) =>
    ipcRenderer.invoke('dialog:saveFile', { filePath, content }),
  pickImg: () => ipcRenderer.invoke('dialog:pickImg'),
  openXmlInDir: (defaultDir: string) => ipcRenderer.invoke('dialog:openXmlInDir', defaultDir),
  pickImgInDir: (defaultDir: string) => ipcRenderer.invoke('dialog:pickImgInDir', defaultDir),
  loadImg: (imgRelPath: string, basePath: string) =>
    ipcRenderer.invoke('img:load', { imgRelPath, basePath }),
  readTextFile: (absPath: string) =>
    ipcRenderer.invoke('fs:readTextFile', absPath),
  readFileAsDataUrl: (absPath: string) =>
    ipcRenderer.invoke('fs:readFileAsDataUrl', absPath),
  saveMirrorFile: (filePath: string, content: string, resourceBasePath: string) =>
    ipcRenderer.invoke('fs:saveMirrorFile', { filePath, content, resourceBasePath }),

  onMenuOpen: (cb: () => void) => {
    ipcRenderer.on('menu:open', cb)
    return () => ipcRenderer.removeListener('menu:open', cb)
  },
  onMenuSave: (cb: () => void) => {
    ipcRenderer.on('menu:save', cb)
    return () => ipcRenderer.removeListener('menu:save', cb)
  },
  onMenuSaveAs: (cb: () => void) => {
    ipcRenderer.on('menu:saveAs', cb)
    return () => ipcRenderer.removeListener('menu:saveAs', cb)
  },
  onMenuUndo: (cb: () => void) => {
    ipcRenderer.on('menu:undo', cb)
    return () => ipcRenderer.removeListener('menu:undo', cb)
  },
  onMenuRedo: (cb: () => void) => {
    ipcRenderer.on('menu:redo', cb)
    return () => ipcRenderer.removeListener('menu:redo', cb)
  },

  // ── Image Converter ──────────────────────────────────────────────────────
  converterPickFiles: (filter: 'png' | 'img') =>
    ipcRenderer.invoke('converter:pickFiles', filter),
  converterPngToImgBatch: (pngPaths: string[]) =>
    ipcRenderer.invoke('converter:pngToImgBatch', pngPaths),
  converterImgToPngBatch: (imgPaths: string[]) =>
    ipcRenderer.invoke('converter:imgToPngBatch', imgPaths),
  converterImgToPngBase64Batch: (imgPaths: string[]) =>
    ipcRenderer.invoke('converter:imgToPngBase64Batch', imgPaths),
  converterReadFilesAsBase64: (filePaths: string[]) =>
    ipcRenderer.invoke('converter:readFilesAsBase64', filePaths),
  converterSaveResizedAndConvert: (
    items: { originalPath: string; pngName: string; pngBase64: string }[]
  ) => ipcRenderer.invoke('converter:saveResizedAndConvert', items),
  converterOpenFolder: (folderPath: string) =>
    ipcRenderer.invoke('converter:openFolder', folderPath),
})
