interface ToolbarProps {
  filePath: string | null
  resolution: { w: number; h: number } | null
  zoom: number
  gridSize: number
  canUndo: boolean
  canRedo: boolean
  resourceBasePath: string
  tool: 'move' | 'select'
  saveSuccess?: boolean
  onOpen: () => void
  onSave: () => void
  onSaveAs: () => void
  onUndo: () => void
  onRedo: () => void
  onZoomChange: (z: number) => void
  onGridChange: (g: number) => void
  onBasePathChange: (p: string) => void
  onToolChange: (t: 'move' | 'select') => void
}

const ZOOM_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3]
const GRID_OPTIONS = [1, 2, 4, 8, 16]

export default function Toolbar({
  filePath, resolution, zoom, gridSize,
  canUndo, canRedo, resourceBasePath, tool, saveSuccess,
  onOpen, onSave, onSaveAs, onUndo, onRedo,
  onZoomChange, onGridChange, onBasePathChange, onToolChange,
}: ToolbarProps) {
  const fileName = filePath ? filePath.split(/[/\\]/).pop() : null

  return (
    <div className="toolbar">
      <button className="primary" onClick={onOpen} title="Ctrl+O">📂 Open</button>
      <button onClick={onSave} disabled={!filePath} title="Ctrl+S">{saveSuccess ? '✅' : '💾'} Save</button>
      <button onClick={onSaveAs} disabled={!filePath} title="Ctrl+Shift+S">💾 Save As…</button>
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

      <span style={{ fontSize: 11, color: 'var(--text2)' }}>Zoom:</span>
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
      <div className="toolbar-basepath">
        <span>Base:</span>
        <input
          type="text"
          value={resourceBasePath}
          onChange={(e) => onBasePathChange(e.target.value)}
          title="Game resource root folder"
        />
      </div>

      <div className="toolbar-info">
        {resolution ? (
          <span>
            {resolution.w} × {resolution.h}
            {fileName ? ` — ${fileName}` : ''}
          </span>
        ) : (
          <span>No file open</span>
        )}
      </div>
    </div>
  )
}
