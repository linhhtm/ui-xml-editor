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
cd gameres_mobile/ui-xml-editor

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

1. **Open a file** — Click the **Open** button in the toolbar and select an XML file from the `conf/…/ui/` folder (e.g. `conf/chs/ui/1280_720/somepanel.xml`).
2. **Set resource base path** — The path field in the toolbar should point to the root of the `gameres_mobile` folder so images load correctly (default: `C:\Linh\TDK\gameres_mobile`).
3. **Edit** — Drag nodes on the canvas, resize with handles, or edit properties in the right panel.
4. **Save** — `Ctrl+S` or the **Save** / **Save As** buttons. The file is written back in the same XML format.

### Keyboard shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `Ctrl+S` | Save |
| `Ctrl+Wheel` | Zoom in / out |

---

## Project structure

```
ui-xml-editor/
├── electron/
│   ├── main.ts          # Electron main process (file I/O, native dialogs)
│   └── preload.ts       # Context bridge (exposes electronAPI to renderer)
├── src/
│   ├── components/
│   │   ├── Canvas.tsx         # Visual canvas with drag, resize, zoom
│   │   ├── NodeTree.tsx       # Left-side node tree panel
│   │   ├── PropertiesPanel.tsx# Right-side property editor
│   │   └── Toolbar.tsx        # Top toolbar
│   ├── lib/
│   │   ├── coordinator.ts     # Coordinate helpers (child → screen space)
│   │   ├── imgLoader.ts       # Image loading & cache
│   │   └── xmlParser.ts       # XML ↔ UiNode serialization
│   ├── types/
│   │   └── UiNode.ts          # Core data types
│   ├── App.tsx
│   └── main.tsx
├── index.html
├── package.json
└── vite.config.ts
```
