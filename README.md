# UI XML Editor

A visual drag-and-drop editor for game UI XML files, built with Electron + React + TypeScript.

---

## Prerequisites

| Tool | Version | Download |
|------|---------|----------|
| Node.js | 18 or newer | https://nodejs.org |
| Yarn | 1.x (Classic) | `npm install -g yarn` |

> **Windows only.** The app reads local game resource files and uses Electron's native file dialogs.

---

## Setup

```bash
# 1. Navigate to this folder
cd ui-xml-editor

# 2. Install dependencies
yarn install
```

---

## Start (development)

```bash
yarn dev
```

This launches Electron with Vite's dev server and hot-reload. The app window opens automatically.

---

## Build (production)

```bash
yarn build
```

Output goes to `dist-electron/`. Run the compiled Electron app with:

```bash
npx electron .
```

---

## Usage

### Opening a file

1. Click **Open** in the toolbar (or `Ctrl+O`) and select an XML file from the `conf/…/ui/` folder (e.g. `conf/chs/ui/1024_768/somepanel.xml`).
2. The **resource base path** is derived automatically from the file's location — it walks up the path to the folder containing `conf/`. Images, fonts, and lang strings all load relative to that folder.

---

## Tools reference

### Toolbar

| Control | Description |
|---------|-------------|
| **Open** (`Ctrl+O`) | Open an XML UI file |
| **Refresh** | Reload the current file from disk |
| **Save** (`Ctrl+S`) | Save back to the same file |
| **Save As** (`Ctrl+Shift+S`) | Save to a new file |
| **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y`) | Step through edit history |
| **M / S** tool buttons | Switch between **Move** tool (drag nodes) and **Select** tool (marquee multi-select) |
| **Zoom** | Adjust canvas zoom level |
| **Grid** | Snap-to-grid size in pixels |
| **IMG Converter** | Open the `.img` ↔ `.png` batch converter |

### Keyboard shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+O` | Open file |
| `Ctrl+S` | Save |
| `Ctrl+Shift+S` | Save As |
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `M` | Switch to Move tool |
| `S` | Switch to Select tool |
| `Arrow keys` | Nudge selected node 1 px |
| `Shift+Arrow` | Nudge selected node 10 px |
| `Ctrl+Wheel` | Zoom in / out toward cursor |

### Canvas

- **Click** a node to select it. Click the same spot again to cycle through overlapping nodes.
- **Drag** a selected node to move it. Drag a resize handle (corners/edges) to resize.
- **Select tool** — drag a marquee rectangle to multi-select nodes, then drag to move them together.
- Nodes wrapped in `<!-- -->` are rendered with a dashed border and are not interactive.
- The canvas auto-expands to show nodes that overflow the resolution boundary.

### Node Tree (left panel)

- Shows the full node hierarchy. Click any row to select that node on the canvas.
- Commented nodes are shown with a dimmed style.

### Properties Panel (right panel)

Each selected node exposes the following sections:

#### Identity
- **Name** — the node's `Name` attribute.
- **Comment / Uncomment** button — wraps or unwraps the node in `<!-- -->`.

#### Position & Size
- Numeric inputs for `X`, `Y`, `W`, `H`.

> **Coordinate system:** `DefaultProject` (the root node) `X` and `Y` are its **top-left** position in the game viewport. Children `X`, `Y` are relative to their parent's top-left.

#### Image
- **IMG path** — relative path to the `.img` asset (e.g. `\face\profile\bg.img`).
- **Import .img…** — opens a file picker and sets the path automatically.
- Preview thumbnail shown once the image is loaded.

#### Text
Shown for `KmUiLabel`, `KmUiButton`, `KmUiCheck`, `KmUiEdit`, and `KmUiComboBox` — even when no `TEXT` attribute exists yet.

- **TEXT** — the i18n key (starts with `#`, e.g. `#ui_3_MyPanel_Title`) or raw text.  
  Keys are resolved from `conf/lang/langui_vnm.xml`; if a key is not found, the bare key name is shown as a fallback.
- **ALIGN** — `Left` | `Center` | `Right`
- Other text attributes: `VALIGN`, `LINE_INTERVAL`, `TRANPARENT`

The resolved text is rendered live on the canvas element.

#### Font — `Font` / `HoverFont`
Shown for each `<Font>` child of the selected node.

