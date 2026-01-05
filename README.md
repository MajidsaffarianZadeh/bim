# BIM Viewer

A web-based BIM (Building Information Modeling) viewer built with React, Three.js, and IFC.js.

## Features

- ✅ Load and view IFC files
- ✅ Select elements and view properties
- ✅ Resizable split view layout
- ✅ Virtual tour synchronization (POC)
- ✅ Orbit controls (pan, zoom, rotate)

## Tech Stack

- **Vite** - Build tool
- **React 18** - UI framework
- **TypeScript** - Type safety
- **Three.js** - 3D rendering
- **web-ifc-three** - IFC file parsing
- **Zustand** - State management

## Project Structure

```
src/
├── app/          # Main app component
├── viewer/       # 3D viewer components
├── ui/           # UI components (panels, toolbar)
├── state/        # Zustand stores
├── tour/         # Virtual tour components
├── types/        # TypeScript types
└── utils/        # Utility functions
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm or pnpm

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### Build

```bash
npm run build
```

## Usage

1. **Open IFC File**: Click the "Open IFC" button in the toolbar to load an IFC model
2. **Navigate**: Use mouse to orbit, zoom, and pan around the model
3. **Select**: Click on elements to select and view their properties
4. **Tour Sync**: Click hotspots in the Tour panel to sync camera position

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `F` | Focus on model |
| `H` | Toggle properties panel |
| `Esc` | Clear selection |

## POC Success Criteria

- ✅ IFC file loads correctly
- ✅ Element selection and property display works
- ✅ Split view runs without lag
- ✅ Camera syncs with tour hotspots

## License

MIT
