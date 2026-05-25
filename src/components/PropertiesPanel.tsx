import { useState, useRef, useEffect } from 'react'
import { UiNode, nodeColor } from '../types/UiNode'
import { loadImg } from '../lib/imgLoader'
import { FontDefMap } from '../lib/fontLoader'

interface PropsPanelProps {
  node: UiNode | null
  resourceBasePath: string
  imageCache: Record<string, string>
  fontDefs: FontDefMap
  onUpdate: (id: string, updater: (n: UiNode) => UiNode) => void
  onCommit: () => void
  onImageLoaded: (key: string, dataUrl: string) => void
  onToggleComment: (id: string) => void
}

// ── Attribute categories ──────────────────────────────────────────────────────
const POS_SIZE = ['X', 'Y', 'W', 'H']
const RECT_POS = ['LEFT', 'TOP', 'RIGHT', 'BOTTOM']
const IMG_ATTRS = ['IMG']
const TEXT_ATTRS = ['TEXT', 'ALIGN', 'VALIGN', 'LINE_INTERVAL', 'TRANPARENT']
const INTERACTION_ATTRS = ['HINT', 'BEGIN', 'STOP']
const IDENTITY_ATTRS = ['Name']
const SKIP_ATTRS = new Set([...POS_SIZE, ...RECT_POS, ...IMG_ATTRS, ...TEXT_ATTRS, ...INTERACTION_ATTRS, ...IDENTITY_ATTRS])
// Elements that always show the Text section even when TEXT attr is absent
const TEXT_CAPABLE_TAGS = new Set(['KmUiLabel', 'KmUiButton', 'KmUiCheck', 'KmUiEdit', 'KmUiComboBox'])

