// Phone access. Milo keeps one quiet outbound connection to a relay (Supabase Realtime)
// and swaps sealed messages with the phones you paired. Every message is encrypted with
// AES-256-GCM using a key that only this computer and your paired phones have; the relay
// sees only scrambled bytes and stores nothing. Nothing on your computer is opened to the internet.
import crypto from 'node:crypto';
import * as store from './store.js';
import { RELAY } from './config.js';

const CHUNK = 24000;            // characters of base64 per broadcast message
const MAX_AGE = 2 * 60 * 1000;  // reject messages older than this (replays)

let ws = null, joined = false, hb = null, ref = 0, backoff = 1000, closing = false, handler = null, lastError = '', lastMsg = 0, dog = null;
const seen = new Map();
const parts = new Map();

export function cfg() {
  const db = store.get();
  if (!db.relay) db.relay = { enabled: false, channel: '', key: '', devices: [] };
  if (!db.relay.channel) { db.relay.channel = crypto.randomBytes(16).toString('hex'); db.relay.key = crypto.randomBytes(32).toString('base64url'); store.save(); }
  return db.relay;
}

// Your own relay (a free Supabase project of your own) instead of Milo's shared one. Set in Settings › Phone.
export function active() { const r = (store.get().settings || {}).relay; return r && r.url && r.key ? { url: r.url, key: r.key, own: true } : { url: RELAY.url, key: RELAY.key, own: false }; }
const relayTag = () => { const r = active(); return r.own ? '.r' + Buffer.from(JSON.stringify([r.url, r.key])).toString('base64url') : ''; };
export function link() { const c = cfg(); return `${RELAY.web}/app/#pair=${c.channel}.${c.key}${relayTag()}`; }

// Check a relay works before switching to it: connect, join a test channel, and hear back within 10 seconds.
export function test(url, key) {
  return new Promise((done) => {
    if (typeof WebSocket === 'undefined') return done({ error: 'This needs Node.js 22 or newer.' });
    let w; const t = 'realtime:milo-test-' + crypto.randomBytes(6).toString('hex');
    const end = (r) => { clearTimeout(timer); try { w.close(); } catch {} done(r); };
    const timer = setTimeout(() => end({ error: 'The relay didn’t answer. Check the project URL and key.' }), 10000);
    try { w = new WebSocket(url.replace(/^http/, 'ws') + `/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=1.0.0`); } catch (e) { clearTimeout(timer); return done({ error: e.message }); }
    w.onopen = () => w.send(JSON.stringify({ topic: t, event: 'phx_join', payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } }, ref: '1' }));
    w.onmessage = (m) => { let d; try { d = JSON.parse(m.data); } catch { return; } if (d.event === 'phx_reply' && d.topic === t) end(d.payload && d.payload.status === 'ok' ? { ok: true } : { error: 'The relay said no. Make sure Realtime is on in that Supabase project.' }); };
    w.onerror = () => end({ error: 'Couldn’t connect. Check the project URL (it looks like https://abcd.supabase.co) and the key.' });
  });
}
export function setOwn(r) {
  const db = store.get(); if (r) db.settings.relay = { url: r.url, key: r.key, at: new Date().toISOString() }; else delete db.settings.relay; store.save();
  disconnect(); if (cfg().enabled) connect();
}

export function status() {
  const c = cfg();
  const r = active(); return { enabled: c.enabled, connected: joined, error: joined ? '' : lastError, link: c.enabled ? link() : '', web: RELAY.web, devices: c.devices, relay: r.own ? { own: true, url: r.url } : { own: false } };
}

export function start(onMessage) {
  handler = onMessage; if (cfg().enabled) connect();
  // Free Supabase projects go to sleep after a week with no use. Say hello once a day so your own relay stays awake.
  const poke = () => { const r = active(); if (r.own) fetch(r.url + '/rest/v1/', { headers: { apikey: r.key }, signal: AbortSignal.timeout(15000) }).catch(() => {}); };
  setTimeout(poke, 120000); setInterval(poke, 24 * 3600e3);
}

export function setEnabled(on) {
  const c = cfg(); c.enabled = !!on; store.save();
  if (on) connect(); else disconnect();
}

// New channel and key: every paired phone is signed out and must scan again.
export function reset() {
  const db = store.get();
  const was = cfg().enabled;
  disconnect();
  db.relay = { enabled: was, channel: '', key: '', devices: [] };
  cfg();
  if (was) connect();
}

export function forgetDevice(id) { const c = cfg(); c.devices = c.devices.filter((x) => x.id !== id); store.save(); return { ok: true }; }
export function touchDevice(id, name) {
  const c = cfg(); if (!id) return;
  let d = c.devices.find((x) => x.id === id);
  if (!d) {
    d = { id: String(id).slice(0, 40), name: String(name || 'Phone').slice(0, 60), pairedAt: new Date().toISOString() };
    // The same phone added to the home screen after pairing in its browser: keep just the app, not two phones
    const m = d.name.match(/^(.*) · home-screen app$/);
    if (m) c.devices = c.devices.filter((x) => !(x.name === m[1] + ' · browser' || (x.name === m[1] && Date.now() - new Date(x.lastSeen || x.pairedAt).getTime() < 7 * 864e5)));
    c.devices.push(d);
  }
  d.lastSeen = new Date().toISOString(); store.save();
}

