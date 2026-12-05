// Milo's desktop orb. A small, frameless, see-through window that stays on top of every app.
// It talks only to Milo on this computer (MILO_URL), signing requests with its own private key.
const { app, BrowserWindow, ipcMain, screen, desktopCapturer, globalShortcut, Menu, shell, session } = require('electron');
const path = require('path');
const fs = require('fs');

const URL0 = process.env.MILO_URL || 'http://127.0.0.1:4777';
const KEY = process.env.MILO_BUDDY_KEY || '';
let ORB = 96;              // the orb window when it's just the orb (you can resize it from the orb's bubble)
const BIG = { w: 380, h: 460 }; // with the speech bubble open (bigger if you pick a bigger chat)
const CHAT = { normal: { w: 380, h: 460 }, large: { w: 560, h: 680 }, huge: { w: 780, h: 900 } };
let win = null, big = false, watch = null, full = null;

// Only one orb at a time. If it's already running, the new copy says so and closes, and the one that's
// there comes to the front.
if (!app.requestSingleInstanceLock()) { console.log('MILO-ORB-ALREADY-RUNNING'); app.exit(3); }
app.on('second-instance', () => { try { if (win) { win.showInactive(); win.moveTop(); } } catch {} });
app.setName('Milo');
if (process.platform === 'win32') app.setAppUserModelId('app.milo.desktop'); // notifications say Milo, not Electron

const posFile = () => path.join(app.getPath('userData'), 'orb-position.json');
const loadPos = () => { try { return JSON.parse(fs.readFileSync(posFile(), 'utf8')); } catch { return null; } };
const sizeFile = () => path.join(app.getPath('userData'), 'orb-size.json');
function loadSize() { try { const n = JSON.parse(fs.readFileSync(sizeFile(), 'utf8')).size; return n >= 56 && n <= 260 ? n : 96; } catch { return 96; } }
const savePos = () => { if (typeof R !== 'undefined' && R.mode !== 'float') return; try { const p = orbSpot(win.getBounds()); fs.writeFileSync(posFile(), JSON.stringify(p)); } catch {} };
function clamp(b) {
  const wa = screen.getDisplayMatching(b).workArea;
  return { ...b, x: Math.min(Math.max(b.x, wa.x), wa.x + wa.width - b.width), y: Math.min(Math.max(b.y, wa.y), wa.y + wa.height - b.height) };
}

function create() {
  ORB = loadSize();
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
  win.webContents.on('did-finish-load', () => win.webContents.send('zoom', ORB / 96));
}

// Grow into the speech bubble (or shrink back). The orb stays exactly where it is on screen: the chat opens on
// whichever side has room (up-left by default; to the right or below near the screen's edges).
// The window is see-through for the moment it changes size, so Windows never flashes a black box.
let SIDE = { left: false, top: false };
function orbSpot(b) { return big ? { x: SIDE.left ? b.x : b.x + b.width - ORB, y: SIDE.top ? b.y : b.y + b.height - ORB } : { x: b.x, y: b.y }; }
function bigBounds(o) {
  const wa = screen.getDisplayNearestPoint({ x: o.x + ORB / 2, y: o.y + ORB / 2 }).workArea;
  const bh = Math.min(BIG.h - 96 + ORB, wa.height), bw = Math.min(Math.max(BIG.w, ORB + 40), wa.width);
  const left = o.x + ORB - bw < wa.x, top = o.y + ORB - bh < wa.y; // not enough room up-left: open the other way
  return { side: { left, top }, b: { x: left ? o.x : o.x + ORB - bw, y: top ? o.y : o.y + ORB - bh, width: bw, height: bh } };
}
const paint = () => new Promise((r) => setTimeout(r, 60));
async function setBig(on, instant) {
  if (!win || on === big) return;
  const o = orbSpot(win.getBounds());
  let nb; if (on) { const g = bigBounds(o); SIDE = g.side; nb = g.b; } else nb = { x: o.x, y: o.y, width: ORB, height: ORB };
  if (instant) { big = on; win.webContents.send('size', { big, left: SIDE.left, top: SIDE.top }); win.setBounds(clamp(nb)); return; } // it's about to move anyway
  try { win.setOpacity(0); } catch {}
  big = on;
  win.webContents.send('size', { big, left: SIDE.left, top: SIDE.top });
  await paint();
  win.setBounds(clamp(nb));
  await paint();
  try { win.setOpacity(1); } catch {}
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
          if (ev === 'buddy-quit') { app.quit(); return; } // turned off in Milo
          if (ev === 'orb-point') { try { pointAt(JSON.parse(data)); } catch {} }
          if (ev === 'orb-show' && win) { untuck(); win.showInactive(); win.webContents.send('open'); } // the orb next to Milo's name: bring it back
          if (ev && data && win) { try { win.webContents.send('event', { type: ev, data: JSON.parse(data) }); } catch {} }
        }
      }
    } catch {}
    if (win) win.webContents.send('event', { type: 'offline', data: {} });
    await new Promise((r) => setTimeout(r, 4000));
  }
}

