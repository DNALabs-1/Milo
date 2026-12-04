// Milo on your desktop: a small orb that floats over every app, like the old Office helper.
// It's a tiny desktop add-on (built on Electron, the same thing VS Code and Slack use) that Milo installs
// into its data folder with one click and starts with Milo. It talks only to Milo on this computer,
// with its own private key (it never sees your password). It is Milo: the same account, chats, projects and actions.
// It can see your screen only when you ask it to look or watch (your computer asks your OK the first time).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as store from './store.js';
import * as events from './events.js';

const APP = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'desktop', 'buddy');
const RUNTIME = () => path.join(store.dataDir(), 'buddy-runtime');
const CFG = () => path.join(store.dataDir(), 'buddy.json');
const ELECTRON = '45.6.0';
let job = null, child = null;
// Whether the orb actually showed up: it says hello (opens its live connection) once it's on the screen.
let seen = 0, startedAt = 0, lastError = '', introPending = false, already = false;
const LOG = () => path.join(store.dataDir(), 'buddy.log');

const cfg = () => { try { return JSON.parse(fs.readFileSync(CFG(), 'utf8')); } catch { return {}; } };
const saveCfg = (c) => fs.writeFileSync(CFG(), JSON.stringify(c), { mode: 0o600 });

function electronBin() {
  // Milo's own app window already carries the engine the orb needs, so no extra download
  if (process.env.MILO_ELECTRON && fs.existsSync(process.env.MILO_ELECTRON)) return process.env.MILO_ELECTRON;
  try { const d = path.join(RUNTIME(), 'node_modules', 'electron'); const rel = fs.readFileSync(path.join(d, 'path.txt'), 'utf8').trim(); const p = path.join(d, 'dist', rel); return fs.existsSync(p) ? p : ''; } catch { return ''; }
}
export const installed = () => !!electronBin();

// Which user a request from the desktop orb belongs to (it sends its private key in a header).
export function userFor(key) {
  const c = cfg(); if (!c.token || !key || typeof key !== 'string' || key.length !== c.token.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(key), Buffer.from(c.token))) return null;
  const u = (store.get().users || []).find((x) => x.id === c.userId); return u && !u.disabled ? u : null;
}

export function status() { const c = cfg(); const running = !!(child && child.exitCode === null); return { installed: installed(), running: running || already, connected: (running || already) && (seen > startedAt || already),  on: !!c.on, job, starting: running && seen <= startedAt, lastError }; }
// The orb opened its connection to Milo: it's on the screen. The first time after you turn it on, it says hi.
export function hello(userId) {
  const first = seen <= startedAt; seen = Date.now(); lastError = '';
  if (first) events.emit(userId, 'buddy', status());
  if (introPending) { introPending = false; setTimeout(() => events.emit(userId, 'orb-tip', { step: 'hello', text: 'Hi, I’m Milo! I’ll sit here on your screen, over every app. Drag me anywhere. Click me to ask anything, or say “Hey Milo”. I’ll tap you when something’s done or needs you.' }), 1500); }
}

