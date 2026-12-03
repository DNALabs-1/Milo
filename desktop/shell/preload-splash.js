const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('splash', { on: (fn) => ipcRenderer.on('splash', (_e, m) => fn(m)), send: (m) => ipcRenderer.send('splash', m) });
