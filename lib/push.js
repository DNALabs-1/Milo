// Push notifications to your phone (the installed Milo app), sent straight from your computer.
// Standard Web Push: messages are encrypted for your phone (RFC 8291) and signed with this computer's own
// key (VAPID). Apple's and Google's push services only pass them along; they can't read them.
// Also the morning briefing: at the time you pick, Milo writes a short briefing and pushes it.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as store from './store.js';
import * as events from './events.js';
import * as jarvis from './jarvis.js';

const b64u = (b) => Buffer.from(b).toString('base64url');
const KEYF = () => path.join(store.dataDir(), 'push.json');
let keys = null;
function vapid() {
  if (keys) return keys;
  try { keys = JSON.parse(fs.readFileSync(KEYF(), 'utf8')); } catch {}
  if (!keys) {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const j = publicKey.export({ format: 'jwk' });
    keys = { pub: b64u(Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')])), priv: privateKey.export({ format: 'pem', type: 'pkcs8' }) };
    fs.writeFileSync(KEYF(), JSON.stringify(keys), { mode: 0o600 });
  }
  return keys;
}
export const publicKey = () => vapid().pub;
const subs = () => { const db = store.get(); if (!db.push) db.push = []; return db.push; };
export const list = (userId) => subs().filter((s) => s.userId === userId).map((s) => ({ id: s.id, name: s.name, at: s.at }));

export function subscribe(userId, sub, name) {
  if (!sub || !/^https:\/\//.test(String(sub.endpoint || '')) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return { error: 'That phone didn’t send a usable subscription.' };
  const db = store.get(); db.push = subs().filter((s) => s.endpoint !== sub.endpoint);
  db.push.push({ id: store.id('ps_'), userId, endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, name: String(name || 'Phone').slice(0, 60), at: new Date().toISOString() });
  store.save(); return { ok: true };
}
export function unsubscribe(userId, id) { const db = store.get(); db.push = subs().filter((s) => !(s.userId === userId && s.id === id)); store.save(); return { ok: true }; }

const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
export function encrypt(sub, payload) {
  const ua = Buffer.from(sub.keys.p256dh, 'base64url'); const auth = Buffer.from(sub.keys.auth, 'base64url');
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); const as = ecdh.getPublicKey();
  const secret = ecdh.computeSecret(ua);
  const ikm = hmac(hmac(auth, secret), Buffer.concat([Buffer.from('WebPush: info\0'), ua, as, Buffer.from([1])]));
  const salt = crypto.randomBytes(16); const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21); salt.copy(head, 0); head.writeUInt32BE(4096, 16); head.writeUInt8(65, 20);
  return Buffer.concat([head, as, ct]);
}
function jwt(aud) {
  const h = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const p = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:hello@milo.app' }));
  const sig = crypto.sign('sha256', Buffer.from(h + '.' + p), { key: vapid().priv, dsaEncoding: 'ieee-p1363' });
  return `${h}.${p}.${b64u(sig)}`;
}

// Send to every phone this person turned notifications on for. Also shows in the open Milo window.
export async function send(userId, msg) {
  const payload = JSON.stringify({ title: String(msg.title || 'Milo').slice(0, 80), body: String(msg.body || '').slice(0, 600), url: msg.url || '/app/' });
  let sent = 0;
  for (const s of subs().filter((x) => x.userId === userId)) {
    try {
      const r = await fetch(s.endpoint, { method: 'POST', headers: { TTL: '86400', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Urgency: msg.urgent ? 'high' : 'normal', Authorization: `vapid t=${jwt(new URL(s.endpoint).origin)}, k=${vapid().pub}` }, body: encrypt(s, payload), signal: AbortSignal.timeout(15000) });
      if (r.status === 404 || r.status === 410) { const db = store.get(); db.push = subs().filter((x) => x !== s); store.save(); } else if (r.ok) sent++;
    } catch {}
  }
  return { sent };
}
export function notify(userId, title, body, go) {
  events.emit(userId, 'notice', { text: `${title}: ${body}`.slice(0, 300), go });
  return send(userId, { title, body, url: '/app/' + (go ? '#/' + go : '') });
}

// ---------- morning briefing ----------
const prefs = (userId) => (((store.get().profiles[userId] || {}).prefs) || {}).briefing || {};
export function briefingStart(ai) {
  setInterval(() => {
    const now = new Date(); const hm = now.toTimeString().slice(0, 5); const day = now.toISOString().slice(0, 10);
    for (const u of store.get().users) {
      const b = prefs(u.id); if (!b.on || (b.time || '07:30') !== hm) continue;
      if (b.days === 'weekdays' && [0, 6].includes(now.getDay())) continue;
      const prof = store.get().profiles[u.id]; if (!prof || (prof.briefingSent === day)) continue;
      prof.briefingSent = day; store.save();
      briefNow(u.id, ai);
    }
  }, 30000);
}
export function briefNow(userId, ai) {
  return ai.run(userId, { need: 'fast', kind: 'briefing', web: false, readOnly: true, title: 'Morning briefing',
    system: 'You are Milo, writing a morning briefing for a busy, non-technical owner. Warm, direct, short.',
    prompt: `Write today's briefing in 4-6 short lines: what finished overnight, what's running, what needs them today, and any numbers worth knowing. No headings.\n\n${jarvis.digest(userId)}` })
    .then(async (r) => {
      const text = (r.text || '').trim(); if (!text) return { error: r.error || 'No briefing.' };
      const db = store.get(); db.briefings = (db.briefings || []).filter((x) => x.userId !== userId || Date.now() - new Date(x.at) < 30 * 864e5);
      db.briefings.unshift({ userId, at: new Date().toISOString(), text }); store.save();
      const s = await notify(userId, 'Good morning', text.split('\n').slice(0, 3).join(' '), 'home');
      return { ok: true, text, sent: s.sent };
    });
}
export const lastBriefing = (userId) => ((store.get().briefings || []).find((x) => x.userId === userId)) || null;