// Screenshots of the screen the orb is on. The first time, the computer asks you to allow screen recording.
// A screenshot without Milo in it: the orb (and its open chat) goes see-through for a moment, then comes back,
// so the chat stays open while you talk.
async function shotHidden(width) {
  const op = win ? win.getOpacity() : 1;
  try { if (win) win.setOpacity(0); await new Promise((r) => setTimeout(r, 140)); return await shot(width); }
  finally { try { if (win) win.setOpacity(op || 1); } catch {} }
}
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
// A web page you're being walked through (only http and https links), in your usual browser.
ipcMain.handle('open-url', (_e, u) => { try { const x = new URL(String(u)); if (x.protocol === 'https:' || x.protocol === 'http:') require('electron').shell.openExternal(x.href); } catch {} });
ipcMain.handle('chat-size', async (_e, k) => { const c = CHAT[k] || CHAT.normal; const wa = screen.getPrimaryDisplay().workArea; BIG.w = Math.min(c.w, wa.width - 20); BIG.h = Math.min(c.h, wa.height - 20); if (big && win) { const g = bigBounds(orbSpot(win.getBounds())); SIDE = g.side; try { win.setOpacity(0); } catch {} win.webContents.send('size', { big, left: SIDE.left, top: SIDE.top }); await paint(); win.setBounds(clamp(g.b)); await paint(); try { win.setOpacity(1); } catch {} } });
// Resizing: the orb (or character) grows from its bottom-right corner, which stays put.
ipcMain.handle('orb-size', (_e, n) => {
  n = Math.round(Math.min(260, Math.max(56, Number(n) || 96))); if (!win) return ORB;
  if (big) setBig(false, true);
  const b = win.getBounds(); const nb = clamp({ x: b.x + b.width - n, y: b.y + b.height - n, width: n, height: n });
  ORB = n; win.setBounds(nb); win.webContents.send('zoom', n / 96);
  clearTimeout(global.__sz); global.__sz = setTimeout(() => { try { fs.writeFileSync(sizeFile(), JSON.stringify({ size: ORB })); } catch {} savePos(); }, 400);
  return ORB;
});
ipcMain.handle('orb-size-get', () => ORB);
ipcMain.handle('move', (_e, { dx, dy }) => { R.held = Date.now() + 15000; const b = win.getBounds(); win.setBounds(clamp({ ...b, x: b.x + dx, y: b.y + dy })); });
ipcMain.handle('moved', () => savePos());
// "Where do I click?": a sharp screenshot of the screen the orb is on, sent to Milo with what you're trying to
// do; the answer comes back as a box on the screenshot, which is turned into a spot on your screen to point at.
ipcMain.handle('locate', async (_e, { goal, history, notes }) => {
  const d = win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
  const W = Math.min(1920, Math.round(d.size.width * Math.min(d.scaleFactor || 1, 1.5)));
  hideMark(); const img = await shotHidden(W); if (!img || img.isEmpty()) return { error: 'I couldn’t take a screenshot. Allow screen recording for Milo, then try again.' };
  const sz = img.getSize();
  let r; try { r = await api('POST', '/api/orb/locate', { image: 'data:image/jpeg;base64,' + img.toJPEG(72).toString('base64'), w: sz.width, h: sz.height, goal, history, notes }); } catch (e) { return { error: e.message || 'Milo didn’t answer.' }; }
  if (!r || r.error) return r || { error: 'Milo didn’t answer.' };
  if (r.found) { const k = d.bounds.width / sz.width; pointAt({ x: d.bounds.x + r.x * k, y: d.bounds.y + r.y * k, w: r.w * k, h: r.h * k }, { guide: true }); await new Promise((z) => setTimeout(z, 480)); }
  return r;
});
ipcMain.handle('shot', async () => { const img = await shotHidden(1280); return img && !img.isEmpty() ? 'data:image/jpeg;base64,' + img.toJPEG(62).toString('base64') : ''; });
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
  // Inside Milo's desktop app: open the page as a tab in Milo's own window (not a separate window).
  if (process.env.MILO_SHELL === '1') {
    try { const h = '#/' + String(hash || '').replace(/^#?\/?/, ''); require('child_process').spawn(process.execPath, ['--milo-open=' + h], { detached: true, stdio: 'ignore', env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^ELECTRON_RUN_AS_NODE$/i.test(k))) }).unref(); return; } catch {}
  }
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
    { label: 'Put the orb back in the corner', click: () => { const wa = screen.getPrimaryDisplay().workArea; setBig(false, true); win.setBounds({ x: wa.x + wa.width - ORB - 24, y: wa.y + wa.height - ORB - 24, width: ORB, height: ORB }); savePos(); } },
    { label: 'Hide for an hour', click: () => { win.hide(); setTimeout(() => win && win.showInactive(), 3600e3); } },
    { type: 'separator' },
    { label: 'Close the orb', click: () => app.quit() }
  ]).popup({ window: win });
});

