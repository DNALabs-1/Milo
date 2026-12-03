// Your Milo on more than one computer, and moving Milo to a new computer.
//
//  - Every Milo has a Milo ID, made the first time it starts. Computers you link share the same ID,
//    account, keys and settings: it's the same Milo on each of them.
//  - "Add a computer" / "Move to a new computer" write a transfer folder (to a USB drive, an SSD, or anywhere).
//    Your account, keys and settings go in one sealed file, locked with a one-time code that's only shown
//    on your screen. Moving can also copy every project folder.
//  - On the new computer, "Bring my Milo here" opens that folder, asks for the code, and you're in.
//    Without the code the file is useless, so a lost USB drive gives nothing away.
//  - "Remove Milo from this computer" deletes Milo's own data (account, keys, settings) from a computer
//    you're selling. Project folders are left alone. If someone downloads Milo there again, it's a brand-new,
//    empty Milo that has nothing to do with yours.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import * as store from './store.js';
import * as sync from './sync.js';
import * as vault from './vault.js';

const KEYFILES = ['vault.key', 'owner.key'];
const PACK = 'milo-account.pack';
const SKIP = new Set(['node_modules', '.next', '.venv', 'venv', '__pycache__', '.cache', '.turbo', 'dist', 'build']);

export function miloId() {
  const s = store.get().settings;
  if (!s.miloId) { s.miloId = 'M-' + crypto.randomBytes(4).toString('hex').toUpperCase(); store.save(); }
  return s.miloId;
}

// A code people can read out and type: 3 groups of 4, no look-alike letters.
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 3 }, () => Array.from(crypto.randomBytes(4), (b) => ABC[b % ABC.length]).join('')).join('-');
const norm = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function seal(obj, code) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(norm(code), salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return JSON.stringify({ milo: 'transfer', v: 1, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: enc.toString('base64') });
}
function unseal(text, code) {
  const p = JSON.parse(text); if (p.milo !== 'transfer') throw new Error('That isn’t a Milo transfer file.');
  const key = crypto.scryptSync(norm(code), Buffer.from(p.salt, 'base64'), 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(p.iv, 'base64'));
  d.setAuthTag(Buffer.from(p.tag, 'base64'));
  try { return JSON.parse(Buffer.concat([d.update(Buffer.from(p.data, 'base64')), d.final()]).toString('utf8')); }
  catch { throw new Error('That code doesn’t match. Check it on your other computer and try again.'); }
}

const safeName = (s) => String(s || 'Project').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'Project';

// Make the transfer folder. mode: 'link' (add a computer, this one keeps working) or 'move' (copy projects too).
export function create(userId, b) {
  const db = store.get();
  const dest = path.resolve(String(b.dest || ''));
  if (!b.dest || !fs.existsSync(dest) || !fs.statSync(dest).isDirectory()) return { error: 'Pick a folder that exists, like your USB drive or SSD.' };
  const mode = b.mode === 'move' ? 'move' : 'link';
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const out = path.join(dest, `Milo ${mode === 'move' ? 'move' : 'link'} ${stamp}`);
  fs.mkdirSync(out, { recursive: true });
  const projects = [];
  if (mode === 'move' && b.projects !== false) {
    for (const p of db.projects.filter((x) => !x.archived && fs.existsSync(x.dir))) {
      let name = safeName(p.name); let n = 2; while (projects.some((x) => x.folder === name)) name = `${safeName(p.name)} ${n++}`;
      fs.cpSync(p.dir, path.join(out, 'projects', name), { recursive: true, filter: (src) => !SKIP.has(path.basename(src)) && !/^\.env/.test(path.basename(src)) });
      projects.push({ id: p.id, folder: name });
    }
  }
  const keys = {}; for (const f of KEYFILES) { try { keys[f] = fs.readFileSync(path.join(store.dataDir(), f), 'utf8'); } catch {} }
  const keep = { ...db, sessions: [], codes: [], relay: undefined, sync: {}, runs: db.runs.slice(0, 3000).map((r) => ({ ...r, pid: undefined })), activity: db.activity.slice(0, 500) };
  delete keep.relay;
  const code = newCode();
  const me = sync.device();
  fs.writeFileSync(path.join(out, PACK), seal({ mode, miloId: miloId(), from: { name: me.name, kind: sync.kind() }, at: new Date().toISOString(), db: keep, keys, projects }, code));
  fs.writeFileSync(path.join(out, 'READ ME.txt'), `This folder holds your Milo (${miloId()}), sealed with a one-time code.\n\nOn your new computer: download Milo, open it, and on the first screen choose "Bring my Milo here". Pick this folder and type the code that was shown on your old computer.\n\nWithout the code, the file inside can't be opened. Delete this folder once you're set up.\n`);
  store.log(userId, 'devices', mode === 'move' ? `Made a move folder with ${projects.length} projects` : 'Made a link folder for another computer');
  return { ok: true, folder: out, code, projects: projects.length, mode };
}

