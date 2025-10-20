# Setup Guide

## Prerequisites

1. **Node.js** - Install from [nodejs.org](https://nodejs.org)
2. **LM Studio** - Download from [lmstudio.ai](https://lmstudio.ai)
3. **Python 3.8+** - Required for GUM observer (optional)

## Installation

```bash
# Install dependencies
npm install

# Install GUM CLI (optional - for automatic proposition generation)
cd gum
pip install -e .
cd ..
```

## Permissions Setup (macOS)

The app requires screen recording permissions to capture screenshots for the chat window.

### Grant Screen Recording Permission:

1. Open **System Settings** → **Privacy & Security** → **Screen Recording**
2. Enable permission for:
   - **Electron** (when running in dev mode)
   - **Proposition Visualizer** (when running the built app)

### Grant Accessibility Permission (to use GUM):

1. Open **System Settings** → **Privacy & Security** → **Accessibility**
2. Enable permission for **Terminal** or your terminal app. If you run via a terminal within VSCode or Cursor, you may need to enable permission for the correspondign app too.
3. This allows GUM to observe system events.

## Running the App

### Basic Mode (Chat + Visualizer only)

```bash
npm run electron:dev
```

This starts:
- The proposition embedding visualizer
- A chat window with LM Studio integration
- No automatic observation (you manually interact with the chat)

### With GUM Observer (Automatic Propositions)

```bash
npm run electron:dev -- --gum
```

This starts everything above PLUS:
- Automatic screen observation
- Background proposition generation
- Real-time updates to the visualizer

## LM Studio Setup

1. **Download and install** [LM Studio](https://lmstudio.ai)
2. **Load a model** - Recommended: `qwen3-vl-8b` or similar
3. **Go to Developer**:
   - Click the "Local Server" tab (command line icon on the left)
   - Click "Select a Model to Load", select your model
   - Ensure that Server Status is toggled to "Running"
   - Verify it's running on `http://localhost:1234`
4. **Keep LM Studio running** while using the app

## Configuration (Optional)

Create a `.env` file in the project root:

```env
# User info
USER_NAME="Your Name"

# LM Studio settings
MODEL_NAME="qwen3-vl-8b"
LMSTUDIO_API_BASE="http://localhost:1234/v1"

# GUM provider (lmstudio or openai)
GUM_PROVIDER="lmstudio"
```

## Usage

### Chat Window
- Click the chat icon (💬) in the top-right to toggle the chat overlay
- Ask questions - the chat has access to your propositions as context
- Automatically captures screenshots to provide visual context

### Proposition Visualizer
- View all propositions in an embedding space
- Click points to see details
- Green pulsing points = new propositions
- Hover to see previews

### Loading Custom Database
- Click **LOAD DB** to select a GUM database file
- Default location: `~/.cache/gum/gum.db`

## Troubleshooting

**Chat shows connection errors:**
- Verify LM Studio server is running (`http://localhost:1234`)
- Check the Local Server tab in LM Studio shows "Server running"
- Ensure a model is loaded

**No propositions appear:**
- Check that database exists at `~/.cache/gum/gum.db`
- Or load a database manually via **LOAD DB** button
- If using `--gum` flag, check terminal for GUM observer logs

**Screen recording doesn't work:**
- Grant Screen Recording permission (see Permissions Setup above)
- Restart the app after granting permissions

**GUM observer not starting:**
- Ensure Python and GUM CLI are installed (`pip install -e ./gum`)
- Check that accessibility permissions are granted
- Run with `--gum` flag: `npm run electron:dev -- --gum`

## Development

```bash
# Run in development mode
npm run electron:dev

# Build for production
npm run electron:build

# Run tests (if available)
npm test
```

## Architecture

- **Frontend**: React + TypeScript + Vite
- **Backend**: Electron
- **Embeddings**: TensorFlow.js Universal Sentence Encoder
- **Visualization**: UMAP dimensionality reduction
- **LLM**: LM Studio (local) or OpenAI API
- **Observer**: GUM CLI (Python-based screen observer)
