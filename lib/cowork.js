// Cowork and your Crew: sharing projects, automations and Pods with other people who use Milo.
//
//  - Your Crew: people you've added. Each Milo has a private "Milo code" (an inbox on the relay plus the key
//    that locks it). Swap codes once and you're in each other's Crew, so sharing is one tap after that.
//  - A share is either a copy (they get their own version) or live, with one of three access levels:
//    view, comment, or edit (edit can also change and run steps, using the owner's AIs on the owner's computer).
//  - Everything goes through the same encrypted relay as phone access. Each share has its own key; the relay
//    only ever sees scrambled bytes. Stop sharing and the key is thrown away.
//  - Keys, passwords, files on your computer and chats are never shared. Only what's in the item itself.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as events from './events.js';
import * as projects from './projects.js';
import * as engines from './engines.js';
import * as ai from './ai.js';
import * as studio from './studio.js';
import { RELAY } from './config.js';

const CHUNK = 24000, MAX_AGE = 5 * 60 * 1000;
const ROLES = { copy: 'Gets a copy', view: 'Can view', comment: 'Can comment', edit: 'Can edit' };

function db() {
  const d = store.get();
  if (!d.cowork) d.cowork = {};
  const c = d.cowork;
  if (!c.me) { c.me = { inbox: crypto.randomBytes(16).toString('hex'), key: crypto.randomBytes(32).toString('base64url') }; store.save(); }
  for (const k of ['friends', 'requests', 'shares', 'joined']) if (!c[k]) c[k] = [];
  return c;
}
const owner = () => { const d = store.get(); return d.users.find((u) => u.role === 'admin') || d.users[0]; };
const myName = () => { const d = store.get(); const u = owner(); const n = u && ((d.profiles || {})[u.id] || {}).name; return (n || (u && u.email ? u.email.split('@')[0] : '') || 'A Milo user').slice(0, 40); };
// Which relay (message mailbox) a channel lives on. Milo's shared one by default, or your own if you set one
// up (Settings › Phone). A code made on your own relay carries its address, so friends' Milos know where to go.
const DEF = () => ({ url: RELAY.url, key: RELAY.key });
export const mine = () => { const r = (store.get().settings || {}).relay; return r && r.url && r.key ? { url: r.url, key: r.key } : DEF(); };
const isDef = (r) => !r || r.url === RELAY.url;
const tag = (r) => isDef(r) ? '' : '.r' + Buffer.from(JSON.stringify([r.url, r.key])).toString('base64url');
const untag = (t) => { if (!t) return null; try { const [u, k] = JSON.parse(Buffer.from(t, 'base64url').toString()); return (/^https:\/\/[\w.-]+(:\d+)?\/?$/.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(u)) && typeof k === 'string' && k.length < 400 ? { url: u.replace(/\/$/, ''), key: k } : null; } catch { return null; } };
const rel = (x) => (x && x.relay) || DEF();
export const myCode = () => `milo1.${db().me.inbox}.${db().me.key}${tag(mine())}`;
const parseCode = (s, pre) => { const m = new RegExp(`${pre}\\.([0-9a-f]{32})\\.([A-Za-z0-9_-]{40,}?)(?:\\.r([A-Za-z0-9_-]+))?(?![A-Za-z0-9_-])`).exec(String(s || '')); if (!m) return null; const r = untag(m[3]); return { ch: m[1], key: m[2], relay: r && !isDef(r) ? r : undefined }; };
const say = (userId, text, go) => events.emit(userId, 'notice', { text, go });
const ping = (userId) => events.emit(userId, 'cowork', {});

