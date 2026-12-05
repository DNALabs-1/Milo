// Sync & continue on another computer.
// Milo saves a checkpoint of each synced project into a folder that Google Drive for desktop keeps in the cloud:
//   <Drive>/Milo Sync/projects/<key>/state.json  the project: steps, statuses, workflow, team mode, routines
//                                   /files/       a copy of the project's files (no .git, node_modules or secrets)
//                                   /baton.json   which computer is driving this project right now
// Code also goes to the project's GitHub repo when it has one. Keys, passwords and chats never leave this computer.
// On another computer: point Milo at the same Drive folder, press "Continue here", and it picks up from the last checkpoint.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import * as store from './store.js';
import * as projects from './projects.js';
import * as events from './events.js';
import * as git from './git.js';
import * as sys from './system.js';
import * as routines from './routines.js';

const FRESH_MS = 10 * 60e3; // a baton touched within this long means that computer is still driving
const SKIP_DIRS = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', '.next', '.cache', '.gemini', '.turbo']);
const SKIP_FILE = (n) => n === '.DS_Store' || n === 'Thumbs.db' || /^\.env/.test(n) || n === 'settings.local.json' || /\.(pem|key|p12|pfx)$/i.test(n);
const MAX_FILE = 300 * 1024 * 1024;

// ---------- this computer ----------
const DEVICE_FILE = () => path.join(store.dataDir(), 'device.json');
export function device() {
  try { return JSON.parse(fs.readFileSync(DEVICE_FILE(), 'utf8')); } catch {}
  const d = { id: 'd_' + crypto.randomBytes(6).toString('hex'), name: os.hostname().replace(/\.local$/, '') || 'This computer' };
  fs.writeFileSync(DEVICE_FILE(), JSON.stringify(d, null, 2));
  return d;
}
export function setDeviceName(name) {
  const d = device(); d.name = String(name || '').trim().slice(0, 40) || d.name;
  fs.writeFileSync(DEVICE_FILE(), JSON.stringify(d, null, 2)); return d;
}

// What kind of computer this is, for the devices list: Windows PC, MacBook, Mac mini, iMac, Mac Studio, Linux.
let KIND = '';
export function kind() {
  if (KIND) return KIND;
  if (process.platform === 'win32') KIND = 'Windows PC';
  else if (process.platform === 'darwin') {
    let m = ''; try { m = spawnSync('sysctl', ['-n', 'hw.model'], { encoding: 'utf8', timeout: 3000 }).stdout || ''; } catch {}
    KIND = /macmini/i.test(m) ? 'Mac mini' : /macbook/i.test(m) ? 'MacBook' : /imac/i.test(m) ? 'iMac' : /mac(studio|13|14)/i.test(m) ? 'Mac Studio' : /macpro/i.test(m) ? 'Mac Pro' : 'Mac';
  } else KIND = 'Linux computer';
  return KIND;
}

// Each computer leaves a small note in the Drive folder, so every computer can list the others.
function presence(c) {
  const me = device(); const db = store.get();
  const running = db.runs.filter((r) => r.status === 'running').length;
  try { fs.mkdirSync(path.join(c.root, 'devices'), { recursive: true }); fs.writeFileSync(path.join(c.root, 'devices', me.id + '.json'), JSON.stringify({ id: me.id, miloId: db.settings.miloId || '', name: me.name, kind: kind(), platform: process.platform, lastSeen: new Date().toISOString(), running, projects: db.projects.filter((p) => !p.archived && p.sync?.on && !p.sync.away && !p.sync.released).map((p) => p.name).slice(0, 12), ...(() => { try { return presenceExtra() || {}; } catch { return {}; } })() })); } catch {}
}
export function computers(userId) {
  const c = cfg(userId); const me = device(); if (!c) return [];
  presence(c);
  let files = []; try { files = fs.readdirSync(path.join(c.root, 'devices')).filter((f) => f.endsWith('.json')); } catch {}
  const mid = store.get().settings.miloId || '';
  return files.map((f) => readJson(path.join(c.root, 'devices', f))).filter((d) => d && (!d.miloId || !mid || d.miloId === mid)).map((d) => ({ ...d, me: d.id === me.id, online: Date.now() - new Date(d.lastSeen).getTime() < 6 * 60e3 })).sort((a, b) => (b.me - a.me) || String(b.lastSeen).localeCompare(String(a.lastSeen)));
}

