// Milo's own app window. Opens a branded loading screen, starts Milo on this computer (no browser),
// then shows Milo in its own window. Closing the window keeps Milo running in the tray / menu bar so your
// phone and scheduled jobs keep working; "Quit Milo" stops everything.
// Started by the Milo app (Mac) or the Milo shortcut (Windows). It only ever talks to Milo on this computer.
const { app, BrowserWindow, BaseWindow, WebContentsView, nativeTheme, Tray, Menu, shell, ipcMain, nativeImage, session, desktopCapturer, systemPreferences, dialog, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');

const MAC = process.platform === 'darwin', WIN = process.platform === 'win32';
const arg = (k) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : ''; };
app.setName('Milo');
nativeTheme.themeSource = 'dark'; // dark window frames and menus everywhere
app.setPath('userData', path.join(app.getPath('appData'), 'Milo', 'window'));
if (WIN) app.setAppUserModelId('app.milo.desktop');
if (!app.requestSingleInstanceLock()) { app.quit(); return; }

// Where Milo's files and engine live.
const APP_DIR = arg('milo-app') || process.env.MILO_APP || path.resolve(__dirname, '..', '..');
const NODE = arg('milo-node') || process.env.MILO_NODE || (() => {
  if (MAC) return path.join(os.homedir(), 'Library', 'Application Support', 'Milo', 'runtime', 'bin', 'node');
  if (WIN) return path.resolve(APP_DIR, '..', 'runtime', 'node.exe');
  return 'node';
})();
const PORT = Number(process.env.MILO_PORT || 4777);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const ICON = path.join(__dirname, 'icon.png');
const TOKEN = crypto.randomBytes(24).toString('hex');
const VERSION = (() => { try { return require(path.join(APP_DIR, 'package.json')).version; } catch { return ''; } })();
const LOG = path.join(app.getPath('userData'), 'milo.log');
const STATE = path.join(app.getPath('userData'), 'window.json');
let SETUP = (() => { try { return !!JSON.parse(fs.readFileSync(STATE, 'utf8')).setup; } catch { return false; } })();
const HIDDEN = process.argv.includes('--hidden');
let splash = null, win = null, tray = null, child = null, ours = false, quitting = false, toldTray = false, restarting = false, reverted = false;

// ---------- going back after a bad update ----------
// If a just-installed version of Milo won't start, put the previous one back (Milo saved a copy of it before
// updating) and remember not to install that version again.
function dataDir() {
  if (process.env.MILO_DATA) return process.env.MILO_DATA;
  const home = require('os').homedir();
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Milo');
  if (process.platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Milo');
  return path.join(home, '.milo');
}
function goBack(why) {
  const ud = path.join(dataDir(), 'updates'); const pf = path.join(ud, 'pending.json');
  let p; try { p = JSON.parse(fs.readFileSync(pf, 'utf8')); } catch { return false; }
  const src = path.join(ud, String(p.backup || '')); if (!p.backup || !fs.existsSync(src)) { try { fs.rmSync(pf, { force: true }); } catch {} return false; }
  try {
    const walk = (rel) => { for (const nm of fs.readdirSync(path.join(src, rel))) { const r = rel ? path.join(rel, nm) : nm; if (fs.statSync(path.join(src, r)).isDirectory()) walk(r); else { fs.mkdirSync(path.dirname(path.join(APP_DIR, r)), { recursive: true }); fs.copyFileSync(path.join(src, r), path.join(APP_DIR, r)); } } };
    walk('');
    let bad = []; try { bad = JSON.parse(fs.readFileSync(path.join(ud, 'bad-versions.json'), 'utf8')); } catch {}
    fs.writeFileSync(path.join(ud, 'bad-versions.json'), JSON.stringify([...new Set([...bad, p.to])]));
    fs.writeFileSync(path.join(ud, 'just-updated.json'), JSON.stringify({ from: p.to, to: p.from, at: new Date().toISOString(), rollback: true, auto: true, why }));
    fs.rmSync(pf, { force: true });
    try { fs.appendFileSync(LOG, `\n[Milo window] Version ${p.to} ${why}; went back to ${p.from}.\n`); } catch {}
    return true;
  } catch (e) { try { fs.appendFileSync(LOG, '\n[Milo window] Going back failed: ' + e.message + '\n'); } catch {} return false; }
}

// ---------- helpers ----------
function ping() {
  return new Promise((r) => {
    const q = http.get(ORIGIN + '/', { timeout: 1500 }, (res) => { res.resume(); r(res.statusCode < 500); });
    q.on('error', () => r(false)); q.on('timeout', () => { q.destroy(); r(false); });
  });
}
async function waitUp(ms) { const end = Date.now() + ms; while (Date.now() < end) { if (await ping()) return true; if (ours && !child) return false; await new Promise((r) => setTimeout(r, 350)); } return false; }
function post(p, headers) {
  return new Promise((r) => { const q = http.request(ORIGIN + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, timeout: 3000 }, (res) => { res.resume(); r(res.statusCode); }); q.on('error', () => r(0)); q.end('{}'); });
}
const say = (m) => { if (splash && !splash.isDestroyed()) splash.webContents.send('splash', m); };
const isLocal = (u) => { try { const x = new URL(u); return x.origin === ORIGIN || (x.hostname === 'localhost' && x.port === String(PORT)); } catch { return false; } };