// ---------- the connections (one socket per relay, many channels on each) ----------
let ref = 0, started = false;
const conns = new Map(); // relay url -> { r, ws, joined:Set(topic), hb, backoff, lastMsg }
const chans = new Map(); // relay url + ' ' + topic -> { key, inAad, outAad, on, url, t }
const seen = new Map(), parts = new Map();
const topicOf = (ch) => 'realtime:milo-cw-' + ch;
const ck = (r, t) => r.url + ' ' + t;
function conn(r) { let c = conns.get(r.url); if (!c) { c = { r, ws: null, joined: new Set(), hb: null, backoff: 1000, lastMsg: 0 }; conns.set(r.url, c); } return c; }
function push(c, event, payload, t) { if (c.ws && c.ws.readyState === 1) c.ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++ref) })); }
function joinTopic(c, t) { push(c, 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } }, t); }
function listen(ch, key, inAad, outAad, on, r = DEF()) { const t = topicOf(ch); const k = ck(r, t); const had = chans.has(k); chans.set(k, { key, inAad, outAad, on, url: r.url, t }); const c = conn(r); if (!had && c.ws && c.ws.readyState === 1) joinTopic(c, t); connect(r); }
function unlisten(ch, r = DEF()) { const t = topicOf(ch); chans.delete(ck(r, t)); const c = conns.get(r.url); if (c) { c.joined.delete(t); push(c, 'phx_leave', {}, t); } }
function connect(r = DEF()) {
  const c = conn(r); if (c.ws || typeof WebSocket === 'undefined') return;
  try { c.ws = new WebSocket(r.url.replace(/^http/, 'ws') + `/realtime/v1/websocket?apikey=${encodeURIComponent(r.key)}&vsn=1.0.0`); } catch { c.ws = null; return; }
  const ws = c.ws;
  ws.onopen = () => { c.lastMsg = Date.now(); for (const x of chans.values()) if (x.url === r.url) joinTopic(c, x.t); c.hb = setInterval(() => push(c, 'heartbeat', {}, 'phoenix'), 25000); };
  ws.onmessage = (m) => {
    c.lastMsg = Date.now(); let d; try { d = JSON.parse(m.data); } catch { return; }
    if (d.event === 'phx_reply' && chans.has(ck(r, d.topic)) && d.payload && d.payload.status === 'ok') { const first = !c.joined.has(d.topic); c.joined.add(d.topic); if (first) onJoined(d.topic); c.backoff = 1000; }
    if (d.event === 'broadcast' && d.payload && d.payload.event === 'cw') receive(ck(r, d.topic), d.payload.payload);
  };
  ws.onclose = () => { clearInterval(c.hb); c.ws = null; c.joined = new Set(); const still = [...chans.values()].some((x) => x.url === r.url); if (still) { setTimeout(() => connect(r), c.backoff); c.backoff = Math.min(c.backoff * 2, 30000); } else conns.delete(r.url); };
  ws.onerror = () => {};
}
function seal(key, aad, obj) {
  const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), iv); c.setAAD(Buffer.from(aad));
  return Buffer.concat([iv, c.update(JSON.stringify({ ...obj, ts: Date.now() })), c.final(), c.getAuthTag()]).toString('base64');
}
function unseal(key, aad, b64) {
  const buf = Buffer.from(b64, 'base64'); const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), buf.subarray(0, 12));
  d.setAAD(Buffer.from(aad)); d.setAuthTag(buf.subarray(buf.length - 16));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(12, buf.length - 16)), d.final()]).toString());
}
function receive(k, p) {
  const c = chans.get(k); if (!c || !p || typeof p.x !== 'string' || !p.id || seen.has(p.id)) return;
  let b64 = p.x;
  if (p.n > 1) { if (p.n > 200) return; const e = parts.get(p.id) || { got: [], at: Date.now() }; e.got[p.i] = p.x; parts.set(p.id, e); if (e.got.filter((x) => x !== undefined).length < p.n) return; parts.delete(p.id); b64 = e.got.join(''); }
  let msg; try { msg = unseal(c.key, c.inAad, b64); } catch { return; }
  if (!msg.ts || Math.abs(Date.now() - msg.ts) > MAX_AGE) return;
  seen.set(p.id, Date.now()); if (seen.size > 3000) for (const [k, v] of seen) if (Date.now() - v > MAX_AGE) seen.delete(k);
  Promise.resolve(c.on(msg)).catch((e) => console.error('cowork', e.message));
}
// Send on a channel, joining it for a moment if it isn't one we listen on (a friend's inbox).
async function send(ch, key, aad, obj, r = DEF()) {
  const t = topicOf(ch); const k = ck(r, t); const temp = !chans.has(k);
  if (temp) chans.set(k, { key, inAad: '-', outAad: aad, on: () => {}, url: r.url, t });
  const c = conn(r); if (!c.ws) connect(r);
  for (let i = 0; i < 40 && !c.joined.has(t); i++) { if (c.ws && c.ws.readyState === 1 && i % 10 === 0) joinTopic(c, t); await new Promise((res) => setTimeout(res, 250)); }
  if (!c.joined.has(t)) { if (temp) chans.delete(k); return false; }
  const b64 = seal(key, aad, obj); const id = crypto.randomBytes(8).toString('hex'); const n = Math.ceil(b64.length / CHUNK) || 1;
  for (let i = 0; i < n; i++) push(c, 'broadcast', { type: 'broadcast', event: 'cw', payload: { id, i, n, x: b64.slice(i * CHUNK, (i + 1) * CHUNK) } }, t);
  if (temp) setTimeout(() => { const x = chans.get(k); if (x && x.inAad === '-') unlisten(ch, r); }, 3000);
  return true;
}

