// Milo's desktop orb. A small, frameless, see-through window that stays on top of every app.
// It talks only to Milo on this computer (MILO_URL), signing requests with its own private key.
const { app, BrowserWindow, ipcMain, screen, desktopCapturer, globalShortcut, Menu, shell, session } = require('electron');
const path = require('path');
const fs = require('fs');

const URL0 = process.env.MILO_URL || 'http://127.0.0.1:4777';
const KEY = process.env.MILO_BUDDY_KEY || '';
const ORB = 96;            // the orb window when it's just the orb
const BIG = { w: 380, h: 460 }; // with the speech bubble open
let win = null, big = false, watch = null, full = null;

if (!app.requestSingleInstanceLock()) app.quit();
app.setName('Milo');

const posFile = () => path.join(app.getPath('userData'), 'orb-position.json');
const loadPos = () => { try { return JSON.parse(fs.readFileSync(posFile(), 'utf8')); } catch { return null; } };
const savePos = () => { try { const b = win.getBounds(); const p = big ? { x: b.x + b.width - ORB, y: b.y + b.height - ORB } : { x: b.x, y: b.y }; fs.writeFileSync(posFile(), JSON.stringify(p)); } catch {} };
function clamp(b) {
  const wa = screen.getDisplayMatching(b).workArea;
  return { ...b, x: Math.min(Math.max(b.x, wa.x), wa.x + wa.width - b.width), y: Math.min(Math.max(b.y, wa.y), wa.y + wa.height - b.height) };
}

function create() {
  const wa = screen.getPrimaryDisplay().workArea;
  const p = loadPos() || { x: wa.x + wa.width - ORB - 24, y: wa.y + wa.height - ORB - 24 };
  win = new BrowserWindow({
    ...clamp({ x: p.x, y: p.y, width: ORB, height: ORB }), frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, fullscreenable: false, maximizable: false, minimizable: false, title: 'Milo',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false }
  });
  win.setAlwaysOnTop(true, 'floating');
  try { win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch {}
  win.loadFile(path.join(__dirname, 'orb.html'));
  win.on('moved', savePos);
}

// Grow into the speech bubble (or shrink back), keeping the orb where it was on screen.
function setBig(on) {
  if (!win || on === big) return;
  const b = win.getBounds();
  const orbX = big ? b.x + b.width - ORB : b.x, orbY = big ? b.y + b.height - ORB : b.y;
  big = on;
  const nb = on ? { x: orbX + ORB - BIG.w, y: orbY + ORB - BIG.h, width: BIG.w, height: BIG.h } : { x: orbX, y: orbY, width: ORB, height: ORB };
  win.setBounds(clamp(nb));
  win.webContents.send('size', { big, orbRight: true });
}

// Talk to Milo.
async function api(method, p, body) {
  const r = await fetch(URL0 + p, { method, headers: { 'x-milo-buddy': KEY, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Milo answered ' + r.status);
  return j;
}

// Live updates from Milo (answers, notices, finished steps).
async function listen() {
  for (;;) {
    try {
      const r = await fetch(URL0 + '/api/events', { headers: { 'x-milo-buddy': KEY } });
      if (!r.ok) throw new Error('events ' + r.status);
      const dec = new TextDecoder(); let buf = '';
      for await (const chunk of r.body) {
        buf += dec.decode(chunk, { stream: true }); let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = (block.match(/^event: (.*)$/m) || [])[1]; const data = (block.match(/^data: (.*)$/m) || [])[1];
          if (ev && data && win) { try { win.webContents.send('event', { type: ev, data: JSON.parse(data) }); } catch {} }
        }
      }
    } catch {}
    if (win) win.webContents.send('event', { type: 'offline', data: {} });
    await new Promise((r) => setTimeout(r, 4000));
  }
}

// Screenshots of the screen the orb is on. The first time, the computer asks you to allow screen recording.
async function shot(width = 1280) {
  const d = win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
  const ratio = d.size.height / d.size.width;
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width, height: Math.round(width * ratio) } });
  const s = sources.find((x) => String(x.display_id) === String(d.id)) || sources[0];
  return s ? s.thumbnail : null;
}
const sig = (img) => { const b = img.resize({ width: 32, height: 18 }).toBitmap(); const out = new Uint8Array(576); for (let i = 0; i < 576; i++) out[i] = (b[i * 4] + b[i * 4 + 1] + b[i * 4 + 2]) / 3; return out; };
const changed = (a, b) => { if (!a || !b) return true; let t = 0; for (let i = 0; i < a.length; i++) t += Math.abs(a[i] - b[i]); return t / a.length > 3; };