// ---------- Milo on this computer ----------
// a fingerprint of the window's own files, so an update that changes them reopens the whole window
function shellSig() { try { return crypto.createHash('sha1').update(['main.js', 'preload.js', 'preload-tabs.js', 'preload-webbar.js', 'tabs.html', 'webbar.html'].map((f) => { try { return fs.readFileSync(path.join(__dirname, f)); } catch { return ''; } }).join('|')).digest('hex'); } catch { return ''; } }
const SHELL_SIG = shellSig();
function startServer() {
  if (!fs.existsSync(path.join(APP_DIR, 'server.js'))) { fail('Milo’s files are missing. Install Milo again from the website.'); return false; }
  if (NODE !== 'node' && !fs.existsSync(NODE)) { fail('Milo’s engine is missing. Quit and open Milo again to fetch it, or install Milo again.'); return false; }
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  const out = fs.openSync(LOG, 'a');
  const env = { ...process.env, MILO_LAUNCHER: 'loop', MILO_SHELL: '1', MILO_SHELL_TOKEN: TOKEN, MILO_ELECTRON: process.execPath };
  delete env.ELECTRON_RUN_AS_NODE;
  if (NODE !== 'node') env.PATH = path.dirname(NODE) + path.delimiter + (process.env.PATH || ''); // so npm from Milo's engine is found
  if (MAC && !/\/usr\/local\/bin/.test(env.PATH)) env.PATH += ':/usr/local/bin:/opt/homebrew/bin';
  child = spawn(NODE, ['server.js'], { cwd: APP_DIR, env, windowsHide: true, stdio: ['ignore', out, out] });
  ours = true;
  child.on('error', (e) => { child = null; fail('Milo couldn’t start: ' + e.message); });
  child.on('exit', (code) => {
    child = null;
    if (quitting) return;
    if (code === 75) { // Milo installed an update: start the new version and reload the window
      if (shellSig() !== SHELL_SIG) { quitting = true; app.relaunch(); app.exit(0); return; } // the window itself changed too: reopen it
      restarting = true;
      if (startServer()) waitUp(90000).then((up) => {
        if (!up && goBack('didn’t start')) { reverted = true; try { child && child.kill(); } catch {} return; } // the exit handler starts the old version
        restarting = false; if (up && win) reloadAll();
      });
      return;
    }
    if (code === 0) { quitting = true; app.quit(); return; } // "Quit Milo" from inside Milo
    if (reverted || goBack('stopped right after it started')) { reverted = false; restarting = true; if (startServer()) waitUp(90000).then((up) => { restarting = false; if (up && win) reloadAll(); }); return; }
    if (win) { win.hide(); }
    showSplash(); fail('Milo stopped unexpectedly.');
  });
  return true;
}
async function stopServer() {
  if (!child) return;
  const c = child;
  await post('/api/shell-quit', { 'X-Milo-Shell': TOKEN });
  const t0 = Date.now(); while (c.exitCode === null && Date.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 100));
  if (c.exitCode === null) { try { c.kill(); } catch {} }
}

// ---------- windows ----------
function showSplash() {
  if (splash && !splash.isDestroyed()) { splash.show(); return; }
  splash = new BrowserWindow({ width: 560, height: 380, frame: false, transparent: true, resizable: false, movable: true, alwaysOnTop: false, show: false, skipTaskbar: false, title: 'Milo', icon: ICON, backgroundColor: '#00000000', hasShadow: false,
    webPreferences: { preload: path.join(__dirname, 'preload-splash.js'), contextIsolation: true, nodeIntegration: false } });
  splash.loadFile(path.join(__dirname, 'splash.html'));
  splash.once('ready-to-show', () => { splash.show(); say({ version: VERSION }); });
  splash.on('closed', () => { splash = null; if (!win && !quitting) app.quit(); });
}
function fail(text) { say({ text, error: true }); }
function loadState() { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return {}; } }
function saveState() { try { if (!win || win.isMinimized() || win.isDestroyed()) return; fs.writeFileSync(STATE, JSON.stringify({ bounds: win.getNormalBounds(), max: win.isMaximized(), tabs: tabs.map((t) => t.hash), active: tabs.indexOf(active), zoom: ZOOM, theme: THEME, setup: SETUP })); } catch {} }