// ---------- the Drive folder ----------
export function detect() {
  const home = os.homedir(); const out = [];
  const add = (p) => { try { if (p && fs.existsSync(p) && fs.statSync(p).isDirectory() && !out.includes(p)) out.push(p); } catch {} };
  if (process.platform === 'darwin') {
    const cs = path.join(home, 'Library', 'CloudStorage');
    try { for (const d of fs.readdirSync(cs)) if (/^GoogleDrive/i.test(d)) { add(path.join(cs, d, 'My Drive')); add(path.join(cs, d, 'Meine Ablage')); } } catch {}
    add('/Volumes/GoogleDrive/My Drive');
  } else if (process.platform === 'win32') {
    for (const l of 'DEFGHIJKLMNOPQRSTUVWXYZ') add(`${l}:\\My Drive`);
    add(path.join(home, 'Google Drive')); add(path.join(home, 'My Drive'));
  } else {
    add(path.join(home, 'GoogleDrive')); add(path.join(home, 'google-drive')); add(path.join(home, 'Google Drive'));
  }
  return out;
}
const cfg = (userId) => { const db = store.get(); db.sync = db.sync || {}; return db.sync[userId] || null; };
export const rootOf = (userId) => (cfg(userId) || {}).root || '';
// Extra facts each computer shares about itself (how busy it is, its AIs, whether it takes work): set by network.js.
let presenceExtra = () => ({}); export const setPresenceExtra = (fn) => { presenceExtra = fn; };
// The same "here I am" card, for computers that meet through the relay instead of a shared Drive folder (lib/mesh.js).
export function presenceCard() { const me = device(); const db = store.get(); return { id: me.id, miloId: db.settings.miloId || '', name: me.name, kind: kind(), platform: process.platform, lastSeen: new Date().toISOString(), running: db.runs.filter((r) => r.status === 'running').length, ...(() => { try { return presenceExtra() || {}; } catch { return {}; } })() }; }
export const presenceNow = (userId) => { const c = cfg(userId); if (c && c.root) presence(c); };

export function setup(userId, folder) {
  const c = sys.checkFolder(folder); if (c.error) return { error: c.error };
  const root = path.basename(c.abs) === 'Milo Sync' ? c.abs : path.join(c.abs, 'Milo Sync');
  try { fs.mkdirSync(path.join(root, 'projects'), { recursive: true }); fs.writeFileSync(path.join(root, 'README.txt'), 'This folder is used by Milo to continue your projects on another computer. Leave it in Google Drive.\n'); }
  catch (e) { return { error: 'Milo can’t write there: ' + e.message }; }
  const db = store.get(); db.sync = db.sync || {};
  db.sync[userId] = { root, auto: true, setAt: new Date().toISOString() };
  store.log(userId, 'sync', `Sync folder set to ${root}`); store.save();
  return { ok: true, root };
}
export function setAuto(userId, on) { const c = cfg(userId); if (c) { c.auto = !!on; store.save(); } return { ok: true }; }

