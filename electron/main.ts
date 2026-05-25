import { app, BrowserWindow, ipcMain, dialog, Menu, shell } from 'electron'
import * as path from 'path'
import { join } from 'path'
import { readFile, writeFile, mkdir } from 'fs/promises'
import * as http from 'http'
import { inflateRawSync } from 'zlib'

const isDev = !app.isPackaged

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1600,
    height: 960,
    minWidth: 1200,
    minHeight: 700,
    backgroundColor: '#1e1e2e',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      sandbox: false,
      contextIsolation: true,
    },
    title: 'UI XML Editor',
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL)
    win.webContents.openDevTools()
  } else {
    win.loadFile(join(__dirname, '../dist/index.html'))
  }

  const menu = Menu.buildFromTemplate([
    {
      label: 'File',
      submenu: [
        {
          label: 'Open...',
          accelerator: 'CmdOrCtrl+O',
          click: () => win.webContents.send('menu:open'),
        },
        {
          label: 'Save',
          accelerator: 'CmdOrCtrl+S',
          click: () => win.webContents.send('menu:save'),
        },
        {
          label: 'Save As…',
          accelerator: 'CmdOrCtrl+Shift+S',
          click: () => win.webContents.send('menu:saveAs'),
        },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        {
          label: 'Undo',
          accelerator: 'CmdOrCtrl+Z',
          click: () => win.webContents.send('menu:undo'),
        },
        {
          label: 'Redo',
          accelerator: 'CmdOrCtrl+Y',
          click: () => win.webContents.send('menu:redo'),
        },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
      ],
    },
  ])
  Menu.setApplicationMenu(menu)

  return win
}

// ── IPC: read arbitrary text file ────────────────────────────────────────────
ipcMain.handle('fs:readTextFile', async (_, absPath: string) => {
  try {
    const content = await readFile(absPath, 'utf-8')
    return content
  } catch {
    return null
  }
})

// ── IPC: open file ────────────────────────────────────────────────────────────
ipcMain.handle('dialog:openFile', async (_, existingPath?: string) => {
  let filePath = existingPath
  if (!filePath) {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      filters: [{ name: 'XML Files', extensions: ['xml'] }],
      properties: ['openFile'],
    })
    if (canceled || filePaths.length === 0) return null
    filePath = filePaths[0]
  }
  const content = await readFile(filePath, 'utf-8')
  return { filePath, content }
})

// ── IPC: save file ────────────────────────────────────────────────────────────
ipcMain.handle('dialog:saveFile', async (_, { filePath, content }: { filePath: string; content: string }) => {
  if (filePath) {
    await writeFile(filePath, content, 'utf-8')
    return filePath
  }
  const { canceled, filePath: newPath } = await dialog.showSaveDialog({
    filters: [{ name: 'XML Files', extensions: ['xml'] }],
  })
  if (canceled || !newPath) return null
  await writeFile(newPath, content, 'utf-8')
  return newPath
})

// ── IPC: save mirror file to TDKm_dev ────────────────────────────────────────
ipcMain.handle('fs:saveMirrorFile', async (_, {
  filePath,
  content,
  resourceBasePath,
}: { filePath: string; content: string; resourceBasePath: string }) => {
  try {
    const normalizedFile = path.resolve(filePath)
    const normalizedBase = path.resolve(resourceBasePath)
    if (!normalizedFile.startsWith(normalizedBase)) {
      return { success: false, error: 'File is not under the resource base path' }
    }
    const relPath = normalizedFile.slice(normalizedBase.length).replace(/^[/\\]/, '')
    const parentDir = path.dirname(normalizedBase)
    const mirrorPath = join(parentDir, 'TDKm_dev', relPath)
    await mkdir(path.dirname(mirrorPath), { recursive: true })
    await writeFile(mirrorPath, content, 'utf-8')
    return { success: true, mirrorPath }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
})

// ── IPC: pick .img / .png file (for import dialog) ──────────────────────────
ipcMain.handle('dialog:pickImg', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    filters: [
      { name: 'Image Files', extensions: ['img', 'png'] },
      { name: 'IMG Files', extensions: ['img'] },
      { name: 'PNG Images', extensions: ['png'] },
    ],
    properties: ['openFile'],
  })
  if (canceled || filePaths.length === 0) return null
  return filePaths[0]
})

