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
const HIDDEN = process.argv.includes('--hidden');
let splash = null, win = null, tray = null, child = null, ours = false, quitting = false, toldTray = false, restarting = false;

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
      restarting = true;
      if (startServer()) waitUp(90000).then((up) => { restarting = false; if (up && win) reloadAll(); });
      return;
    }
    if (code === 0) { quitting = true; app.quit(); return; } // "Quit Milo" from inside Milo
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
function saveState() { try { if (!win || win.isMinimized() || win.isDestroyed()) return; fs.writeFileSync(STATE, JSON.stringify({ bounds: win.getNormalBounds(), max: win.isMaximized(), tabs: tabs.map((t) => t.hash), active: tabs.indexOf(active), zoom: ZOOM })); } catch {} }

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
  for (const t of tabs) t.view.setBounds(t === active ? { x: 0, y: BAR, width: w, height: Math.max(0, h - BAR) } : { x: 0, y: BAR, width: 0, height: 0 });
}
function paintStrip() {
  if (!strip) return;
  strip.webContents.send('tabs', { tabs: tabs.map((t) => ({ id: t.id, title: t.title || 'Milo', icon: t.icon || '', loading: !!t.loading })), active: active && active.id, mac: MAC });
  saveState();
}
function newTab(hash = '#/home', focus = true) {
  const view = new WebContentsView({ webPreferences: contentPrefs() });
  view.setBackgroundColor('#04080B');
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
ipcMain.on('tab:new', (_e, hash) => newTab(typeof hash === 'string' && hash.startsWith('#/') ? hash : '#/home'));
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

// Windows shows the taskbar icon of the program file (Electron's) unless told otherwise: use Milo's orb
// for this window and for Milo's shortcuts, all under one app id so they group as Milo.
function winIcon() {
  if (!WIN || !win) return;
  const ico = [path.resolve(APP_DIR, '..', 'milo.ico'), path.join(__dirname, 'icon.png')].find((p) => fs.existsSync(p));
  try { if (ico) win.setIcon(nativeImage.createFromPath(ico)); } catch {}
  try { if (ico && ico.endsWith('.ico')) win.setAppDetails({ appId: 'app.milo.desktop', appIconPath: ico, appIconIndex: 0, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: 'Milo' }); } catch {}
  try {
    const links = [path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Milo', 'Milo.lnk'), path.join(app.getPath('desktop'), 'Milo.lnk')];
    for (const l of links) if (fs.existsSync(l)) shell.writeShortcutLink(l, 'update', { target: process.execPath, icon: ico && ico.endsWith('.ico') ? ico : undefined, iconIndex: 0, appUserModelId: 'app.milo.desktop', description: 'Milo' });
  } catch {}
}
function openMain() {
  if (win) { win.show(); win.focus(); return; }
  const s = loadState(); ZOOM = Number(s.zoom) || 0;
  win = new BaseWindow({
    width: 1320, height: 860, minWidth: 880, minHeight: 600, ...(s.bounds || {}), show: false, title: 'Milo', icon: ICON,
    backgroundColor: '#04080B',
    ...(MAC ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 14, y: 12 } } : { titleBarStyle: 'hidden', titleBarOverlay: { color: '#04080B', symbolColor: '#B5D9D4', height: BAR - 1 } })
  });
  if (s.max) win.maximize();
  winIcon();
  strip = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload-tabs.js'), contextIsolation: true, nodeIntegration: false } });
  strip.setBackgroundColor('#04080B');
  win.contentView.addChildView(strip);
  strip.webContents.loadFile(path.join(__dirname, 'tabs.html'));
  strip.webContents.on('did-finish-load', paintStrip);
  strip.webContents.on('before-input-event', (e, input) => { if (keys(input)) e.preventDefault(); });
  const saved = (s.tabs || []).filter((x) => typeof x === 'string' && x.startsWith('#/')).slice(0, 12);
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
ipcMain.handle('desk:pane', (_e, k) => { if (PANES[k]) shell.openExternal(PANES[k]); return !!PANES[k]; });
ipcMain.handle('desk:mic', async () => { if (MAC) { try { return await systemPreferences.askForMediaAccess('microphone'); } catch { return false; } } return true; });
ipcMain.handle('desk:control', () => { if (MAC) { try { return systemPreferences.isTrustedAccessibilityClient(true); } catch { return false; } } return true; });
ipcMain.handle('desk:reveal', () => { // shows the Milo app in Finder so it can be dragged into the Privacy list
  const bundle = MAC ? process.execPath.replace(/\/Contents\/MacOS\/[^/]+$/, '') : process.execPath; shell.showItemInFolder(bundle); return true;
});
ipcMain.handle('desk:notify', (_e, t, b) => { if (Notification.isSupported()) new Notification({ title: String(t || 'Milo').slice(0, 80), body: String(b || '').slice(0, 300), icon: ICON }).show(); return true; });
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

app.on('second-instance', () => { if (child || !ours) openMain(); });
app.on('activate', () => { if (!quitting) openMain(); });
app.on('window-all-closed', () => {}); // stay in the tray / menu bar
app.on('before-quit', async (e) => {
  if (child && !e.defaultPrevented && !app._stopping) { e.preventDefault(); app._stopping = true; quitting = true; saveState(); await stopServer(); app.quit(); }
  quitting = true;
});
app.whenReady().then(() => {
  if (MAC && app.dock) { try { app.dock.setIcon(path.join(__dirname, 'icon-mac.png')); } catch {} }
  makeMenu(); permissions(); makeTray();
  if (!HIDDEN) showSplash();
  setTimeout(boot, 200);
});
