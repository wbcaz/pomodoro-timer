const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  setAlwaysOnTop: (isAlwaysOnTop) => ipcRenderer.invoke('set-always-on-top', isAlwaysOnTop),
  sendNotification: (title, body) => ipcRenderer.invoke('send-notification', { title, body }),
});