// ---- Roaming (Milo › Settings › Orb › Where it hangs out) ----
//   float: stays where you put it.  walk: strolls along the bottom of the screen, stopping now and then.
//   perch: sits on top of the window you're using (falls back to walking when that window fills the screen).
// Reading where your window is uses only its position on screen (Windows: a small built-in PowerShell
// helper; Mac: System Events, which needs Accessibility permission). Nothing about the window's content.
const { spawn, execFile } = require('child_process');
const R = { mode: 'float', x: null, dir: 1, pause: 0, nextPause: Date.now() + 12000, held: 0, fg: null, helper: null, warned: false, walking: false };
function tell(walking, dir) { if (!win) return; if (walking !== R.walking || dir !== R.sentDir) { R.walking = walking; R.sentDir = dir; win.webContents.send('roam', { walking, left: dir < 0, mode: R.mode }); } }
function fgStart() {
  if (R.helper || R.mode !== 'perch') return;
  if (process.platform === 'win32') {
    const ps = `Add-Type @"
using System; using System.Runtime.InteropServices;
public class MW { [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RC r);
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
[DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
public struct RC { public int L, T, R, B; } }
"@
while ($true) { $h = [MW]::GetForegroundWindow(); $r = New-Object MW+RC; [void][MW]::GetWindowRect($h, [ref]$r); $p = 0; [void][MW]::GetWindowThreadProcessId($h, [ref]$p); "$($r.L),$($r.T),$($r.R),$($r.B),$p,$([int][MW]::IsZoomed($h)),$([int][MW]::IsIconic($h))"; Start-Sleep -Milliseconds 700 }`;
    try {
      R.helper = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], { windowsHide: true });
      let buf = ''; R.helper.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); const v = line.split(',').map(Number); if (v.length >= 7 && v.every((n) => !isNaN(n))) { let rect = { x: v[0], y: v[1], width: v[2] - v[0], height: v[3] - v[1] }; try { rect = screen.screenToDipRect(null, rect); } catch {} R.fg = { ...rect, pid: v[4], max: !!v[5], min: !!v[6], at: Date.now() }; } } });
      R.helper.on('exit', () => { R.helper = null; });
    } catch { R.helper = null; }
  } else if (process.platform === 'darwin') {
    R.helper = setInterval(() => {
      execFile('osascript', ['-e', 'tell application "System Events" to tell (first process whose frontmost is true) to get {position, size} of front window'], { timeout: 1500 }, (err, out) => {
        if (err) { R.fg = null; if (!R.warned && /not allowed|assistive|1719|-25211/i.test(String(err.message))) { R.warned = true; if (win) win.webContents.send('event', { type: 'notice', data: { text: 'To sit on your windows, allow Milo in System Settings › Privacy & Security › Accessibility. Until then it walks along the bottom.' } }); } return; }
        const v = String(out).split(',').map((x) => Number(x.trim())); if (v.length === 4 && v.every((n) => !isNaN(n))) R.fg = { x: v[0], y: v[1], width: v[2], height: v[3], at: Date.now() };
      });
    }, 900);
  }
}
function fgStop() { if (!R.helper) return; try { if (typeof R.helper.kill === 'function') R.helper.kill(); else clearInterval(R.helper); } catch {} R.helper = null; R.fg = null; }
function roamTick() {
  if (!win || R.mode === 'float' || big || Date.now() < R.held || !win.isVisible()) { tell(false, R.dir); return; }
  const b = win.getBounds(); const d = screen.getDisplayMatching(b); const wa = d.workArea;
  // where to be: on top of your window, or on the bottom edge of the screen
  let target = null;
  const f = R.fg;
  if (R.mode === 'perch' && f && Date.now() - f.at < 4000 && !f.max && !f.min && f.pid !== process.pid && f.width > 260 && f.y - ORB + 16 > wa.y) {
    target = { x: Math.min(Math.max(f.x + f.width - ORB - 60, f.x + 10), wa.x + wa.width - ORB), y: f.y - ORB + 16 };
  }
  if (target) {
    const dx = target.x - b.x, dy = target.y - b.y; const dist = Math.hypot(dx, dy);
    if (dist < 2) { tell(false, R.dir); return; }
    const step = Math.min(dist, dist > 200 ? 18 : 3.2); const nx = Math.round(b.x + dx / dist * step), ny = Math.round(b.y + dy / dist * step);
    R.dir = dx < 0 ? -1 : 1; win.setBounds({ x: nx, y: ny, width: ORB, height: ORB }); tell(Math.abs(dx) > 3, R.dir); return;
  }
  // walking along the bottom, with a rest now and then
  const floorY = wa.y + wa.height - ORB + 6;
  if (Math.abs(b.y - floorY) > 2) { const ny = b.y + Math.sign(floorY - b.y) * Math.min(Math.abs(floorY - b.y), 6); win.setBounds({ x: b.x, y: Math.round(ny), width: ORB, height: ORB }); tell(false, R.dir); return; }
  const now = Date.now();
  if (now < R.pause) { tell(false, R.dir); return; }
  if (now > R.nextPause) { R.pause = now + 2500 + Math.random() * 6000; R.nextPause = R.pause + 8000 + Math.random() * 14000; if (Math.random() < 0.35) R.dir = -R.dir; tell(false, R.dir); return; }
  let nx = b.x + R.dir * 1.6;
  if (nx <= wa.x + 4) { nx = wa.x + 4; R.dir = 1; } else if (nx >= wa.x + wa.width - ORB - 4) { nx = wa.x + wa.width - ORB - 4; R.dir = -1; }
  win.setBounds({ x: Math.round(nx), y: floorY, width: ORB, height: ORB }); tell(true, R.dir);
}
setInterval(roamTick, 33);
// Fly over to a spot on the screen (something Milo wants to show you) and point at it, quickly, even when
// walking is switched off. It stays there a while, then carries on as before.
// A see-through marker drawn right on the thing to press: a glowing outline and a pointing hand. Clicks go
// straight through it to the app underneath.
let mark = null, markT = 0;
const MARK_HTML = 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><html><head><style>html,body{margin:0;height:100%;background:transparent;overflow:hidden}
.r{position:absolute;left:24px;top:24px;right:24px;bottom:52px;border:3px solid #5CFFE0;border-radius:12px;box-shadow:0 0 0 4px rgba(92,255,224,.25),0 0 26px rgba(92,255,224,.8);animation:p 1.4s ease-in-out infinite}
.h{position:absolute;left:50%;bottom:0;font-size:34px;transform:translateX(-50%);filter:drop-shadow(0 2px 5px rgba(0,0,0,.6));animation:b .8s ease-in-out infinite}
@keyframes p{50%{box-shadow:0 0 0 9px rgba(92,255,224,.1),0 0 34px rgba(92,255,224,.9)}}@keyframes b{50%{translate:0 -7px}}</style></head><body><div class="r"></div><div class="h">👆</div></body></html>`);
function showMark(box) {
  try {
    if (!mark || mark.isDestroyed()) { mark = new BrowserWindow({ frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, hasShadow: false, focusable: false, alwaysOnTop: true, skipTaskbar: true, show: false, webPreferences: { sandbox: true } }); mark.setIgnoreMouseEvents(true); mark.setAlwaysOnTop(true, 'screen-saver'); mark.loadURL(MARK_HTML); }
    mark.setBounds({ x: Math.round(box.x - 24), y: Math.round(box.y - 24), width: Math.round(box.w + 48), height: Math.round(box.h + 76) });
    mark.showInactive(); clearTimeout(markT); markT = setTimeout(hideMark, 60000);
  } catch {}
}
function hideMark() { clearTimeout(markT); try { if (mark && !mark.isDestroyed()) mark.hide(); } catch {} }
ipcMain.handle('mark-hide', () => hideMark());

// ---- The orb's arm: when it's the plain orb (not a character), it reaches out a thin electric line to the thing
// it's talking about, instead of a pointing hand. Drawn in a see-through window you can click through.
const ARM_HTML = 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><html><head><style>html,body{margin:0;height:100%;background:transparent;overflow:hidden}
svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.glow{stroke:#5CFFE0;stroke-width:6;opacity:.28;filter:blur(3px)}.bolt{stroke:#B9FFF3;stroke-width:1.6}.core{stroke:#5CFFE0;stroke-width:2.4;opacity:.9}
.tip{fill:#F2FFFC;filter:drop-shadow(0 0 6px #5CFFE0) drop-shadow(0 0 14px #4CC9F0)}.halo{fill:none;stroke:#5CFFE0;stroke-width:2;opacity:.7}
@keyframes halo{from{r:6;opacity:.8}to{r:22;opacity:0}}.halo{animation:halo 1.1s ease-out infinite}
</style></head><body><svg><path class="glow" fill="none"/><path class="core" fill="none"/><path class="bolt" fill="none"/><circle class="halo" r="8"/><circle class="tip" r="4.5"/></svg>
<script>
const q = new URLSearchParams(location.hash.slice(1)); const a = [+q.get('ax'), +q.get('ay')], b = [+q.get('bx'), +q.get('by')];
const [glow, core, bolt] = document.querySelectorAll('path'); const tip = document.querySelector('.tip'), halo = document.querySelector('.halo');
const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const t0 = performance.now(); const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
function line(k, jit) { const n = Math.max(6, Math.round(len / 26)); const nx = -(b[1] - a[1]) / (len || 1), ny = (b[0] - a[0]) / (len || 1); let d = 'M' + a[0] + ' ' + a[1];
  for (let i = 1; i <= n; i++) { const f = (i / n) * k; const w = i === n ? 0 : (Math.random() - 0.5) * jit * Math.sin(Math.PI * i / n); d += ' L' + (a[0] + (b[0] - a[0]) * f + nx * w).toFixed(1) + ' ' + (a[1] + (b[1] - a[1]) * f + ny * w).toFixed(1); } return d; }
function frame(now) { const k = Math.min(1, (now - t0) / 320); const e = 1 - Math.pow(1 - k, 3); const end = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
  core.setAttribute('d', 'M' + a[0] + ' ' + a[1] + ' Q' + ((a[0] + end[0]) / 2) + ' ' + ((a[1] + end[1]) / 2 - Math.min(40, len * 0.12)) + ' ' + end[0] + ' ' + end[1]);
  const z = line(e, still ? 0 : 10); bolt.setAttribute('d', z); glow.setAttribute('d', z);
  tip.setAttribute('cx', end[0]); tip.setAttribute('cy', end[1]); halo.setAttribute('cx', b[0]); halo.setAttribute('cy', b[1]); halo.style.display = k < 1 ? 'none' : '';
  if (!still || k < 1) setTimeout(() => requestAnimationFrame(frame), k < 1 ? 0 : 70); }
requestAnimationFrame(frame);
</script></body></html>`);
let arm = null, armT = null;
function showArm(from, to) {
  try {
    const pad = 40; const x = Math.round(Math.min(from.x, to.x) - pad), y = Math.round(Math.min(from.y, to.y) - pad);
    const w = Math.round(Math.abs(to.x - from.x) + pad * 2), h = Math.round(Math.abs(to.y - from.y) + pad * 2);
    if (!arm || arm.isDestroyed()) { arm = new BrowserWindow({ frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, hasShadow: false, focusable: false, alwaysOnTop: true, skipTaskbar: true, show: false, webPreferences: { sandbox: true } }); arm.setIgnoreMouseEvents(true); arm.setAlwaysOnTop(true, 'screen-saver'); }
    arm.setBounds({ x, y, width: w, height: h });
    arm.loadURL(ARM_HTML + '#' + new URLSearchParams({ ax: from.x - x, ay: from.y - y, bx: to.x - x, by: to.y - y }));
    arm.showInactive(); if (win) win.moveTop();
    clearTimeout(armT); armT = setTimeout(pointDone, 45000); // nobody pressed anything: tuck the arm in and go home
  } catch {}
}
function hideArm() { try { if (arm && !arm.isDestroyed()) arm.hide(); } catch {} }
// Done pointing (the step was done, Next was pressed, or the walkthrough ended): the arm goes away and the orb flies back.
function pointDone() {
  clearTimeout(armT); hideArm(); hideMark();
  if (!win || !R.home) return; const to = R.home; R.home = null;
  const b = win.getBounds(); const sx = b.x, sy = b.y, t0 = Date.now(), dur = 420;
  clearInterval(R.fly); R.fly = setInterval(() => { const k = Math.min(1, (Date.now() - t0) / dur); const e = 1 - Math.pow(1 - k, 3);
    try { win.setBounds({ x: Math.round(sx + (to.x - sx) * e), y: Math.round(sy + (to.y - sy) * e), width: ORB, height: ORB }); } catch {}
    if (k >= 1) { clearInterval(R.fly); R.fly = null; savePos(); } }, 16);
}
ipcMain.handle('point-done', () => pointDone());
// Hide: the orb tucks into the edge of the screen, just a sliver showing. Click the sliver to bring it back.
function untuck() { if (!win || !R.tucked) return; const to = R.tucked; R.tucked = null; R.held = Date.now() + 15000; try { win.setOpacity(1); } catch {} win.setBounds(clamp({ x: to.x, y: to.y, width: ORB, height: ORB })); try { win.webContents.send('untucked'); } catch {} }
ipcMain.handle('tuck', (_e, on) => {
  if (!win) return false;
  if (on && !R.tucked) {
    if (big) setBig(false, true);
    const b = win.getBounds(); R.tucked = { x: b.x, y: b.y }; R.held = Infinity; clearInterval(R.fly);
    const wa = screen.getDisplayMatching(b).workArea; const tx = wa.x + wa.width - Math.round(ORB * 0.22), ty = Math.max(wa.y, Math.min(wa.y + wa.height - ORB, b.y));
    win.setBounds({ x: tx, y: ty, width: ORB, height: ORB }); try { win.setOpacity(0.7); } catch {}
  } else if (!on && R.tucked) {
    const to = R.tucked; R.tucked = null; R.held = Date.now() + 15000; try { win.setOpacity(1); } catch {}
    win.setBounds(clamp({ x: to.x, y: to.y, width: ORB, height: ORB }));
  }
  return !!R.tucked;
});
ipcMain.handle('is-char', (_e, on) => { R.isChar = !!on; });
function pointAt(p, opts = {}) {
  if (!win) return; if (big) { setBig(false, true); win.webContents.send('closed-for-point'); } // the open chat tucks away so the orb can fly over and point
  const d = screen.getDisplayNearestPoint({ x: p.x, y: p.y }); const wa = d.workArea;
  // sit just below and to the right of the thing, pointing up at it (or above it if there's no room below)
  let tx = Math.round(p.x + Math.min(p.w || 0, 160) * 0.5 - 18), ty = Math.round(p.y + (p.h || 0) + 6), up = true;
  if (ty + ORB > wa.y + wa.height) { ty = Math.round(p.y - ORB - 6); up = false; }
  if (opts.guide) {
    // Step by step, its speech bubble opens up and to the left of it, so it sits to the LEFT of the thing (or far
    // enough to the right) that the bubble never covers what you need to press.
    const room = BIG.w + 30; const mid = Math.round(p.y + (p.h || 0) / 2 - ORB / 2);
    if (p.x - wa.x > room + ORB) { tx = Math.round(p.x - ORB - 28); ty = mid; } else { tx = Math.round(p.x + (p.w || 0) + room); ty = mid; }
    up = true; if (R.isChar) showMark(p);
  }
  // The plain orb doesn't sit on top of it: it hovers a little way off and reaches over with its arm.
  if (!R.isChar) { const cx = p.x + (p.w || 0) / 2, cy = p.y + (p.h || 0) / 2; const left = cx - wa.x > 260; tx = Math.round(left ? p.x - ORB - 150 : p.x + (p.w || 0) + 150); ty = Math.round(cy - ORB / 2 - 70); }
  tx = Math.max(wa.x, Math.min(tx, wa.x + wa.width - ORB)); ty = Math.max(wa.y, Math.min(ty, wa.y + wa.height - ORB));
  R.held = Date.now() + 20000; const b = win.getBounds(); const sx = b.x, sy = b.y, t0 = Date.now(), dur = 420;
  if (!R.home) R.home = { x: sx, y: sy }; // where to go back to afterwards
  hideArm();
  clearInterval(R.fly); R.fly = setInterval(() => {
    const k = Math.min(1, (Date.now() - t0) / dur); const e = 1 - Math.pow(1 - k, 3);
    try { win.setBounds({ x: Math.round(sx + (tx - sx) * e), y: Math.round(sy + (ty - sy) * e), width: ORB, height: ORB }); } catch {}
    if (k >= 1) { clearInterval(R.fly); R.fly = null;
      if (R.isChar) win.webContents.send('point', { up, label: p.label || '' });
      else { const ob = win.getBounds(); const z = ORB / 96; const from = { x: ob.x + ob.width / 2, y: ob.y + ob.height / 2 }; const tx2 = Math.max(p.x + 4, Math.min(p.x + (p.w || 0) - 4, from.x)), ty2 = Math.max(p.y + 4, Math.min(p.y + (p.h || 0) - 4, from.y)); const dx = tx2 - from.x, dy = ty2 - from.y, L = Math.hypot(dx, dy) || 1; showArm({ x: from.x + dx / L * 26 * z, y: from.y + dy / L * 26 * z }, { x: tx2, y: ty2 }); }
    }
  }, 16);
}
ipcMain.handle('roam', (_e, mode) => { const m = ['float', 'walk', 'perch'].includes(mode) ? mode : 'float'; if (m === R.mode) return; R.mode = m; if (m === 'perch') fgStart(); else fgStop(); if (m === 'float') { tell(false, 1); savePos(); } });
// Dragging it yourself: it stays where you put it for a bit before wandering off again.
ipcMain.handle('roam-hold', () => { R.held = Date.now() + 15000; });
app.on('will-quit', fgStop);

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