// ---------- your Crew ----------
export function addFriend(userId, code) {
  const c = db(); const f = parseCode(code, 'milo1'); if (!f) return { error: 'That isn’t a Milo code. It starts with “milo1.”' };
  if (f.ch === c.me.inbox) return { error: 'That’s your own Milo code.' };
  let fr = c.friends.find((x) => x.inbox === f.ch);
  if (!fr) { fr = { id: store.id('fr_'), inbox: f.ch, key: f.key, relay: f.relay, name: 'Waiting for them…', status: 'asked', at: new Date().toISOString() }; c.friends.push(fr); }
  else fr.relay = f.relay;
  c.requests = c.requests.filter((r) => r.inbox !== f.ch);
  store.save();
  send(f.ch, f.key, 'i', { t: 'friend', from: { name: myName(), code: myCode() } }, rel(f)).then((ok) => { if (!ok) { fr.note = 'Couldn’t reach the relay. Milo will try again.'; store.save(); ping(userId); } });
  ping(userId); return { friend: fr };
}
export function answerRequest(userId, id, yes) {
  const c = db(); const r = c.requests.find((x) => x.id === id); if (!r) return { error: 'Not found.' };
  c.requests = c.requests.filter((x) => x !== r); store.save();
  if (yes) return addFriend(userId, r.code);
  ping(userId); return { ok: true };
}
export function removeFriend(userId, id) { const c = db(); c.friends = c.friends.filter((f) => f.id !== id); store.save(); ping(userId); return { ok: true }; }

function onInbox(msg) {
  const c = db(); const u = owner(); if (!u) return;
  const from = msg.from || {}; const fc = parseCode(from.code, 'milo1'); if (!fc) return;
  let fr = c.friends.find((x) => x.inbox === fc.ch);
  if (msg.t === 'friend') {
    if (fr) { fr.name = String(from.name || fr.name).slice(0, 40); fr.status = 'friends'; fr.key = fc.key; fr.relay = fc.relay; store.save(); send(fc.ch, fc.key, 'i', { t: 'friend-ok', from: { name: myName(), code: myCode() } }, rel(fc)); say(u.id, `${fr.name} is in your Crew now.`, 'cowork'); }
    else if (!c.requests.some((r) => r.inbox === fc.ch)) { c.requests.push({ id: store.id('rq_'), inbox: fc.ch, name: String(from.name || 'Someone').slice(0, 40), code: from.code, at: new Date().toISOString() }); store.save(); say(u.id, `${String(from.name || 'Someone').slice(0, 40)} wants to add you to their Milo Crew.`, 'cowork'); }
  } else if (msg.t === 'friend-ok' && fr) { fr.name = String(from.name || fr.name).slice(0, 40); fr.status = 'friends'; fr.relay = fc.relay; store.save(); say(u.id, `${fr.name} is in your Crew now.`, 'cowork'); }
  else if (msg.t === 'shared' && fr && msg.share) {
    const sc = parseCode(msg.share.code, 'cw1'); if (!sc || c.joined.some((j) => j.ch === sc.ch)) return;
    c.joined.push({ id: store.id('jn_'), ch: sc.ch, key: sc.key, relay: sc.relay, status: 'invited', from: fr.name, name: String(msg.share.name || 'Something').slice(0, 80), kind: msg.share.kind, role: msg.share.role, at: new Date().toISOString() });
    store.save(); say(u.id, `${fr.name} shared “${String(msg.share.name || '').slice(0, 60)}” with you.`, 'cowork');
  }
  ping(u.id);
}

