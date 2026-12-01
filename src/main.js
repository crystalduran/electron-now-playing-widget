const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const spotifyAuth = require('./spotify_auth');

// Must match the Redirect URI registered in the Spotify dashboard:
// http://127.0.0.1:8888/callback (change it with REDIRECT_PORT in .env).
const REDIRECT_PORT = Number(process.env.REDIRECT_PORT) || 8888;

let win;

const createWindow = () => {
  win = new BrowserWindow({
    width: 401,
    height: 181,
    frame: false,
    resizable: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  win.webContents.on('dom-ready', () => {
    win.webContents.insertCSS('body { overflow: hidden; margin: 0; padding: 0;}');
  });

  win.setPosition(50, 500);

  win.loadFile('index.html');
};

// only one widget at a time: a second launch focuses the first one
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
}

app.whenReady().then(createWindow);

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

ipcMain.on('close-app', () => {
  if (win) {
    win.close();
  }
});

// Spotify login (Authorization Code + PKCE, see spotify_auth.js). The
// verifier and the token exchange stay in the main process.
ipcMain.handle('spotify-login', () => spotifyAuth.login({
  clientId: process.env.CLIENT_ID,
  port: REDIRECT_PORT,
  openExternal: (url) => shell.openExternal(url)
}));

ipcMain.handle('spotify-refresh', (event, refreshToken) => spotifyAuth.refresh({
  clientId: process.env.CLIENT_ID,
  refreshToken
}));