function topic() { return 'realtime:milo-' + cfg().channel; }
function wsUrl() { const r = active(); return r.url.replace(/^http/, 'ws') + `/realtime/v1/websocket?apikey=${encodeURIComponent(r.key)}&vsn=1.0.0`; }
function push(event, payload, t = topic()) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++ref) })); }

// A connection can look open but be dead (the computer slept, the Wi-Fi changed). If the relay goes quiet
// for over a minute, drop it and connect again, so phones can always reach this computer.
function watchdog() {
  if (dog) return;
  dog = setInterval(() => { if (ws && ws.readyState === 1 && Date.now() - lastMsg > 70000) { lastError = 'Reconnecting to the relay…'; try { ws.close(); } catch {} } else if (!ws && cfg().enabled && !closing) connect(); }, 15000);
}
function connect() {
  watchdog();
  if (ws) return;
  if (typeof WebSocket === 'undefined') { lastError = 'Phone access needs Node.js 22 or newer on this computer.'; return; }
  closing = false;
  try { ws = new WebSocket(wsUrl()); } catch (e) { lastError = e.message; ws = null; return; }
  const myTopic = topic();
  ws.onopen = () => {
    push('phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } }, myTopic);
    hb = setInterval(() => push('heartbeat', {}, 'phoenix'), 25000);
    lastMsg = Date.now();
  };
  ws.onmessage = (m) => {
    lastMsg = Date.now();
    let d; try { d = JSON.parse(m.data); } catch { return; }
    if (d.event === 'phx_reply' && d.topic === myTopic && d.payload) {
      if (d.payload.status === 'ok') { if (!joined) console.log('  Phone access: connected.'); joined = true; lastError = ''; backoff = 1000; }
      else if (!joined) lastError = 'The relay refused the connection.';
    }
    if (d.event === 'broadcast' && d.payload && d.payload.event === 'msg') receive(d.payload.payload);
  };
  ws.onerror = () => { lastError = 'Can’t reach the relay. Check this computer’s internet connection.'; };
  ws.onclose = () => {
    joined = false; clearInterval(hb); ws = null;
    if (!closing && cfg().enabled) { setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 30000); }
  };
}

function disconnect() { closing = true; joined = false; clearInterval(hb); if (ws) { try { ws.close(); } catch {} } ws = null; }

// ---------- sealing ----------
const keyBuf = () => Buffer.from(cfg().key, 'base64url');
function seal(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', keyBuf(), iv);
  c.setAAD(Buffer.from('c'));
  const ct = Buffer.concat([c.update(JSON.stringify({ ...obj, ts: Date.now() })), c.final(), c.getAuthTag()]);
  return Buffer.concat([iv, ct]).toString('base64');
}
function open(b64) {
  const buf = Buffer.from(b64, 'base64');
  const iv = buf.subarray(0, 12), tag = buf.subarray(buf.length - 16), ct = buf.subarray(12, buf.length - 16);
  const d = crypto.createDecipheriv('aes-256-gcm', keyBuf(), iv);
  d.setAAD(Buffer.from('p')); d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(ct), d.final()]).toString());
}

function receive(p) {
  if (!p || p.d !== 'p' || typeof p.x !== 'string' || !p.id) return;
  let b64 = p.x;
  if (p.n > 1) {
    if (p.n > 400) return;
    const e = parts.get(p.id) || { got: [], at: Date.now() }; e.got[p.i] = p.x; parts.set(p.id, e);
    if (e.got.filter((x) => x !== undefined).length < p.n) return;
    parts.delete(p.id); b64 = e.got.join('');
  }
  let msg; try { msg = open(b64); } catch { return; }      // not sealed with our key: ignore
  if (!msg.ts || Math.abs(Date.now() - msg.ts) > MAX_AGE || seen.has(p.id)) return;
  seen.set(p.id, Date.now());
  if (seen.size > 2000) for (const [k, t] of seen) if (Date.now() - t > MAX_AGE) seen.delete(k);
  for (const [k, e] of parts) if (Date.now() - e.at > MAX_AGE) parts.delete(k);
  Promise.resolve(handler && handler(msg)).catch((e) => console.error('relay', e));
}

export function send(obj) {
  if (!joined) return false;
  const b64 = seal(obj);
  const id = crypto.randomBytes(8).toString('hex');
  const n = Math.ceil(b64.length / CHUNK) || 1;
  for (let i = 0; i < n; i++) push('broadcast', { type: 'broadcast', event: 'msg', payload: { d: 'c', id, i, n, x: b64.slice(i * CHUNK, (i + 1) * CHUNK) } });
  return true;
}
