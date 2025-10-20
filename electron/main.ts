// Load environment variables from .env file
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const { initDatabase, closeDatabase, getPropositions, getPropositionById, getRecentPropositions, getCurrentDbPath } = require('./database');
const GUMManager = require('../gum/electron/gumManager');

process.env.APP_ROOT = path.join(__dirname, '..');

const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];
const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron');
const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist');

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST;

let win: any = null;
let chatWin: any = null;

interface TrackedRequest {
  id: string;
  type: 'chat' | 'gum';
  controller: AbortController;
  timestamp: number;
  retryData?: any;
}

const activeRequests = new Map<string, TrackedRequest>();
let requestIdCounter = 0;
const cancelledGUMRequests: any[] = [];

// Check if --gum flag is provided
const enableGUM = process.argv.includes('--gum');

// Only initialize GUM Manager if --gum flag is provided
let gumManager: any = null;

if (enableGUM) {
  console.log('[Main] GUM mode enabled');
  
  gumManager = new GUMManager({
    provider: process.env.GUM_PROVIDER || 'lmstudio',
    userName: process.env.USER_NAME || 'User',
    modelName: process.env.MODEL_NAME || 'llama-3.2-3b-instruct',
    verbose: true,
    inheritStdio: true
  });

  // Log GUM events
  gumManager.on('start', () => {
    console.log('[GUM Manager] Observer started');
  });

  gumManager.on('error', (error: any) => {
    console.error('[GUM Manager] Error:', error);
  });

  gumManager.on('exit', ({ code, signal }: any) => {
    console.log(`[GUM Manager] Process exited: code=${code}, signal=${signal}`);
  });
} else {
  console.log('[Main] GUM mode disabled (use --gum flag to enable)');
}

