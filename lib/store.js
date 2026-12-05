// Local JSON storage. Everything lives in the user's own data folder.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// A default name that isn't taken yet: "Workflow 1", "Workflow 2"… (or "Research team", "Research team 2"…).
export function nextName(base, taken, numberFirst = true) {
  const t = new Set((taken || []).map((x) => String(x || '').trim().toLowerCase()));
  if (!numberFirst && !t.has(base.toLowerCase())) return base;
  for (let n = numberFirst ? 1 : 2; n < 10000; n++) { const c = `${base} ${n}`; if (!t.has(c.toLowerCase())) return c; }
  return base;
}
export function dataDir() {
  if (process.env.MILO_DATA) return process.env.MILO_DATA;
  const home = os.homedir();
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Milo');
  if (process.platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Milo');
  return path.join(home, '.milo');
}

const DIR = dataDir();
const FILE = path.join(DIR, 'store.json');
export const RUNS_DIR = path.join(DIR, 'runs');
export const CHATS_DIR = path.join(DIR, 'chat-workspace');

const EMPTY = {
  version: 1,
  users: [], sessions: [], codes: [], invites: [],
  settings: {
    sysName: 'Milo', registration: 'open', theme: 'cyan',
    email: { provider: 'none', apiKey: '', from: '' },
    googleClientId: '',
    features: { chats: true, autoRun: true },
    guard: { projectLock: true, maxParallel: 2, claudePermissionMode: 'acceptEdits', codexSandbox: 'workspace-write', geminiApproval: 'auto_edit' }
  },
  profiles: {}, vault: [], folders: [], projects: [], chats: [], runs: [], activity: [], sync: {}
};

let db = null;
let timer = null;

export function load() {
  fs.mkdirSync(DIR, { recursive: true });
  fs.mkdirSync(RUNS_DIR, { recursive: true });
  fs.mkdirSync(CHATS_DIR, { recursive: true });
  if (fs.existsSync(FILE)) {
    try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) {
      fs.copyFileSync(FILE, FILE + '.broken-' + Date.now());
      db = structuredClone(EMPTY);
    }
  } else db = structuredClone(EMPTY);
  // fill any keys added in newer versions
  for (const k of Object.keys(EMPTY)) if (!(k in db)) db[k] = structuredClone(EMPTY[k]);
  db.settings = { ...structuredClone(EMPTY.settings), ...db.settings };
  db.settings.guard = { ...EMPTY.settings.guard, ...(db.settings.guard || {}) };
  db.settings.features = { ...EMPTY.settings.features, ...(db.settings.features || {}) };
  db.settings.email = { ...EMPTY.settings.email, ...(db.settings.email || {}) };
  // runs that were active when the app closed can't still be running
  for (const r of db.runs) if (r.status === 'running' || r.status === 'queued') r.status = 'interrupted';
  saveNow();
  return db;
}

export function get() { return db; }

// Swap in a whole database (bringing a Milo over from another computer), filling anything missing.
export function replace(next) {
  db = { ...structuredClone(EMPTY), ...next };
  db.settings = { ...structuredClone(EMPTY.settings), ...(next.settings || {}) };
  saveNow();
  return db;
}

// Saving is batched: lots of changes in a row become one write a moment later. It used to restart the wait on
// every change, so a long stream of changes (an AI writing its answer) could keep putting the save off.
// Now the first change starts the clock and the write happens 200 ms later, however busy things are.
export function save() {
  if (timer) return;
  timer = setTimeout(saveNow, 200);
}

export function saveNow() {
  clearTimeout(timer); timer = null;
  const tmp = FILE + '.tmp';
  const t0 = Date.now();
  fs.writeFileSync(tmp, JSON.stringify(db), { mode: 0o600 }); // compact: about half the size, and quicker to write
  fs.renameSync(tmp, FILE);
  saveStats.last = Date.now() - t0; saveStats.max = Math.max(saveStats.max, saveStats.last); saveStats.count++;
}
export const saveStats = { last: 0, max: 0, count: 0 };

export function id(prefix = '') {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function log(userId, type, text) {
  db.activity.unshift({ at: new Date().toISOString(), userId, type, text });
  if (db.activity.length > 500) db.activity.length = 500;
  save();
}