// ---------- files ----------
async function copyTree(src, dst, { onlyNewer = false } = {}) {
  let n = 0;
  const walk = async (s, d) => {
    let items; try { items = await fsp.readdir(s, { withFileTypes: true }); } catch { return; }
    await fsp.mkdir(d, { recursive: true });
    for (const it of items) {
      if (it.isSymbolicLink()) continue;
      const sp = path.join(s, it.name), dp = path.join(d, it.name);
      if (it.isDirectory()) { if (!SKIP_DIRS.has(it.name)) await walk(sp, dp); continue; }
      if (!it.isFile() || SKIP_FILE(it.name)) continue;
      try {
        const ss = await fsp.stat(sp); if (ss.size > MAX_FILE) continue;
        let ds = null; try { ds = await fsp.stat(dp); } catch {}
        const newer = !ds || ss.mtimeMs > ds.mtimeMs + 2000;
        if (onlyNewer ? !newer : !(newer || ds.size !== ss.size)) continue;
        await fsp.copyFile(sp, dp); await fsp.utimes(dp, ss.atime, ss.mtime); n++;
      } catch {}
    }
  };
  await walk(src, dst);
  return n;
}

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const writeJson = (f, o) => { const tmp = f + '.tmp-' + process.pid; fs.writeFileSync(tmp, JSON.stringify(o, null, 2)); fs.renameSync(tmp, f); };
const projDir = (c, key) => path.join(c.root, 'projects', key);
const fresh = (b) => b && !b.free && Date.now() - new Date(b.at).getTime() < FRESH_MS;

function holder(c, key) {
  const b = readJson(path.join(projDir(c, key), 'baton.json'));
  const me = device();
  return { baton: b, mine: !b || b.free || b.id === me.id, other: b && !b.free && b.id !== me.id && fresh(b) ? b : null };
}
function takeBaton(c, key) { const me = device(); writeJson(path.join(projDir(c, key), 'baton.json'), { id: me.id, name: me.name, at: new Date().toISOString() }); }

// ---------- per project ----------
export function enable(userId, pid, body) {
  const c = cfg(userId); if (!c) return { error: 'Pick your Google Drive folder in Settings › Sync & devices first.' };
  const p = projects.get(userId, pid); if (!p) return { error: 'Project not found.' };
  if (sys.inside(c.root, p.dir) || sys.inside(p.dir, c.root)) return { error: 'This project lives inside the sync folder itself. Keep projects outside “Milo Sync”.' };
  p.sync = { ...(p.sync || {}), key: p.sync?.key || store.id('s_') };
  if ('on' in body) p.sync.on = !!body.on;
  if ('pushCode' in body) p.sync.pushCode = !!body.pushCode;
  store.save(); events.emit(userId, 'project', { id: p.id });
  if (p.sync.on && 'on' in body) checkpoint(userId, pid, 'Turned on sync').catch(() => {});
  return { ok: true };
}

const busy = new Set();
export async function checkpoint(userId, pid, reason = 'Checkpoint') {
  const c = cfg(userId); if (!c) return { error: 'Sync isn’t set up on this computer.' };
  const p = projects.get(userId, pid); if (!p || !p.sync?.on) return { error: 'Sync is off for this project.' };
  if (busy.has(p.id)) return { error: 'A checkpoint is already being saved.' };
  const h = holder(c, p.sync.key);
  if (h.other) { p.sync.away = { name: h.other.name, at: h.other.at }; store.save(); events.emit(userId, 'project', { id: p.id }); return { error: `${h.other.name} is driving this project right now. Take it back from Settings › Sync & devices.` }; }
  busy.add(p.id);
  try {
    const dir = projDir(c, p.sync.key); fs.mkdirSync(dir, { recursive: true });
    takeBaton(c, p.sync.key);
    const files = await copyTree(p.dir, path.join(dir, 'files'));
    const gs = git.status(p.dir);
    let pushed = null;
    if (p.sync.pushCode && gs.repo && gs.remote) { const r = git.push(p.dir, `Milo checkpoint: ${reason}`); pushed = r.error ? { error: r.error } : { ok: true }; }
    const me = device();
    writeJson(path.join(dir, 'state.json'), {
      version: 1, key: p.sync.key, name: p.name, savedAt: new Date().toISOString(), reason, device: { id: me.id, name: me.name },
      auto: p.auto, mode: p.mode || null, maxHelpers: p.maxHelpers || null, maxSpend: p.maxSpend || null, next: p.next,
      tasks: p.tasks, routines: (p.routines || []).map(({ next, ...r }) => r), github: gs.remote || '', pushCode: !!p.sync.pushCode,
    });
    p.sync.last = { at: new Date().toISOString(), files, reason, pushed };
    p.sync.away = null;
    store.log(userId, 'sync', `${p.name}: checkpoint saved (${reason}${files ? `, ${files} file${files === 1 ? '' : 's'} updated` : ''})`);
    store.save(); events.emit(userId, 'project', { id: p.id });
    return { ok: true, last: p.sync.last };
  } catch (e) { return { error: 'Couldn’t save the checkpoint: ' + e.message }; }
  finally { busy.delete(p.id); }
}

