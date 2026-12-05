// Genuine check: is this copy of Milo exactly what the Milo website published?
// Every release publishes a fingerprint (SHA-256) of each of its files on the Milo website. Milo compares
// its own files against that list when it starts and once a day. If anything was changed, added to its code
// folders or removed, Milo says so (Settings › Admin, and the Problems page) and offers Repair, which
// reinstalls the official files for this version. Projects, chats, keys and settings are never touched.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { RELAY } from './config.js';
import { APP_DIR, VERSION } from './updater.js';
import * as problems from './problems.js';
import * as store from './store.js';

let state = { status: 'unchecked', changed: [], missing: [], extra: [], checkedAt: null, version: VERSION };
export const status = () => state;

const hashOf = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function list() {
  const out = [];
  const walk = (rel) => { for (const nm of fs.readdirSync(path.join(APP_DIR, rel))) { const r = rel + '/' + nm; const st = fs.statSync(path.join(APP_DIR, r)); if (st.isDirectory()) { if (nm !== 'node_modules') walk(r); } else out.push(r); } };
  for (const d of ['lib', 'public', 'desktop']) if (fs.existsSync(path.join(APP_DIR, d))) walk(d);
  for (const top of ['server.js', 'package.json']) if (fs.existsSync(path.join(APP_DIR, top))) out.push(top);
  return out;
}

export async function check() {
  try {
    const r = await fetch(`${process.env.MILO_UPDATE_URL ? new URL('.', process.env.MILO_UPDATE_URL).href : RELAY.web + '/download/'}files-${VERSION}.json`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (r.status === 404) { state = { ...state, status: 'unknown', checkedAt: new Date().toISOString(), note: 'This version has no published fingerprints yet.' }; return state; }
    if (!r.ok) throw new Error('The Milo website answered ' + r.status);
    const ref = (await r.json()).files || {};
    const changed = [], missing = [], extra = [];
    for (const [rel, h] of Object.entries(ref)) { if (!/^(lib|public|desktop)\//.test(rel) && !['server.js', 'package.json'].includes(rel)) continue; const f = path.join(APP_DIR, rel); if (!fs.existsSync(f)) missing.push(rel); else if (hashOf(f) !== h) changed.push(rel); }
    for (const rel of list()) if (!(rel in ref) && /\.(js|mjs|cjs|html|css|json)$/.test(rel)) extra.push(rel);
    const ok = !changed.length && !missing.length; // leftover files from older versions (extra) are listed in Admin, not raised as a problem
    state = { status: ok ? 'genuine' : 'changed', changed, missing, extra, checkedAt: new Date().toISOString(), version: VERSION };
    const db0 = store.get(); const told = (db0.settings = db0.settings || {}).integrityTold === VERSION + ':' + changed.length + ':' + missing.length;
    if (!ok && !told) { db0.settings.integrityTold = VERSION + ':' + changed.length + ':' + missing.length; store.save(); }
    if (!ok && !told) problems.record(null, { area: 'Security', title: 'Milo’s own files were changed', error: [...changed.map((x) => 'changed: ' + x), ...missing.map((x) => 'missing: ' + x), ...extra.map((x) => 'added: ' + x)].slice(0, 30).join('\n'), fix: 'If you didn’t change them yourself, press Repair in Settings › Admin. Milo reinstalls its official files. Your projects, chats, keys and settings aren’t touched.', go: 'settings/admin', key: 'integrity' });
  } catch (e) { state = { ...state, status: 'offline', checkedAt: new Date().toISOString(), note: e.message }; }
  return state;
}

export function start() { setTimeout(check, 30000); setInterval(check, 24 * 3600e3); }
