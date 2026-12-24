'use strict';

const { app, BrowserWindow, Menu, ipcMain, dialog, shell, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const PKG = require('./package.json');
const { createHotPatchManager } = require('./hotpatch');

const DEV_URL = process.env.GLYPHBILL_DEV_URL || '';
const CONNECTION_FILE = () => path.join(app.getPath('userData'), 'connection.enc');
const BACKUPS_DIR = () => path.join(app.getPath('documents'), 'GlyphBill-Backups');

let mainWindow = null;
let hotPatch = null;

function atomicWriteFileSync(targetPath, data) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  const fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeSync(fd, data);
    try { fs.fsyncSync(fd); } catch {}
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, targetPath);
}

function createWindow() {
  const winIconIco = path.join(__dirname, 'build', 'icon.ico');
  const winIconPng = path.join(__dirname, 'build', 'icon.png');
  const iconPath = process.platform === 'win32' && fs.existsSync(winIconIco) ? winIconIco : winIconPng;

  // Hide default Electron File/Edit/View/Window/Help menu bar (matches GlyphBook)
  if (process.platform !== 'darwin') {
    try { Menu.setApplicationMenu(null); } catch {}
  }

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'GlyphBill',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#0c0e14',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  if (process.platform !== 'darwin') {
    try { mainWindow.setMenuBarVisibility(false); } catch {}
  }

  // Never sideload hot-patches inside Microsoft Store (.appx / MSIX) builds
  const isStoreBuild = Boolean(process.windowsStore);
  hotPatch = isStoreBuild
    ? null
    : createHotPatchManager({ userDataDir: app.getPath('userData'), appVersion: PKG.version });
  const patchedIndex = hotPatch ? hotPatch.getActiveDistIndex() : null;
  const packagedIndex = path.join(__dirname, 'app-dist', 'index.html');
  const devBuiltIndex = path.join(__dirname, '..', 'app', 'dist', 'index.html');

  if (DEV_URL) {
    mainWindow.loadURL(DEV_URL);
  } else if (patchedIndex) {
    mainWindow.loadFile(patchedIndex);
  } else if (fs.existsSync(packagedIndex)) {
    mainWindow.loadFile(packagedIndex);
  } else {
    mainWindow.loadFile(devBuiltIndex);
  }

  mainWindow.webContents.once('did-finish-load', () => {
    if (hotPatch) hotPatch.markBootHealthy();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Secure connection config storage (for BYO-Supabase Setup Codes)
ipcMain.handle('connection:save', (_e, rawJson) => {
  const text = String(rawJson || '');
  if (!text) {
    if (fs.existsSync(CONNECTION_FILE())) fs.unlinkSync(CONNECTION_FILE());
    return { ok: true };
  }
  const buf = safeStorage.isEncryptionAvailable()
    ? safeStorage.encryptString(text)
    : Buffer.from(text, 'utf8');
  atomicWriteFileSync(CONNECTION_FILE(), buf);
  return { ok: true };
});

ipcMain.handle('connection:load', () => {
  try {
    if (!fs.existsSync(CONNECTION_FILE())) return null;
    const buf = fs.readFileSync(CONNECTION_FILE());
    return safeStorage.isEncryptionAvailable()
      ? safeStorage.decryptString(buf)
      : buf.toString('utf8');
  } catch {
    return null;
  }
});

// Crash-safe local backup writer
ipcMain.handle('backup:write', (_e, { filename, content }) => {
  const safeName = String(filename || `glyphbill-backup-${Date.now()}.json`).replace(/[^a-zA-Z0-9._-]/g, '_');
  const fullPath = path.join(BACKUPS_DIR(), safeName);
  atomicWriteFileSync(fullPath, Buffer.from(String(content || ''), 'utf8'));
  return { ok: true, path: fullPath };
});

ipcMain.handle('backup:openFolder', () => {
  fs.mkdirSync(BACKUPS_DIR(), { recursive: true });
  return shell.openPath(BACKUPS_DIR());
});

ipcMain.handle('print:current', async () => {
  if (!mainWindow) return { ok: false };
  return new Promise((resolve) => {
    mainWindow.webContents.print({ silent: false, printBackground: true }, (success, failureReason) => {
      resolve({ ok: success, error: failureReason || null });
    });
  });
});

ipcMain.handle('print:pdf', async (_e, { defaultName }) => {
  if (!mainWindow) return { ok: false };
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Save PDF',
    defaultPath: defaultName || 'invoice.pdf',
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
  });
  if (canceled || !filePath) return { ok: false, canceled: true };
  const pdfBuf = await mainWindow.webContents.printToPDF({ printBackground: true, pageSize: 'A4' });
  atomicWriteFileSync(filePath, pdfBuf);
  return { ok: true, path: filePath };
});

ipcMain.handle('shell:openExternal', (_e, url) => {
  const safe = String(url || '');
  if (/^https?:\/\//i.test(safe)) return shell.openExternal(safe);
  return false;
});

ipcMain.handle('updates:check', () => {
  if (process.windowsStore) {
    return { ok: true, managedByStore: true };
  }
  if (!hotPatch) return { ok: false, error: 'Updater unavailable' };
  return hotPatch.checkForUpdates();
});
