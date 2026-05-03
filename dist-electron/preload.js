"use strict";
const electron = require("electron");
electron.contextBridge.exposeInMainWorld("electronAPI", {
  openFile: () => electron.ipcRenderer.invoke("dialog:openFile"),
  saveFile: (filePath, content) => electron.ipcRenderer.invoke("dialog:saveFile", { filePath, content }),
  pickImg: () => electron.ipcRenderer.invoke("dialog:pickImg"),
  loadImg: (imgRelPath, basePath) => electron.ipcRenderer.invoke("img:load", { imgRelPath, basePath }),
  onMenuOpen: (cb) => {
    electron.ipcRenderer.on("menu:open", cb);
    return () => electron.ipcRenderer.removeListener("menu:open", cb);
  },
  onMenuSave: (cb) => {
    electron.ipcRenderer.on("menu:save", cb);
    return () => electron.ipcRenderer.removeListener("menu:save", cb);
  },
  onMenuSaveAs: (cb) => {
    electron.ipcRenderer.on("menu:saveAs", cb);
    return () => electron.ipcRenderer.removeListener("menu:saveAs", cb);
  },
  onMenuUndo: (cb) => {
    electron.ipcRenderer.on("menu:undo", cb);
    return () => electron.ipcRenderer.removeListener("menu:undo", cb);
  },
  onMenuRedo: (cb) => {
    electron.ipcRenderer.on("menu:redo", cb);
    return () => electron.ipcRenderer.removeListener("menu:redo", cb);
  }
});