// ---------- Milo's window, with tabs ----------
// One window, a tab strip across the top (it's also the title bar), and one Milo screen per tab.
// Ctrl/Cmd+T new tab · Ctrl/Cmd+W close tab · Ctrl+Tab / Ctrl+Shift+Tab switch · Ctrl/Cmd+1..9 jump.
const BAR = 38;
let ZOOM = 0; // Ctrl/Cmd + and - zoom every tab together; Ctrl/Cmd 0 resets
function zoom(d) { ZOOM = d === 0 ? 0 : Math.max(-4, Math.min(5, ZOOM + d * 0.5)); for (const t of tabs) try { t.view.webContents.setZoomLevel(ZOOM); } catch {} saveState(); }
let strip = null; const tabs = []; let active = null; let nextId = 1;
const contentPrefs = () => ({ preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: true, additionalArguments: ['--milo-tab'] });
function layout() {
  if (!win) return; const [w, h] = win.getContentSize();
  if (strip) strip.setBounds({ x: 0, y: 0, width: w, height: BAR });
  for (const t of tabs) {
    const on = t === active; const top = BAR + (t.bar ? WEBBAR : 0);
    if (t.bar) t.bar.setBounds(on ? { x: 0, y: BAR, width: w, height: WEBBAR } : { x: 0, y: BAR, width: 0, height: 0 });
    t.view.setBounds(on ? { x: 0, y: top, width: w, height: Math.max(0, h - top) } : { x: 0, y: top, width: 0, height: 0 });
  }
}
function paintStrip() {
  if (!strip) return;
  strip.webContents.send('tabs', { tabs: tabs.map((t) => ({ id: t.id, title: t.title || 'Milo', icon: t.icon || '', loading: !!t.loading, web: !!t.bar })), active: active && active.id, mac: MAC, theme: THEME, setup: SETUP });
  saveState();
}
function newTab(hash = '#/home', focus = true) {
  const view = new WebContentsView({ webPreferences: contentPrefs() });
  if (typeof hash === 'string' && hash.startsWith('web:')) return newWebTab(hash.slice(4), focus);
  view.setBackgroundColor(THEME.bg);
  const t = { id: nextId++, view, title: 'Milo', hash, loading: true };
  tabs.push(t); win.contentView.addChildView(view);
  const wc = view.webContents;
  wc.loadURL(ORIGIN + '/' + (hash || ''));
  wc.on('did-start-loading', () => { t.loading = true; paintStrip(); });
  wc.on('did-stop-loading', () => { t.loading = false; paintStrip(); });
  wc.on('did-finish-load', () => { try { wc.setZoomLevel(ZOOM); } catch {} });
  wc.setWindowOpenHandler(({ url }) => {
    if (isLocal(url)) { const u = new URL(url); newTab(u.hash || '#/home'); return { action: 'deny' }; }
    if (/^(https?|mailto|x-apple\.systempreferences|ms-settings):/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => { if (!isLocal(url)) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  wc.on('render-process-gone', () => { if (!quitting) setTimeout(() => { if (!wc.isDestroyed()) wc.reload(); }, 800); });
  wc.on('did-fail-load', (_e, code) => { if (code === -3 || quitting) return; setTimeout(() => { if (!wc.isDestroyed() && !restarting) wc.loadURL(ORIGIN + '/' + (t.hash || '')); }, 1500); });
  wc.on('before-input-event', (e, input) => { if (keys(input)) e.preventDefault(); });
  if (focus || !active) selectTab(t.id); else { layout(); paintStrip(); }
  return t;
}
function selectTab(id) {
  const t = tabs.find((x) => x.id === id); if (!t) return;
  active = t; layout(); paintStrip();
  try { t.view.webContents.focus(); } catch {}
}
function closeTab(id) {
  const i = tabs.findIndex((x) => x.id === id); if (i < 0) return;
  const [t] = tabs.splice(i, 1);
  try { win.contentView.removeChildView(t.view); t.view.webContents.close(); } catch {}
  if (t.bar) try { win.contentView.removeChildView(t.bar); t.bar.webContents.close(); } catch {}
  if (!tabs.length) { newTab('#/home'); return; }
  if (active === t) selectTab(tabs[Math.min(i, tabs.length - 1)].id); else paintStrip();
}
function keys(input) {
  if (input.type !== 'keyDown') return false;
  const mod = MAC ? input.meta : input.control; const k = String(input.key || '').toLowerCase();
  if (MAC && ['t', 'w', '=', '+', '-', '_', '0'].includes(k)) return false; // the Mac menu handles these
  if (mod && (k === '=' || k === '+' || input.code === 'NumpadAdd')) { zoom(1); return true; }
  if (mod && (k === '-' || k === '_' || input.code === 'NumpadSubtract')) { zoom(-1); return true; }
  if (mod && (k === '0' || input.code === 'Numpad0')) { zoom(0); return true; }
  if (mod && !input.shift && k === 't') { newTab('#/home'); return true; }
  if (mod && k === 'w') { if (active) closeTab(active.id); return true; }
  if (input.control && k === 'tab') { const i = tabs.indexOf(active); selectTab(tabs[(i + (input.shift ? -1 : 1) + tabs.length) % tabs.length].id); return true; }
  if (mod && /^[1-9]$/.test(k)) { const t = k === '9' ? tabs[tabs.length - 1] : tabs[Number(k) - 1]; if (t) selectTab(t.id); return true; }
  return false;
}
const activeWC = () => active && !active.view.webContents.isDestroyed() ? active.view.webContents : null;
function reloadAll() { for (const t of tabs) try { t.view.webContents.reload(); } catch {} }
ipcMain.handle('desk:zoom', (_e, d) => { zoom(d > 0 ? 1 : d < 0 ? -1 : 0); return ZOOM; });
// New tabs only once setup has been finished (before that, a new tab would skip straight past setup).
// A folder you pick yourself in the computer's own window (for a Mini's files, and the like).
ipcMain.handle('desk:pick-folder', async () => { try { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] }); return r.canceled ? '' : (r.filePaths[0] || ''); } catch { return ''; } });
ipcMain.on('desk:setup', (_e, on) => { on = !!on; if (on === SETUP) return; SETUP = on; paintStrip(); });
ipcMain.on('tab:new', (_e, hash) => SETUP && newTab(typeof hash === 'string' && hash.startsWith('#/') ? hash : '#/home'));
ipcMain.on('tab:select', (_e, id) => selectTab(Number(id)));
ipcMain.on('tab:close', (_e, id) => closeTab(Number(id)));
ipcMain.on('tab:menu', (_e, id) => {
  const t = tabs.find((x) => x.id === Number(id)); if (!t) return;
  Menu.buildFromTemplate([
    { label: 'New tab', accelerator: MAC ? 'Cmd+T' : 'Ctrl+T', click: () => newTab('#/home') },
    { label: 'Duplicate tab', click: () => newTab(t.hash) },
    { label: 'Reload', click: () => t.view.webContents.reload() },
    { type: 'separator' },
    { label: 'Close tab', accelerator: MAC ? 'Cmd+W' : 'Ctrl+W', click: () => closeTab(t.id) },
    { label: 'Close other tabs', enabled: tabs.length > 1, click: () => tabs.filter((x) => x !== t).forEach((x) => closeTab(x.id)) }
  ]).popup({ window: win });
});
ipcMain.on('tab:info', (e, info) => { // each Milo screen tells its tab what it's showing
  const t = tabs.find((x) => x.view.webContents === e.sender); if (!t) return;
  t.title = String(info.title || 'Milo').slice(0, 60); t.hash = String(info.hash || '#/home').slice(0, 300); t.icon = String(info.icon || '').slice(0, 2000);
  paintStrip();
});
ipcMain.on('tab:is', (e) => { e.returnValue = tabs.some((t) => t.view.webContents === e.sender); });
ipcMain.on('tab:wm', (_e, a) => { if (!win) return; if (a === 'max') { if (win.isMaximized()) win.unmaximize(); else win.maximize(); } });


// ---------- the window takes the colours of Milo's current look (dark, classic day, classic night…) ----------
const WEBBAR = 44;
let THEME = { bg: '#04080B', side: '#04080B', fg: '#B5D9D4', mut: '#7FB5AE', a: '#5CFFE0' };
function hex(c, d) {
  c = String(c || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map((x) => x + x).join('').toLowerCase();
  const m = c.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\s*\)$/i);
  if (m && (m[4] === undefined || Number(m[4]) > 0.5)) return '#' + [m[1], m[2], m[3]].map((x) => Math.max(0, Math.min(255, Number(x))).toString(16).padStart(2, '0')).join('');
  return d;
}
const light = (c) => { const n = parseInt(c.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150; };
function applyTheme() {
  try { nativeTheme.themeSource = light(THEME.bg) ? 'light' : 'dark'; } catch {}
  if (win && !win.isDestroyed()) {
    try { win.setBackgroundColor(THEME.bg); } catch {}
    if (!MAC && typeof win.setTitleBarOverlay === 'function') try { win.setTitleBarOverlay({ color: THEME.side, symbolColor: THEME.fg, height: BAR - 1 }); } catch {}
  }
  try { if (strip) strip.setBackgroundColor(THEME.side); } catch {}
  for (const t of tabs) { try { if (t.bar) t.bar.webContents.send('web', webState(t)); } catch {} }
  paintStrip();
}
ipcMain.on('desk:theme', (e, t) => { // only Milo's own screens may set it
  if (!tabs.some((x) => !x.bar && x.view.webContents === e.sender) || !t) return;
  const bg = hex(t.bg, THEME.bg); const n = { bg, side: hex(t.side, bg), fg: hex(t.fg, THEME.fg), mut: hex(t.mut, THEME.mut), a: hex(t.a, THEME.a) };
  if (JSON.stringify(n) === JSON.stringify(THEME)) return; THEME = n; applyTheme(); saveState();
});
ipcMain.on('tab:nav', (_e, d) => { // back / forward buttons in the title bar
  const wc = activeWC(); if (!wc) return; const hst = wc.navigationHistory;
  try { if (d === 'home') { wc.executeJavaScript("location.hash = '#/home'").catch(() => {}); return; } if (d === 'back' && hst.canGoBack()) hst.goBack(); else if (d === 'fwd' && hst.canGoForward()) hst.goForward(); } catch {}
});

// ---------- a web browser inside Milo ----------
// Its own private browser profile (separate from Milo's), with no access to Milo itself. Milo only sees a
// page when you press "Ask Milo about this page", or "Let Milo do it" to hand the job over.
let webReady = false, CLIP = null;
// Search engine for the built-in browser: the person picks it the first time they open it (Google by default)
const ENGINES = { google: ['https://www.google.com/', 'https://www.google.com/search?q='], bing: ['https://www.bing.com/', 'https://www.bing.com/search?q='], duckduckgo: ['https://duckduckgo.com/', 'https://duckduckgo.com/?q='], brave: ['https://search.brave.com/', 'https://search.brave.com/search?q='] };
let SEARCH = 'google';
const START = () => ENGINES[SEARCH][0];
ipcMain.on('web:engine', (_e, k) => { if (ENGINES[k]) SEARCH = k; });
function webSession() {
  const ses = session.fromPartition('persist:milo-web');
  if (!webReady) {
    webReady = true;
    const ok = ['fullscreen', 'clipboard-sanitized-write'];
    ses.setPermissionRequestHandler((_wc, perm, cb) => cb(ok.includes(perm)));
    ses.setPermissionCheckHandler((_wc, perm) => ok.includes(perm));
  }
  return ses;
}
const webUrl = (u) => { try { const x = new URL(String(u || '')); return /^https?:$/.test(x.protocol) && !isLocal(x.href) ? x.href : ''; } catch { return ''; } };
function webState(t) {
  const wc = t.view.webContents; let back = false, fwd = false; try { back = wc.navigationHistory.canGoBack(); fwd = wc.navigationHistory.canGoForward(); } catch {}
  return { url: t.url || '', title: t.title || '', back, fwd, loading: !!t.loading, theme: THEME };
}
function newWebTab(url, focus = true) {
  const start = webUrl(url) || START();
  const view = new WebContentsView({ webPreferences: { session: webSession(), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: true } });
  const bar = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload-webbar.js'), contextIsolation: true, nodeIntegration: false } });
  view.setBackgroundColor('#ffffff'); bar.setBackgroundColor(THEME.bg);
  const t = { id: nextId++, view, bar, title: 'New tab', url: start, hash: 'web:' + start, loading: true };
  tabs.push(t); win.contentView.addChildView(bar); win.contentView.addChildView(view);
  const wc = view.webContents; const tell = () => { try { bar.webContents.send('web', webState(t)); } catch {} };
  bar.webContents.loadFile(path.join(__dirname, 'webbar.html'));
  bar.webContents.on('did-finish-load', () => { tell(); if (!webUrl(url)) { try { bar.webContents.focus(); bar.webContents.send('focus'); } catch {} } });
  wc.loadURL(start);
  wc.on('did-start-loading', () => { t.loading = true; tell(); paintStrip(); });
  wc.on('did-stop-loading', () => { t.loading = false; tell(); paintStrip(); });
  wc.on('page-title-updated', (_e, title) => { t.title = String(title || '').slice(0, 80) || t.url; tell(); paintStrip(); });
  const nav = (_e, u) => { t.url = u; t.hash = 'web:' + u; tell(); saveState(); };
  wc.on('did-navigate', nav); wc.on('did-navigate-in-page', nav);
  wc.setWindowOpenHandler(({ url: u }) => { if (webUrl(u)) newWebTab(u); else if (/^mailto:/i.test(u)) shell.openExternal(u); return { action: 'deny' }; });
  wc.on('will-navigate', (e, u) => { if (!webUrl(u)) { e.preventDefault(); if (/^mailto:/i.test(u)) shell.openExternal(u); } });
  wc.on('will-redirect', (e, u) => { if (!webUrl(u)) e.preventDefault(); });
  wc.on('before-input-event', (e, input) => { if (keys(input)) e.preventDefault(); });
  bar.webContents.on('before-input-event', (e, input) => { if (keys(input)) e.preventDefault(); });
  wc.on('did-finish-load', () => { try { wc.setZoomLevel(ZOOM); } catch {} });
  if (focus || !active) selectTab(t.id); else { layout(); paintStrip(); }
  return t;
}
async function grab(t) { // the page's words, only when you press a Milo button
  let text = ''; try { text = await t.view.webContents.executeJavaScript('(document.body ? document.body.innerText : "")', true); } catch {}
  CLIP = { url: t.url, title: t.title, text: String(text || '').replace(/\n{3,}/g, '\n\n').slice(0, 24000), at: Date.now() };
}
ipcMain.on('web:cmd', async (e, cmd, val) => {
  const t = tabs.find((x) => x.bar && x.bar.webContents === e.sender); if (!t) return;
  const wc = t.view.webContents; const h = wc.navigationHistory;
  try {
    if (cmd === 'back' && h.canGoBack()) h.goBack();
    else if (cmd === 'fwd' && h.canGoForward()) h.goForward();
    else if (cmd === 'reload') { if (t.loading) wc.stop(); else wc.reload(); }
    else if (cmd === 'go') {
      const q = String(val || '').trim().slice(0, 2000); if (!q) return;
      let u = webUrl(q) || (!/\s/.test(q) && /^[^/]+\.[a-z]{2,}(\/|$)/i.test(q) ? webUrl('https://' + q) : '');
      if (!u) u = ENGINES[SEARCH][1] + encodeURIComponent(q);
      wc.loadURL(u); wc.focus();
    }
    else if (cmd === 'external' && webUrl(t.url)) shell.openExternal(t.url);
    else if (cmd === 'ask') { await grab(t); newTab('#/chats/new/clip'); }
    else if (cmd === 'handoff') { await grab(t); newTab('#/studio/tasks/web'); }
  } catch {}
});
ipcMain.on('tab:web', (_e, u) => newWebTab(u));
// "Restart Milo": stops Milo's engine cleanly and opens the window again (used after the icon is updated)
ipcMain.on('desk:relaunch', async (e) => { if (!tabs.some((x) => !x.bar && x.view.webContents === e.sender)) return; quitting = true; try { await post('/api/shell-quit', { 'x-milo-shell': TOKEN }); } catch {} setTimeout(() => { app.relaunch(); app.exit(0); }, 900); });
ipcMain.handle('desk:clip', (e) => {
  if (!tabs.some((x) => !x.bar && x.view.webContents === e.sender)) return null;
  const c = CLIP; CLIP = null; return c && Date.now() - c.at < 5 * 60 * 1000 ? c : null;
});

// Windows shows the taskbar icon of the program file (Electron's) unless told otherwise: use Milo's orb
// for this window and for Milo's shortcuts, all under one app id so they group as Milo.
// Rewrites the window program's own icon and name to Milo (once per icon), so Windows stops calling it
// Electron. Shows from the next time Milo opens.
function brandExe(ico) {
  if (!WIN || !ico || !ico.endsWith('.ico')) return;
  const exe = process.execPath; if (path.basename(exe).toLowerCase() !== 'milo.exe') return;
  try { fs.rmSync(exe + '.old', { force: true }); } catch {}
  const mark = path.join(app.getPath('userData'), 'exe-brand.txt'); const sig = 'v1:' + fs.statSync(ico).size;
  let was = ''; try { was = fs.readFileSync(mark, 'utf8'); } catch {} if (was === sig) return;
  setTimeout(() => {
    try {
      require('./brand-exe.js').brandFile(exe, ico, VERSION);
      fs.writeFileSync(mark, sig);
      try { spawn('ie4uinit.exe', ['-show'], { windowsHide: true, detached: true, stdio: 'ignore' }).unref(); } catch {}
      for (const t of tabs) { try { if (!t.bar) t.view.webContents.send('desk:event', { type: 'icon-ready' }); } catch {} }
    } catch (e) { try { fs.appendFileSync(LOG, `${new Date().toISOString()} icon: ${e.message}\n`); } catch {} }
  }, 6000);
}
function winIcon() {
  if (!WIN || !win) return;
  // Milo's own icon file comes with each update (desktop/shell/milo.ico). Copy it next to the install so the
  // shortcuts and Apps list use it too.
  // a new file name, so Windows can't keep showing the old icon from its cache
  const fresh = path.join(__dirname, 'milo.ico'), inst = path.resolve(APP_DIR, '..', 'milo-orb2.ico');
  try { if (fs.existsSync(fresh) && fs.existsSync(path.dirname(inst)) && (!fs.existsSync(inst) || fs.statSync(inst).size !== fs.statSync(fresh).size)) fs.copyFileSync(fresh, inst); } catch {}
  const ico = [inst, fresh, path.join(__dirname, 'icon.png')].find((p) => fs.existsSync(p));
  try { if (ico) win.setIcon(nativeImage.createFromPath(ico)); } catch {}
  try { if (ico && ico.endsWith('.ico')) win.setAppDetails({ appId: 'app.milo.desktop', appIconPath: ico, appIconIndex: 0, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: 'Milo' }); } catch {}
  let changed = false;
  try {
    const pinned = path.join(app.getPath('appData'), 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar');
    const links = [path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Milo', 'Milo.lnk'), path.join(app.getPath('desktop'), 'Milo.lnk')];
    // a Milo pinned to the taskbar keeps its own copy of the shortcut (with the old icon): fix that one too
    try { for (const f of fs.readdirSync(pinned)) if (f.toLowerCase().endsWith('.lnk')) { const full = path.join(pinned, f); try { const l = shell.readShortcutLink(full); if (l && l.target && path.resolve(l.target).toLowerCase() === path.resolve(process.execPath).toLowerCase()) links.push(full); } catch {} } } catch {}
    for (const l of links) if (fs.existsSync(l)) {
      let cur = {}; try { cur = shell.readShortcutLink(l); } catch {}
      if (cur.icon === ico && cur.appUserModelId === 'app.milo.desktop') continue;
      shell.writeShortcutLink(l, 'update', { target: process.execPath, icon: ico && ico.endsWith('.ico') ? ico : undefined, iconIndex: 0, appUserModelId: 'app.milo.desktop', description: 'Milo' }); changed = true;
    }
  } catch {}
  const mark = path.join(app.getPath('userData'), 'icon.txt'); let was = ''; try { was = fs.readFileSync(mark, 'utf8'); } catch {}
  const sig = ico && fs.existsSync(ico) ? String(fs.statSync(ico).size) : '';
  brandExe(ico);
  if (changed || (sig && was !== sig)) { try { fs.writeFileSync(mark, sig); spawn('ie4uinit.exe', ['-show'], { windowsHide: true, detached: true, stdio: 'ignore' }).unref(); } catch {} } // ask Windows to redraw icons
}
function openMain() {
  if (win) { win.show(); win.focus(); return; }
  const s = loadState(); ZOOM = Number(s.zoom) || 0;
  if (s.theme && s.theme.bg) THEME = s.theme;
  win = new BaseWindow({
    width: 1320, height: 860, minWidth: 880, minHeight: 600, ...(s.bounds || {}), show: false, title: 'Milo', icon: ICON,
    backgroundColor: THEME.bg,
    ...(MAC ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 14, y: 12 } } : { titleBarStyle: 'hidden', titleBarOverlay: { color: THEME.side, symbolColor: THEME.fg, height: BAR - 1 } })
  });
  if (s.max) win.maximize();
  winIcon();
  strip = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload-tabs.js'), contextIsolation: true, nodeIntegration: false } });
  strip.setBackgroundColor(THEME.side);
  win.contentView.addChildView(strip);
  strip.webContents.loadFile(path.join(__dirname, 'tabs.html'));
  strip.webContents.on('did-finish-load', paintStrip);
  strip.webContents.on('before-input-event', (e, input) => { if (keys(input)) e.preventDefault(); });
  const saved = (s.tabs || []).filter((x) => typeof x === 'string' && (x.startsWith('#/') || /^web:https?:\/\//i.test(x))).slice(0, 12);
  (saved.length ? saved : ['#/home']).forEach((hsh, i) => newTab(hsh, i === 0));
  if (s.active != null && tabs[s.active]) selectTab(tabs[s.active].id);
  win.on('resize', () => { layout(); saveState(); }); win.on('move', saveState);
  win.on('maximize', layout); win.on('unmaximize', layout); win.on('enter-full-screen', layout); win.on('leave-full-screen', layout);
  layout();
  const reveal = () => {
    if (!win || win.isVisible()) return;
    win.show(); win.focus(); layout();
    if (splash && !splash.isDestroyed()) { say({ out: true }); const sp = splash; setTimeout(() => { if (!sp.isDestroyed()) sp.destroy(); }, 380); }
  };
  active.view.webContents.once('did-finish-load', () => setTimeout(reveal, 300));
  setTimeout(reveal, 8000);
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault(); win.hide();
    if (!toldTray && !MAC && Notification.isSupported()) { toldTray = true; new Notification({ title: 'Milo is still running', body: 'Milo keeps working for your phone and scheduled jobs. Open it from the tray, or right-click the tray icon to quit.', icon: ICON }).show(); }
  });
  win.on('closed', () => { win = null; strip = null; tabs.length = 0; active = null; });
}

function makeTray() {
  try {
    const img = nativeImage.createFromPath(path.join(__dirname, MAC ? 'trayTemplate.png' : 'tray.png'));
    if (MAC) { try { img.addRepresentation({ scaleFactor: 2, buffer: fs.readFileSync(path.join(__dirname, 'trayTemplate-2x.png')) }); } catch {} img.setTemplateImage(true); }
    tray = new Tray(img.isEmpty() ? nativeImage.createFromPath(ICON).resize({ width: 18, height: 18 }) : img);
    tray.setToolTip('Milo');
    const menu = () => Menu.buildFromTemplate([
      { label: 'Open Milo', click: openMain },
      { type: 'separator' },
      { label: 'Quit Milo', click: () => app.quit() }
    ]);
    tray.setContextMenu(menu());
    tray.on('click', () => { if (!MAC) openMain(); });
    tray.on('right-click', () => tray.setContextMenu(menu()));
  } catch {}
}

function makeMenu() {
  if (!MAC) { Menu.setApplicationMenu(null); return; }
  const go = (h) => { openMain(); const wc = activeWC(); if (wc) wc.executeJavaScript(`location.hash=${JSON.stringify(h)}`).catch(() => {}); };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Milo', submenu: [{ label: 'About Milo', click: () => dialog.showMessageBox({ title: 'Milo', message: 'Milo', detail: `Version ${VERSION}\nYour AI, on your computer.`, icon: nativeImage.createFromPath(ICON) }) }, { type: 'separator' }, { label: 'Settings…', accelerator: 'Cmd+,', click: () => go('#/settings') }, { type: 'separator' }, { role: 'hide', label: 'Hide Milo' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit', label: 'Quit Milo' }] },
    { label: 'File', submenu: [{ label: 'New Tab', accelerator: 'Cmd+T', click: () => { openMain(); newTab('#/home'); } }, { label: 'Close Tab', accelerator: 'Cmd+W', click: () => { if (active) closeTab(active.id); } }] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ label: 'Reload', accelerator: 'Cmd+R', click: () => { const wc = activeWC(); if (wc) wc.reload(); } }, { type: 'separator' }, { label: 'Actual Size', accelerator: 'Cmd+0', click: () => zoom(0) }, { label: 'Zoom In', accelerator: 'Cmd+Plus', click: () => zoom(1) }, { label: 'Zoom Out', accelerator: 'Cmd+-', click: () => zoom(-1) }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
    { role: 'help', submenu: [{ label: 'How to use Milo', click: () => go('#/help') }, { label: 'Run setup again', click: () => go('#/setup/ai') }] }
  ]));
}