// On the new computer. Only allowed while this Milo is still empty (no account yet), so nobody can
// overwrite a Milo that's already in use.
export function bring(b) {
  const db = store.get();
  if (db.users.length) return { error: 'This Milo already has an account. Bring your Milo onto a fresh download instead.' };
  const folder = path.resolve(String(b.folder || ''));
  const file = fs.existsSync(path.join(folder, PACK)) ? path.join(folder, PACK) : folder.endsWith(PACK) && fs.existsSync(folder) ? folder : '';
  if (!file) return { error: `Pick the “Milo move” or “Milo link” folder (it has a file called ${PACK}).` };
  let pack; try { pack = unseal(fs.readFileSync(file, 'utf8'), b.code); } catch (e) { return { error: e.message }; }
  const dir = path.dirname(file);
  // where copied projects go on this computer
  const home = path.join(os.homedir(), 'Milo', 'Projects');
  const parent = path.resolve(String(b.projectsTo || home));
  const next = pack.db;
  if (pack.projects && pack.projects.length) {
    fs.mkdirSync(parent, { recursive: true });
    for (const m of pack.projects) {
      const p = next.projects.find((x) => x.id === m.id); if (!p) continue;
      let to = path.join(parent, m.folder); let n = 2; while (fs.existsSync(to)) to = path.join(parent, `${m.folder} ${n++}`);
      fs.cpSync(path.join(dir, 'projects', m.folder), to, { recursive: true });
      p.dir = to;
    }
    const uid = (next.users.find((u) => u.role === 'admin') || next.users[0] || {}).id;
    next.folders = (next.folders || []).filter((f) => fs.existsSync(f.path));
    if (uid && !next.folders.some((f) => f.path === parent)) next.folders.push({ id: 'f_' + crypto.randomBytes(5).toString('hex'), userId: uid, path: parent, name: 'Milo projects', access: 'rw', addedAt: new Date().toISOString() });
  } else {
    next.folders = (next.folders || []).filter((f) => fs.existsSync(f.path));
  }
  // projects whose folders aren't on this computer: say where they live
  for (const p of next.projects || []) if (!p.archived && !fs.existsSync(p.dir)) p.elsewhere = pack.from.name;
  next.settings = { ...next.settings, miloId: pack.miloId, ownerTried: true };
  for (const [f, v] of Object.entries(pack.keys || {})) fs.writeFileSync(path.join(store.dataDir(), f), v, { mode: 0o600 });
  vault.reset();
  store.replace(next);
  return { ok: true, mode: pack.mode, projects: (pack.projects || []).length, from: pack.from.name };
}

// Selling or giving away a computer: delete Milo's own data here. Project folders stay.
export function removeHere(confirm) {
  if (confirm !== 'REMOVE') return { error: 'Type REMOVE to confirm.' };
  const d = store.dataDir();
  setTimeout(() => {
    try { fs.rmSync(d, { recursive: true, force: true }); } catch {}
    process.exit(0);
  }, 800);
  return { ok: true, dataDir: d };
}

// Likely places for the transfer folder: USB drives and SSDs first, then Desktop and Downloads.
export function places() {
  const out = [];
  const add = (p) => { try { if (p && fs.existsSync(p) && fs.statSync(p).isDirectory() && !out.includes(p)) out.push(p); } catch {} };
  if (process.platform === 'darwin') { try { for (const v of fs.readdirSync('/Volumes')) if (!/^Macintosh HD/.test(v)) add(path.join('/Volumes', v)); } catch {} }
  else if (process.platform === 'win32') { for (const l of 'DEFGHIJKLMNOPQRSTUVWXYZ') add(l + ':\\'); }
  else { for (const base of ['/media/' + os.userInfo().username, '/mnt']) { try { for (const v of fs.readdirSync(base)) add(path.join(base, v)); } catch {} } }
  add(path.join(os.homedir(), 'Desktop')); add(path.join(os.homedir(), 'Downloads'));
  return out;
}
