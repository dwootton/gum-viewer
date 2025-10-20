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

// Initialize GUM Manager
const gumManager = new GUMManager({
  provider: 'lmstudio',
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
  
  // Start GUM observer
  console.log('[Main] Starting GUM observer...');
  gumManager.start();
});

app.on('before-quit', () => {
  console.log('[Main] Stopping GUM observer...');
  gumManager.stop();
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
