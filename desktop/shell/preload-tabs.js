const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tabsApi', {
  on: (fn) => ipcRenderer.on('tabs', (_e, m) => fn(m)),
  newTab: () => ipcRenderer.send('tab:new'), select: (id) => ipcRenderer.send('tab:select', id), close: (id) => ipcRenderer.send('tab:close', id),
  menu: (id) => ipcRenderer.send('tab:menu', id), max: () => ipcRenderer.send('tab:wm', 'max'), nav: (d) => ipcRenderer.send('tab:nav', d === 'fwd' || d === 'home' ? d : 'back')
});
