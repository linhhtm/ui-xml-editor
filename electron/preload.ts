import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  openFile: () => ipcRenderer.invoke('dialog:openFile'),
  saveFile: (filePath: string, content: string) =>
    ipcRenderer.invoke('dialog:saveFile', { filePath, content }),
  pickImg: () => ipcRenderer.invoke('dialog:pickImg'),
  loadImg: (imgRelPath: string, basePath: string) =>
    ipcRenderer.invoke('img:load', { imgRelPath, basePath }),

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
})