export default function PropertiesPanel({
  node, resourceBasePath, imageCache, fontDefs, onUpdate, onCommit, onImageLoaded, onToggleComment,
}: PropsPanelProps) {
  if (!node) {
    return (
      <div className="props-panel">
        <div className="props-empty">Select a node to edit its properties</div>
      </div>
    )
  }

  const color = nodeColor(node.tagName)
  const imgKey = node.attrs.IMG ? `${resourceBasePath}|${node.attrs.IMG}` : null
  const imgSrc = imgKey ? imageCache[imgKey] : null

  function setAttr(key: string, val: string) {
    onUpdate(node!.id, (n) => ({ ...n, attrs: { ...n.attrs, [key]: val } }))
  }

  function handleImport() {
    window.electronAPI.pickImg().then((absPath) => {
      if (!absPath) return
      // Convert absolute path to relative path from resourceBasePath
      const base = resourceBasePath.replace(/\\/g, '/')
      const abs = absPath.replace(/\\/g, '/')
      let rel = abs.startsWith(base) ? abs.slice(base.length) : abs
      if (!rel.startsWith('\\') && !rel.startsWith('/')) rel = '\\' + rel
      rel = rel.replace(/\//g, '\\')
      setAttr('IMG', rel)
      onCommit()
      // Load the image immediately
      const key = `${resourceBasePath}|${rel}`
      const isPng = absPath.toLowerCase().endsWith('.png')
      if (isPng) {
        // For PNG files picked directly, read as data URL without going through img:load
        window.electronAPI.readFileAsDataUrl(absPath).then((dataUrl) => {
          if (dataUrl) onImageLoaded(key, dataUrl)
        })
      } else {
        loadImg(rel, resourceBasePath).then((dataUrl) => {
          if (dataUrl) onImageLoaded(key, dataUrl)
        })
      }
    })
  }

  // Remaining attrs (not in any known category)
  const knownAttrs = new Set(SKIP_ATTRS)
  const otherEntries = Object.entries(node.attrs).filter(([k]) => !knownAttrs.has(k))

  // Font children
  const fontChildren = node.children.filter((c) => c.tagName === 'Font')

  return (
    <div className="props-panel">
      {/* Header */}
      <div className="props-header">
        <span className="props-tag-badge" style={{ background: color, color: '#000' }}>
          {node.tagName.replace('KmUi', '')}
        </span>
        <span>{node.attrs.Name ?? '(unnamed)'}</span>
        {node.commented && (
          <span className="commented-badge">{'<!-- -->'}</span>
        )}
        <button
          style={{
            marginLeft: 'auto',
            fontSize: 11,
            padding: '2px 8px',
            background: node.commented ? 'var(--success)' : 'var(--bg4)',
            borderColor: node.commented ? 'var(--success)' : 'var(--border)',
            color: node.commented ? '#000' : 'var(--text)',
          }}
          onClick={() => { onToggleComment(node.id); onCommit() }}
          title={node.commented ? 'Remove comment wrapping' : 'Wrap node in <!-- -->'}
        >
          {node.commented ? 'Uncomment' : 'Comment'}
        </button>
      </div>

      {/* Identity */}
      <div className="props-section">
        <div className="props-section-title">Identity</div>
        <NumRow label="Name" wide>
          <input
            className="prop-input"
            type="text"
            value={node.attrs.Name ?? ''}
            onChange={(e) => setAttr('Name', e.target.value)}
            onBlur={onCommit}
          />
        </NumRow>
      </div>

      {/* Position & Size — standard X/Y/W/H */}
      {(node.attrs.X !== undefined || node.attrs.W !== undefined) && (
        <div className="props-section">
          <div className="props-section-title">Position &amp; Size</div>
          <div className="prop-xywh">
            {['X', 'Y', 'W', 'H'].map((k) =>
              node.attrs[k] !== undefined ? (
                <div key={k} className="prop-xywh-item">
                  <label>{k}</label>
                  <input
                    className="prop-input prop-input-num"
                    type="number"
                    value={node.attrs[k] ?? '0'}
                    onChange={(e) => setAttr(k, e.target.value)}
                    onBlur={onCommit}
                  />
                </div>
              ) : null
            )}
          </div>
        </div>
      )}

      {/* Position & Size — RECT LEFT/TOP/RIGHT/BOTTOM */}
      {(node.attrs.LEFT !== undefined || node.attrs.RIGHT !== undefined) && (
        <div className="props-section">
          <div className="props-section-title">Position &amp; Size</div>
          <div className="prop-xywh">
            {['LEFT', 'TOP', 'RIGHT', 'BOTTOM'].map((k) =>
              node.attrs[k] !== undefined ? (
                <div key={k} className="prop-xywh-item">
                  <label>{k[0]}</label>
                  <input
                    className="prop-input prop-input-num"
                    type="number"
                    title={k}
                    value={node.attrs[k] ?? '0'}
                    onChange={(e) => setAttr(k, e.target.value)}
                    onBlur={onCommit}
                  />
                </div>
              ) : null
            )}
          </div>
        </div>
      )}

      {/* Image */}
      <div className="props-section">
        <div className="props-section-title">Image</div>
        <input
          className="prop-input"
          type="text"
          style={{ width: '100%' }}
          value={node.attrs.IMG ?? ''}
          placeholder="\path\to\file.img"
          onChange={(e) => setAttr('IMG', e.target.value)}
          onBlur={onCommit}
        />
        <div className="prop-img-row">
          <button onClick={handleImport}>Import .img…</button>
          {imgSrc && (
            <span style={{ fontSize: 11, color: 'var(--success)' }}>✓ loaded</span>
          )}
          {!imgSrc && node.attrs.IMG && (
            <span style={{ fontSize: 11, color: 'var(--warn)' }}>not loaded</span>
          )}
        </div>
        {imgSrc && (
          <img className="prop-img-preview" src={imgSrc} alt="preview" />
        )}
      </div>

      {/* Text */}
      {(TEXT_CAPABLE_TAGS.has(node.tagName) || TEXT_ATTRS.some((k) => node.attrs[k] !== undefined)) && (
        <div className="props-section">
          <div className="props-section-title">Text</div>
          {TEXT_ATTRS.filter((k) => k in node.attrs || k === 'TEXT' || k === 'ALIGN').map((k) => (
            <div key={k} className="prop-row">
              <span className="prop-label">{k}</span>
              <input
                className="prop-input"
                type="text"
                value={node.attrs[k] ?? ''}
                onChange={(e) => setAttr(k, e.target.value)}
                onBlur={onCommit}
              />
            </div>
          ))}
        </div>
      )}

      {/* Interaction */}
      {INTERACTION_ATTRS.some((k) => node.attrs[k] !== undefined) && (
        <div className="props-section">
          <div className="props-section-title">Interaction</div>
          {INTERACTION_ATTRS.filter((k) => k in node.attrs).map((k) => (
            <div key={k} className="prop-row">
              <span className="prop-label">{k}</span>
              <input
                className="prop-input"
                type="text"
                value={node.attrs[k] ?? ''}
                onChange={(e) => setAttr(k, e.target.value)}
                onBlur={onCommit}
              />
            </div>
          ))}
        </div>
      )}

      {/* Other attributes */}
      {otherEntries.length > 0 && (
        <div className="props-section">
          <div className="props-section-title">Other Attrs</div>
          {otherEntries.map(([k, v]) => (
            <div key={k} className="prop-row">
              <span className="prop-label" title={k}>{k}</span>
              <input
                className="prop-input"
                type="text"
                value={v}
                onChange={(e) => setAttr(k, e.target.value)}
                onBlur={onCommit}
              />
            </div>
          ))}
        </div>
      )}

      {/* Font children */}
      {fontChildren.map((font) => (
        <div key={font.id} className="props-section">
          <div className="props-section-title">
            Font — {font.attrs.Name ?? ''}
          </div>

          {/* FONT preset dropdown */}
          <div className="prop-row">
            <span className="prop-label">FONT</span>
            <FontSelect
              value={font.attrs.FONT ?? ''}
              options={Object.keys(fontDefs)}
              onChange={(v) =>
                onUpdate(font.id, (n) => ({ ...n, attrs: { ...n.attrs, FONT: v } }))
              }
              onBlur={onCommit}
            />
          </div>

          {/* COLOR picker + hex */}
          <div className="prop-row">
            <span className="prop-label">COLOR</span>
            <div style={{ display: 'flex', gap: 4, flex: 1 }}>
              <input
                type="color"
                style={{ width: 32, height: 24, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
                value={hexToPickerValue(font.attrs.COLOR ?? '#ffffff')}
                onChange={(e) =>
                  onUpdate(font.id, (n) => ({ ...n, attrs: { ...n.attrs, COLOR: e.target.value } }))
                }
                onBlur={onCommit}
              />
              <input
                className="prop-input"
                type="text"
                value={font.attrs.COLOR ?? ''}
                placeholder="#rrggbb"
                onChange={(e) =>
                  onUpdate(font.id, (n) => ({ ...n, attrs: { ...n.attrs, COLOR: e.target.value } }))
                }
                onBlur={onCommit}
              />
            </div>
          </div>

          {/* Remaining attrs */}
          {Object.entries(font.attrs)
            .filter(([k]) => k !== 'Name' && k !== 'FONT' && k !== 'COLOR')
            .map(([k, v]) => (
              <div key={k} className="prop-row">
                <span className="prop-label">{k}</span>
                <input
                  className="prop-input"
                  type="text"
                  value={v}
                  onChange={(e) =>
                    onUpdate(font.id, (n) => ({
                      ...n,
                      attrs: { ...n.attrs, [k]: e.target.value },
                    }))
                  }
                  onBlur={onCommit}
                />
              </div>
            ))}
        </div>
      ))}
    </div>
  )
}

// ── Small helpers ─────────────────────────────────────────────────────────────
function NumRow({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className="prop-row">
      <span className="prop-label">{label}</span>
      {children}
    </div>
  )
}

// ── Custom font selector (live preview on hover + arrow keys) ──────────────────
function FontSelect({
  value,
  options,
  onChange,
  onBlur,
}: {
  value: string
  options: string[]
  onChange: (v: string) => void
  onBlur: () => void
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const allOptions = ['', ...options]

  function scrollToIndex(idx: number) {
    const li = listRef.current?.children[idx] as HTMLElement | undefined
    li?.scrollIntoView({ block: 'nearest' })
  }

  function navigate(delta: number) {
    const base = allOptions.indexOf(value)
    const next = Math.max(0, Math.min(allOptions.length - 1, (base === -1 ? 0 : base) + delta))
    onChange(allOptions[next])
    scrollToIndex(next)
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        setOpen(true)
        e.preventDefault()
      }
      return
    }
    if (e.key === 'ArrowDown') { navigate(1); e.preventDefault(); e.stopPropagation() }
    else if (e.key === 'ArrowUp') { navigate(-1); e.preventDefault(); e.stopPropagation() }
    else if (e.key === 'Enter' || e.key === ' ') { setOpen(false); onBlur(); e.preventDefault(); e.stopPropagation() }
    else if (e.key === 'Escape') { setOpen(false); e.preventDefault(); e.stopPropagation() }
  }

  // Close on outside click
  useEffect(() => {
    if (!open) return
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
        onBlur()
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [open, onBlur])

  return (
    <div
      ref={containerRef}
      style={{ position: 'relative', flex: 1 }}
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      <div
        className="prop-input font-select-trigger"
        onClick={() => setOpen((o) => !o)}
      >
        <span>{value || '(none)'}</span>
        <span className="font-select-arrow">{open ? '▲' : '▼'}</span>
      </div>
      {open && (
        <ul ref={listRef} className="font-select-list">
          {allOptions.map((opt) => (
            <li
              key={opt === '' ? '__none__' : opt}
              className={'font-select-item' + (value === opt ? ' active' : '')}
              onMouseEnter={() => onChange(opt)}
              onMouseDown={(e) => { e.preventDefault(); onChange(opt); setOpen(false); onBlur() }}
            >
              {opt || '(none)'}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Ensure color value is a valid 6-digit hex for <input type="color">.
 *  The game uses 8-char ARGB (#aarrggbb) — strip the alpha if present. */
function hexToPickerValue(color: string): string {
  if (!color.startsWith('#')) return '#ffffff'
  const hex = color.slice(1)
  if (hex.length === 8) return '#' + hex.slice(2)   // ARGB → RGB
  if (hex.length === 6) return color
  return '#ffffff'
}
