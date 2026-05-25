interface ToolbarProps {
  filePath: string | null
  resolution: { w: number; h: number } | null
  zoom: number
  gridSize: number
  canUndo: boolean
  canRedo: boolean
  tool: 'move' | 'select'
  saveSuccess?: boolean
  mirrorSaveSuccess?: boolean
  hasSelectedNode: boolean
  onOpen: () => void
  onOpenUiFolder: () => void
  onPickFaceMain: () => void
  onPickFace: () => void
  onRefresh: () => void
  onSave: () => void
  onSaveAs: () => void
  onSaveMirror: () => void
  onUndo: () => void
  onRedo: () => void
  onZoomChange: (z: number) => void
  onGridChange: (g: number) => void
  onToolChange: (t: 'move' | 'select') => void
  onOpenConverter: () => void
}

const ZOOM_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3]
const GRID_OPTIONS = [1, 2, 4, 8, 16]

export default function Toolbar({
  filePath, resolution, zoom, gridSize,
  canUndo, canRedo, tool, saveSuccess, mirrorSaveSuccess, hasSelectedNode,
  onOpen, onOpenUiFolder, onPickFaceMain, onPickFace,
  onRefresh, onSave, onSaveAs, onSaveMirror, onUndo, onRedo,
  onZoomChange, onGridChange, onToolChange, onOpenConverter,
}: ToolbarProps) {


  return (
    <div className="toolbar">
      <button className="primary" onClick={onOpen} title="Ctrl+O">📂 Open</button>
      <button onClick={onOpenUiFolder} title="Open XML from conf/chs/ui">📁 UI Folder</button>
      <button onClick={onRefresh} disabled={!filePath} title="Reload file from disk">🔄 Refresh</button>
      <button onClick={onSave} disabled={!filePath} title="Ctrl+S">{saveSuccess ? '✅' : '💾'} Save</button>
      <button onClick={onSaveAs} disabled={!filePath} title="Ctrl+Shift+S">💾 Save As…</button>
      <button onClick={onSaveMirror} disabled={!filePath} title="Save to same path inside TDKm_dev">{mirrorSaveSuccess ? '✅' : '📋'} Save to Dev</button>
      <div className="toolbar-sep" />
      <button onClick={onUndo} disabled={!canUndo} title="Ctrl+Z">↩ Undo</button>
      <button onClick={onRedo} disabled={!canRedo} title="Ctrl+Y">↪ Redo</button>
      <div className="toolbar-sep" />
      <button
        className={tool === 'move' ? 'active' : ''}
        onClick={() => onToolChange('move')}
        title="Move/resize (M)">
        ✥ Move
      </button>
      <button
        className={tool === 'select' ? 'active' : ''}
        onClick={() => onToolChange('select')}
        title="Marquee select (S)">
        ⬜ Select
      </button>
      <div className="toolbar-sep" />
      <button onClick={onOpenConverter} title="Image Converter">🖼 Convert</button>
      <button onClick={onPickFaceMain} disabled={!hasSelectedNode} title="Pick image from face/main for selected node">🖼 face/main</button>
      <button onClick={onPickFace} disabled={!hasSelectedNode} title="Pick image from face for selected node">🖼 face</button>
      <div className="toolbar-sep" />
      <select
        value={zoom}
        onChange={(e) => onZoomChange(parseFloat(e.target.value))}
        style={{ width: 72 }}
      >
        {ZOOM_OPTIONS.map((z) => (
          <option key={z} value={z}>{Math.round(z * 100)}%</option>
        ))}
      </select>

      <span style={{ fontSize: 11, color: 'var(--text2)' }}>Grid:</span>
      <select
        value={gridSize}
        onChange={(e) => onGridChange(parseInt(e.target.value, 10))}
        style={{ width: 56 }}
      >
        {GRID_OPTIONS.map((g) => (
          <option key={g} value={g}>{g}px</option>
        ))}
      </select>

      <div className="toolbar-sep" />

      <div className="toolbar-info">
        {resolution ? (
          <span>
            {resolution.w} × {resolution.h}
            {filePath ? ` — ${filePath}` : ''}
          </span>
        ) : (
          <span>No file open</span>
        )}
      </div>
    </div>
  )
}
