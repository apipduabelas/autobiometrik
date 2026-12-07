const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('autobiometrik', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (config) => ipcRenderer.invoke('config:save', config),
  browseExe: (defaultPath) => ipcRenderer.invoke('dialog:browseExe', defaultPath),
  getStatus: () => ipcRenderer.invoke('server:status'),
  restartServer: () => ipcRenderer.invoke('server:restart'),
  runFrista: (noPeserta) => ipcRenderer.invoke('macro:runFrista', noPeserta),
  runFinger: (noPeserta) => ipcRenderer.invoke('macro:runFinger', noPeserta),
  stopFrista: () => ipcRenderer.invoke('macro:stopFrista'),
  stopFinger: () => ipcRenderer.invoke('macro:stopFinger'),
  getLogs: () => ipcRenderer.invoke('logs:get'),
  clearLogs: () => ipcRenderer.invoke('logs:clear'),
  openConfigFolder: () => ipcRenderer.invoke('shell:openConfigFolder'),
  onLogEntry: (callback) => {
    const listener = (_event, entry) => callback(entry);
    ipcRenderer.on('logs:entry', listener);
    return () => ipcRenderer.removeListener('logs:entry', listener);
  },
  onLogsCleared: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('logs:cleared', listener);
    return () => ipcRenderer.removeListener('logs:cleared', listener);
  },
});
