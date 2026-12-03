// What Milo's pages may ask of the Milo app: only the computer's own permission screens and settings.
// Also draws Milo's dark title bar at the top of the window.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('miloDesktop', {
  status: () => ipcRenderer.invoke('desk:status'),
  openPane: (k) => ipcRenderer.invoke('desk:pane', String(k)),
  askMic: () => ipcRenderer.invoke('desk:mic'),
  askControl: () => ipcRenderer.invoke('desk:control'),
  reveal: () => ipcRenderer.invoke('desk:reveal'),
  notify: (t, b) => ipcRenderer.invoke('desk:notify', t, b)
});
window.addEventListener('DOMContentLoaded', () => {
  if (window.top !== window || document.getElementById('miloTitlebar')) return;
  const root = document.documentElement; root.classList.add('tb'); if (process.platform === 'darwin') root.classList.add('mac');
  const bar = document.createElement('div'); bar.id = 'miloTitlebar';
  if (process.platform !== 'darwin') { const i = document.createElement('img'); i.src = '/icon.svg'; i.alt = ''; bar.appendChild(i); const t = document.createElement('span'); t.textContent = 'Milo'; bar.appendChild(t); }
  document.body.prepend(bar);
});