// ---------- what the Milo window may ask for ----------
function permissions() {
  const ok = ['media', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'display-capture', 'speaker-selection'];
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, d) => cb(isLocal((d && d.requestingUrl) || wc.getURL()) && ok.includes(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm, origin) => isLocal(origin || (wc && wc.getURL()) || '') && ok.includes(perm));
  session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
    desktopCapturer.getSources({ types: ['screen'] }).then((s) => cb(s[0] ? { video: s[0] } : {})).catch(() => cb({}));
  });
}
const PANES = MAC ? {
  files: 'x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles',
  photos: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Photos',
  mic: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone',
  screen: 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
  control: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
  notifications: 'x-apple.systempreferences:com.apple.preference.notifications'
} : WIN ? { mic: 'ms-settings:privacy-microphone', notifications: 'ms-settings:notifications', startup: 'ms-settings:startupapps', screen: 'ms-settings:privacy-graphicscaptureprogrammatic' } : {};
ipcMain.handle('desk:status', () => {
  const st = { platform: process.platform, version: VERSION, loginItem: app.getLoginItemSettings().openAtLogin, panes: Object.keys(PANES) };
  if (MAC) {
    try { st.mic = systemPreferences.getMediaAccessStatus('microphone'); } catch {}
    try { st.screen = systemPreferences.getMediaAccessStatus('screen'); } catch {}
    try { st.control = systemPreferences.isTrustedAccessibilityClient(false) ? 'granted' : 'not-determined'; } catch {}
    try { fs.readdirSync(path.join(os.homedir(), 'Library', 'Safari')); st.files = 'granted'; } catch { st.files = 'not-determined'; }
  }
  return st;
});
ipcMain.handle('desk:login', (_e, on) => { app.setLoginItemSettings({ openAtLogin: !!on, openAsHidden: true }); return app.getLoginItemSettings().openAtLogin; });
ipcMain.handle('desk:pane', async (_e, k) => {
  // macOS only lists an app under Screen Recording once it has asked to see the screen. Ask first (macOS shows its own
  // prompt and adds Milo to the list), then open the list so the switch is right there.
  if (MAC && k === 'screen') { try { await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } }); } catch {} }
  if (PANES[k]) shell.openExternal(PANES[k]); return !!PANES[k];
});
// Where a Milo page sits on the screen, so the desktop orb can fly over and point at something on it.
ipcMain.handle('desk:origin', (e) => { try { const t = tabs.find((x) => x.view.webContents === e.sender); if (!t || !win) return null; const c = win.getContentBounds(), v = t.view.getBounds(); return { x: c.x + v.x, y: c.y + v.y, zoom: t.view.webContents.getZoomFactor() }; } catch { return null; } });
ipcMain.handle('desk:mic', async () => { if (MAC) { try { return await systemPreferences.askForMediaAccess('microphone'); } catch { return false; } } return true; });
ipcMain.handle('desk:control', () => { if (MAC) { try { return systemPreferences.isTrustedAccessibilityClient(true); } catch { return false; } } return true; });
ipcMain.handle('desk:reveal', () => { // shows the Milo app in Finder so it can be dragged into the Privacy list
  const bundle = MAC ? process.execPath.replace(/\/Contents\/MacOS\/[^/]+$/, '') : process.execPath; shell.showItemInFolder(bundle); return true;
});
// One notification per message: every open tab may ask, and the same news may be repeated; show it once (per hour).
const SAID = new Map();
ipcMain.handle('desk:notify', (_e, t, b) => { const txt = String(t) + '|' + String(b); const v = (txt.match(/\b\d+\.\d+\.\d+\b/) || [''])[0];
  // Anything about updates is one notification per version (ready, downloading, installed… are all the same news)
  const k = /updat|new version|restart/i.test(txt) || v ? 'update:' + v : txt; if (Date.now() - (SAID.get(k) || 0) < (k.startsWith('update:') ? 6 * 3600e3 : 3600e3)) return true; SAID.set(k, Date.now()); if (Notification.isSupported()) new Notification({ title: String(t || 'Milo').slice(0, 80), body: String(b || '').slice(0, 300), icon: ICON }).show(); return true; });