ipcMain.handle('api', (_e, { method, path: p, body }) => api(method, p, body));
ipcMain.handle('sound', async () => { // your own orb sound, if you uploaded one
  try { const r = await fetch(URL0 + '/api/orb-sound', { headers: { 'x-milo-buddy': KEY } }); if (!r.ok) return ''; return 'data:' + (r.headers.get('content-type') || 'audio/mpeg') + ';base64,' + Buffer.from(await r.arrayBuffer()).toString('base64'); } catch { return ''; }
});
ipcMain.handle('big', (_e, on) => setBig(!!on));
ipcMain.handle('move', (_e, { dx, dy }) => { const b = win.getBounds(); win.setBounds(clamp({ ...b, x: b.x + dx, y: b.y + dy })); });
ipcMain.handle('moved', () => savePos());
ipcMain.handle('shot', async () => { const img = await shot(1280); return img && !img.isEmpty() ? 'data:image/jpeg;base64,' + img.toJPEG(62).toString('base64') : ''; });
// Watching: a screenshot every half second, keeping only the ones where something changed.
ipcMain.handle('watch-start', () => {
  if (watch) return; watch = { frames: [], last: null, start: Date.now(), busy: false };
  watch.timer = setInterval(async () => {
    if (!watch || watch.busy) return; watch.busy = true;
    try { const img = await shot(960); if (img && !img.isEmpty()) { const s = sig(img); if (changed(s, watch.last)) { watch.last = s; watch.frames.push('data:image/jpeg;base64,' + img.toJPEG(55).toString('base64')); if (watch.frames.length > 400) watch.frames.shift(); } } } catch {}
    if (watch) { watch.busy = false; if (win) win.webContents.send('watching', { shots: watch.frames.length, seconds: Math.round((Date.now() - watch.start) / 1000) }); }
  }, 500);
});
ipcMain.handle('watch-stop', () => {
  if (!watch) return { frames: [], seconds: 0 };
  clearInterval(watch.timer); const fr = watch.frames, seconds = (Date.now() - watch.start) / 1000; watch = null;
  const n = Math.min(16, fr.length);
  return { frames: n ? Array.from({ length: n }, (_, i) => fr[Math.round(i * (fr.length - 1) / Math.max(1, n - 1))]) : [], seconds };
});
// The full Milo app in its own window, signed in as you (the orb asks Milo for a session).
async function openFull(hash) {
  try {
    if (!full || full.isDestroyed()) {
      const { token } = await api('POST', '/api/buddy/session');
      await session.defaultSession.cookies.set({ url: URL0, name: 'jsid', value: token, httpOnly: true, sameSite: 'strict', expirationDate: Date.now() / 1000 + 30 * 86400 });
      full = new BrowserWindow({ width: 1280, height: 860, minWidth: 380, minHeight: 500, title: 'Milo', backgroundColor: '#04080B', autoHideMenuBar: true, webPreferences: { contextIsolation: true, nodeIntegration: false } });
      full.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
    }
    await full.loadURL(URL0 + '/' + (hash || ''));
    full.show(); full.focus();
  } catch { shell.openExternal(URL0 + '/' + (hash || '')); }
}
ipcMain.handle('open-milo', (_e, hash) => openFull(hash));
ipcMain.handle('menu', () => {
  Menu.buildFromTemplate([
    { label: 'Open Milo', click: () => openFull('') },
    { label: 'Open Milo in my browser', click: () => shell.openExternal(URL0) },
    { label: 'Put the orb back in the corner', click: () => { const wa = screen.getPrimaryDisplay().workArea; setBig(false); win.setBounds({ x: wa.x + wa.width - ORB - 24, y: wa.y + wa.height - ORB - 24, width: ORB, height: ORB }); savePos(); } },
    { label: 'Hide for an hour', click: () => { win.hide(); setTimeout(() => win && win.showInactive(), 3600e3); } },
    { type: 'separator' },
    { label: 'Close the orb', click: () => app.quit() }
  ]).popup({ window: win });
});

app.whenReady().then(() => {
  // Microphone for push-to-talk, only for the orb's own page.
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media' && wc === (win && win.webContents)));
  create();
  listen();
  // Push to talk from anywhere: Ctrl+Shift+Space (Cmd+Shift+Space on a Mac). Press once to talk, again to send.
  globalShortcut.register('CommandOrControl+Shift+Space', () => { if (win) { win.showInactive(); win.webContents.send('ptt'); } });
  globalShortcut.register('CommandOrControl+Shift+M', () => { if (win) { win.show(); win.focus(); win.webContents.send('open'); } });
});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