// ---------- sharing (the owner's side) ----------
function snapshot(s) {
  if (s.kind === 'pod') {
    const t = (store.get().tools || []).find((x) => x.id === s.itemId && x.userId === s.userId); if (!t) return null;
    let html = ''; try { html = fs.readFileSync(path.join(store.dataDir(), 'tools', t.id + '.html'), 'utf8'); } catch {}
    return { kind: 'pod', name: t.name, icon: t.icon, podKind: t.kind, html: html.slice(0, 1500000), status: t.status };
  }
  const p = projects.get(s.userId, s.itemId); if (!p) return null;
  let about = p.about || ''; if (!about) { try { about = fs.readFileSync(path.join(p.dir, '00_brief', 'BRIEF.md'), 'utf8').slice(0, 2000); } catch {} }
  return { kind: p.kind === 'automation' ? 'automation' : 'project', name: p.name, about, trigger: p.trigger || null,
    tasks: p.tasks.map((t) => ({ id: t.id, title: t.title, goal: (t.goal || '').slice(0, 1500), status: t.status, kind: t.kind, icon: t.icon || '', dependsOn: t.dependsOn || [], engine: t.engine ? engines.name(t.engine, s.userId) : '', result: String(t.handoff || '').slice(0, 1500) })) };
}
const shareCode = (s) => `cw1.${s.ch}.${s.key}${tag(s.relay)}`;
function hostMsg(s, obj) { return send(s.ch, s.key, 'h', obj, rel(s)); }
function snapMsg(s) { const snap = snapshot(s); return { t: 'snap', role: s.role, owner: myName(), snap, comments: (s.comments || []).slice(-200), at: new Date().toISOString(), gone: !snap }; }
const timers = new Map();
function pushSnap(s) { clearTimeout(timers.get(s.id)); timers.set(s.id, setTimeout(() => hostMsg(s, snapMsg(s)), 1200)); }