ipcMain.on('splash', async (_e, m) => {
  if (m === 'quit') { quitting = true; app.quit(); }
  else if (m === 'log') shell.openPath(LOG);
  else if (m === 'retry') { say({ text: 'Starting Milo…', error: false }); boot(); }
});

// ---------- start ----------
async function boot() {
  const t0 = Date.now();
  if (!(await ping())) {
    say({ text: 'Starting Milo…' });
    if (!startServer()) return;
    const slow = setTimeout(() => say({ text: 'Getting everything ready. The first start takes a little longer…' }), 6000);
    const up = await waitUp(120000); clearTimeout(slow);
    if (!up) { if (!quitting) fail('Milo didn’t start. Press Try again, or Show details to see why.'); return; }
  }
  if (HIDDEN) return; // started with the computer: stay in the tray / menu bar until opened
  say({ text: 'Opening Milo…' });
  await new Promise((r) => setTimeout(r, Math.max(0, 1400 - (Date.now() - t0)))); // let the loading screen be seen
  openMain();
}

// Opened again (the Milo shortcut, or the desktop orb asking for a page): bring the window up, and if a page
// was asked for, open it in a tab (or switch to the tab already showing it).
app.on('second-instance', (_e, argv) => {
  if (!(child || !ours)) return;
  const a = (argv || []).find((x) => String(x).startsWith('--milo-open='));
  const hash = a ? String(a).slice('--milo-open='.length) : '';
  openMain();
  if (hash && /^#\/[\w\/\-]{0,200}$/.test(hash)) setTimeout(() => {
    try { const same = tabs.find((t) => !t.bar && t.view.webContents.getURL().endsWith('/' + hash)); if (same) { active = same; layout(); paintStrip(); } else newTab(hash, true); } catch {}
  }, win ? 0 : 1200);
});
app.on('activate', () => { if (!quitting) openMain(); });
app.on('window-all-closed', () => {}); // stay in the tray / menu bar
app.on('before-quit', async (e) => {
  if (child && !e.defaultPrevented && !app._stopping) { e.preventDefault(); app._stopping = true; quitting = true; saveState(); await stopServer(); app.quit(); }
  quitting = true;
});
// Windows names a notification after the Start menu shortcut that carries the app's ID. Without it, it says
// "Electron". So the Milo shortcuts get the ID (and keep everything else).
function brandShortcuts() {
  if (!WIN) return;
  // Windows also reads the app's name for notifications from this registry entry (no admin needed)
  try {
    const ico = path.join(path.dirname(path.dirname(process.execPath)), 'milo.ico');
    const key = 'HKCU\\Software\\Classes\\AppUserModelId\\app.milo.desktop';
    require('child_process').spawnSync('reg', ['add', key, '/v', 'DisplayName', '/t', 'REG_SZ', '/d', 'Milo', '/f'], { windowsHide: true });
    if (fs.existsSync(ico)) require('child_process').spawnSync('reg', ['add', key, '/v', 'IconUri', '/t', 'REG_SZ', '/d', ico, '/f'], { windowsHide: true });
  } catch {}
  try {
    const ico = path.join(path.dirname(path.dirname(process.execPath)), 'milo.ico');
    const lnks = [path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Milo', 'Milo.lnk'), path.join(app.getPath('desktop'), 'Milo.lnk')];
    for (const l of lnks) {
      if (fs.existsSync(l)) shell.writeShortcutLink(l, 'update', { appUserModelId: 'app.milo.desktop' });
      else if (l === lnks[0]) { fs.mkdirSync(path.dirname(l), { recursive: true }); shell.writeShortcutLink(l, 'create', { target: process.execPath, appUserModelId: 'app.milo.desktop', description: 'Milo', ...(fs.existsSync(ico) ? { icon: ico, iconIndex: 0 } : {}) }); }
    }
  } catch {}
}
app.whenReady().then(() => {
  brandShortcuts();
  if (MAC && app.dock) { try { app.dock.setIcon(path.join(__dirname, 'icon-mac.png')); } catch {} }
  makeMenu(); permissions(); makeTray();
  if (!HIDDEN) showSplash();
  setTimeout(boot, 200);
});
