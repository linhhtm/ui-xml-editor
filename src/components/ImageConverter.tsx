import { useState, useRef, useEffect } from 'react'
import { resizePngFit } from '../lib/imageResize'

type TabId = 'png-to-img' | 'img-to-png' | 'img-resize-img' | 'png-resize-img'

interface FileItem { path: string; name: string }

interface Props {
  readonly open: boolean
  readonly onClose: () => void
}

// ── Sub-components (outside to prevent remount on every render) ───────────────

function logLineColor(line: string) {
  if (line.startsWith('OK:') || line.startsWith('SAVED:')) return 'var(--success)'
  if (line.startsWith('FAIL:')) return 'var(--danger)'
  if (line.startsWith('SKIP:') || line.startsWith('WARN:')) return 'var(--warn)'
  return 'var(--text2)'
}

interface FileListProps { readonly files: FileItem[]; readonly onClear: () => void; readonly onRemove: (path: string) => void }
function FileList({ files, onClear, onRemove }: FileListProps) {
  if (files.length === 0) {
    return <div style={{ color: 'var(--text2)', fontSize: 11, padding: '4px 0' }}>No files selected.</div>
  }
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
      <div style={{
        flex: 1, background: 'var(--bg0)', border: '1px solid var(--border)', borderRadius: 4,
        padding: '4px 8px', fontSize: 11, color: 'var(--text2)', maxHeight: 96, overflowY: 'auto',
      }}>
        {files.map((f) => (
          <div key={f.path} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.path}</span>
            <button
              onClick={() => onRemove(f.path)}
              title="Remove"
              style={{ flexShrink: 0, padding: '0 4px', lineHeight: '16px', fontSize: 10, cursor: 'pointer' }}
            >✕</button>
          </div>
        ))}
      </div>
      <button onClick={onClear} title="Clear all" style={{ padding: '4px 8px', flexShrink: 0 }}>✕ All</button>
    </div>
  )
}

interface LogAreaProps { readonly lines: string[]; readonly logRef: React.RefObject<HTMLDivElement | null> }
function LogArea({ lines, logRef }: LogAreaProps) {
  return (
    <div ref={logRef} style={{
      flex: 1, overflowY: 'auto', background: 'var(--bg0)',
      border: '1px solid var(--border)', borderRadius: 4,
      padding: '6px 8px', fontFamily: 'var(--mono)', fontSize: 11,
      lineHeight: 1.65, minHeight: 100, maxHeight: 240,
    }}>
      {lines.length === 0
        ? <span style={{ color: 'var(--text2)' }}>No output yet.</span>
        : lines.map((l, i) => <div key={`${l}-${i}`} style={{ color: logLineColor(l) }}>{l}</div>)
      }
    </div>
  )
}

interface ResizeDimsProps {
  readonly w: string; readonly h: string
  readonly setW: (v: string) => void; readonly setH: (v: string) => void
}
function ResizeDims({ w, h, setW, setH }: ResizeDimsProps) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 11, color: 'var(--text2)' }}>Size:</span>
      <input type="number" min={1} value={w} onChange={(e) => setW(e.target.value)} style={{ width: 60 }} placeholder="W" />
      <span style={{ color: 'var(--text2)' }}>×</span>
      <input type="number" min={1} value={h} onChange={(e) => setH(e.target.value)} style={{ width: 60 }} placeholder="H" />
      <button onClick={() => { setW('44'); setH('44') }}>44×44</button>
      <button onClick={() => { setW('57'); setH('57') }}>57×57</button>
    </div>
  )
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'png-to-img',     label: 'PNG → IMG' },
  { id: 'img-to-png',     label: 'IMG → PNG' },
  { id: 'img-resize-img', label: 'IMG → resize → IMG' },
  { id: 'png-resize-img', label: 'PNG → resize → IMG' },
]

