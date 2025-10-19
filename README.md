# Proposition Visualizer

A desktop application for visualizing proposition embeddings, built with Electron, React, TypeScript, and Tailwind CSS.

## Features

- Interactive embedding visualization with PCA-based dimensionality reduction
- Python backend integration for advanced embedding computations
- Cross-platform desktop application (macOS, Windows, Linux)
- Modern UI with dark theme and monospace aesthetic
- Real-time proposition management and exploration

## Project Structure

```
.
├── electron/           # Electron main and preload scripts
│   ├── main.ts        # Main process (IPC handlers, window management)
│   └── preload.ts     # Preload script (exposes APIs to renderer)
├── src/               # React application source
│   ├── services/      # API services for Python backend
│   ├── types/         # TypeScript type definitions
│   ├── App.tsx        # Root React component
│   ├── main.tsx       # React entry point
│   ├── visualizer.tsx # Main visualization component
│   └── index.css      # Global styles with Tailwind
├── public/            # Static assets
├── dist/              # Build output (renderer)
├── dist-electron/     # Build output (main process)
└── release/           # Packaged application builds

```

## Prerequisites

- Node.js 18+ 
- npm or yarn
- Python 3.8+ (for backend service)

## Setup

1. Install dependencies:
```bash
npm install
```

2. Copy environment configuration:
```bash
cp .env.example .env
```

3. Update `.env` with your Python backend URL (default: `http://localhost:5000`)

## Development

Run the application in development mode:

```bash
npm run electron:dev
```

This will:
- Start the Vite dev server on port 5173
- Launch Electron with hot-reload enabled
- Open DevTools automatically

## Building

Build the application for production:

```bash
npm run electron:build
```

This will:
- Compile TypeScript
- Bundle the React application with Vite
- Build the Electron main process
- Package the application for your platform (output in `release/`)

## Python Backend

The application expects a Python backend running on the configured URL. The backend should expose these endpoints:

### POST /embeddings
Compute embeddings for propositions.

**Request:**
```json
{
  "propositions": [
    {
      "id": 1,
      "proposition": "...",
      "evidence": "...",
      "confidence": 10,
      "relevance": 9,
      "uuid": "...",
      "active": 1
    }
  ]
}
```

**Response:**
```json
{
  "embeddings": [[...], [...]],
  "coordinates": [{"x": 0.5, "y": 0.3}, ...]
}
```

### POST /query
Generic query endpoint for custom backend operations.

**Request:**
```json
{
  "endpoint": "/custom-endpoint",
  "data": { ... }
}
```

## Scripts

- `npm run dev` - Start Vite dev server only
- `npm run build` - Build renderer process only
- `npm run electron:dev` - Run full application in development
- `npm run electron:build` - Build production application
- `npm run preview` - Preview production build

## Architecture

### Renderer Process (React)
- React 18 with TypeScript
- Tailwind CSS for styling
- Canvas-based visualization
- IPC communication via `window.electronAPI`

### Main Process (Electron)
- Window management
- IPC handlers for Python backend communication
- Axios for HTTP requests
- Environment-based configuration

### Security
- Context isolation enabled
- Node integration disabled in renderer
- Preload script with contextBridge for safe API exposure

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PYTHON_BACKEND_URL` | URL of Python backend service | `http://localhost:5000` |

## License

MIT