export function share(userId, body) {
  const c = db(); const kind = ['project', 'automation', 'pod'].includes(body.kind) ? body.kind : ''; const role = ROLES[body.role] ? body.role : '';
  if (!kind || !role) return { error: 'Pick what to share and how.' };
  const s = { id: store.id('sh_'), userId, kind, itemId: String(body.itemId || ''), role, ch: crypto.randomBytes(16).toString('hex'), key: crypto.randomBytes(32).toString('base64url'), guests: [], comments: [], at: new Date().toISOString() };
  if (!isDef(mine())) s.relay = mine();
  const snap = snapshot(s); if (!snap) return { error: 'Couldn’t find that item.' };
  s.name = snap.name; c.shares.push(s); store.save();
  listen(s.ch, s.key, 'g', 'h', (m) => onGuest(s, m), rel(s));
  const to = (body.friends || []).map((id) => c.friends.find((f) => f.id === id && f.status === 'friends')).filter(Boolean);
  for (const f of to) send(f.inbox, f.key, 'i', { t: 'shared', from: { name: myName(), code: myCode() }, share: { code: shareCode(s), name: s.name, kind, role } }, rel(f));
  store.log(userId, 'cowork', `Shared ${kind} “${s.name}” (${ROLES[role]})`);
  ping(userId); return { share: view(s), code: shareCode(s), sentTo: to.map((f) => f.name) };
}
export function sendToFriend(userId, sid, fid) {
  const c = db(); const s = c.shares.find((x) => x.id === sid && x.userId === userId); const f = c.friends.find((x) => x.id === fid && x.status === 'friends');
  if (!s || !f) return { error: 'Not found.' };
  send(f.inbox, f.key, 'i', { t: 'shared', from: { name: myName(), code: myCode() }, share: { code: shareCode(s), name: s.name, kind: s.kind, role: s.role } }, rel(f));
  return { ok: true };
}
export function stopShare(userId, sid) {
  const c = db(); const s = c.shares.find((x) => x.id === sid && x.userId === userId); if (!s) return { error: 'Not found.' };
  hostMsg(s, { t: 'revoked' }).finally(() => unlisten(s.ch, rel(s)));
  c.shares = c.shares.filter((x) => x !== s); store.save(); ping(userId); return { ok: true };
}
async function onGuest(s, m) {
  const g = m.guest || {}; const gid = String(g.id || '').slice(0, 40);
  if (gid) { let x = s.guests.find((y) => y.id === gid); if (!x) { x = { id: gid, name: String(g.name || 'Someone').slice(0, 40), at: new Date().toISOString() }; s.guests.push(x); say(s.userId, `${x.name} opened “${s.name}”.`, 'cowork'); } x.seen = new Date().toISOString(); store.save(); ping(s.userId); }
  const who = (s.guests.find((y) => y.id === gid) || {}).name || 'Someone';
  if (m.t === 'hello') return hostMsg(s, snapMsg(s));
  if (m.t === 'comment' && ['comment', 'edit'].includes(s.role)) {
    const text = String(m.text || '').trim().slice(0, 2000); if (!text) return;
    s.comments.push({ id: store.id('cm_'), who, text, taskId: String(m.taskId || ''), at: new Date().toISOString() }); store.save();
    say(s.userId, `${who} commented on “${s.name}”: ${text.slice(0, 80)}`, 'cowork'); ping(s.userId); return pushSnap(s);
  }
  if (m.t === 'edit' && s.role === 'edit') {
    const o = m.op || {}; const uid = s.userId; let r = {};
    if (s.kind === 'pod') { if (o.op === 'improve' && String(o.text || '').trim().length > 7) r = studio.tool(uid, { id: s.itemId, description: String(o.text).slice(0, 2000) }); }
    else if (o.op === 'status' && ['done', 'todo'].includes(o.status)) projects.markTask(uid, s.itemId, String(o.tid), o.status);
    else if (o.op === 'task') r = projects.updateTask(uid, s.itemId, String(o.tid), { title: o.title, goal: o.goal, fromOutside: who });
    else if (o.op === 'add') r = projects.addTask(uid, s.itemId, { title: String(o.title || '').slice(0, 120), goal: String(o.goal || '').slice(0, 3000), engine: ai.best(uid, 'agent') || ai.best(uid, 'deep'), fromOutside: who });
    else if (o.op === 'run') r = projects.runTask(uid, s.itemId, String(o.tid)) || {};
    store.log(uid, 'cowork', `${who} changed “${s.name}” (${o.op})`);
    if (r && r.error) return hostMsg(s, { t: 'error', to: gid, error: r.error });
    return pushSnap(s);
  }
}
const view = (s) => ({ id: s.id, kind: s.kind, itemId: s.itemId, name: s.name, role: s.role, roleName: ROLES[s.role], code: shareCode(s), guests: s.guests, comments: (s.comments || []).slice(-50), at: s.at });

