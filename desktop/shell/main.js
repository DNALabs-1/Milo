// Milo's own app window. Opens a branded loading screen, starts Milo on this computer (no browser),
// then shows Milo in its own window. Closing the window keeps Milo running in the tray / menu bar so your
// phone and scheduled jobs keep working; "Quit Milo" stops everything.
// Started by the Milo app (Mac) or the Milo shortcut (Windows). It only ever talks to Milo on this computer.
const { app, BrowserWindow, nativeTheme, Tray, Menu, shell, ipcMain, nativeImage, session, desktopCapturer, systemPreferences, dialog, Notification } = require('electron');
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
      if (startServer()) waitUp(90000).then((up) => { restarting = false; if (up && win) win.reload(); });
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
function saveState() { try { if (!win || win.isMinimized()) return; fs.writeFileSync(STATE, JSON.stringify({ bounds: win.getNormalBounds(), max: win.isMaximized() })); } catch {} }

function openMain() {
  if (win) { win.show(); win.focus(); return; }
  const s = loadState();
  win = new BrowserWindow({
    width: 1320, height: 860, minWidth: 880, minHeight: 600, ...(s.bounds || {}), show: false, title: 'Milo', icon: ICON,
    backgroundColor: '#04080B', autoHideMenuBar: true,
    ...(MAC ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 14, y: 11 } } : { titleBarStyle: 'hidden', titleBarOverlay: { color: '#04080B', symbolColor: '#B5D9D4', height: 35 } }),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: true }
  });
  if (s.max) win.maximize();
  win.loadURL(ORIGIN + '/');
  const reveal = () => {
    if (!win || win.isVisible()) return;
    win.show(); win.focus();
    if (splash && !splash.isDestroyed()) { say({ out: true }); const sp = splash; setTimeout(() => { if (!sp.isDestroyed()) sp.destroy(); }, 380); }
  };
  win.once('ready-to-show', () => setTimeout(reveal, 250));
  setTimeout(reveal, 8000);
  win.on('page-title-updated', (e) => { e.preventDefault(); win.setTitle('Milo'); });
  ['resize', 'move'].forEach((ev) => win.on(ev, saveState));
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault(); win.hide();
    if (!toldTray && !MAC && Notification.isSupported()) { toldTray = true; new Notification({ title: 'Milo is still running', body: 'Milo keeps working for your phone and scheduled jobs. Open it from the tray, or right-click the tray icon to quit.', icon: ICON }).show(); }
  });
  win.on('closed', () => { win = null; });
  // links: Milo's own pages open in Milo; everything else opens in your normal browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isLocal(url)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: '#04080B', icon: ICON, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true } } };
    if (/^(https?|mailto|x-apple\.systempreferences|ms-settings):/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!isLocal(url)) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  win.webContents.on('render-process-gone', () => { if (!quitting && win) setTimeout(() => win && win.reload(), 800); });
  win.webContents.on('did-fail-load', (_e, code) => { if (code === -3 || quitting) return; setTimeout(() => { if (win && !restarting) win.loadURL(ORIGIN + '/'); }, 1500); });
}

function makeTray() {
  try {
    const img = nativeImage.createFromPath(path.join(__dirname, MAC ? 'trayTemplate.png' : 'tray.png'));
    if (MAC) img.setTemplateImage(true);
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
  const go = (h) => { openMain(); if (win) win.webContents.executeJavaScript(`location.hash=${JSON.stringify(h)}`).catch(() => {}); };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Milo', submenu: [{ label: 'About Milo', click: () => dialog.showMessageBox({ title: 'Milo', message: 'Milo', detail: `Version ${VERSION}\nYour AI, on your computer.`, icon: nativeImage.createFromPath(ICON) }) }, { type: 'separator' }, { label: 'Settings…', accelerator: 'Cmd+,', click: () => go('#/settings') }, { type: 'separator' }, { role: 'hide', label: 'Hide Milo' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit', label: 'Quit Milo' }] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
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