export default function ImageConverter({ open, onClose }: Props) {
  const [tab, setTab] = useState<TabId>('png-to-img')

  const [files1, setFiles1] = useState<FileItem[]>([])
  const [files2, setFiles2] = useState<FileItem[]>([])
  const [files3, setFiles3] = useState<FileItem[]>([])
  const [files4, setFiles4] = useState<FileItem[]>([])

  const [log1, setLog1] = useState<string[]>([])
  const [log2, setLog2] = useState<string[]>([])
  const [log3, setLog3] = useState<string[]>([])
  const [log4, setLog4] = useState<string[]>([])

  const [busy1, setBusy1] = useState(false)
  const [busy2, setBusy2] = useState(false)
  const [busy3, setBusy3] = useState(false)
  const [busy4, setBusy4] = useState(false)

  const [outputDir1, setOutputDir1] = useState<string | null>(null)
  const [outputDir2, setOutputDir2] = useState<string | null>(null)
  const [outputDir3, setOutputDir3] = useState<string | null>(null)
  const [outputDir4, setOutputDir4] = useState<string | null>(null)

  const [w3, setW3] = useState('44')
  const [h3, setH3] = useState('44')
  const [w4, setW4] = useState('44')
  const [h4, setH4] = useState('44')

  const logRef1 = useRef<HTMLDivElement>(null)
  const logRef2 = useRef<HTMLDivElement>(null)
  const logRef3 = useRef<HTMLDivElement>(null)
  const logRef4 = useRef<HTMLDivElement>(null)

  useEffect(() => { logRef1.current?.scrollTo(0, logRef1.current.scrollHeight) }, [log1])
  useEffect(() => { logRef2.current?.scrollTo(0, logRef2.current.scrollHeight) }, [log2])
  useEffect(() => { logRef3.current?.scrollTo(0, logRef3.current.scrollHeight) }, [log3])
  useEffect(() => { logRef4.current?.scrollTo(0, logRef4.current.scrollHeight) }, [log4])

  if (!open) return null

  // ── File picking ─────────────────────────────────────────────────────────
  async function pickFiles(filter: 'png' | 'img', setter: (f: FileItem[]) => void) {
    const picked = await window.electronAPI.converterPickFiles(filter)
    if (picked.length > 0) setter(picked)
  }

  // ── Tab 1: PNG → IMG ─────────────────────────────────────────────────────
  async function convert1() {
    if (!files1.length || busy1) return
    setBusy1(true)
    setLog1(['Converting…'])
    setOutputDir1(null)
    try {
      const result = await window.electronAPI.converterPngToImgBatch(files1.map((f) => f.path))
      setLog1(result.log.length ? result.log : ['No files processed.'])
      if (result.log.some((l) => l.startsWith('OK:'))) setOutputDir1(result.outputDir)
    } catch (e) {
      setLog1([`Error: ${(e as Error).message}`])
    }
    setBusy1(false)
  }

  // ── Tab 2: IMG → PNG ─────────────────────────────────────────────────────
  async function convert2() {
    if (!files2.length || busy2) return
    setBusy2(true)
    setLog2(['Converting…'])
    setOutputDir2(null)
    try {
      const result = await window.electronAPI.converterImgToPngBatch(files2.map((f) => f.path))
      setLog2(result.log.length ? result.log : ['No files processed.'])
      if (result.log.some((l) => l.startsWith('OK:'))) setOutputDir2(result.outputDir)
    } catch (e) {
      setLog2([`Error: ${(e as Error).message}`])
    }
    setBusy2(false)
  }

  // ── Tab 3: IMG → resize → IMG ────────────────────────────────────────────
  async function convert3() {
    const tw = parseInt(w3, 10)
    const th = parseInt(h3, 10)
    if (!files3.length || busy3 || !tw || !th) return
    setBusy3(true)
    setLog3(['Step 1/3: Converting IMG → PNG via API…'])
    setOutputDir3(null)
    try {
      const apiResult = await window.electronAPI.converterImgToPngBase64Batch(files3.map((f) => f.path))
      if (!apiResult.ok) {
        setLog3([`FAIL: ${apiResult.error}`])
        setBusy3(false)
        return
      }
      const { items: pngs } = apiResult
      if (!pngs.length) {
        setLog3(['FAIL: API returned a ZIP with no PNG files inside.'])
        setBusy3(false)
        return
      }
      setLog3((p) => [...p, `Step 2/3: Resizing ${pngs.length} PNG(s) to ${tw}×${th}…`])
      const items = await Promise.all(
        pngs.map(async ({ originalPath, pngName, base64 }) => {
          const resized = await resizePngFit(base64, tw, th)
          return { originalPath, pngName, pngBase64: resized }
        })
      )
      setLog3((p) => [...p, 'Step 3/3: Saving PNGs & converting to IMG…'])
      const result = await window.electronAPI.converterSaveResizedAndConvert(items)
      setLog3(result.log.length ? result.log : ['Done.'])
      if (result.log.some((l) => l.startsWith('OK:'))) setOutputDir3(result.outputDir)
    } catch (e) {
      setLog3([`Error: ${(e as Error).message}`])
    }
    setBusy3(false)
  }

  // ── Tab 4: PNG → resize → IMG ────────────────────────────────────────────
  async function convert4() {
    const tw = parseInt(w4, 10)
    const th = parseInt(h4, 10)
    if (!files4.length || busy4 || !tw || !th) return
    setBusy4(true)
    setLog4(['Step 1/3: Reading PNG files…'])
    setOutputDir4(null)
    try {
      const pngs = await window.electronAPI.converterReadFilesAsBase64(files4.map((f) => f.path))
      setLog4((p) => [...p, `Step 2/3: Resizing ${pngs.length} PNG(s) to ${tw}×${th}…`])
      const items = await Promise.all(
        pngs.map(async ({ path: originalPath, name: pngName, base64 }) => {
          const resized = await resizePngFit(base64, tw, th)
          return { originalPath, pngName, pngBase64: resized }
        })
      )
      setLog4((p) => [...p, 'Step 3/3: Saving PNGs & converting to IMG…'])
      const result = await window.electronAPI.converterSaveResizedAndConvert(items)
      setLog4(result.log.length ? result.log : ['Done.'])
      if (result.log.some((l) => l.startsWith('OK:'))) setOutputDir4(result.outputDir)
    } catch (e) {
      setLog4([`Error: ${(e as Error).message}`])
    }
    setBusy4(false)
  }

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div
      className="ic-overlay"
      role="presentation"
      onClick={onClose}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}
    >
      <div
        className="ic-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Image Converter"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >

        {/* Header */}
        <div className="ic-header">
          <span>🖼 Image Converter</span>
          <button className="ic-close" onClick={onClose}>✕</button>
        </div>

        {/* Tab bar */}
        <div className="ic-tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`ic-tab${tab === t.id ? ' active' : ''}`}
              onClick={() => setTab(t.id)}
            >{t.label}</button>
          ))}
        </div>

        {/* Tab bodies */}
        <div className="ic-body">

          {/* ── Tab 1: PNG → IMG ── */}
          {tab === 'png-to-img' && (
            <div className="ic-tab-body">
              <p className="ic-desc">
                Convert PNG files to IMG. Groups (<code>name_1.png</code>, <code>name_2.png</code>…) become one IMG.
                Outputs go to <code>_converted/</code> next to source files.
              </p>
              <div className="ic-row">
                <button onClick={() => pickFiles('png', setFiles1)} disabled={busy1}>
                  📂 Select PNGs
                </button>
                <span style={{ fontSize: 11, color: 'var(--text2)' }}>
                  {files1.length > 0 ? `${files1.length} file(s)` : ''}
                </span>
              </div>
              <FileList files={files1} onClear={() => { setFiles1([]); setLog1([]) }} onRemove={(p) => setFiles1((f) => f.filter((x) => x.path !== p))} />
              <div className="ic-row" style={{ marginTop: 8 }}>
                <button
                  className="primary"
                  onClick={convert1}
                  disabled={!files1.length || busy1}
                >
                  {busy1 ? '⏳ Converting…' : '▶ Convert'}
                </button>
                {outputDir1 && (
                  <button onClick={() => window.electronAPI.converterOpenFolder(outputDir1)} title={outputDir1}>
                    📁 Open _converted
                  </button>
                )}
              </div>
              <LogArea lines={log1} logRef={logRef1} />
            </div>
          )}

          {/* ── Tab 2: IMG → PNG ── */}
          {tab === 'img-to-png' && (
            <div className="ic-tab-body">
              <p className="ic-desc">
                Convert IMG files to PNG. Multi-frame IMGs produce multiple PNGs.
                Outputs go to <code>_converted/</code> next to source files.
              </p>
              <div className="ic-row">
                <button onClick={() => pickFiles('img', setFiles2)} disabled={busy2}>
                  📂 Select IMGs
                </button>
                <span style={{ fontSize: 11, color: 'var(--text2)' }}>
                  {files2.length > 0 ? `${files2.length} file(s)` : ''}
                </span>
              </div>
              <FileList files={files2} onClear={() => { setFiles2([]); setLog2([]) }} onRemove={(p) => setFiles2((f) => f.filter((x) => x.path !== p))} />
              <div className="ic-row" style={{ marginTop: 8 }}>
                <button
                  className="primary"
                  onClick={convert2}
                  disabled={!files2.length || busy2}
                >
                  {busy2 ? '⏳ Converting…' : '▶ Convert'}
                </button>
                {outputDir2 && (
                  <button onClick={() => window.electronAPI.converterOpenFolder(outputDir2)} title={outputDir2}>
                    📁 Open _converted
                  </button>
                )}
              </div>
              <LogArea lines={log2} logRef={logRef2} />
            </div>
          )}

          {/* ── Tab 3: IMG → resize → IMG ── */}
          {tab === 'img-resize-img' && (
            <div className="ic-tab-body">
              <p className="ic-desc">
                Convert IMG → PNG, resize each PNG, then convert back to IMG.
                Outputs go to <code>_resized/</code>. Originals are untouched.
              </p>
              <div className="ic-row">
                <button onClick={() => pickFiles('img', setFiles3)} disabled={busy3}>
                  📂 Select IMGs
                </button>
                <span style={{ fontSize: 11, color: 'var(--text2)' }}>
                  {files3.length > 0 ? `${files3.length} file(s)` : ''}
                </span>
              </div>
              <FileList files={files3} onClear={() => { setFiles3([]); setLog3([]) }} onRemove={(p) => setFiles3((f) => f.filter((x) => x.path !== p))} />
              <ResizeDims w={w3} h={h3} setW={setW3} setH={setH3} />
              <div className="ic-row" style={{ marginTop: 8 }}>
                <button
                  className="primary"
                  onClick={convert3}
                  disabled={!files3.length || busy3 || !parseInt(w3) || !parseInt(h3)}
                >
                  {busy3 ? '⏳ Processing…' : '▶ Convert & Resize'}
                </button>
                {outputDir3 && (
                  <button onClick={() => window.electronAPI.converterOpenFolder(outputDir3)} title={outputDir3}>
                    📁 Open _resized
                  </button>
                )}
              </div>
              <LogArea lines={log3} logRef={logRef3} />
            </div>
          )}

          {/* ── Tab 4: PNG → resize → IMG ── */}
          {tab === 'png-resize-img' && (
            <div className="ic-tab-body">
              <p className="ic-desc">
                Resize PNG files to the target size, then convert to IMG.
                Outputs go to <code>_resized/</code>. Originals are untouched.
              </p>
              <div className="ic-row">
                <button onClick={() => pickFiles('png', setFiles4)} disabled={busy4}>
                  📂 Select PNGs
                </button>
                <span style={{ fontSize: 11, color: 'var(--text2)' }}>
                  {files4.length > 0 ? `${files4.length} file(s)` : ''}
                </span>
              </div>
              <FileList files={files4} onClear={() => { setFiles4([]); setLog4([]) }} onRemove={(p) => setFiles4((f) => f.filter((x) => x.path !== p))} />
              <ResizeDims w={w4} h={h4} setW={setW4} setH={setH4} />
              <div className="ic-row" style={{ marginTop: 8 }}>
                <button
                  className="primary"
                  onClick={convert4}
                  disabled={!files4.length || busy4 || !parseInt(w4) || !parseInt(h4)}
                >
                  {busy4 ? '⏳ Processing…' : '▶ Convert & Resize'}
                </button>
                {outputDir4 && (
                  <button onClick={() => window.electronAPI.converterOpenFolder(outputDir4)} title={outputDir4}>
                    📁 Open _resized
                  </button>
                )}
              </div>
              <LogArea lines={log4} logRef={logRef4} />
            </div>
          )}

        </div>
      </div>
    </div>
  )
}
