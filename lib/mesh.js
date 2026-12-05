// Your computers find each other without a shared Drive folder. Computers joined with a code (lib/pair.js) share a
// secret "mesh key". Each one meets the others on the relay at a spot only that key opens, and every 30 seconds says
// "here I am": its name, how busy it is, its graphics card and drives, which AIs it has. Everything is sealed with the
// key, so the relay sees only scrambled bytes. Nothing about your files or work goes out, only this card.
import crypto from 'node:crypto';
import * as store from './store.js';
import * as sync from './sync.js';
import { active } from './relay.js';

const PEERS = new Map(); // id -> card
let ws = null, hb = null, beat = null, ref = 0, joined = false, topic = '', key = null, closing = false;
export function meshKey(create) {
  const s = store.get().settings;
  if (!s.meshKey && create) { s.meshKey = crypto.randomBytes(32).toString('base64url'); store.save(); start(); }
  return s.meshKey || '';
}
const seal = (o) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv); return Buffer.concat([iv, c.update(JSON.stringify({ ...o, ts: Date.now() })), c.final(), c.getAuthTag()]).toString('base64'); };
const open = (b) => { const buf = Buffer.from(b, 'base64'); const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12)); d.setAuthTag(buf.subarray(buf.length - 16)); return JSON.parse(Buffer.concat([d.update(buf.subarray(12, buf.length - 16)), d.final()]).toString()); };
const push = (event, payload, t = topic) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++ref) })); };
function say() { if (!joined) return; try { const x = seal({ t: 'here', card: sync.presenceCard() }); if (x.length < 200000) push('broadcast', { type: 'broadcast', event: 'mesh', payload: { x } }); } catch {} }

export function start() {
  const k = meshKey(false); if (!k || typeof WebSocket === 'undefined' || ws) return;
  key = crypto.createHash('sha256').update('milo-mesh-key|' + k).digest();
  topic = 'realtime:milo-mesh-' + crypto.createHash('sha256').update('milo-mesh|' + k).digest('hex').slice(0, 32);
  closing = false;
  const r = active();
  try { ws = new WebSocket(r.url.replace(/^http/, 'ws') + `/realtime/v1/websocket?apikey=${encodeURIComponent(r.key)}&vsn=1.0.0`); } catch { ws = null; setTimeout(start, 30000); return; }
  ws.onopen = () => { push('phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } }); hb = setInterval(() => push('heartbeat', {}, 'phoenix'), 25000); };
  ws.onmessage = (m) => {
    let d; try { d = JSON.parse(m.data); } catch { return; }
    if (d.event === 'phx_reply' && d.topic === topic && d.payload && d.payload.status === 'ok' && !joined) { joined = true; say(); }
    if (d.event !== 'broadcast' || !d.payload || d.payload.event !== 'mesh') return;
    let msg; try { msg = open(d.payload.payload.x); } catch { return; }
    if (!msg.ts || Math.abs(Date.now() - msg.ts) > 5 * 60 * 1000) return;
    if (msg.t === 'here' && msg.card && msg.card.id && msg.card.id !== sync.device().id) {
      const fresh = !PEERS.has(msg.card.id);
      PEERS.set(msg.card.id, { ...msg.card, lastSeen: new Date().toISOString(), via: 'relay' });
      if (fresh) say(); // a computer just came online: answer so it sees this one straight away
    }
  };
  ws.onclose = () => { joined = false; clearInterval(hb); ws = null; if (!closing) setTimeout(start, 5000); };
  ws.onerror = () => {};
  clearInterval(beat); beat = setInterval(say, 30000);
}
export function stop() { closing = true; clearInterval(hb); clearInterval(beat); try { ws && ws.close(); } catch {} ws = null; joined = false; }
// Computers heard from through the relay (seen in the last 10 minutes count as known; online = last 2 minutes).
export function peers() {
  for (const [id, c] of PEERS) if (Date.now() - new Date(c.lastSeen).getTime() > 7 * 864e5) PEERS.delete(id);
  return [...PEERS.values()].map((c) => ({ ...c, online: Date.now() - new Date(c.lastSeen).getTime() < 120000 }));
}
export const status = () => ({ on: !!meshKey(false), joined, peers: PEERS.size });
