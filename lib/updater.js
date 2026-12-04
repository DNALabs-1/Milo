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
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as store from './store.js';
import * as events from './events.js';
import { RELAY, UPDATE_KEY } from './config.js';
import { unzip } from './zip.js';

export const APP_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const VERSION = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'package.json'), 'utf8')).version;
const FEED = process.env.MILO_UPDATE_URL || `${RELAY.web}/download/version.json`;
const ALLOWED = /^(server\.js|package\.json|README\.md|LICENSE|start-mac\.command|start-windows\.bat|lib\/[\w./@-]+|public\/[\w./@-]+|desktop\/[\w./@-]+)$/;
const dir = () => path.join(store.dataDir(), 'updates');
const MARK = () => path.join(dir(), 'just-updated.json');

let state = { current: VERSION, latest: null, notes: [], checkedAt: null, error: '', busy: false, step: '' };
export const status = () => ({ ...state, current: VERSION, canSelfRestart: true, channel: channel() });

export function channel() { const c = (store.get().settings || {}).updateChannel; return c === 'beta' || c === 'stable' ? c : (DEFAULT_CHANNEL || 'stable'); }
let DEFAULT_CHANNEL = ''; export const setDefaultChannel = (c) => { DEFAULT_CHANNEL = c; };
const badFile = () => path.join(dir(), 'bad-versions.json');
export function badVersions() { try { return JSON.parse(fs.readFileSync(badFile(), 'utf8')); } catch { return []; } }
const PENDING = () => path.join(dir(), 'pending.json');
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

export async function check() {
  try {
    const r = await fetch(FEED + '?t=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('The update server answered ' + r.status);
    const v = await r.json();
    // A version that failed to start here (Milo went back automatically) isn't offered again; a newer one is.
    const bad = badVersions().includes(String(v.version));
    // Stable channel: a new version reaches you once it has been out for 6 hours, so a bad release can be
    // caught and fixed first. Beta: right away.
    const ch = channel(); const age = v.published ? Date.now() - Date.parse(v.published) : Infinity;
    const early = ch === 'stable' && age < 6 * 3600e3;
    const isNew = newer(String(v.version || '0'), VERSION) && !bad && !early;
    state = { ...state, checkedAt: new Date().toISOString(), error: '', feed: v, latest: isNew ? v.version : null, notes: v.notes || [], size: v.size || 0, channel: ch, soon: early && !bad && newer(String(v.version || '0'), VERSION) ? v.version : null };
    if (state.latest) events.emit(null, 'update', status());
  } catch (e) { state = { ...state, checkedAt: new Date().toISOString(), error: e.message }; }
  return status();
}

const listApp = () => {
  const files = [];
  const walk = (rel) => { for (const nm of fs.readdirSync(path.join(APP_DIR, rel))) { const r = rel + '/' + nm; if (fs.statSync(path.join(APP_DIR, r)).isDirectory()) walk(r); else files.push(r); } };
  for (const top of ['server.js', 'package.json', 'README.md', 'LICENSE', 'start-mac.command', 'start-windows.bat']) if (fs.existsSync(path.join(APP_DIR, top))) files.push(top);
  for (const d of ['lib', 'public', 'desktop']) if (fs.existsSync(path.join(APP_DIR, d))) walk(d);
  return files;
};

export async function apply(onRestart, repair) {
  if (state.busy) return { error: 'Already updating.' };
  await check(); // always use the newest notice: an old one can point at a download that has since been replaced
  if (!state.feed) return { error: state.error || 'Couldn’t reach the Milo website.' };
  if (!state.latest && !repair) return { error: state.error || 'You already have the newest version.' };
  const feed = state.feed;
  state.busy = true; state.error = '';
  const step = (s) => { state.step = s; events.emit(null, 'update', status()); };
  try {
    step((repair && !state.latest ? 'Repairing Milo ' : 'Downloading Milo ') + feed.version + '…');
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
    for (const rel of listApp()) if ((rel.startsWith('lib/') || rel.startsWith('public/') || rel.startsWith('desktop/')) && !keep.has(rel)) fs.rmSync(path.join(APP_DIR, rel), { force: true });
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(MARK(), JSON.stringify({ from: VERSION, to: feed.version, at: new Date().toISOString() }));
    // Until the new version has run for a little while, it's "on trial": if it can't start, Milo (or its
    // window) puts this version back by itself.
    fs.writeFileSync(PENDING(), JSON.stringify({ from: VERSION, to: feed.version, backup: 'backup-' + VERSION, at: new Date().toISOString(), starts: 0 }));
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

// The new version's trial: count starts, and pass it once Milo has been up for 30 seconds. If this version
// keeps falling over right after starting (3 tries), go back to the one before.
export function trialStart(onRestart) {
  let p; try { p = JSON.parse(fs.readFileSync(PENDING(), 'utf8')); } catch { return; }
  if (p.to !== VERSION) { try { fs.rmSync(PENDING(), { force: true }); } catch {} return; }
  p.starts = (p.starts || 0) + 1; fs.writeFileSync(PENDING(), JSON.stringify(p));
  if (p.starts > 3) { goBack(p, 'kept stopping right after it started'); setTimeout(() => restart(onRestart), 300); return; }
  setTimeout(() => { try { fs.rmSync(PENDING(), { force: true }); } catch {} }, 30000);
}
function goBack(p, why) {
  const src = path.join(dir(), p.backup); if (!fs.existsSync(src)) { try { fs.rmSync(PENDING(), { force: true }); } catch {} return false; }
  const walk = (rel) => { for (const nm of fs.readdirSync(path.join(src, rel))) { const r = rel ? rel + '/' + nm : nm; if (fs.statSync(path.join(src, r)).isDirectory()) walk(r); else { fs.mkdirSync(path.dirname(path.join(APP_DIR, r)), { recursive: true }); fs.copyFileSync(path.join(src, r), path.join(APP_DIR, r)); } } };
  walk('');
  const bad = [...new Set([...badVersions(), p.to])]; fs.writeFileSync(badFile(), JSON.stringify(bad));
  fs.writeFileSync(MARK(), JSON.stringify({ from: p.to, to: p.from, at: new Date().toISOString(), rollback: true, auto: true, why }));
  try { fs.rmSync(PENDING(), { force: true }); } catch {}
  return true;
}

// After an update: what changed (shown once), and whether to skip opening a new browser tab.
export function justUpdated() {
  try { const m = JSON.parse(fs.readFileSync(MARK(), 'utf8')); fs.rmSync(MARK(), { force: true }); return m; } catch { return null; }
}

export function start() {
  setTimeout(check, 20000);
  setInterval(check, 30 * 60 * 1000); // every 30 minutes, so a new version shows up the same day
}

// "Update when Milo is free": if AIs are in the middle of work, Milo waits until they finish, so nothing
// half-done gets cut off, then installs the update by itself.
let waitTimer = null;
export function applyWhenIdle(busyCount, onRestart) {
  const n = busyCount();
  if (!n) { cancelWait(); return apply(onRestart); }
  state.waiting = n; state.step = ''; events.emit(null, 'update', status());
  if (!waitTimer) waitTimer = setInterval(() => {
    const k = busyCount();
    if (k) { if (k !== state.waiting) { state.waiting = k; events.emit(null, 'update', status()); } return; }
    cancelWait(); apply(onRestart);
  }, 10000);
  return Promise.resolve({ ok: true, waiting: n });
}
export function cancelWait() { if (waitTimer) clearInterval(waitTimer); waitTimer = null; if (state.waiting) { state.waiting = 0; events.emit(null, 'update', status()); } }
