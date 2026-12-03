// What Milo's pages may ask of the Milo app: only the computer's own permission screens and settings.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('miloDesktop', {
  status: () => ipcRenderer.invoke('desk:status'),
  setLoginItem: (on) => ipcRenderer.invoke('desk:login', !!on),
  openPane: (k) => ipcRenderer.invoke('desk:pane', String(k)),
  askMic: () => ipcRenderer.invoke('desk:mic'),
  askControl: () => ipcRenderer.invoke('desk:control'),
  reveal: () => ipcRenderer.invoke('desk:reveal'),
  notify: (t, b) => ipcRenderer.invoke('desk:notify', t, b)
});
