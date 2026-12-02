// Updates for copies of Milo people have already downloaded.
// Milo checks the Milo website for a newer version (on start, then every 6 hours) and shows a banner.
// Nothing changes until the person presses "Update now". Then Milo:
//   1. downloads the new version over HTTPS and checks its SHA-256 fingerprint against the website's notice
//      (and its signature, once a signing key is set in config.js),
//   2. backs up the current app files to the data folder (so it can roll back),
//   3. swaps in the new app files. Only Milo's own code changes: projects, chats, keys and settings
//      live in the data folder and are never touched,
//   4. restarts itself.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as store from './store.js';
import * as events from './events.js';
import { RELAY, UPDATE_KEY } from './config.js';

export const APP_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const VERSION = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'package.json'), 'utf8')).version;
const FEED = process.env.MILO_UPDATE_URL || `${RELAY.web}/download/version.json`;
const ALLOWED = /^(server\.js|package\.json|README\.md|LICENSE|start-mac\.command|start-windows\.bat|lib\/[\w./-]+|public\/[\w./-]+)$/;
const dir = () => path.join(store.dataDir(), 'updates');
const MARK = () => path.join(dir(), 'just-updated.json');

let state = { current: VERSION, latest: null, notes: [], checkedAt: null, error: '', busy: false, step: '' };
export const status = () => ({ ...state, current: VERSION, canSelfRestart: true });

const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

export async function check() {
  try {
    const r = await fetch(FEED + '?t=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('The update server answered ' + r.status);
    const v = await r.json();
    state = { ...state, checkedAt: new Date().toISOString(), error: '', feed: v, latest: newer(String(v.version || '0'), VERSION) ? v.version : null, notes: v.notes || [], size: v.size || 0 };
    if (state.latest) events.emit(null, 'update', status());
  } catch (e) { state = { ...state, checkedAt: new Date().toISOString(), error: e.message }; }
  return status();
}

// Reads a .zip (the kind the Milo website builds: stored or deflated entries).
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('The download isn’t a valid zip.');
  const n = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16); const out = [];
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('The download is damaged.');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8'); const mode = (buf.readUInt32LE(p + 38) >>> 16) & 0o777;
    const lnl = buf.readUInt16LE(off + 26), lxl = buf.readUInt16LE(off + 28); const data = buf.slice(off + 30 + lnl + lxl, off + 30 + lnl + lxl + csize);
    if (!name.endsWith('/')) out.push({ name, mode, data: method === 8 ? zlib.inflateRawSync(data) : method === 0 ? data : (() => { throw new Error('Unsupported zip.'); })() });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

const listApp = () => {
  const files = [];
  const walk = (rel) => { for (const nm of fs.readdirSync(path.join(APP_DIR, rel))) { const r = rel + '/' + nm; if (fs.statSync(path.join(APP_DIR, r)).isDirectory()) walk(r); else files.push(r); } };
  for (const top of ['server.js', 'package.json', 'README.md', 'LICENSE', 'start-mac.command', 'start-windows.bat']) if (fs.existsSync(path.join(APP_DIR, top))) files.push(top);
  for (const d of ['lib', 'public']) if (fs.existsSync(path.join(APP_DIR, d))) walk(d);
  return files;
};

