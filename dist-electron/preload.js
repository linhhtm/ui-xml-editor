"use strict";
const electron = require("electron");
electron.contextBridge.exposeInMainWorld("electronAPI", {
  openFile: (filePath) => electron.ipcRenderer.invoke("dialog:openFile", filePath),
  saveFile: (filePath, content) => electron.ipcRenderer.invoke("dialog:saveFile", { filePath, content }),
  pickImg: () => electron.ipcRenderer.invoke("dialog:pickImg"),
  openXmlInDir: (defaultDir) => electron.ipcRenderer.invoke("dialog:openXmlInDir", defaultDir),
  pickImgInDir: (defaultDir) => electron.ipcRenderer.invoke("dialog:pickImgInDir", defaultDir),
  loadImg: (imgRelPath, basePath) => electron.ipcRenderer.invoke("img:load", { imgRelPath, basePath }),
  readTextFile: (absPath) => electron.ipcRenderer.invoke("fs:readTextFile", absPath),
  readFileAsDataUrl: (absPath) => electron.ipcRenderer.invoke("fs:readFileAsDataUrl", absPath),
  saveMirrorFile: (filePath, content, resourceBasePath) => electron.ipcRenderer.invoke("fs:saveMirrorFile", { filePath, content, resourceBasePath }),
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
  },
  // ── Image Converter ──────────────────────────────────────────────────────
  converterPickFiles: (filter) => electron.ipcRenderer.invoke("converter:pickFiles", filter),
  converterPngToImgBatch: (pngPaths) => electron.ipcRenderer.invoke("converter:pngToImgBatch", pngPaths),
  converterImgToPngBatch: (imgPaths) => electron.ipcRenderer.invoke("converter:imgToPngBatch", imgPaths),
  converterImgToPngBase64Batch: (imgPaths) => electron.ipcRenderer.invoke("converter:imgToPngBase64Batch", imgPaths),
  converterReadFilesAsBase64: (filePaths) => electron.ipcRenderer.invoke("converter:readFilesAsBase64", filePaths),
  converterSaveResizedAndConvert: (items) => electron.ipcRenderer.invoke("converter:saveResizedAndConvert", items),
  converterOpenFolder: (folderPath) => electron.ipcRenderer.invoke("converter:openFolder", folderPath)
});