// Save one last checkpoint and free the project so another computer can continue without taking over.
export async function release(userId, pid) {
  const r = await checkpoint(userId, pid, 'Handed off'); if (r.error) return r;
  const c = cfg(userId); const p = projects.get(userId, pid); const me = device();
  writeJson(path.join(projDir(c, p.sync.key), 'baton.json'), { free: true, id: me.id, name: me.name, at: new Date().toISOString() });
  p.sync.released = true; p.auto = false;
  store.log(userId, 'sync', `${p.name}: handed off. Continue it on any computer.`); store.save(); events.emit(userId, 'project', { id: p.id });
  return { ok: true };
}

// ---------- the other side: what's in Drive, and continuing here ----------
export function remote(userId) {
  const c = cfg(userId); if (!c) return [];
  const me = device(); const db = store.get(); const out = [];
  let keys = []; try { keys = fs.readdirSync(path.join(c.root, 'projects')); } catch {}
  for (const key of keys) {
    const st = readJson(path.join(projDir(c, key), 'state.json')); if (!st) continue;
    const b = readJson(path.join(projDir(c, key), 'baton.json'));
    const local = db.projects.find((p) => p.userId === userId && !p.archived && p.sync?.key === key);
    out.push({ key, name: st.name, savedAt: st.savedAt, from: st.device?.name || '', steps: st.tasks?.length || 0, done: (st.tasks || []).filter((t) => t.status === 'done').length,
      holder: b ? { name: b.name, at: b.at, free: !!b.free, me: b.id === me.id, active: fresh(b) } : null, localId: local ? local.id : null, github: st.github || '' });
  }
  return out.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
}

