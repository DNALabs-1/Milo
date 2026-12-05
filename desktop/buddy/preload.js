// The only things the orb's page can do: talk to Milo, move itself, take screenshots when asked.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('orb', {
  api: (method, path, body) => ipcRenderer.invoke('api', { method, path, body }),
  big: (on) => ipcRenderer.invoke('big', on),
  move: (dx, dy) => ipcRenderer.invoke('move', { dx, dy }),
  moved: () => ipcRenderer.invoke('moved'),
  shot: () => ipcRenderer.invoke('shot'),
  locate: (goal, history, notes) => ipcRenderer.invoke('locate', { goal, history, notes }),
  openUrl: (u) => ipcRenderer.invoke('open-url', String(u || '')),
  markHide: () => ipcRenderer.invoke('mark-hide'),
  pointDone: () => ipcRenderer.invoke('point-done'),
  tuck: (on) => ipcRenderer.invoke('tuck', !!on),
  isChar: (on) => ipcRenderer.invoke('is-char', on),
  watchStart: () => ipcRenderer.invoke('watch-start'),
  watchStop: () => ipcRenderer.invoke('watch-stop'),
  openMilo: (hash) => ipcRenderer.invoke('open-milo', hash),
  menu: () => ipcRenderer.invoke('menu'),
  sound: () => ipcRenderer.invoke('sound'),
  roam: (mode) => ipcRenderer.invoke('roam', mode),
  size: (n) => ipcRenderer.invoke('orb-size', n),
  chatSize: (k) => ipcRenderer.invoke('chat-size', k),
  sizeGet: () => ipcRenderer.invoke('orb-size-get'),
  on: (ch, f) => ipcRenderer.on(ch, (_e, d) => f(d))
});