// ---------- shared with you (the other side) ----------
const me = () => ({ id: db().me.inbox.slice(0, 12), name: myName() });
function guestListen(j) { listen(j.ch, j.key, 'h', 'g', (m) => onHost(j, m), rel(j)); }
const gsend = (j, obj) => send(j.ch, j.key, 'g', obj, rel(j));
function onHost(j, m) {
  const u = owner(); if (!u) return;
  if (m.t === 'snap') { j.snap = m.snap; j.role = m.role || j.role; j.from = m.owner || j.from; j.comments = m.comments || []; j.updated = m.at; j.status = m.gone ? 'gone' : 'live'; if (m.snap) j.name = m.snap.name; j.kind = (m.snap && m.snap.kind) || j.kind; store.save(); ping(u.id); }
  else if (m.t === 'revoked') { j.status = 'stopped'; store.save(); say(u.id, `${j.from || 'The owner'} stopped sharing “${j.name}”.`, 'cowork'); ping(u.id); }
  else if (m.t === 'error' && m.to === me().id) say(u.id, `“${j.name}”: ${m.error}`, 'cowork/j/' + j.id);
}
export function join(userId, code) {
  const c = db(); const sc = parseCode(code, 'cw1'); if (!sc) return { error: 'That isn’t a share code. It starts with “cw1.”' };
  if (c.shares.some((s) => s.ch === sc.ch)) return { error: 'That’s something you’re sharing yourself.' };
  let j = c.joined.find((x) => x.ch === sc.ch);
  if (!j) { j = { id: store.id('jn_'), ch: sc.ch, key: sc.key, relay: sc.relay, name: 'Opening…', status: 'waiting', at: new Date().toISOString() }; c.joined.push(j); }
  j.status = j.snap ? j.status : 'waiting'; j.accepted = true; store.save();
  guestListen(j); gsend(j, { t: 'hello', guest: me() });
  ping(userId); return { joined: j.id };
}
export function accept(userId, jid) { const j = db().joined.find((x) => x.id === jid); if (!j) return { error: 'Not found.' }; return join(userId, `cw1.${j.ch}.${j.key}${tag(j.relay)}`); }
export function leave(userId, jid) { const c = db(); const j = c.joined.find((x) => x.id === jid); if (!j) return { error: 'Not found.' }; unlisten(j.ch, rel(j)); c.joined = c.joined.filter((x) => x !== j); store.save(); ping(userId); return { ok: true }; }
export function refresh(userId, jid) { const j = db().joined.find((x) => x.id === jid); if (!j) return { error: 'Not found.' }; guestListen(j); gsend(j, { t: 'hello', guest: me() }); return { ok: true }; }
export async function act(userId, jid, body) {
  const j = db().joined.find((x) => x.id === jid); if (!j) return { error: 'Not found.' };
  if (j.status === 'stopped') return { error: 'This isn’t shared with you anymore.' };
  if (body.t === 'comment' && !['comment', 'edit'].includes(j.role)) return { error: 'You can only view this.' };
  if (body.t === 'edit' && j.role !== 'edit') return { error: 'You can’t edit this.' };
  const ok = await gsend(j, { t: body.t, text: body.text, taskId: body.taskId, op: body.op, guest: me() });
  return ok ? { ok: true, note: 'Sent. It shows up as soon as their Milo is online.' } : { error: 'Couldn’t reach the relay. Check your internet.' };
}
// "Gets a copy": make it yours. A project or automation is rebuilt with your own AIs; a Pod is saved as is.
export function importCopy(userId, jid) {
  const j = db().joined.find((x) => x.id === jid); if (!j || !j.snap) return { error: 'Nothing to copy yet. Wait for it to open.' };
  const sn = j.snap; const d = store.get();
  if (sn.kind === 'pod') {
    const id = store.id('tl_'); fs.mkdirSync(path.join(store.dataDir(), 'tools'), { recursive: true }); fs.writeFileSync(path.join(store.dataDir(), 'tools', id + '.html'), sn.html || '');
    if (!d.tools) d.tools = []; d.tools.unshift({ id, userId, name: sn.name, icon: sn.icon || '🧰', kind: sn.podKind || 'tool', at: new Date().toISOString(), status: 'ready', want: `Copy from ${j.from || 'your Crew'}` });
    store.save(); return { go: 'tool/' + id };
  }
  const folder = d.folders.find((f) => f.userId === userId && f.access === 'rw'); if (!folder) return { error: 'Milo needs a folder it can write to first (Settings › Files & folders).' };
  const r = projects.create(userId, sn.name, folder.path); if (r.error) return r;
  const p = r.project; if (sn.kind === 'automation') { p.kind = 'automation'; p.about = sn.about; }
  try { fs.appendFileSync(path.join(p.dir, '00_brief', 'BRIEF.md'), `\n\n## Copied from ${j.from || 'your Crew'}\n${String(sn.about || '').slice(0, 3000)}\n`); } catch {}
  const engine = ai.best(userId, 'agent') || ai.best(userId, 'deep'); const map = {};
  for (const t of sn.tasks || []) {
    const x = projects.addTask(userId, p.id, { title: t.title, goal: t.goal, engine: t.kind === 'approve' ? '' : engine, kind: t.kind, icon: t.icon, fromOutside: j.from || 'someone in Cowork', dependsOn: (t.dependsOn || []).map((dd) => map[dd]).filter(Boolean) });
    if (x.task) map[t.id] = x.task.id;
  }
  store.save(); return { go: 'project/' + p.id };
}

