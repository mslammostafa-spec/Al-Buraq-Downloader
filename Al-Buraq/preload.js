/**
 * Internet Download Manager (IDM) Clone - v6.43.19
 * Electron Preload Script (Context Isolation Safe Bridge)
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
  selectFolder: () => ipcRenderer.invoke('dialog-select-folder'),
  openPath: (path) => ipcRenderer.invoke('shell-open-path', path)
});