export async function continueHere(userId, key, parent, force) {
  const c = cfg(userId); if (!c) return { error: 'Pick your Google Drive folder first.' };
  if (!/^s_[\w-]+$/.test(String(key))) return { error: 'Unknown project.' };
  const dir = projDir(c, key); const st = readJson(path.join(dir, 'state.json'));
  if (!st) return { error: 'That project’s checkpoint isn’t in Drive yet. Give Google Drive a minute to finish syncing.' };
  const h = holder(c, key);
  if (h.other && !force) return { needForce: true, holder: h.other.name, at: h.other.at };
  const db = store.get();
  let p = db.projects.find((x) => x.userId === userId && !x.archived && x.sync?.key === key);
  let localDir = p?.dir;
  if (!p) {
    const root = db.folders.find((f) => f.userId === userId && f.access === 'rw' && sys.inside(path.resolve(String(parent || '')), f.path));
    if (!root) return { error: 'Pick a folder on this computer that Milo can write to (Settings › Files & folders).' };
    const base = st.name.replace(/[^\w\- ]+/g, '').trim() || 'Project';
    localDir = path.join(path.resolve(parent), base); let n = 2;
    while (fs.existsSync(localDir) && fs.readdirSync(localDir).length) localDir = path.join(path.resolve(parent), `${base} ${n++}`);
    if (st.github && sys.which('git')) {
      const r = spawnSync('git', ['clone', st.github, localDir], { encoding: 'utf8', timeout: 300000, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
      if (r.status !== 0) fs.mkdirSync(localDir, { recursive: true }); // no access to the repo here: the Drive copy still has the files
    }
  }
  for (const d of projects.LAYOUT) fs.mkdirSync(path.join(localDir, d), { recursive: true });
  const files = await copyTree(path.join(dir, 'files'), localDir, { onlyNewer: true });
  // steps that were mid-run on the other computer start again here
  const tasks = (st.tasks || []).map((t) => (['running', 'queued', 'interrupted'].includes(t.status) ? { ...t, status: 'todo', runId: undefined } : t));
  const fields = { name: st.name, auto: st.auto !== false, mode: st.mode, maxHelpers: st.maxHelpers, maxSpend: st.maxSpend, next: st.next || tasks.length + 1, tasks, routines: (st.routines || []).map((r) => ({ ...r, next: r.enabled ? routines.nextRun(r).toISOString() : null })) };
  if (p) Object.assign(p, fields);
  else { p = { id: store.id('p_'), userId, dir: localDir, createdAt: new Date().toISOString(), archived: false, ...fields }; db.projects.push(p); }
  p.sync = { on: true, key, pushCode: !!st.pushCode, last: { at: new Date().toISOString(), files, reason: `Continued from ${st.device?.name || 'another computer'}` }, away: null, released: false };
  takeBaton(c, key);
  store.log(userId, 'sync', `${p.name}: continued here from ${st.device?.name || 'another computer'} (checkpoint ${st.savedAt})`);
  store.save(); projects.watch(p); events.emit(userId, 'project', { id: p.id });
  return { ok: true, id: p.id };
}

export function status(userId) {
  const c = cfg(userId);
  return { root: c?.root || '', auto: c ? c.auto !== false : true, device: device(), detected: detect(), projects: c ? remote(userId) : [] };
}

// ---------- background: heartbeat, auto checkpoints, routines gate ----------
const pending = new Map();
function soon(userId, pid, reason) {
  clearTimeout(pending.get(pid));
  pending.set(pid, setTimeout(() => { pending.delete(pid); checkpoint(userId, pid, reason).catch(() => {}); }, 15000));
}
export function startBackground() {
  routines.setGate((p) => (p.sync?.on && p.sync.away ? { ok: false, note: `Skipped: ${p.sync.away.name} is driving this project right now.` } : { ok: true }));
  // a finished step → save a checkpoint shortly after
  events.hooks.add((userId, type, data) => {
    if (type !== 'handoff' || !data?.projectId) return;
    const c = cfg(userId); const p = projects.get(userId, data.projectId);
    if (c && c.auto !== false && p?.sync?.on && !p.sync.away) soon(userId, p.id, `${data.title || 'A step'} finished`);
  });
  const beat = () => {
    const db = store.get(); const me = device();
    for (const uid of Object.keys(db.sync || {})) { const c = cfg(uid); if (c && c.root) presence(c); }
    for (const p of db.projects) {
      if (p.archived || !p.sync?.on) continue;
      const c = cfg(p.userId); if (!c) continue;
      const bf = path.join(projDir(c, p.sync.key), 'baton.json'); const b = readJson(bf);
      if (b && !b.free && b.id !== me.id) {
        if (!p.sync.away || p.sync.away.name !== b.name) { p.sync.away = { name: b.name, at: b.at }; store.save(); events.emit(p.userId, 'project', { id: p.id }); }
        continue;
      }
      if (b && b.free) continue; // handed off: wait for someone to continue it
      try { if (fs.existsSync(path.dirname(bf))) takeBaton(c, p.sync.key); } catch {}
      // long runs: a checkpoint every 10 minutes while steps are running
      const running = p.tasks.some((t) => ['running', 'queued'].includes(t.status));
      if (running && c.auto !== false && Date.now() - new Date(p.sync.last?.at || 0).getTime() > 10 * 60e3) checkpoint(p.userId, p.id, 'Still working').catch(() => {});
    }
  };
  setInterval(beat, 2 * 60e3); setTimeout(beat, 5000);
}
