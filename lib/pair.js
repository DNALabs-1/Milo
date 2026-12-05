// Add a computer with a code. On your main Milo: "Add a computer" shows a code. On the new computer, Milo's first
// screen has "Connect to my Milo": type the code, your main Milo asks "Let <computer> join?", you press Allow, and
// the new computer gets your account (same email and password), your AI keys and your settings. Then it runs its own
// setup (its Milo folder, its AI brain, a look at its hardware), because those belong to each computer.
//
// The two Milos meet on the same relay the phone uses (Supabase Realtime). The meeting place and the lock both come
// from the code: the relay only ever sees scrambled bytes, the code is never sent anywhere, it works for 15 minutes,
// and nothing is handed over until someone presses Allow on the main computer.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as sync from './sync.js';
import * as vault from './vault.js';
import { active } from './relay.js';
import * as mesh from './mesh.js';

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 3 }, () => Array.from(crypto.randomBytes(4), (b) => ABC[b % ABC.length]).join('')).join('-');
const norm = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const LIFE = 15 * 60 * 1000, CHUNK = 24000, KEYFILES = ['vault.key', 'owner.key'];
const keyOf = (code) => crypto.scryptSync(norm(code), 'milo-pair-v1', 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
const topicOf = (code) => 'realtime:milo-pair-' + crypto.createHash('sha256').update('milo-pair|' + norm(code)).digest('hex').slice(0, 32);

// One meeting: a socket on the code's topic that seals and opens messages with the code's key.
function meet(code, onMsg) {
  const key = keyOf(code), topic = topicOf(code); let ws = null, hb = null, ref = 0, joined = false, closed = false; const parts = new Map(), seen = new Set();
  const push = (event, payload, t = topic) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++ref) })); };
  const seal = (o) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify({ ...o, ts: Date.now() })), c.final(), c.getAuthTag()]); return Buffer.concat([iv, ct]).toString('base64'); };
  const open = (b) => { const buf = Buffer.from(b, 'base64'); const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12)); d.setAuthTag(buf.subarray(buf.length - 16)); return JSON.parse(Buffer.concat([d.update(buf.subarray(12, buf.length - 16)), d.final()]).toString()); };
  const connect = () => {
    if (closed) return;
    const r = active(); try { ws = new WebSocket(r.url.replace(/^http/, 'ws') + `/realtime/v1/websocket?apikey=${encodeURIComponent(r.key)}&vsn=1.0.0`); } catch { setTimeout(connect, 3000); return; }
    ws.onopen = () => { push('phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } }); hb = setInterval(() => push('heartbeat', {}, 'phoenix'), 25000); };
    ws.onmessage = (m) => {
      let d; try { d = JSON.parse(m.data); } catch { return; }
      if (d.event === 'phx_reply' && d.topic === topic && d.payload && d.payload.status === 'ok') joined = true;
      if (d.event !== 'broadcast' || !d.payload || d.payload.event !== 'pair') return;
      const p = d.payload.payload; if (!p || !p.id || typeof p.x !== 'string' || p.n > 400) return;
      let b = p.x;
      if (p.n > 1) { const e = parts.get(p.id) || []; e[p.i] = p.x; parts.set(p.id, e); if (e.filter((x) => x !== undefined).length < p.n) return; parts.delete(p.id); b = e.join(''); }
      if (seen.has(p.id)) return; seen.add(p.id);
      let msg; try { msg = open(b); } catch { return; } // not sealed with this code
      if (!msg.ts || Math.abs(Date.now() - msg.ts) > 5 * 60 * 1000) return;
      Promise.resolve(onMsg(msg)).catch(() => {});
    };
    ws.onclose = () => { joined = false; clearInterval(hb); ws = null; if (!closed) setTimeout(connect, 2000); };
    ws.onerror = () => {};
  };
  connect();
  return {
    send(o) { if (!joined) return false; const b = seal(o); const id = crypto.randomBytes(8).toString('hex'); const n = Math.ceil(b.length / CHUNK) || 1; for (let i = 0; i < n; i++) push('broadcast', { type: 'broadcast', event: 'pair', payload: { id, i, n, x: b.slice(i * CHUNK, (i + 1) * CHUNK) } }); return true; },
    get ready() { return joined; },
    close() { closed = true; clearInterval(hb); try { ws && ws.close(); } catch {} },
  };
}

// ---------- on your main Milo ----------
let HOST = null; // { code, until, state: waiting|asking|sending|done|expired|refused, guest, m, timer }
export function start(userId) {
  if (typeof WebSocket === 'undefined') return { error: 'Adding a computer needs Node.js 22 or newer.' };
  stop();
  const code = newCode();
  HOST = { code, until: Date.now() + LIFE, state: 'waiting', guest: null, userId };
  HOST.m = meet(code, (msg) => {
    if (!HOST || HOST.code !== code) return;
    if (msg.t === 'hello' && (HOST.state === 'waiting' || HOST.state === 'asking')) { HOST.state = 'asking'; HOST.guest = { id: String(msg.id || '').slice(0, 40), name: String(msg.name || 'A computer').slice(0, 60), os: String(msg.os || '').slice(0, 20) }; }
  });
  HOST.timer = setTimeout(() => { if (HOST && HOST.code === code && HOST.state !== 'done') { HOST.state = 'expired'; HOST.m.close(); } }, LIFE);
  return status();
}
export function status() {
  if (!HOST) return { state: 'off' };
  return { state: HOST.state, code: HOST.state === 'waiting' || HOST.state === 'asking' ? HOST.code : '', guest: HOST.guest, minutesLeft: Math.max(0, Math.ceil((HOST.until - Date.now()) / 60000)) };
}
export function stop() { if (HOST) { clearTimeout(HOST.timer); try { HOST.m.close(); } catch {} } HOST = null; return { ok: true }; }

// What the new computer gets: who you are and your keys. Not this computer's chats, projects, folders or setup.
function pack() {
  mesh.meshKey(true); // your computers' shared key for finding each other (lib/mesh.js)
  const db = store.get(); const keys = {};
  for (const f of KEYFILES) { try { keys[f] = fs.readFileSync(path.join(store.dataDir(), f), 'utf8'); } catch {} }
  const profiles = {}; for (const [id, p] of Object.entries(db.profiles || {})) profiles[id] = { name: p.name, prefs: p.prefs, uses: p.uses, look: p.look, orb: p.orb };
  const s = { ...db.settings }; delete s.nicknames;
  return { users: db.users, profiles, vault: db.vault, settings: s, keys, from: sync.device(), network: { trusted: [sync.device().id] } };
}
export async function answer(allow) {
  if (!HOST || HOST.state !== 'asking') return { error: 'No computer is waiting to join.' };
  const m = HOST.m, g = HOST.guest;
  if (!allow) { m.send({ t: 'no' }); HOST.state = 'refused'; setTimeout(stop, 3000); return { ok: true }; }
  HOST.state = 'sending';
  m.send({ t: 'pack', pack: pack() });
  // trust the new computer for shared work right away (its own Milo has to switch on taking work itself)
  const db = store.get(); if (!db.network) db.network = { accept: false, trusted: [], offer: 'ask', share: true, asked: [] };
  if (g && g.id && !db.network.trusted.includes(g.id)) db.network.trusted.push(g.id);
  store.log(HOST.userId, 'devices', `Added ${g ? g.name : 'a computer'} with a code`); store.save();
  HOST.state = 'done'; setTimeout(() => { if (HOST && HOST.state === 'done') stop(); }, 60000);
  return { ok: true };
}

// ---------- on the new computer ----------
let GUEST = null; // { state: connecting|waiting|done|refused|error, error, m, timer }
export function join(code, os) {
  if (store.get().users.length) return { error: 'This Milo already has an account. Connect a fresh download instead.' };
  if (norm(code).length !== 12) return { error: 'The code has 12 letters and numbers, like ABCD-EFGH-JKLM.' };
  if (typeof WebSocket === 'undefined') return { error: 'Connecting needs Node.js 22 or newer.' };
  leave();
  const me = sync.device();
  const g = GUEST = { state: 'connecting', error: '' };
  g.m = meet(code, (msg) => {
    if (GUEST !== g) return;
    if (msg.t === 'no') { g.state = 'refused'; end(); }
    if (msg.t === 'pack' && msg.pack) { try { apply(msg.pack); g.state = 'done'; g.from = msg.pack.from && msg.pack.from.name; } catch (e) { g.state = 'error'; g.error = e.message; } end(); }
  });
  const hello = () => { if (GUEST !== g || ['done', 'refused', 'error'].includes(g.state)) return; if (g.m.send({ t: 'hello', id: me.id, name: me.name, os })) g.state = 'waiting'; };
  g.tick = setInterval(hello, 2500);
  g.timer = setTimeout(() => { if (GUEST === g && g.state !== 'done') { g.state = 'error'; g.error = g.state === 'connecting' ? 'Couldn’t reach your other Milo. Check both computers are online and the code is still showing.' : 'Your other Milo didn’t answer. Make sure the code is still showing there, then try again.'; end(); } }, 5 * 60 * 1000);
  function end() { clearInterval(g.tick); clearTimeout(g.timer); setTimeout(() => g.m.close(), 500); }
  return joinStatus();
}
export function joinStatus() { return GUEST ? { state: GUEST.state, error: GUEST.error, from: GUEST.from || '' } : { state: 'off' }; }
export function leave() { if (GUEST) { clearInterval(GUEST.tick); clearTimeout(GUEST.timer); try { GUEST.m.close(); } catch {} } GUEST = null; }

function apply(p) {
  const db = store.get();
  if (db.users.length) throw new Error('This Milo already has an account.');
  if (!Array.isArray(p.users) || !p.users.length) throw new Error('Nothing came over. Try again.');
  for (const [f, v] of Object.entries(p.keys || {})) if (KEYFILES.includes(f)) fs.writeFileSync(path.join(store.dataDir(), f), String(v), { mode: 0o600 });
  vault.reset();
  // same account and keys; this computer's own setup (folder, brain, hardware) still runs, so onboarded stays false
  const profiles = {}; for (const [id, x] of Object.entries(p.profiles || {})) profiles[id] = { ...x, onboarded: false };
  const net = db.network || { accept: false, trusted: [], offer: 'ask', share: true, asked: [] };
  for (const id of (p.network && p.network.trusted) || []) if (!net.trusted.includes(id)) net.trusted.push(id);
  setTimeout(() => mesh.start(), 500);
  store.replace({ ...db, users: p.users, profiles, vault: p.vault || [], settings: { ...db.settings, ...p.settings, ownerTried: true, connectedFrom: p.from && p.from.name }, network: net, sessions: [], codes: [] });
}
