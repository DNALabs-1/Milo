// The toolbar above a web page inside Milo: back, forward, reload, the address, and the two Milo buttons.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('webBar', {
  on: (fn) => ipcRenderer.on('web', (_e, m) => fn(m)),
  onFocus: (fn) => ipcRenderer.on('focus', () => fn()),
  cmd: (c, v) => ipcRenderer.send('web:cmd', String(c), v == null ? '' : String(v).slice(0, 2000))
});