// ── IPC: open XML file dialog starting at a specific directory ───────────────
ipcMain.handle('dialog:openXmlInDir', async (_, defaultDir: string) => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    defaultPath: defaultDir,
    filters: [{ name: 'XML Files', extensions: ['xml'] }],
    properties: ['openFile'],
  })
  if (canceled || filePaths.length === 0) return null
  const filePath = filePaths[0]
  const content = await readFile(filePath, 'utf-8')
  return { filePath, content }
})

// ── IPC: pick .img / .png file starting at a specific directory ──────────────
ipcMain.handle('dialog:pickImgInDir', async (_, defaultDir: string) => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    defaultPath: defaultDir,
    filters: [
      { name: 'Image Files', extensions: ['img', 'png'] },
      { name: 'IMG Files', extensions: ['img'] },
      { name: 'PNG Images', extensions: ['png'] },
    ],
    properties: ['openFile'],
  })
  if (canceled || filePaths.length === 0) return null
  return filePaths[0]
})

// ── IPC: read any file as a data URL ─────────────────────────────────────────
ipcMain.handle('fs:readFileAsDataUrl', async (_, absPath: string) => {
  try {
    const data = await readFile(absPath)
    const ext = path.extname(absPath).toLowerCase()
    const mime = ext === '.png' ? 'image/png'
      : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
      : 'application/octet-stream'
    return `data:${mime};base64,${data.toString('base64')}`
  } catch {
    return null
  }
})