export function install(userId, port) {
  if (job && !job.done) return { error: 'Already setting up.' };
  fs.mkdirSync(RUNTIME(), { recursive: true });
  if (!fs.existsSync(path.join(RUNTIME(), 'package.json'))) fs.writeFileSync(path.join(RUNTIME(), 'package.json'), JSON.stringify({ name: 'milo-buddy-runtime', private: true }));
  job = { msg: 'Getting the desktop orb (about 100 MB, once)…', done: false, error: '' };
  const say = (o) => { job = { ...job, ...o }; events.emit(userId, 'buddy', status()); };
  say({});
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const ch = spawn(npm, ['install', '--no-audit', '--no-fund', '--prefix', RUNTIME(), `electron@${ELECTRON}`], { cwd: RUNTIME(), shell: process.platform === 'win32', windowsHide: true });
  let log = ''; ch.stdout.on('data', (d) => { log += d; }); ch.stderr.on('data', (d) => { log += d; });
  ch.on('error', (e) => say({ done: true, error: e.message, msg: 'Couldn’t run npm: ' + e.message }));
  ch.on('close', (code) => {
    if (code !== 0) return say({ done: true, error: log.slice(-400), msg: 'The desktop orb didn’t install. Check your internet connection and try again.' });
    // Make sure the app itself downloaded (some setups skip install scripts).
    const fix = electronBin() ? null : spawn(process.execPath, [path.join(RUNTIME(), 'node_modules', 'electron', 'install.js')], { cwd: RUNTIME(), windowsHide: true });
    const next = () => { if (!electronBin()) return say({ done: true, error: 'missing', msg: 'The desktop orb didn’t finish downloading. Try again.' }); say({ done: true, msg: 'Desktop orb ready.' }); enable(userId, true, port); };
    if (fix) fix.on('close', next); else next();
  });
  return { ok: true };
}

export function enable(userId, on, port) {
  const c = cfg();
  if (on) { c.on = true; c.userId = userId; c.token = c.token || crypto.randomBytes(32).toString('hex'); saveCfg(c); introPending = true; if (child && child.exitCode === null && seen > startedAt) { hello(userId); } return startIt(port); }
  c.on = false; saveCfg(c); stop(); events.emit(userId, 'buddy-quit', {}); events.emit(userId, 'buddy', status()); return { ok: true };
}

// The orb's environment. ELECTRON_RUN_AS_NODE must be left out completely: if it's there at all (even empty,
// which counts as "set" on Windows), the orb engine runs as plain Node and can't open a window.
function orbEnv(port, token) {
  const env = { ...process.env, MILO_URL: `http://127.0.0.1:${port}`, MILO_BUDDY_KEY: token };
  for (const k of Object.keys(env)) if (/^(ELECTRON_RUN_AS_NODE|NODE_OPTIONS)$/i.test(k)) delete env[k];
  return env;
}
function startIt(port) {
  const bin = electronBin(); if (!bin) return { error: 'Install the desktop orb first.' };
  if (child && child.exitCode === null) return { ok: true };
  const c = cfg();
  startedAt = Date.now(); lastError = ''; already = false;
  child = spawn(bin, [...(process.platform === 'linux' && process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []), APP, '--milo-orb'], { detached: false, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: false, env: orbEnv(port, c.token) });
  // Keep what the orb prints, so if it can't start Milo can say why.
  let out = ''; const keep = (d) => { out = (out + d).slice(-6000); try { fs.appendFileSync(LOG(), d); } catch {} };
  try { fs.writeFileSync(LOG(), `--- ${new Date().toISOString()} starting the desktop orb\n`); } catch {}
  child.stdout.on('data', keep); child.stderr.on('data', keep);
  child.on('error', (e) => { lastError = 'Couldn’t start the desktop orb: ' + e.message; child = null; if (c.userId) events.emit(c.userId, 'buddy', status()); });
  child.on('exit', (code) => { if (code === 3) { already = true; lastError = ''; child = null; if (c.userId) { events.emit(c.userId, 'buddy', status()); if (introPending) hello(c.userId); } return; } // one was already on screen
    if (seen <= startedAt) lastError = `The desktop orb closed before it appeared (code ${code}).` + (out.trim() ? ' It said: ' + out.trim().split('\n').slice(-6).join(' · ').slice(-500) : ''); child = null; if (c.userId) events.emit(c.userId, 'buddy', status()); });
  if (c.userId) setTimeout(() => events.emit(c.userId, 'buddy', status()), 800);
  return { ok: true };
}
export function stop() { already = false; if (child) { try { child.kill(); } catch {} child = null; } }

// Started with Milo when it's switched on.
export function autostart(port) { const c = cfg(); if (c.on && installed()) startIt(port); process.on('exit', stop); }
