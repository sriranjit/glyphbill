'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('glyphbillDesktop', {
  isDesktop: true,
  platform: process.platform,
  saveConnection: (rawJson) => ipcRenderer.invoke('connection:save', rawJson),
  loadConnection: () => ipcRenderer.invoke('connection:load'),
  writeBackup: (filename, content) => ipcRenderer.invoke('backup:write', { filename, content }),
  openBackupFolder: () => ipcRenderer.invoke('backup:openFolder'),
  printCurrent: () => ipcRenderer.invoke('print:current'),
  printPdf: (defaultName) => ipcRenderer.invoke('print:pdf', { defaultName }),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  checkUpdates: () => ipcRenderer.invoke('updates:check')
});
