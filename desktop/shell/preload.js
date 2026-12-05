// What Milo's pages may ask of the Milo app: only the computer's own permission screens and settings.
// Inside a tab, it also tells the tab strip what this screen is showing.
const { contextBridge, ipcRenderer, webFrame, webUtils } = require('electron');
const inTab = (process.argv || []).includes('--milo-tab'); // set by Milo's window for screens inside a tab
contextBridge.exposeInMainWorld('miloDesktop', {
  status: () => ipcRenderer.invoke('desk:status'),
  openPane: (k) => ipcRenderer.invoke('desk:pane', String(k)),
  askMic: () => ipcRenderer.invoke('desk:mic'),
  origin: () => ipcRenderer.invoke('desk:origin'),
  askControl: () => ipcRenderer.invoke('desk:control'),
  reveal: () => ipcRenderer.invoke('desk:reveal'),
  notify: (t, b) => ipcRenderer.invoke('desk:notify', t, b),
  // real window zoom (the whole layout reflows, like any app). Newer Milo windows zoom every tab together.
  zoom: async (d) => {
    d = Number(d) || 0;
    try { const lvl = await ipcRenderer.invoke('desk:zoom', d); return Math.round(Math.pow(1.2, lvl) * 100); } catch {}
    const f = d === 0 ? 1 : Math.max(0.5, Math.min(2.5, Math.round((webFrame.getZoomFactor() + d * 0.1) * 10) / 10));
    webFrame.setZoomFactor(f); return Math.round(f * 100);
  },
  filePath: (f) => { try { return webUtils.getPathForFile(f) || ''; } catch { return ''; } }, // where a picked file lives, for Studio tools
  newTab: (hash) => ipcRenderer.send('tab:new', typeof hash === 'string' && hash.startsWith('#/') ? hash.slice(0, 300) : '#/home'),
  // the window's title bar and tabs follow Milo's look
  theme: (t) => { if (inTab && t && typeof t === 'object') ipcRenderer.send('desk:theme', { bg: String(t.bg || ''), side: String(t.side || ''), fg: String(t.fg || ''), mut: String(t.mut || ''), a: String(t.a || '') }); },
  // a web browser tab inside Milo, and the page you asked Milo about
  browser: (url) => ipcRenderer.send('tab:web', typeof url === 'string' ? url.slice(0, 2000) : ''),
  webEngine: (k) => ipcRenderer.send('web:engine', String(k || '')),
  webClip: () => ipcRenderer.invoke('desk:clip'),
  relaunch: () => ipcRenderer.send('desk:relaunch'),
  setupDone: (on) => ipcRenderer.send('desk:setup', !!on),
  pickFolder: () => ipcRenderer.invoke('desk:pick-folder')
});
ipcRenderer.on('desk:event', (_e, m) => { try { window.dispatchEvent(new CustomEvent('milo-desk', { detail: { type: String((m || {}).type || '') } })); } catch {} });
window.addEventListener('DOMContentLoaded', () => {
  if (window.top !== window) return;
  document.documentElement.classList.add('desk');
  if (!inTab) return;
  let last = '', timer = 0;
  const tell = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const h = ['.su-head h1', '.setbody .seth', '.topbar .ctxname', 'main h1', 'main .h1', '.landing h1'].map((q) => document.querySelector(q)).find(Boolean);
      let title = h ? h.textContent.replace(/\s+/g, ' ').trim() : '';
      const set = document.querySelector('.setnav'); if (set && title) title = 'Settings · ' + title;
      if (!title) { const NAMES = { home: 'Home', chats: 'Chats', projects: 'Projects', minis: 'Milo Minis', studio: 'Studio', thinktank: 'Think Tank', workers: 'Workers', reports: 'Reports', usage: 'Usage', playbook: 'Playbook', suggestions: 'Suggestions', settings: 'Settings', help: 'Help', setup: 'Setup', tab: 'Board', talk: 'Talk mode' }; title = NAMES[(location.hash.replace(/^#\/?/, '').split('/')[0]) || 'home'] || 'Milo'; }
      const msg = title + '|' + location.hash;
      if (msg !== last) { last = msg; ipcRenderer.send('tab:info', { title, hash: location.hash || '#/home' }); }
    }, 250);
  };
  addEventListener('hashchange', tell);
  new MutationObserver(tell).observe(document.body, { childList: true, subtree: true });
  tell();
});
