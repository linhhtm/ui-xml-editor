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
electron.ipcMain.handle("fs:readTextFile", async (_, absPath) => {
  try {
    const content = await promises.readFile(absPath, "utf-8");
    return content;
  } catch {
    return null;
  }
});
electron.ipcMain.handle("dialog:openFile", async (_, existingPath) => {
  let filePath = existingPath;
  if (!filePath) {
    const { canceled, filePaths } = await electron.dialog.showOpenDialog({
      filters: [{ name: "XML Files", extensions: ["xml"] }],
      properties: ["openFile"]
    });
    if (canceled || filePaths.length === 0) return null;
    filePath = filePaths[0];
  }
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
electron.ipcMain.handle("fs:saveMirrorFile", async (_, {
  filePath,
  content,
  resourceBasePath
}) => {
  try {
    const normalizedFile = path__namespace.resolve(filePath);
    const normalizedBase = path__namespace.resolve(resourceBasePath);
    if (!normalizedFile.startsWith(normalizedBase)) {
      return { success: false, error: "File is not under the resource base path" };
    }
    const relPath = normalizedFile.slice(normalizedBase.length).replace(/^[/\\]/, "");
    const parentDir = path__namespace.dirname(normalizedBase);
    const mirrorPath = path.join(parentDir, "TDKm_dev", relPath);
    await promises.mkdir(path__namespace.dirname(mirrorPath), { recursive: true });
    await promises.writeFile(mirrorPath, content, "utf-8");
    return { success: true, mirrorPath };
  } catch (err) {
    return { success: false, error: err.message };
  }
});
electron.ipcMain.handle("dialog:pickImg", async () => {
  const { canceled, filePaths } = await electron.dialog.showOpenDialog({
    filters: [
      { name: "Image Files", extensions: ["img", "png"] },
      { name: "IMG Files", extensions: ["img"] },
      { name: "PNG Images", extensions: ["png"] }
    ],
    properties: ["openFile"]
  });
  if (canceled || filePaths.length === 0) return null;
  return filePaths[0];
});
electron.ipcMain.handle("dialog:openXmlInDir", async (_, defaultDir) => {
  const { canceled, filePaths } = await electron.dialog.showOpenDialog({
    defaultPath: defaultDir,
    filters: [{ name: "XML Files", extensions: ["xml"] }],
    properties: ["openFile"]
  });
  if (canceled || filePaths.length === 0) return null;
  const filePath = filePaths[0];
  const content = await promises.readFile(filePath, "utf-8");
  return { filePath, content };
});
electron.ipcMain.handle("dialog:pickImgInDir", async (_, defaultDir) => {
  const { canceled, filePaths } = await electron.dialog.showOpenDialog({
    defaultPath: defaultDir,
    filters: [
      { name: "Image Files", extensions: ["img", "png"] },
      { name: "IMG Files", extensions: ["img"] },
      { name: "PNG Images", extensions: ["png"] }
    ],
    properties: ["openFile"]
  });
  if (canceled || filePaths.length === 0) return null;
  return filePaths[0];
});
electron.ipcMain.handle("fs:readFileAsDataUrl", async (_, absPath) => {
  try {
    const data = await promises.readFile(absPath);
    const ext = path__namespace.extname(absPath).toLowerCase();
    const mime = ext === ".png" ? "image/png" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : "application/octet-stream";
    return `data:${mime};base64,${data.toString("base64")}`;
  } catch {
    return null;
  }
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
function crc32(buf) {
  let crc = 4294967295;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = crc & 1 ? crc >>> 1 ^ 3988292384 : crc >>> 1;
    }
  }
  return (crc ^ 4294967295) >>> 0;
}
function createZipBuffer(files) {
  const parts = [];
  const centralDir = [];
  let offset = 0;
  const now = /* @__PURE__ */ new Date();
  const time = (now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1) & 65535;
  const date = (now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate()) & 65535;
  for (const { name, data } of files) {
    const nameBytes = Buffer.from(name, "utf-8");
    const crc = crc32(data);
    const local = Buffer.alloc(30 + nameBytes.length);
    local.writeUInt32LE(67324752, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    nameBytes.copy(local, 30);
    const cd = Buffer.alloc(46 + nameBytes.length);
    cd.writeUInt32LE(33639248, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(0, 10);
    cd.writeUInt16LE(time, 12);
    cd.writeUInt16LE(date, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(data.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nameBytes.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    nameBytes.copy(cd, 46);
    parts.push(local, data);
    centralDir.push(cd);
    offset += local.length + data.length;
  }
  const cdBuf = Buffer.concat(centralDir);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(101010256, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...parts, cdBuf, eocd]);
}
function extractAllFromZip(zip) {
  const results = [];
  let offset = 0;
  while (offset < zip.length - 30) {
    if (zip[offset] === 80 && zip[offset + 1] === 75 && zip[offset + 2] === 3 && zip[offset + 3] === 4) {
      const compression = zip.readUInt16LE(offset + 8);
      const compSize = zip.readUInt32LE(offset + 18);
      const nameLen = zip.readUInt16LE(offset + 26);
      const extraLen = zip.readUInt16LE(offset + 28);
      const dataOffset = offset + 30 + nameLen + extraLen;
      if (dataOffset + compSize > zip.length) break;
      const entryName = zip.slice(offset + 30, offset + 30 + nameLen).toString("utf-8");
      const compressed = zip.slice(dataOffset, dataOffset + compSize);
      let fileData;
      try {
        fileData = compression === 0 ? compressed : zlib.inflateRawSync(compressed);
      } catch {
        offset = dataOffset + compSize;
        continue;
      }
      const baseName = path__namespace.basename(entryName);
      if (baseName && fileData.length > 0) results.push({ name: baseName, data: fileData });
      offset = dataOffset + compSize;
    } else {
      offset++;
    }
  }
  return results;
}
function callPngToImx(zipBuffer) {
  return new Promise((resolve) => {
    try {
      const boundary = `----FormBoundary${Date.now()}`;
      const header = Buffer.from(
        `--${boundary}\r
Content-Disposition: form-data; name="file"; filename="upload.zip"\r
Content-Type: application/x-zip-compressed\r
\r
`
      );
      const tail = Buffer.from(`\r
--${boundary}--\r
`);
      const body = Buffer.concat([header, zipBuffer, tail]);
      const req = http__namespace.request(
        {
          hostname: "192.168.28.223",
          port: 8001,
          path: "/convert/png-to-imx",
          method: "POST",
          headers: { "Content-Type": `multipart/form-data; boundary=${boundary}`, "Content-Length": body.length },
          timeout: 3e4
        },
        (res) => {
          const chunks = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            const data = Buffer.concat(chunks);
            if (data.length >= 3 && data[0] === 73 && data[1] === 77 && (data[2] === 88 || data[2] === 71)) {
              resolve({ ok: true, data });
            } else {
              const body2 = data.toString("utf-8").slice(0, 300).trim();
              resolve({ ok: false, error: `HTTP ${res.statusCode} — ${body2 || "empty response"}` });
            }
          });
        }
      );
      req.on("error", (e) => resolve({ ok: false, error: `Network error: ${e.message}` }));
      req.on("timeout", () => {
        req.destroy();
        resolve({ ok: false, error: "Request timed out (30s)" });
      });
      req.write(body);
      req.end();
    } catch (e) {
      resolve({ ok: false, error: `Exception: ${e.message}` });
    }
  });
}
function callImgToPngBatch(zipBuffer) {
  return new Promise((resolve) => {
    try {
      const boundary = `----FormBoundary${Date.now()}`;
      const header = Buffer.from(
        `--${boundary}\r
Content-Disposition: form-data; name="file"; filename="batch.zip"\r
Content-Type: application/x-zip-compressed\r
\r
`
      );
      const sep = Buffer.from(`\r
--${boundary}\r
Content-Disposition: form-data; name="batch"\r
\r
true\r
`);
      const tail = Buffer.from(`--${boundary}--\r
`);
      const body = Buffer.concat([header, zipBuffer, sep, tail]);
      const req = http__namespace.request(
        {
          hostname: "192.168.28.223",
          port: 8001,
          path: "/convert/img-to-png",
          method: "POST",
          headers: { "Content-Type": `multipart/form-data; boundary=${boundary}`, "Content-Length": body.length },
          timeout: 3e4
        },
        (res) => {
          const chunks = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            const data = Buffer.concat(chunks);
            if (data.length >= 2 && data[0] === 80 && data[1] === 75) {
              resolve({ ok: true, data });
            } else {
              const body2 = data.toString("utf-8").slice(0, 300).trim();
              resolve({ ok: false, error: `HTTP ${res.statusCode} — ${body2 || "empty response"}` });
            }
          });
        }
      );
      req.on("error", (e) => resolve({ ok: false, error: `Network error: ${e.message}` }));
      req.on("timeout", () => {
        req.destroy();
        resolve({ ok: false, error: "Request timed out (30s)" });
      });
      req.write(body);
      req.end();
    } catch (e) {
      resolve({ ok: false, error: `Exception: ${e.message}` });
    }
  });
}
electron.ipcMain.handle("converter:pickFiles", async (_, filter) => {
  const { canceled, filePaths } = await electron.dialog.showOpenDialog({
    filters: [
      { name: "Images (PNG & IMG)", extensions: ["png", "img"] },
      { name: "PNG Images", extensions: ["png"] },
      { name: "IMG Files", extensions: ["img"] }
    ],
    properties: ["openFile", "multiSelections"]
  });
  if (canceled) return [];
  return filePaths.map((p) => ({ path: p, name: path__namespace.basename(p) }));
});
electron.ipcMain.handle("converter:openFolder", async (_, folderPath) => {
  await electron.shell.openPath(folderPath);
});
electron.ipcMain.handle("converter:pngToImgBatch", async (_, pngPaths) => {
  const log = [];
  const failed = [];
  if (pngPaths.length === 0) return { log, failed };
  const sourceDir = path__namespace.dirname(pngPaths[0]);
  const convertedDir = path.join(sourceDir, "_converted");
  await promises.mkdir(convertedDir, { recursive: true });
  const groups = /* @__PURE__ */ new Map();
  for (const p of pngPaths) {
    const name = path__namespace.basename(p, ".png");
    const m = name.match(/^(.+)_(\d+)$/);
    const key = m ? m[1] : name;
    const arr = groups.get(key) ?? [];
    arr.push(p);
    groups.set(key, arr);
  }
  for (const [groupBase, files] of groups) {
    files.sort();
    const outPath = path.join(convertedDir, `${groupBase}.img`);
    const zipFiles = [];
    for (const f of files) zipFiles.push({ name: path__namespace.basename(f), data: await promises.readFile(f) });
    const result = await callPngToImx(createZipBuffer(zipFiles));
    if (result.ok) {
      await promises.writeFile(outPath, result.data);
      log.push(`OK: ${outPath}${files.length >= 2 ? ` (${files.length} frames)` : ""}`);
    } else {
      log.push(`FAIL: ${outPath} — ${result.error}`);
      failed.push(groupBase);
    }
  }
  return { log, failed, outputDir: convertedDir };
});
electron.ipcMain.handle("converter:imgToPngBatch", async (_, imgPaths) => {
  const log = [];
  const failed = [];
  if (imgPaths.length === 0) return { log, failed };
  const sourceDir = path__namespace.dirname(imgPaths[0]);
  const convertedDir = path.join(sourceDir, "_converted");
  await promises.mkdir(convertedDir, { recursive: true });
  const zipFiles = [];
  for (const p of imgPaths) zipFiles.push({ name: path__namespace.basename(p), data: await promises.readFile(p) });
  const apiResult = await callImgToPngBatch(createZipBuffer(zipFiles));
  if (!apiResult.ok) {
    log.push(`FAIL: ${apiResult.error}`);
    return { log, failed: imgPaths.map((p) => path__namespace.basename(p)) };
  }
  const pngs = extractAllFromZip(apiResult.data);
  if (pngs.length === 0) log.push("WARN: API returned ZIP but no files extracted");
  for (const { name, data } of pngs) {
    const savedPath = path.join(convertedDir, name);
    await promises.writeFile(savedPath, data);
    log.push(`OK: ${savedPath}`);
  }
  return { log, failed, outputDir: convertedDir };
});
electron.ipcMain.handle("converter:imgToPngBase64Batch", async (_, imgPaths) => {
  if (imgPaths.length === 0) return { ok: true, items: [] };
  const zipFiles = [];
  for (const p of imgPaths) zipFiles.push({ name: path__namespace.basename(p), data: await promises.readFile(p) });
  const apiResult = await callImgToPngBatch(createZipBuffer(zipFiles));
  if (!apiResult.ok) return { ok: false, error: apiResult.error };
  const pngs = extractAllFromZip(apiResult.data);
  const items = [];
  for (const { name, data } of pngs) {
    const pngBase = path__namespace.basename(name, ".png");
    const strippedBase = pngBase.replace(/_\d+$/, "");
    const originalPath = imgPaths.find((p) => path__namespace.basename(p, ".img") === strippedBase) ?? imgPaths.find((p) => path__namespace.basename(p, ".img") === pngBase) ?? imgPaths[0];
    items.push({ originalPath, pngName: name, base64: data.toString("base64") });
  }
  return { ok: true, items };
});
electron.ipcMain.handle("converter:readFilesAsBase64", async (_, filePaths) => {
  const results = [];
  for (const p of filePaths) {
    const data = await promises.readFile(p);
    results.push({ path: p, name: path__namespace.basename(p), base64: data.toString("base64") });
  }
  return results;
});
electron.ipcMain.handle(
  "converter:saveResizedAndConvert",
  async (_, items) => {
    const log = [];
    const failed = [];
    if (items.length === 0) return { log, failed };
    const sourceDir = path__namespace.dirname(items[0].originalPath);
    const convertedDir = path.join(sourceDir, "_resized");
    await promises.mkdir(convertedDir, { recursive: true });
    const saved = [];
    for (const { pngName, pngBase64 } of items) {
      const data = Buffer.from(pngBase64, "base64");
      const savedPngPath = path.join(convertedDir, pngName);
      await promises.writeFile(savedPngPath, data);
      log.push(`SAVED: ${savedPngPath}`);
      const base = path__namespace.basename(pngName, ".png");
      saved.push({ name: pngName, data, groupKey: base.replace(/_\d+$/, "") });
    }
    const groups = /* @__PURE__ */ new Map();
    for (const { name, data, groupKey } of saved) {
      const arr = groups.get(groupKey) ?? [];
      arr.push({ name, data });
      groups.set(groupKey, arr);
    }
    for (const [groupBase, files] of groups) {
      files.sort((a, b) => a.name.localeCompare(b.name));
      const outPath = path.join(convertedDir, `${groupBase}.img`);
      const result = await callPngToImx(createZipBuffer(files));
      if (result.ok) {
        await promises.writeFile(outPath, result.data);
        log.push(`OK: ${outPath}${files.length >= 2 ? ` (${files.length} frames)` : ""}`);
      } else {
        log.push(`FAIL: ${outPath} — ${result.error}`);
        failed.push(groupBase);
      }
    }
    return { log, failed, outputDir: convertedDir };
  }
);
electron.app.whenReady().then(() => {
  createWindow();
  electron.app.on("activate", () => {
    if (electron.BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
electron.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") electron.app.quit();
});