// ── IPC: load .img → PNG data URL ─────────────────────────────────────────────
ipcMain.handle('img:load', async (_, { imgRelPath, basePath }: { imgRelPath: string; basePath: string }) => {
  try {
    const normalized = imgRelPath.replace(/\//g, path.sep).replace(/\\/g, path.sep)
    const absImgPath = join(basePath, normalized)

    // ── 1. Try sibling .png, then _1.png ─────────────────────────────────────
    const base = absImgPath.replace(/\.img$/i, '')
    for (const candidate of [`${base}.png`, `${base}_1.png`]) {
      try {
        const pngData = await readFile(candidate)
        return `data:image/png;base64,${pngData.toString('base64')}`
      } catch {
        // try next
      }
    }

    // ── 2. Read the .img file ─────────────────────────────────────────────────
    let fileData: Buffer
    try {
      fileData = await readFile(absImgPath)
    } catch (e) {
      console.error('[img:load] file not found:', absImgPath, (e as Error).message)
      return null
    }

    // ── 3. Fast-path: already a raw PNG ──────────────────────────────────────
    if (fileData[0] === 0x89 && fileData[1] === 0x50) {
      return `data:image/png;base64,${fileData.toString('base64')}`
    }
    // ── 4. Fast-path: ZIP containing PNG ─────────────────────────────────────
    if (fileData[0] === 0x50 && fileData[1] === 0x4B) {
      const extracted = extractFirstPngFromZip(fileData)
      if (extracted) return `data:image/png;base64,${extracted.toString('base64')}`
    }

    // ── 5. Convert via external API ───────────────────────────────────────────
    const pngData = await convertImgToPng(fileData)
    if (!pngData) return null
    return `data:image/png;base64,${pngData.toString('base64')}`
  } catch (err) {
    console.error('[img:load] unexpected error:', (err as Error).message)
    return null
  }
})

// ── Convert .img → PNG via API ────────────────────────────────────────────────
function convertImgToPng(fileData: Buffer): Promise<Buffer | null> {
  return new Promise((resolve) => {
    try {
      const boundary = `----FormBoundary${Date.now()}`
      const header = Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="image.img"\r\nContent-Type: application/octet-stream\r\n\r\n`
      )
      const sep = Buffer.from(
        `\r\n--${boundary}\r\nContent-Disposition: form-data; name="batch"\r\n\r\nfalse\r\n`
      )
      const tail = Buffer.from(`--${boundary}--\r\n`)
      const body = Buffer.concat([header, fileData, sep, tail])

      const req = http.request(
        {
          hostname: '192.168.28.223',
          port: 8001,
          path: '/convert/img-to-png',
          method: 'POST',
          headers: {
            'Content-Type': `multipart/form-data; boundary=${boundary}`,
            'Content-Length': body.length,
          },
          timeout: 8000,
        },
        (res) => {
          const chunks: Buffer[] = []
          res.on('data', (c: Buffer) => chunks.push(c))
          res.on('end', () => {
            const data = Buffer.concat(chunks)
            if (data.length < 100) { resolve(null); return }
            if (data[0] === 0x89 && data[1] === 0x50) {
              // Raw PNG
              resolve(data)
            } else if (data[0] === 0x50 && data[1] === 0x4B) {
              // ZIP
              resolve(extractFirstPngFromZip(data))
            } else {
              resolve(null)
            }
          })
        }
      )
      req.on('error', (err) => { console.error('[img:api] network error:', err.message); resolve(null) })
      req.on('timeout', () => { console.error('[img:api] timeout'); req.destroy(); resolve(null) })
      req.write(body)
      req.end()
    } catch {
      resolve(null)
    }
  })
}

function extractFirstPngFromZip(zip: Buffer): Buffer | null {
  let offset = 0
  while (offset < zip.length - 30) {
    if (
      zip[offset] === 0x50 && zip[offset + 1] === 0x4b &&
      zip[offset + 2] === 0x03 && zip[offset + 3] === 0x04
    ) {
      const compression = zip.readUInt16LE(offset + 8)
      const compressedSize = zip.readUInt32LE(offset + 18)
      const filenameLen = zip.readUInt16LE(offset + 26)
      const extraLen = zip.readUInt16LE(offset + 28)
      const dataOffset = offset + 30 + filenameLen + extraLen

      if (dataOffset + compressedSize > zip.length) break

      const compressed = zip.slice(dataOffset, dataOffset + compressedSize)
      let fileData: Buffer
      try {
        fileData = compression === 0 ? compressed : inflateRawSync(compressed)
      } catch {
        offset = dataOffset + compressedSize
        continue
      }

      if (fileData[0] === 0x89 && fileData[1] === 0x50) return fileData
      offset = dataOffset + compressedSize
    } else {
      offset++
    }
  }
  return null
}

// ── CRC-32 ───────────────────────────────────────────────────────────────────
function crc32(buf: Buffer): number {
  let crc = 0xFFFFFFFF
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]
    for (let j = 0; j < 8; j++) {
      crc = (crc & 1) ? ((crc >>> 1) ^ 0xEDB88320) : (crc >>> 1)
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0
}

// ── Create ZIP buffer (STORED, no compression) ────────────────────────────────
function createZipBuffer(files: { name: string; data: Buffer }[]): Buffer {
  const parts: Buffer[] = []
  const centralDir: Buffer[] = []
  let offset = 0
  const now = new Date()
  const time = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF
  const date = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF

  for (const { name, data } of files) {
    const nameBytes = Buffer.from(name, 'utf-8')
    const crc = crc32(data)

    const local = Buffer.alloc(30 + nameBytes.length)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(0, 8)              // STORED
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(date, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBytes.length, 26)
    local.writeUInt16LE(0, 28)
    nameBytes.copy(local, 30)

    const cd = Buffer.alloc(46 + nameBytes.length)
    cd.writeUInt32LE(0x02014b50, 0)
    cd.writeUInt16LE(20, 4)
    cd.writeUInt16LE(20, 6)
    cd.writeUInt16LE(0, 8)
    cd.writeUInt16LE(0, 10)
    cd.writeUInt16LE(time, 12)
    cd.writeUInt16LE(date, 14)
    cd.writeUInt32LE(crc, 16)
    cd.writeUInt32LE(data.length, 20)
    cd.writeUInt32LE(data.length, 24)
    cd.writeUInt16LE(nameBytes.length, 28)
    cd.writeUInt16LE(0, 30)
    cd.writeUInt16LE(0, 32)
    cd.writeUInt16LE(0, 34)
    cd.writeUInt16LE(0, 36)
    cd.writeUInt32LE(0, 38)
    cd.writeUInt32LE(offset, 42)
    nameBytes.copy(cd, 46)

    parts.push(local, data)
    centralDir.push(cd)
    offset += local.length + data.length
  }

  const cdBuf = Buffer.concat(centralDir)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(files.length, 8)
  eocd.writeUInt16LE(files.length, 10)
  eocd.writeUInt32LE(cdBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)
  return Buffer.concat([...parts, cdBuf, eocd])
}

// ── Extract all files from ZIP ────────────────────────────────────────────────
function extractAllFromZip(zip: Buffer): { name: string; data: Buffer }[] {
  const results: { name: string; data: Buffer }[] = []
  let offset = 0
  while (offset < zip.length - 30) {
    if (
      zip[offset] === 0x50 && zip[offset + 1] === 0x4b &&
      zip[offset + 2] === 0x03 && zip[offset + 3] === 0x04
    ) {
      const compression  = zip.readUInt16LE(offset + 8)
      const compSize     = zip.readUInt32LE(offset + 18)
      const nameLen      = zip.readUInt16LE(offset + 26)
      const extraLen     = zip.readUInt16LE(offset + 28)
      const dataOffset   = offset + 30 + nameLen + extraLen
      if (dataOffset + compSize > zip.length) break
      const entryName = zip.slice(offset + 30, offset + 30 + nameLen).toString('utf-8')
      const compressed = zip.slice(dataOffset, dataOffset + compSize)
      let fileData: Buffer
      try {
        fileData = compression === 0 ? compressed : inflateRawSync(compressed)
      } catch {
        offset = dataOffset + compSize
        continue
      }
      const baseName = path.basename(entryName)
      if (baseName && fileData.length > 0) results.push({ name: baseName, data: fileData })
      offset = dataOffset + compSize
    } else {
      offset++
    }
  }
  return results
}

// ── API result type ──────────────────────────────────────────────────────────
type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string }

// ── API: POST zip → png-to-imx → raw IMG ─────────────────────────────────────
function callPngToImx(zipBuffer: Buffer): Promise<ApiResult<Buffer>> {
  return new Promise((resolve) => {
    try {
      const boundary = `----FormBoundary${Date.now()}`
      const header = Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="upload.zip"\r\nContent-Type: application/x-zip-compressed\r\n\r\n`
      )
      const tail = Buffer.from(`\r\n--${boundary}--\r\n`)
      const body = Buffer.concat([header, zipBuffer, tail])
      const req = http.request(
        { hostname: '192.168.28.223', port: 8001, path: '/convert/png-to-imx', method: 'POST',
          headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'Content-Length': body.length },
          timeout: 30000 },
        (res) => {
          const chunks: Buffer[] = []
          res.on('data', (c: Buffer) => chunks.push(c))
          res.on('end', () => {
            const data = Buffer.concat(chunks)
            if (data.length >= 3 && data[0] === 0x49 && data[1] === 0x4D && (data[2] === 0x58 || data[2] === 0x47)) {
              resolve({ ok: true, data })
            } else {
              const body = data.toString('utf-8').slice(0, 300).trim()
              resolve({ ok: false, error: `HTTP ${res.statusCode} — ${body || 'empty response'}` })
            }
          })
        }
      )
      req.on('error', (e: Error) => resolve({ ok: false, error: `Network error: ${e.message}` }))
      req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: 'Request timed out (30s)' }) })
      req.write(body)
      req.end()
    } catch (e) { resolve({ ok: false, error: `Exception: ${(e as Error).message}` }) }
  })
}