export async function apply(onRestart) {
  if (state.busy) return { error: 'Already updating.' };
  if (!state.latest || !state.feed) await check();
  if (!state.latest) return { error: state.error || 'You already have the newest version.' };
  const feed = state.feed;
  state.busy = true; state.error = '';
  const step = (s) => { state.step = s; events.emit(null, 'update', status()); };
  try {
    step('Downloading Milo ' + feed.version + '…');
    const url = new URL(feed.url || '/download/milo.zip', FEED).href;
    if (new URL(url).origin !== new URL(FEED).origin) throw new Error('The update points somewhere other than the Milo website. Not installing it.');
    const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error('Download failed (' + r.status + ').');
    const buf = Buffer.from(await r.arrayBuffer());
    step('Checking the download…');
    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    if (!feed.sha256 || sha !== feed.sha256) throw new Error('The download doesn’t match its fingerprint, so Milo didn’t install it. Try again in a minute.');
    if (UPDATE_KEY) {
      const pub = crypto.createPublicKey({ key: Buffer.from(UPDATE_KEY, 'base64'), format: 'der', type: 'spki' });
      if (!feed.sig || !crypto.verify(null, Buffer.from(`${feed.version}|${feed.sha256}`), pub, Buffer.from(feed.sig, 'base64'))) throw new Error('The update isn’t signed by Milo, so it wasn’t installed.');
    }
    const files = unzip(buf).map((f) => ({ ...f, rel: f.name.replace(/^Milo\//, '') }));
    if (!files.length || files.some((f) => !ALLOWED.test(f.rel) || f.rel.includes('..'))) throw new Error('The update contains unexpected files, so it wasn’t installed.');
    if (!files.some((f) => f.rel === 'server.js') || !files.some((f) => f.rel === 'package.json')) throw new Error('The update is incomplete.');

    step('Backing up this version…');
    const backup = path.join(dir(), 'backup-' + VERSION);
    fs.rmSync(backup, { recursive: true, force: true });
    for (const rel of listApp()) { const to = path.join(backup, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(APP_DIR, rel), to); }

    step('Installing…');
    const keep = new Set(files.map((f) => f.rel));
    for (const f of files) { const to = path.join(APP_DIR, f.rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to + '.new', f.data); fs.renameSync(to + '.new', to); if (f.rel.endsWith('.command')) fs.chmodSync(to, 0o755); }
    // Milo's own old code files that the new version no longer has (only inside lib/ and public/).
    for (const rel of listApp()) if ((rel.startsWith('lib/') || rel.startsWith('public/')) && !keep.has(rel)) fs.rmSync(path.join(APP_DIR, rel), { force: true });
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(MARK(), JSON.stringify({ from: VERSION, to: feed.version, at: new Date().toISOString() }));
    step('Restarting…');
    setTimeout(() => restart(onRestart), 600);
    return { ok: true, version: feed.version };
  } catch (e) {
    state.busy = false; state.step = ''; state.error = e.message; events.emit(null, 'update', status());
    return { error: e.message };
  }
}

// Put the previous version back (from the backup made before updating).
export function rollback(onRestart) {
  const backups = fs.existsSync(dir()) ? fs.readdirSync(dir()).filter((d) => d.startsWith('backup-')) : [];
  const b = backups.sort().pop(); if (!b) return { error: 'No earlier version saved.' };
  const src = path.join(dir(), b);
  const walk = (rel) => { for (const nm of fs.readdirSync(path.join(src, rel))) { const r = rel ? rel + '/' + nm : nm; if (fs.statSync(path.join(src, r)).isDirectory()) walk(r); else { fs.mkdirSync(path.dirname(path.join(APP_DIR, r)), { recursive: true }); fs.copyFileSync(path.join(src, r), path.join(APP_DIR, r)); } } };
  walk('');
  fs.writeFileSync(MARK(), JSON.stringify({ from: VERSION, to: b.slice(7), at: new Date().toISOString(), rollback: true }));
  setTimeout(() => restart(onRestart), 600);
  return { ok: true, version: b.slice(7) };
}

// The start files (start-mac.command / start-windows.bat) restart Milo when it exits with code 75.
// Copies started some other way get a fresh Milo started in the background.
function restart(onRestart) {
  try { if (onRestart) onRestart(); } catch {}
  if (process.env.MILO_LAUNCHER === 'loop') process.exit(75);
  const args = process.argv.slice(1).filter((a) => a !== '--open');
  spawn(process.execPath, args, { cwd: APP_DIR, detached: true, stdio: 'ignore', env: { ...process.env, MILO_RESTART: '1' }, windowsHide: true }).unref();
  process.exit(0);
}

// After an update: what changed (shown once), and whether to skip opening a new browser tab.
export function justUpdated() {
  try { const m = JSON.parse(fs.readFileSync(MARK(), 'utf8')); fs.rmSync(MARK(), { force: true }); return m; } catch { return null; }
}

export function start() {
  setTimeout(check, 20000);
  setInterval(check, 6 * 3600 * 1000);
}
