import { app, BrowserWindow, ipcMain, dialog, Menu } from 'electron'
import * as path from 'path'
import { join } from 'path'
import { readFile, writeFile } from 'fs/promises'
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

// ── IPC: open file ────────────────────────────────────────────────────────────
ipcMain.handle('dialog:openFile', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    filters: [{ name: 'XML Files', extensions: ['xml'] }],
    properties: ['openFile'],
  })
  if (canceled || filePaths.length === 0) return null
  const filePath = filePaths[0]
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

// ── IPC: pick .img file (for import dialog) ───────────────────────────────────
ipcMain.handle('dialog:pickImg', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    filters: [{ name: 'IMG Files', extensions: ['img'] }],
    properties: ['openFile'],
  })
  if (canceled || filePaths.length === 0) return null
  return filePaths[0]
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
