"use strict";
const electron = require("electron");
const path = require("path");
const promises = require("fs/promises");
const http = require("http");
const zlib = require("zlib");
function _interopNamespaceDefault(e) {
  const n = Object.create(null, { [Symbol.toStringTag]: { value: "Module" } });
  if (e) {
    for (const k in e) {
      if (k !== "default") {
        const d = Object.getOwnPropertyDescriptor(e, k);
        Object.defineProperty(n, k, d.get ? d : {
          enumerable: true,
          get: () => e[k]
        });
      }
    }
  }
  n.default = e;
  return Object.freeze(n);
}
const path__namespace = /* @__PURE__ */ _interopNamespaceDefault(path);
const http__namespace = /* @__PURE__ */ _interopNamespaceDefault(http);
!electron.app.isPackaged;
function createWindow() {
  const win = new electron.BrowserWindow({
    width: 1600,
    height: 960,
    minWidth: 1200,
    minHeight: 700,
    backgroundColor: "#1e1e2e",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      sandbox: false,
      contextIsolation: true
    },
    title: "UI XML Editor"
  });
  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }
  const menu = electron.Menu.buildFromTemplate([
    {
      label: "File",
      submenu: [
        {
          label: "Open...",
          accelerator: "CmdOrCtrl+O",
          click: () => win.webContents.send("menu:open")
        },
        {
          label: "Save",
          accelerator: "CmdOrCtrl+S",
          click: () => win.webContents.send("menu:save")
        },
        {
          label: "Save As…",
          accelerator: "CmdOrCtrl+Shift+S",
          click: () => win.webContents.send("menu:saveAs")
        },
        { type: "separator" },
        { role: "quit" }
      ]
    },
    {
      label: "Edit",
      submenu: [
        {
          label: "Undo",
          accelerator: "CmdOrCtrl+Z",
          click: () => win.webContents.send("menu:undo")
        },
        {
          label: "Redo",
          accelerator: "CmdOrCtrl+Y",
          click: () => win.webContents.send("menu:redo")
        }
      ]
    },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" }
      ]
    }
  ]);
  electron.Menu.setApplicationMenu(menu);
  return win;
}
electron.ipcMain.handle("dialog:openFile", async () => {
  const { canceled, filePaths } = await electron.dialog.showOpenDialog({
    filters: [{ name: "XML Files", extensions: ["xml"] }],
    properties: ["openFile"]
  });
  if (canceled || filePaths.length === 0) return null;
  const filePath = filePaths[0];
  const content = await promises.readFile(filePath, "utf-8");
  return { filePath, content };
});
electron.ipcMain.handle("dialog:saveFile", async (_, { filePath, content }) => {
  if (filePath) {
    await promises.writeFile(filePath, content, "utf-8");
    return filePath;
  }
  const { canceled, filePath: newPath } = await electron.dialog.showSaveDialog({
    filters: [{ name: "XML Files", extensions: ["xml"] }]
  });
  if (canceled || !newPath) return null;
  await promises.writeFile(newPath, content, "utf-8");
  return newPath;
});
electron.ipcMain.handle("dialog:pickImg", async () => {
  const { canceled, filePaths } = await electron.dialog.showOpenDialog({
    filters: [{ name: "IMG Files", extensions: ["img"] }],
    properties: ["openFile"]
  });
  if (canceled || filePaths.length === 0) return null;
  return filePaths[0];
});
electron.ipcMain.handle("img:load", async (_, { imgRelPath, basePath }) => {
  try {
    const normalized = imgRelPath.replace(/\//g, path__namespace.sep).replace(/\\/g, path__namespace.sep);
    const absImgPath = path.join(basePath, normalized);
    const base = absImgPath.replace(/\.img$/i, "");
    for (const candidate of [`${base}.png`, `${base}_1.png`]) {
      try {
        const pngData2 = await promises.readFile(candidate);
        return `data:image/png;base64,${pngData2.toString("base64")}`;
      } catch {
      }
    }
    let fileData;
    try {
      fileData = await promises.readFile(absImgPath);
    } catch (e) {
      console.error("[img:load] file not found:", absImgPath, e.message);
      return null;
    }
    if (fileData[0] === 137 && fileData[1] === 80) {
      return `data:image/png;base64,${fileData.toString("base64")}`;
    }
    if (fileData[0] === 80 && fileData[1] === 75) {
      const extracted = extractFirstPngFromZip(fileData);
      if (extracted) return `data:image/png;base64,${extracted.toString("base64")}`;
    }
    const pngData = await convertImgToPng(fileData);
    if (!pngData) return null;
    return `data:image/png;base64,${pngData.toString("base64")}`;
  } catch (err) {
    console.error("[img:load] unexpected error:", err.message);
    return null;
  }
});
function convertImgToPng(fileData) {
  return new Promise((resolve) => {
    try {
      const boundary = `----FormBoundary${Date.now()}`;
      const header = Buffer.from(
        `--${boundary}\r
Content-Disposition: form-data; name="file"; filename="image.img"\r
Content-Type: application/octet-stream\r
\r
`
      );
      const sep = Buffer.from(
        `\r
--${boundary}\r
Content-Disposition: form-data; name="batch"\r
\r
false\r
`
      );
      const tail = Buffer.from(`--${boundary}--\r
`);
      const body = Buffer.concat([header, fileData, sep, tail]);
      const req = http__namespace.request(
        {
          hostname: "192.168.28.223",
          port: 8001,
          path: "/convert/img-to-png",
          method: "POST",
          headers: {
            "Content-Type": `multipart/form-data; boundary=${boundary}`,
            "Content-Length": body.length
          },
          timeout: 8e3
        },
        (res) => {
          const chunks = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            const data = Buffer.concat(chunks);
            if (data.length < 100) {
              resolve(null);
              return;
            }
            if (data[0] === 137 && data[1] === 80) {
              resolve(data);
            } else if (data[0] === 80 && data[1] === 75) {
              resolve(extractFirstPngFromZip(data));
            } else {
              resolve(null);
            }
          });
        }
      );
      req.on("error", (err) => {
        console.error("[img:api] network error:", err.message);
        resolve(null);
      });
      req.on("timeout", () => {
        console.error("[img:api] timeout");
        req.destroy();
        resolve(null);
      });
      req.write(body);
      req.end();
    } catch {
      resolve(null);
    }
  });
}
function extractFirstPngFromZip(zip) {
  let offset = 0;
  while (offset < zip.length - 30) {
    if (zip[offset] === 80 && zip[offset + 1] === 75 && zip[offset + 2] === 3 && zip[offset + 3] === 4) {
      const compression = zip.readUInt16LE(offset + 8);
      const compressedSize = zip.readUInt32LE(offset + 18);
      const filenameLen = zip.readUInt16LE(offset + 26);
      const extraLen = zip.readUInt16LE(offset + 28);
      const dataOffset = offset + 30 + filenameLen + extraLen;
      if (dataOffset + compressedSize > zip.length) break;
      const compressed = zip.slice(dataOffset, dataOffset + compressedSize);
      let fileData;
      try {
        fileData = compression === 0 ? compressed : zlib.inflateRawSync(compressed);
      } catch {
        offset = dataOffset + compressedSize;
        continue;
      }
      if (fileData[0] === 137 && fileData[1] === 80) return fileData;
      offset = dataOffset + compressedSize;
    } else {
      offset++;
    }
  }
  return null;
}
electron.app.whenReady().then(() => {
  createWindow();
  electron.app.on("activate", () => {
    if (electron.BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
electron.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") electron.app.quit();
});