// ---------- what the Cowork page shows ----------
export function state(userId) {
  const c = db();
  return { code: myCode(), name: myName(), roles: ROLES, connected: [...conns.values()].some((x) => x.ws && x.ws.readyState === 1), relay: isDef(mine()) ? 'milo' : 'own',
    friends: c.friends.map((f) => ({ id: f.id, name: f.name, status: f.status, at: f.at, note: f.note })), requests: c.requests.map((r) => ({ id: r.id, name: r.name, at: r.at })),
    shares: c.shares.filter((s) => s.userId === userId).map(view),
    joined: c.joined.map((j) => ({ id: j.id, name: j.name, kind: j.kind, role: j.role, roleName: ROLES[j.role] || '', from: j.from, status: j.status, updated: j.updated, at: j.at })) };
}
export function joinedView(userId, jid) { const j = db().joined.find((x) => x.id === jid); if (!j) return null; return { id: j.id, name: j.name, kind: j.kind, role: j.role, roleName: ROLES[j.role] || '', from: j.from, status: j.status, updated: j.updated, snap: j.snap || null, comments: j.comments || [] }; }

export function start() {
  if (started) return; started = true; const c = db();
  // Your inbox: on your own relay if you have one, and always on Milo's too, so friends who still have your
  // older code can reach you.
  listen(c.me.inbox, c.me.key, 'i', 'i', onInbox, mine()); if (!isDef(mine())) listen(c.me.inbox, c.me.key, 'i', 'i', onInbox, DEF());
  for (const s of c.shares) listen(s.ch, s.key, 'g', 'h', (m) => onGuest(s, m), rel(s));
  for (const j of c.joined.filter((x) => x.accepted && x.status !== 'stopped')) guestListen(j);
  // keep the connections healthy, and ask for fresh copies of things shared with you
  setInterval(() => { for (const x of conns.values()) { if (x.ws && x.ws.readyState === 1 && Date.now() - x.lastMsg > 70000) { try { x.ws.close(); } catch {} } else if (!x.ws) connect(x.r); } }, 15000);
  setInterval(() => { for (const j of db().joined.filter((x) => x.accepted && x.status !== 'stopped' && x.status !== 'gone')) gsend(j, { t: 'hello', guest: me() }); for (const f of db().friends.filter((x) => x.status === 'asked')) send(f.inbox, f.key, 'i', { t: 'friend', from: { name: myName(), code: myCode() } }, rel(f)); }, 10 * 60e3);
  // when a shared project or Pod changes, send the new version to everyone it's shared with
  events.hooks.add((userId, type, d) => {
    if (!d || typeof d !== 'object') return;
    const id = type === 'project' ? d.id : type === 'studio' && d.kind === 'tool' ? d.id : type === 'run' ? d.projectId : null; if (!id) return;
    for (const s of db().shares) if (s.itemId === id) pushSnap(s);
  });
}
function onJoined(t) {
  // as soon as a shared-with-you channel is open, say hello so the owner sends the latest version
  for (const j of db().joined) if (topicOf(j.ch) === t && j.accepted) gsend(j, { t: 'hello', guest: me() });
}
