// What Milo's pages may ask of the Milo app: only the computer's own permission screens and settings.
// Inside a tab, it also tells the tab strip what this screen is showing.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('miloDesktop', {
  status: () => ipcRenderer.invoke('desk:status'),
  openPane: (k) => ipcRenderer.invoke('desk:pane', String(k)),
  askMic: () => ipcRenderer.invoke('desk:mic'),
  askControl: () => ipcRenderer.invoke('desk:control'),
  reveal: () => ipcRenderer.invoke('desk:reveal'),
  notify: (t, b) => ipcRenderer.invoke('desk:notify', t, b),
  zoom: (d) => ipcRenderer.invoke('desk:zoom', Number(d) || 0),
  newTab: (hash) => ipcRenderer.send('tab:new', typeof hash === 'string' && hash.startsWith('#/') ? hash.slice(0, 300) : '#/home')
});
const inTab = (process.argv || []).includes('--milo-tab'); // set by Milo's window for screens inside a tab
window.addEventListener('DOMContentLoaded', () => {
  if (window.top !== window) return;
  document.documentElement.classList.add('desk');
  if (!inTab) return;
  let last = '', timer = 0;
  const tell = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const h = ['.su-head h1', '.setbody .seth', 'main h1', 'main .h1', '.landing h1'].map((q) => document.querySelector(q)).find(Boolean);
      let title = h ? h.textContent.replace(/\s+/g, ' ').trim() : '';
      const set = document.querySelector('.setnav'); if (set && title) title = 'Settings · ' + title;
      if (!title) { const NAMES = { home: 'Home', chats: 'Chats', projects: 'Projects', minis: 'Milo Minis', studio: 'Studio', thinktank: 'Think Tank', workers: 'Workers', reports: 'Reports', usage: 'Usage', playbook: 'Playbook', suggestions: 'Suggestions', settings: 'Settings', help: 'Help', setup: 'Setup', tab: 'Board' }; title = NAMES[(location.hash.replace(/^#\/?/, '').split('/')[0]) || 'home'] || 'Milo'; }
      const msg = title + '|' + location.hash;
      if (msg !== last) { last = msg; ipcRenderer.send('tab:info', { title, hash: location.hash || '#/home' }); }
    }, 250);
  };
  addEventListener('hashchange', tell);
  new MutationObserver(tell).observe(document.body, { childList: true, subtree: true });
  tell();
});