function createChatWindow() {
  if (chatWin && !chatWin.isDestroyed()) {
    chatWin.focus();
    return;
  }

  const { screen } = require('electron');
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;

  chatWin = new BrowserWindow({
    width: 400,
    height: 800,
    x: screenWidth - 420,
    y: 20,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    hasShadow: false,
    visibleOnAllWorkspaces: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  chatWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  chatWin.setIgnoreMouseEvents(true, { forward: true });

  if (VITE_DEV_SERVER_URL) {
    chatWin.loadURL(`${VITE_DEV_SERVER_URL}#/chat`);
  } else {
    chatWin.loadFile(path.join(RENDERER_DIST, 'index.html'), { hash: '/chat' });
  }

  chatWin.on('closed', () => {
    chatWin = null;
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL);
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(RENDERER_DIST, 'index.html'));
  }

  win.on('closed', () => {
    win = null;
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.whenReady().then(() => {
  initDatabase(undefined, (newProps: any) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send('new-propositions', newProps);
    }
  });
  createWindow();
  
  // Start GUM observer if enabled
  if (enableGUM && gumManager) {
    console.log('[Main] Starting GUM observer...');
    gumManager.start();
  }
});

app.on('before-quit', () => {
  if (enableGUM && gumManager) {
    console.log('[Main] Stopping GUM observer...');
    gumManager.stop();
  }
  closeDatabase();
});

ipcMain.handle('get-propositions', async () => {
  try {
    const propositions = getPropositions();
    return { success: true, data: propositions };
  } catch (error: any) {
    console.error('Database error:', error);
    return { 
      success: false, 
      error: error.message 
    };
  }
});

ipcMain.handle('get-proposition-by-id', async (_event: any, id: number) => {
  try {
    const proposition = getPropositionById(id);
    return { success: true, data: proposition };
  } catch (error: any) {
    console.error('Database error:', error);
    return { 
      success: false, 
      error: error.message 
    };
  }
});

ipcMain.handle('select-database-file', async () => {
  try {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [
        { name: 'Database Files', extensions: ['db', 'sqlite', 'sqlite3'] },
        { name: 'All Files', extensions: ['*'] }
      ],
      title: 'Select Database File'
    });

    if (result.canceled || result.filePaths.length === 0) {
      return { success: false, canceled: true };
    }

    return { success: true, filePath: result.filePaths[0] };
  } catch (error: any) {
    console.error('File dialog error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('load-database', async (_event: any, filePath: string) => {
  try {
    closeDatabase();
    const success = initDatabase(filePath, (newProps: any) => {
      if (win && !win.isDestroyed()) {
        win.webContents.send('new-propositions', newProps);
      }
    });
    
    if (success) {
      return { success: true, path: filePath };
    } else {
      return { success: false, error: 'Failed to load database' };
    }
  } catch (error: any) {
    console.error('Load database error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-current-db-path', async () => {
  try {
    const path = getCurrentDbPath();
    return { success: true, path };
  } catch (error: any) {
    console.error('Get db path error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('toggle-chat-window', async () => {
  try {
    if (chatWin && !chatWin.isDestroyed()) {
      chatWin.close();
      return { success: true, open: false };
    } else {
      createChatWindow();
      return { success: true, open: true };
    }
  } catch (error: any) {
    console.error('Toggle chat window error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('close-chat-window', async () => {
  try {
    if (chatWin && !chatWin.isDestroyed()) {
      chatWin.close();
    }
    return { success: true };
  } catch (error: any) {
    console.error('Close chat window error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('set-chat-ignore-mouse', async (_event: any, ignore: boolean) => {
  try {
    if (chatWin && !chatWin.isDestroyed()) {
      chatWin.setIgnoreMouseEvents(ignore, { forward: true });
    }
    return { success: true };
  } catch (error: any) {
    console.error('Set ignore mouse error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-recent-propositions', async (_event: any, limit: number) => {
  try {
    const propositions = getRecentPropositions(limit || 5);
    return { success: true, data: propositions };
  } catch (error: any) {
    console.error('Get recent propositions error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('capture-screenshot', async () => {
  try {
    const { screen } = require('electron');
    const sources = await require('electron').desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1920, height: 1080 }
    });

    if (sources.length === 0) {
      throw new Error('No screen sources available');
    }

    const screenshot = sources[0].thumbnail.toDataURL();
    return { success: true, screenshot };
  } catch (error: any) {
    console.error('Screenshot capture error:', error);
    return { success: false, error: error.message };
  }
});

async function cancelAllGUMRequests() {
  const gumRequests = Array.from(activeRequests.entries())
    .filter(([_, req]) => req.type === 'gum');
  
  if (gumRequests.length > 0) {
    console.log(`[Main] Cancelling ${gumRequests.length} GUM requests for priority chat`);
    
    for (const [id, req] of gumRequests) {
      if (req.retryData) {
        cancelledGUMRequests.push(req.retryData);
      }
      req.controller.abort();
      activeRequests.delete(id);
    }
    
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

async function retryGUMRequests() {
  if (cancelledGUMRequests.length === 0) return;
  
  console.log(`[Main] Retrying ${cancelledGUMRequests.length} cancelled GUM observations`);
  
  const toRetry = [...cancelledGUMRequests];
  cancelledGUMRequests.length = 0;
  
  for (const retryData of toRetry) {
    try {
      await new Promise(resolve => setTimeout(resolve, 500));
      await submitGUMRequest(retryData);
    } catch (error) {
      console.error('[Main] Failed to retry GUM request:', error);
    }
  }
}

async function submitGUMRequest(payload: any) {
  const requestId = `gum-${++requestIdCounter}`;
  const controller = new AbortController();
  
  activeRequests.set(requestId, {
    id: requestId,
    type: 'gum',
    controller,
    timestamp: Date.now(),
    retryData: payload
  });
  
  try {
    const fetch = require('node-fetch');
    const response = await fetch(`${payload.apiBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: payload.model || 'local-model',
        messages: payload.messages,
        temperature: payload.temperature || 0.7,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    activeRequests.delete(requestId);
    return { success: true, data };
  } catch (error: any) {
    activeRequests.delete(requestId);
    if (error.name === 'AbortError') {
      console.log(`[Main] GUM request ${requestId} was cancelled`);
      return { success: false, cancelled: true };
    }
    console.error('[Main] GUM request error:', error);
    return { success: false, error: error.message };
  }
}

ipcMain.handle('chat-completion', async (_event: any, { apiBaseUrl, messages, temperature }: any) => {
  await cancelAllGUMRequests();
  
  const requestId = `chat-${++requestIdCounter}`;
  const controller = new AbortController();
  
  activeRequests.set(requestId, {
    id: requestId,
    type: 'chat',
    controller,
    timestamp: Date.now()
  });
  
  try {
    const fetch = require('node-fetch');
    const response = await fetch(`${apiBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'local-model',
        messages,
        temperature: temperature || 0.7,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    activeRequests.delete(requestId);
    
    retryGUMRequests().catch(err => {
      console.error('[Main] Error retrying GUM requests:', err);
    });
    
    return { success: true, data };
  } catch (error: any) {
    activeRequests.delete(requestId);
    console.error('Chat completion error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('gum-completion', async (_event: any, payload: any) => {
  return await submitGUMRequest(payload);
});