- **FONT** — custom dropdown populated from `conf/vnm/font.xml`.  
  Hovering or navigating with arrow keys reflects the font change live on the canvas immediately.
- **COLOR** — color picker wheel + hex text input. Supports 6-digit `#rrggbb` and 8-digit ARGB `#aarrggbb` (the alpha is stripped for the color picker display).
- Other font attributes (e.g. `FONT_EFFECT`) remain as free-text inputs.

#### Interaction
Free-text inputs for `HINT`, `BEGIN`, `STOP` when present.

#### Other Attrs
Any remaining attributes not covered by the above sections.

---

### IMG Converter

A bulk `.img` ↔ `.png` converter with 4 independent flows. Open it with the **🖼 Convert** toolbar button.

All outputs are saved to a `_converted/` subfolder next to the source files. Existing files in `_converted/` are overwritten. Originals are never modified.

Conversion calls an internal HTTP API at `192.168.28.223:8001`.

---

#### Flow 1 — PNG → IMG (bulk)

Select any number of `.png` files. The converter auto-detects frame groups by filename suffix (`icon_0.png`, `icon_1.png`, … → `icon.img`) and packages standalone PNGs individually.

- Single PNG → single-frame `.img`
- Group (`name_0.png`, `name_1.png`, …) → multi-frame `.img`
- Saved to `_converted/<name>.img`

---

#### Flow 2 — IMG → PNG (bulk)

Select any number of `.img` files. Each is sent to the API which extracts all frames as PNGs.

- Single-frame `.img` → `<name>.png`
- Multi-frame `.img` → `<name>_0.png`, `<name>_1.png`, …
- Saved to `_converted/`

---

#### Flow 3 — IMG → Resize → IMG (bulk)

Select `.img` files and a target size (W × H). Each IMG is first decoded to PNG frames, each frame is resized to fit within W × H (aspect-ratio preserved, transparent padding added), then the resized frames are re-encoded to `.img`.

1. API decodes IMGs → PNG frames
2. Canvas resizes each frame (fit, centered, transparent background)
3. Resized PNGs saved to `_converted/`
4. Frames re-encoded to `_converted/<name>.img`

Use preset buttons **44×44** or **57×57** for common icon sizes.

---

#### Flow 4 — PNG → Resize → IMG (bulk)

Select `.png` files and a target size. Each PNG is resized then converted to `.img`. Useful for converting raw sprites into game-ready icon assets in one step.

1. PNGs read from disk
2. Canvas resizes each (same fit algorithm as Flow 3)
3. Resized PNGs saved to `_converted/`
4. Converted to `_converted/<name>.img`

---

#### File list controls

Each uploaded file shows its full path with an individual **✕** button to remove it. The **✕ All** button clears the entire list.

---

## Project structure

```
ui-xml-editor/
├── electron/
│   ├── main.ts          # Electron main process (file I/O, native dialogs, IPC handlers)
│   └── preload.ts       # Context bridge (exposes electronAPI to renderer)
├── src/
│   ├── components/
│   │   ├── Canvas.tsx          # Visual canvas — drag, resize, zoom, text/image rendering
│   │   ├── NodeTree.tsx        # Left-side node hierarchy panel
│   │   ├── PropertiesPanel.tsx # Right-side property editor (identity, pos, image, text, font, color)
│   │   ├── Toolbar.tsx         # Top toolbar
│   │   └── ImageConverter.tsx  # .img ↔ .png batch converter dialog
│   ├── lib/
│   │   ├── coordinator.ts      # Coordinate helpers (child → screen space)
│   │   ├── fontLoader.ts       # Parses conf/vnm/font.xml into a FontDefMap
│   │   ├── imgLoader.ts        # Image loading & in-memory cache
│   │   ├── imageResize.ts      # Client-side image resize utilities
│   │   ├── langLoader.ts       # Parses conf/lang/langui_vnm.xml, resolves #keys
│   │   └── xmlParser.ts        # XML ↔ UiNode serialization / deserialization
│   ├── types/
│   │   └── UiNode.ts           # Core UiNode type and tree helpers
│   ├── App.tsx                 # Root component — state, history, file I/O orchestration
│   └── main.tsx
├── index.html
├── package.json
└── vite.config.ts
```