// ── API: POST zip → img-to-png batch → ZIP of PNGs ───────────────────────────
function callImgToPngBatch(zipBuffer: Buffer): Promise<ApiResult<Buffer>> {
  return new Promise((resolve) => {
    try {
      const boundary = `----FormBoundary${Date.now()}`
      const header = Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="batch.zip"\r\nContent-Type: application/x-zip-compressed\r\n\r\n`
      )
      const sep  = Buffer.from(`\r\n--${boundary}\r\nContent-Disposition: form-data; name="batch"\r\n\r\ntrue\r\n`)
      const tail = Buffer.from(`--${boundary}--\r\n`)
      const body = Buffer.concat([header, zipBuffer, sep, tail])
      const req = http.request(
        { hostname: '192.168.28.223', port: 8001, path: '/convert/img-to-png', method: 'POST',
          headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'Content-Length': body.length },
          timeout: 30000 },
        (res) => {
          const chunks: Buffer[] = []
          res.on('data', (c: Buffer) => chunks.push(c))
          res.on('end', () => {
            const data = Buffer.concat(chunks)
            if (data.length >= 2 && data[0] === 0x50 && data[1] === 0x4B) {
              resolve({ ok: true, data })
            } else {
              const body = data.toString('utf-8').slice(0, 300).trim()
              resolve({ ok: false, error: `HTTP ${res.statusCode} — ${body || 'empty response'}` })
            }
          })
        }
      )
      req.on('error', (e: Error) => resolve({ ok: false, error: `Network error: ${e.message}` }))
      req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: 'Request timed out (30s)' }) })
      req.write(body)
      req.end()
    } catch (e) { resolve({ ok: false, error: `Exception: ${(e as Error).message}` }) }
  })
}

// ── IPC: converter:pickFiles ─────────────────────────────────────────────────
ipcMain.handle('converter:pickFiles', async (_, filter: 'png' | 'img') => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    filters: [
      { name: 'Images (PNG & IMG)', extensions: ['png', 'img'] },
      { name: 'PNG Images', extensions: ['png'] },
      { name: 'IMG Files', extensions: ['img'] },
    ],
    properties: ['openFile', 'multiSelections'],
  })
  if (canceled) return []
  return filePaths.map((p) => ({ path: p, name: path.basename(p) }))
})

// ── IPC: converter:openFolder ─────────────────────────────────────────────────
ipcMain.handle('converter:openFolder', async (_, folderPath: string) => {
  await shell.openPath(folderPath)
})

// ── IPC: converter:pngToImgBatch (Feature 1) ─────────────────────────────────
ipcMain.handle('converter:pngToImgBatch', async (_, pngPaths: string[]) => {
  const log: string[] = []
  const failed: string[] = []
  if (pngPaths.length === 0) return { log, failed }

  const sourceDir = path.dirname(pngPaths[0])
  const convertedDir = join(sourceDir, '_converted')
  await mkdir(convertedDir, { recursive: true })

  // Group detection: baseName_N suffix → group; otherwise standalone
  const groups = new Map<string, string[]>()
  for (const p of pngPaths) {
    const name = path.basename(p, '.png')
    const m = name.match(/^(.+)_(\d+)$/)
    const key = m ? m[1] : name
    const arr = groups.get(key) ?? []
    arr.push(p)
    groups.set(key, arr)
  }

  for (const [groupBase, files] of groups) {
    files.sort()
    const outPath = join(convertedDir, `${groupBase}.img`)
    const zipFiles: { name: string; data: Buffer }[] = []
    for (const f of files) zipFiles.push({ name: path.basename(f), data: await readFile(f) })
    const result = await callPngToImx(createZipBuffer(zipFiles))
    if (result.ok) {
      await writeFile(outPath, result.data)
      log.push(`OK: ${outPath}${files.length >= 2 ? ` (${files.length} frames)` : ''}`)
    } else {
      log.push(`FAIL: ${outPath} — ${result.error}`)
      failed.push(groupBase)
    }
  }
  return { log, failed, outputDir: convertedDir }
})

// ── IPC: converter:imgToPngBatch (Feature 2) ─────────────────────────────────
ipcMain.handle('converter:imgToPngBatch', async (_, imgPaths: string[]) => {
  const log: string[] = []
  const failed: string[] = []
  if (imgPaths.length === 0) return { log, failed }

  const sourceDir = path.dirname(imgPaths[0])
  const convertedDir = join(sourceDir, '_converted')
  await mkdir(convertedDir, { recursive: true })

  const zipFiles: { name: string; data: Buffer }[] = []
  for (const p of imgPaths) zipFiles.push({ name: path.basename(p), data: await readFile(p) })
  const apiResult = await callImgToPngBatch(createZipBuffer(zipFiles))

  if (!apiResult.ok) {
    log.push(`FAIL: ${apiResult.error}`)
    return { log, failed: imgPaths.map((p) => path.basename(p)) }
  }

  const pngs = extractAllFromZip(apiResult.data)
  if (pngs.length === 0) log.push('WARN: API returned ZIP but no files extracted')
  for (const { name, data } of pngs) {
    const savedPath = join(convertedDir, name)
    await writeFile(savedPath, data)
    log.push(`OK: ${savedPath}`)
  }
  return { log, failed, outputDir: convertedDir }
})

// ── IPC: converter:imgToPngBase64Batch (Feature 3 step 1) ────────────────────
ipcMain.handle('converter:imgToPngBase64Batch', async (_, imgPaths: string[]) => {
  if (imgPaths.length === 0) return { ok: true, items: [] }
  const zipFiles: { name: string; data: Buffer }[] = []
  for (const p of imgPaths) zipFiles.push({ name: path.basename(p), data: await readFile(p) })
  const apiResult = await callImgToPngBatch(createZipBuffer(zipFiles))
  if (!apiResult.ok) return { ok: false, error: apiResult.error }
  const pngs = extractAllFromZip(apiResult.data)
  const items: { originalPath: string; pngName: string; base64: string }[] = []
  for (const { name, data } of pngs) {
    const pngBase = path.basename(name, '.png')
    const strippedBase = pngBase.replace(/_\d+$/, '')
    const originalPath =
      imgPaths.find((p) => path.basename(p, '.img') === strippedBase) ??
      imgPaths.find((p) => path.basename(p, '.img') === pngBase) ??
      imgPaths[0]
    items.push({ originalPath, pngName: name, base64: data.toString('base64') })
  }
  return { ok: true, items }
})

// ── IPC: converter:readFilesAsBase64 (Feature 4 step 1) ──────────────────────
ipcMain.handle('converter:readFilesAsBase64', async (_, filePaths: string[]) => {
  const results: { path: string; name: string; base64: string }[] = []
  for (const p of filePaths) {
    const data = await readFile(p)
    results.push({ path: p, name: path.basename(p), base64: data.toString('base64') })
  }
  return results
})

// ── IPC: converter:saveResizedAndConvert (Features 3 & 4 final step) ─────────
ipcMain.handle(
  'converter:saveResizedAndConvert',
  async (_, items: { originalPath: string; pngName: string; pngBase64: string }[]) => {
    const log: string[] = []
    const failed: string[] = []
    if (items.length === 0) return { log, failed }

    const sourceDir = path.dirname(items[0].originalPath)
    const convertedDir = join(sourceDir, '_resized')
    await mkdir(convertedDir, { recursive: true })

    // 1. Save all resized PNGs to _converted/
    const saved: { name: string; data: Buffer; groupKey: string }[] = []
    for (const { pngName, pngBase64 } of items) {
      const data = Buffer.from(pngBase64, 'base64')
      const savedPngPath = join(convertedDir, pngName)
      await writeFile(savedPngPath, data)
      log.push(`SAVED: ${savedPngPath}`)
      const base = path.basename(pngName, '.png')
      saved.push({ name: pngName, data, groupKey: base.replace(/_\d+$/, '') })
    }

    // 2. Group by base name and convert to .img
    const groups = new Map<string, { name: string; data: Buffer }[]>()
    for (const { name, data, groupKey } of saved) {
      const arr = groups.get(groupKey) ?? []
      arr.push({ name, data })
      groups.set(groupKey, arr)
    }

    for (const [groupBase, files] of groups) {
      files.sort((a, b) => a.name.localeCompare(b.name))
      const outPath = join(convertedDir, `${groupBase}.img`)
      const result = await callPngToImx(createZipBuffer(files))
      if (result.ok) {
        await writeFile(outPath, result.data)
        log.push(`OK: ${outPath}${files.length >= 2 ? ` (${files.length} frames)` : ''}`)
      } else {
        log.push(`FAIL: ${outPath} — ${result.error}`)
        failed.push(groupBase)
      }
    }
    return { log, failed, outputDir: convertedDir }
  }
)

// ── App lifecycle ─────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
