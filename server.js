// Milo v1 — local server. Runs only on this computer (127.0.0.1).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as store from './lib/store.js';
import * as auth from './lib/auth.js';
import * as vault from './lib/vault.js';
import * as sys from './lib/system.js';
import * as scan from './lib/scan.js';
import * as brains from './lib/brains.js';
import * as chars from './lib/chars.js';
import * as cowork from './lib/cowork.js';
import * as brand from './lib/brand.js';
import * as team from './lib/team.js';
import * as automations from './lib/automations.js';
import * as diagnose from './lib/diagnose.js';
import * as backup from './lib/backup.js';
import * as supa from './lib/supa.js';
import * as locate from './lib/locate.js';
import * as engines from './lib/engines.js';
import * as local from './lib/local.js';
import * as projects from './lib/projects.js';
import * as chats from './lib/chats.js';
import * as events from './lib/events.js';
import * as relay from './lib/relay.js';
import * as always from './lib/always.js';
import * as control from './lib/control.js';
import * as git from './lib/git.js';
import * as installer from './lib/installer.js';
import * as repos from './lib/repos.js';
import * as boards from './lib/boards.js';
import * as thinktank from './lib/thinktank.js';
import * as connections from './lib/connections.js';
import * as sync from './lib/sync.js';
import * as routines from './lib/routines.js';
import * as swarm from './lib/swarm.js';
import * as helper from './lib/helper.js';
import * as talk from './lib/talk.js';
import * as starter from './lib/starter.js';
import * as updater from './lib/updater.js';
import * as cloud from './lib/cloud.js';
import * as web from './lib/web.js';
import * as home from './lib/home.js';
import * as hardware from './lib/hardware.js';
import * as migrate from './lib/migrate.js';
import * as look from './lib/look.js';
import * as level from './lib/level.js';
import * as tts from './lib/tts.js';
import * as buddy from './lib/buddy.js';
import * as pulse from './lib/pulse.js';
import * as i18n from './lib/i18n.js';
import * as insights from './lib/insights.js';
import * as problems from './lib/problems.js';
import * as feedback from './lib/feedback.js';
import * as transfer from './lib/transfer.js';
import * as integrity from './lib/integrity.js';
import * as ai from './lib/ai.js';
import * as memory from './lib/memory.js';
import * as studioflows from './lib/studioflows.js';
import * as network from './lib/network.js';
import * as minis from './lib/minis.js';
import * as studio from './lib/studio.js';
import * as watchers from './lib/watchers.js';
import * as video from './lib/video.js';
import * as push from './lib/push.js';
import * as photos from './lib/photos.js';
import * as powers from './lib/powers.js';
import * as placement from './lib/placement.js';
import * as pair from './lib/pair.js';
installer.extendPath();

const VERSION = updater.VERSION;
const UPDATED = updater.justUpdated(); // set right after an update, shown once
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(ROOT, 'public');
const PORT = Number(process.env.MILO_PORT || 4777);
const HOST = '127.0.0.1';

store.load();
if ((store.get().settings.agentDirs || []).length) { sys.setExtraDirs(store.get().settings.agentDirs); sys.refreshPath(); }
swarm.recover();
projects.watchAll();
const startedAt = Date.now();

// ---------- helpers ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': isObj ? 'application/json' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
}
const ok = (res, body = { ok: true }) => send(res, 200, body);
const bad = (res, msg, extra = {}) => send(res, 400, { error: msg, ...extra });
function cookies(req) { const o = {}; (req.headers.cookie || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1)); }); return o; }
function setSession(res, token) { res.setHeader('Set-Cookie', `jsid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${365 * 86400}`); }
function body(req, max = 2e6) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > max) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch { resolve({}); } });
    req.on('error', reject);
  });
}
function serveStatic(req, res, p) {
  let f = path.join(PUB, p === '/' ? 'index.html' : p);
  if (!f.startsWith(PUB)) return send(res, 403, 'no');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(PUB, 'index.html');
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'none'" });
  fs.createReadStream(f).pipe(res);
}

let localAt = 0;
async function refreshLocal(force) {
  if (!force && Date.now() - localAt < 30000) return;
  localAt = Date.now();
  try {
    const l = await local.status(); const extra = placement.extraModels(); engines.setLocalModels([...(l.running ? l.models : []), ...extra]); if (extra.length) placement.wakeAll().catch(() => {}); // AIs kept on another drive or graphics card too
    // Ollama is installed but not running (the computer restarted, say): start it hidden, so Milo's own AI is there
    if (l.installed && !l.running && Date.now() - (refreshLocal.tried || 0) > 120000) { refreshLocal.tried = Date.now(); starter.serveHidden(); setTimeout(() => refreshLocal(true), 4000); }
  } catch {}
}
// Whether each AI app is signed in (checked at most once a minute; Claude Code's check takes a moment).
const SIGNED = {};
function signedCached(k, force) { const c = SIGNED[k]; if (c && !force && Date.now() - c.at < 60000) return c.v; let v = null; try { v = installer.signedIn(k); } catch {} SIGNED[k] = { v, at: Date.now() }; return v; }
async function engineSummary(userId, force) {
  await refreshLocal(force);
  const d = engines.detect(force);
  const custom = engines.listCustom();
  const gKey = vault.list(userId).some((x) => x.provider === 'google'); // Gemini CLI runs on a Gemini key too
  const withSign = (k) => d[k] && d[k].installed ? { ...d[k], signedIn: signedCached(k, force) || (k === 'gemini' && gKey), viaKey: k === 'gemini' && gKey && !signedCached(k) } : d[k];
  return { cli: { claude: withSign('claude'), codex: withSign('codex'), agy: withSign('agy'), gemini: withSign('gemini'), grok: withSign('grok') }, extras: d.extras.filter((x) => !custom.some((c) => c.template.split(' ')[0] === x.template.split(' ')[0])), custom, git: git.tools(force), control: { enabled: control.status().enabled, ready: control.status().ready }, checkedAt: d.checkedAt, keys: vault.list(userId), list: engines.available(userId) };
}

function setupChecklist(user) {
  const db = store.get();
  return [
    { id: 'engine', label: 'Connect an engine', done: engines.available(user.id).length > 0, where: 'settings/engines' },
    { id: 'folder', label: 'Give ' + db.settings.sysName + ' a folder to work in', done: db.folders.some((f) => f.userId === user.id && f.access === 'rw'), where: 'settings/files' },
    { id: 'project', label: 'Create your first project', done: db.projects.some((p) => p.userId === user.id && !p.archived), where: 'projects/new' },
    { id: 'task', label: 'Run your first task', done: db.runs.some((r) => r.userId === user.id && r.status === 'done'), where: 'projects' }
  ];
}

// After switching to a new relay, Milo restarts so Cowork and the phone link both pick it up.
const relaySwitched = () => { if (process.env.MILO_LAUNCHER === 'loop') setTimeout(() => { store.saveNow(); process.exit(75); }, 1500); };
// Someone pasted a Supabase access token into the orb: set up their relay with it, and never pass it to an AI
// or keep it in the chat.
const SBP = /sbp_[A-Za-z0-9_]{20,}/;
function orbToken(user, req, text) {
  const t = SBP.exec(String(text || '')); if (!t) return null;
  if (user.role !== 'admin' || req.remote) return 'That looks like a Supabase access token. Paste it into Milo on the computer itself (only the admin can set up the relay). I didn’t keep it.';
  const r = supa.start(user.id, { token: t[0] }, relaySwitched);
  return r.error ? r.error : 'Got it. I’m setting up your own relay on your Supabase account now. It takes about 2 minutes, and I’ll tell you each step. I don’t keep the token.';
}

// ---------- routes ----------
async function api(req, res, url, user, token, preBody) {
  const m = req.method; const p = url.pathname;
  const db = store.get();
  if (user && (m !== 'GET' || p === '/api/active') && !/^\/api\/(update|events|integrity)/.test(p)) LAST_ACTIVE = Date.now(); // someone is using Milo
  const needUser = () => { if (!user) { send(res, 401, { error: 'Sign in first.' }); return false; } return true; };
  const needAdmin = () => { if (!needUser()) return false; if (user.role !== 'admin') { send(res, 403, { error: 'Admins only.' }); return false; } return true; };
  let mm;
  const rawPack = m === 'POST' && preBody === undefined && /^\/api\/migrate\/[^/]+\/pack$/.test(p); // a zip upload, read below
  const b = rawPack ? {} : preBody !== undefined ? preBody : m === 'GET' ? {} : await body(req, p === '/api/look' || p === '/api/stt' ? 24e6 : p === '/api/orb/locate' ? 10e6 : p === '/api/orb-sound' ? 3e6 : /^\/api\/characters/.test(p) ? 8e6 : /\/brand\/logo$/.test(p) ? 6e6 : 2e6);
  let r;

  if (p === '/api/state' && m === 'GET') {
    return ok(res, { version: VERSION, owner: feedback.isOwner(), hasUsers: db.users.length > 0, connectedFrom: db.settings.connectedFrom || '', registration: db.users.length > 0 ? 'closed' : 'open', sysName: db.settings.sysName, theme: user ? ((db.profiles[user.id] || {}).prefs || {}).theme || db.settings.theme : db.settings.theme, user: auth.publicUser(user), features: db.settings.features, platform: process.platform, remote: !!(req.remote) });
  }
  // ---- bring a Milo over from another computer (only on a fresh, empty Milo) ----
  // a new computer joining your Milo with a code (only while this Milo has no account yet, and only on the computer itself)
  if (p === '/api/pair/join' && m === 'POST') { if (req.remote) return send(res, 403, { error: 'Do this on the computer itself.' }); r = pair.join(String(b.code || ''), String(b.os || '')); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/pair/join' && m === 'GET') { if (req.remote) return send(res, 403, { error: 'Do this on the computer itself.' }); return ok(res, pair.joinStatus()); }
  if (p === '/api/pair/join' && m === 'DELETE') { pair.leave(); return ok(res, { ok: true }); }
  if (p === '/api/transfer/bring' && m === 'POST') { if (req.remote) return send(res, 403, { error: 'Do this on the computer itself.' }); r = transfer.bring(b); if (r.error) return bad(res, r.error); store.log('', 'devices', `Brought this Milo over from ${r.from}`); return ok(res, r); }
  // ---- auth ----
  if (p === '/api/auth/register' && m === 'POST') {
    r = auth.register(b.email, b.password); if (r.error) return bad(res, r.error, { needInvite: r.needInvite });
    setSession(res, auth.createSession(r.user)); return ok(res, { user: auth.publicUser(r.user) });
  }
  if (p === '/api/auth/password' && m === 'POST') {
    if (!needUser()) return; r = user.password ? auth.changePassword(user, b.old, b.password) : auth.setPassword(user, b.password); if (r.error) return bad(res, r.error); return ok(res);
  }
  if (p === '/api/auth/login' && m === 'POST') {
    r = auth.login(b.email, b.password); if (r.error) return bad(res, r.error);
    setSession(res, auth.createSession(r.user)); store.log(r.user.id, 'auth', 'Signed in'); return ok(res, { user: auth.publicUser(r.user) });
  }
  if (p === '/api/auth/logout' && m === 'POST') { if (token) auth.endSession(token); res.setHeader('Set-Cookie', 'jsid=; Path=/; Max-Age=0'); return ok(res); }

  if (p === '/api/relay/oauth' && m === 'GET') { // the browser coming back from "Connect Supabase"
    if (req.remote) return send(res, 404, { error: 'Not found.' });
    r = await supa.oauthFinish(url.searchParams.get('code'), url.searchParams.get('state'));
    const msg = r.error ? String(r.error).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]) : 'Connected. Milo is setting up your relay now. You can close this tab and go back to Milo.';
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(`<!doctype html><meta charset="utf-8"><title>Milo</title><body style="font-family:system-ui;background:#04080B;color:#E8FFFB;display:grid;place-items:center;height:100vh;margin:0;text-align:center"><div><h2 style="font-weight:500">${r.error ? 'Not connected' : 'Supabase connected ✓'}</h2><p>${msg}</p></div></body>`);
  }
  if (!needUser()) return;
  const prof = db.profiles[user.id] = db.profiles[user.id] || { prefs: {} };

  if (p === '/api/events' && m === 'GET') { if (req.buddy) buddy.hello(user.id); return events.attach(req, res, user.id); }
  if (p === '/api/onboarding' && m === 'POST') {
    prof.name = String(b.name || '').slice(0, 60); prof.uses = b.uses || []; prof.have = b.have || []; prof.prefs = { ...prof.prefs, ...(b.prefs || {}) }; if (!prof.onboarded && prof.prefs.simple === undefined) prof.prefs.simple = true; /* new people start with the simple menu */ prof.onboarded = true;
    prof.setup = { done: (b.done || []).map(String).slice(0, 20), skipped: (b.skipped || []).map(String).slice(0, 20), finished: false, at: new Date().toISOString() }; store.save();
    if (b.perms) web.setPerms(user.id, b.perms);
    if (b.home) { const hr = home.setup(user.id, b.home); if (hr.error) return bad(res, hr.error); } return ok(res, { user: auth.publicUser(user) });
  }
  // your own notification sound for the orb (kept in Milo's data folder, never sent anywhere)
  if (p === '/api/orb-sound' && m === 'GET') {
    const f = path.join(store.dataDir(), 'sounds', user.id + '.bin'); const os_ = ((store.get().profiles[user.id] || {}).prefs || {}).orbSound || {};
    if (!fs.existsSync(f)) return send(res, 404, { error: 'No sound uploaded.' });
    res.writeHead(200, { 'Content-Type': os_.mime || 'audio/mpeg', 'Cache-Control': 'no-store' }); return res.end(fs.readFileSync(f));
  }
  if (p === '/api/orb-sound' && m === 'POST') {
    const mm = String(b.data || '').match(/^data:(audio\/(?:mpeg|mp3|wav|x-wav|wave|ogg|webm|mp4|aac|x-m4a|m4a|flac));base64,([A-Za-z0-9+/=]+)$/);
    if (!mm) return bad(res, 'Pick a sound file (MP3, WAV, M4A or OGG).');
    const buf = Buffer.from(mm[2], 'base64'); if (buf.length > 1.5 * 1024 * 1024) return bad(res, 'That sound is too big. Keep it under 1.5 MB (a few seconds).');
    fs.mkdirSync(path.join(store.dataDir(), 'sounds'), { recursive: true }); fs.writeFileSync(path.join(store.dataDir(), 'sounds', user.id + '.bin'), buf);
    const pr = (store.get().profiles[user.id] = store.get().profiles[user.id] || {}); pr.prefs = pr.prefs || {};
    pr.prefs.orbSound = { ...(pr.prefs.orbSound || {}), on: true, id: 'custom', mime: mm[1], name: String(b.name || 'My sound').slice(0, 60) }; store.save();
    return ok(res, { user: auth.publicUser(user) });
  }
  if (p === '/api/orb-sound' && m === 'DELETE') {
    fs.rmSync(path.join(store.dataDir(), 'sounds', user.id + '.bin'), { force: true });
    const pr = store.get().profiles[user.id]; if (pr && pr.prefs && pr.prefs.orbSound) { pr.prefs.orbSound = { ...pr.prefs.orbSound, id: pr.prefs.orbSound.id === 'custom' ? 'chime' : pr.prefs.orbSound.id, mime: undefined, name: undefined }; store.save(); }
    return ok(res, { user: auth.publicUser(user) });
  }
  if (p === '/api/profile' && m === 'POST') {
    if ('name' in b) prof.name = String(b.name).slice(0, 60);
    if (b.prefs) prof.prefs = { ...prof.prefs, ...b.prefs };
    if ('tourDone' in b) prof.tourDone = !!b.tourDone;
    if (b.setup && typeof b.setup === 'object') { // the guided setup: which steps were done or skipped
      const keys = (a) => (Array.isArray(a) ? a : []).map(String).filter((k) => /^[a-z]{2,12}$/.test(k)).slice(0, 20);
      prof.setup = { done: keys(b.setup.done), skipped: keys(b.setup.skipped), finished: !!b.setup.finished, at: new Date().toISOString() };
    }
    store.save(); return ok(res, { user: auth.publicUser(user) });
  }
  if (p === '/api/home' && m === 'GET') {
    const mine = projects.list(user.id).filter((x) => x.kind !== 'automation' && x.kind !== 'workflow');
    const runs = db.runs.filter((x) => x.userId === user.id);
    return ok(res, { name: prof.name, tourDone: !!prof.tourDone, checklist: setupChecklist(user), projects: mine.map((x) => ({ id: x.id, name: x.name, tasks: x.tasks.length, done: x.tasks.filter((t) => t.status === 'done').length, waiting: x.tasks.filter((t) => t.status === 'needs-check' || t.status === 'failed').length, running: x.tasks.filter((t) => t.status === 'running' || t.status === 'queued').length })), active: runs.filter((x) => x.status === 'running' || x.status === 'queued').length, recent: runs.filter((x) => x.endedAt).slice(0, 5) });
  }

  // ---- engines, keys, local models ----
  if (p === '/api/engines' && m === 'GET') return ok(res, await engineSummary(user.id));
  // Quit Milo (from the sidebar or by telling the orb "quit"). If something is mid-way it says what first.
  if (p === '/api/quit' && m === 'POST') {
    if (!needAdmin()) return; if (req.remote) return send(res, 403, { error: 'Quit Milo on the computer itself.' });
    const fresh = (t, h) => Date.now() - Date.parse(t || 0) < h * 3600e3;
    const busy = [
      ...db.runs.filter((x) => (x.status === 'running' || x.status === 'queued') && fresh(x.createdAt, 6)).map((x) => x.title || 'An AI task'),
      ...db.chats.filter((c) => c.userId === user.id && (c.messages || []).some((mg) => mg.pending && fresh(mg.at, 0.5))).map((c) => `A reply in “${c.title}”`),
      ...(db.brandJobs || []).filter((j) => j.status === 'running').map((j) => j.label),
      ...(updater.status().busy ? ['Installing an update'] : []),
      ...((scan.status() || {}).status === 'running' ? ['Looking for AI tools'] : [])
    ];
    if (busy.length && !b.force) return ok(res, { busy: busy.slice(0, 8), more: Math.max(0, busy.length - 8) });
    store.log(user.id, 'system', 'Quit Milo'); store.saveNow(); ok(res, { ok: true });
    setTimeout(() => { try { fs.rmSync(path.join(store.dataDir(), 'milo.pid'), { force: true }); } catch {} process.exit(0); }, 250); return;
  }
  // the one-time, read-only look around this computer for AI tools (only when the owner presses the button)
  if (p === '/api/agents/scan' && m === 'GET') { if (!needAdmin()) return; return ok(res, { job: scan.status(), dirs: db.settings.agentDirs || [] }); }
  if (p === '/api/agents/scan' && m === 'POST') { if (!needAdmin()) return; if (req.remote) return send(res, 403, { error: 'Do this on the computer itself.' }); store.log(user.id, 'settings', 'Looked around this computer for AI tools (read only)'); return ok(res, { job: b.stop ? scan.stop() : scan.start() }); }
  if (p === '/api/agents/use' && m === 'POST') {
    if (!needAdmin()) return; if (req.remote) return send(res, 403, { error: 'Do this on the computer itself.' });
    const dirs = scan.pick(b.paths); if (!dirs.length) return bad(res, 'Pick at least one AI the scan found.');
    db.settings.agentDirs = [...new Set([...(db.settings.agentDirs || []), ...dirs])].slice(-40); store.save();
    sys.setExtraDirs(db.settings.agentDirs); engines.detect(true); store.log(user.id, 'settings', `Added ${dirs.length} AI tool folder(s) from the computer scan`);
    return ok(res, await engineSummary(user.id));
  }
  if (p === '/api/engines/refresh' && m === 'POST') return ok(res, await engineSummary(user.id, true));
  if (p === '/api/engines/custom' && m === 'POST') { if (!needAdmin()) return; r = engines.addCustom(b.name, b.template); if (r.error) return bad(res, r.error); store.log(user.id, 'engines', `Added engine ${r.engine.name}: ${r.engine.template}`); return ok(res, await engineSummary(user.id)); }
  if ((mm = p.match(/^\/api\/engines\/custom\/([^/]+)$/)) && m === 'DELETE') { if (!needAdmin()) return; engines.removeCustom(mm[1]); return ok(res); }
  if ((mm = p.match(/^\/api\/vault\/([^/]+)\/default$/)) && m === 'POST') { vault.setDefault(user.id, mm[1], b.model); return ok(res); }
  if ((mm = p.match(/^\/api\/install\/([a-z]+)\/signed$/)) && m === 'GET') { engines.detect(true); const d = engines.detect(); return ok(res, { installed: !!(d[mm[1]] && d[mm[1]].installed), signedIn: signedCached(mm[1], true) }); } // fresh, and the AI lists see it at once
  if (p === '/api/install' && m === 'GET') { const rc = installer.recipes(); return ok(res, { tools: Object.fromEntries(Object.entries(rc).map(([k, v]) => [k, { name: v.name, auto: !!v.steps, url: v.url || '', login: !!v.login, job: installer.job(k) }])) }); }
  if ((mm = p.match(/^\/api\/install\/([a-z]+)$/)) && m === 'POST') {
    if (!needAdmin()) return; const uid = user.id, tool = mm[1];
    r = installer.install(tool, (j) => { engines.detect(true); localAt = 0; events.emit(uid, 'install', { tool, status: j.status }); });
    if (r.error) return bad(res, r.error); store.log(user.id, 'install', `Installing ${tool}`); return ok(res, r);
  }
  if ((mm = p.match(/^\/api\/install\/([a-z]+)\/login$/)) && m === 'GET') return ok(res, installer.loginState(mm[1]));
  if ((mm = p.match(/^\/api\/install\/([a-z]+)\/login\/key$/)) && m === 'POST') { r = installer.loginKey(mm[1], String(b.key || 'enter')); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/install\/([a-z]+)\/login\/code$/)) && m === 'POST') { r = installer.loginCode(mm[1], b.code || ''); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/install\/([a-z]+)\/login$/)) && m === 'POST') { r = installer.openLogin(mm[1]); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/repos' && m === 'GET') return ok(res, { repos: repos.all(user.id), categories: repos.CATEGORIES, git: !!sys.which('git') });
  if (p === '/api/repos' && m === 'POST') { r = await repos.add(user.id, b.repo); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/repos/install' && m === 'POST') { const uid = user.id; r = repos.install(user.id, String(b.full || ''), (x) => events.emit(uid, 'repo', x)); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/repos/uninstall' && m === 'POST') { r = repos.uninstall(user.id, String(b.full || '')); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/repos/on' && m === 'POST') { r = repos.setOn(user.id, String(b.full || ''), !!b.on); if (r.error) return bad(res, r.error); return ok(res); }
  if (p === '/api/repos/forget' && m === 'POST') { repos.uninstall(user.id, String(b.full || '')); repos.forget(user.id, String(b.full || '')); return ok(res); }
  if (p === '/api/repos/open' && m === 'POST') { const d = path.join(repos.DIR, String(b.full || '').replace('/', '__')); if (fs.existsSync(d)) sys.openPath(d); return ok(res); }
  if (p === '/api/repos/mine' && m === 'GET') return ok(res, await repos.mine(user.id));
  if (p === '/api/repos/mine/user' && m === 'POST') { prof.githubUser = String(b.user || '').trim().replace(/^@/, '').slice(0, 60); store.save(); return ok(res); }
  if (p === '/api/repos/mine/clone' && m === 'POST') {
    const parent = String(b.parent || ''); const fold = db.folders.find((x) => x.userId === user.id && x.access === 'rw' && x.path === parent);
    if (!fold) return bad(res, 'Pick a folder Milo can read and write.');
    r = repos.cloneTo(String(b.full || ''), parent); if (r.error) return bad(res, r.error);
    const pr = projects.adopt(user.id, r.dir); if (pr.error) return bad(res, pr.error);
    store.log(user.id, 'repos', `Downloaded ${b.full} as a project`); return ok(res, { id: pr.project.id });
  }
  if (p === '/api/boards' && m === 'GET') return ok(res, { boards: boards.summaries(user.id), metrics: boards.METRICS, series: boards.SERIES });
  if (p === '/api/rename' && m === 'POST') { // the pencil next to any name: projects, workflows, Minis, Brains, Pods, boards
    const nm = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 80); if (!nm) return bad(res, 'Type a name.');
    const C = { project: 'projects', workflow: 'projects', mini: 'minis', brain: 'brains', pod: 'tools', board: 'boards' }[b.kind]; if (!C) return bad(res, 'Can’t rename that.');
    const x = (db[C] || []).find((y) => y.id === b.id && y.userId === user.id); if (!x) return bad(res, 'Not found.');
    x.name = nm; store.save(); events.emit(user.id, C === 'projects' ? 'project' : 'studio', { id: x.id }); return ok(res, { name: nm });
  }
  if (p === '/api/boards' && m === 'POST') { const bd = boards.create(user.id, b.name, b.icon); return ok(res, { id: bd.id }); }
  if ((mm = p.match(/^\/api\/boards\/([^/]+)$/))) {
    if (m === 'GET') { const v = boards.view(user.id, mm[1]); if (!v) return send(res, 404, { error: 'Tab not found.' }); return ok(res, { board: v, metrics: boards.METRICS, series: boards.SERIES }); }
    if (m === 'PATCH') { r = boards.update(user.id, mm[1], b); if (r.error) return bad(res, r.error); return ok(res); }
    if (m === 'DELETE') { boards.remove(user.id, mm[1]); return ok(res); }
  }
  if ((mm = p.match(/^\/api\/boards\/([^/]+)\/report\/([^/]+)$/)) && m === 'POST') { r = boards.runReport(user.id, mm[1], mm[2]); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/boards\/([^/]+)\/ai$/)) && m === 'POST') { r = boards.buildWithAI(user.id, mm[1], String(b.engine || ''), b.text); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/control' && m === 'GET') { if (!needAdmin()) return; return ok(res, control.status()); }
  if (p === '/api/control' && m === 'POST') { if (!needAdmin()) return; control.setEnabled(!!b.enabled); store.log(user.id, 'control', b.enabled ? 'Turned ON computer control' : 'Turned off computer control'); return ok(res, control.status()); }
  if (p === '/api/control/setup' && m === 'POST') { if (!needAdmin()) return; const uid = user.id; r = control.setup(() => events.emit(uid, 'control', control.status())); if (r.error) return bad(res, r.error); store.log(user.id, 'control', 'Installing the desktop control tool'); return ok(res, control.status()); }
  if (p === '/api/vault/detect' && m === 'POST') { const k = vault.detect(b.key); return ok(res, { provider: k, name: k ? vault.PROVIDERS[k].name : '' }); }
  if (p === '/api/vault' && m === 'POST') { r = await vault.add(user.id, b.key, b.provider, b.baseUrl); if (r.error) return bad(res, r.error, { needProvider: r.needProvider }); return ok(res, r); }
  if (p.startsWith('/api/vault/') && m === 'DELETE') { vault.remove(user.id, p.split('/')[3]); return ok(res); }
  if (p.match(/^\/api\/vault\/[^/]+\/refresh$/) && m === 'POST') { r = await vault.refresh(user.id, p.split('/')[3]); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p.match(/^\/api\/vault\/[^/]+\/model$/) && m === 'POST') { vault.toggleModel(user.id, p.split('/')[3], b.model); return ok(res); }
  if (p === '/api/vault/providers' && m === 'GET') return ok(res, { providers: Object.entries(vault.PROVIDERS).map(([k, v]) => ({ id: k, name: v.name, keyUrl: v.keyUrl || '' })) });
  if (p === '/api/local' && m === 'GET') { const st = await local.status(); const hw = starter.hardware(); const sc = starter.scan(); const pr = (store.get().profiles[user.id] || {}).prefs || {}; return ok(res, { ...st, computer: sc.computer, freeGB: sc.freeGB, gpu: hw, catalog: local.catalog(hw), tiers: local.TIERS, teams: local.teams(hw), job: starter.state(), team: pr.localTeam || null }); }
  if (p === '/api/local/pull' && m === 'POST') { const c = local.CATALOG.find((x) => x.model === b.model); if (!c) return bad(res, 'Unknown model.'); r = starter.install(user.id, [c.model], c.name, () => refreshLocal(true)); if (r.error) return bad(res, r.error); return ok(res); }
  if (p === '/api/local/team' && m === 'POST') {
    const tm = local.teams(starter.hardware()).find((x) => x.id === b.id); if (!tm) return bad(res, 'That setup doesn’t fit this computer any more.');
    const uid = user.id;
    r = starter.install(uid, [tm.lead, tm.helper].filter(Boolean), tm.name, async () => {
      await refreshLocal(true);
      const prof = store.get().profiles[uid]; prof.prefs = prof.prefs || {};
      prof.prefs.localTeam = { name: tm.name, lead: 'ollama:' + tm.lead, helper: tm.helper ? 'ollama:' + tm.helper : '', helpers: tm.helpers };
      if (!prof.prefs.defaultEngine || !engines.valid(prof.prefs.defaultEngine, uid)) prof.prefs.defaultEngine = 'ollama:' + tm.lead;
      store.save();
    }, tm.helper ? `${tm.name} ready. Turn on “Run as a swarm” on any step and pick “Use my local team”.` : `${tm.name} ready.`);
    if (r.error) return bad(res, r.error); return ok(res);
  }

  // ---- folders ----
  if (p === '/api/folders' && m === 'GET') return ok(res, { folders: db.folders.filter((f) => f.userId === user.id), home: os.homedir(), sep: path.sep });
  if (p === '/api/folders' && m === 'POST') {
    r = sys.checkFolder(b.path); if (r.error) return bad(res, r.error);
    if (db.folders.some((f) => f.userId === user.id && f.path === r.abs)) return bad(res, 'That folder is already added.');
    db.folders.push({ id: store.id('f_'), userId: user.id, path: r.abs, name: path.basename(r.abs) || r.abs, access: b.access === 'rw' ? 'rw' : 'r', addedAt: new Date().toISOString() });
    store.log(user.id, 'folder', `Added folder ${r.abs}`); store.save(); return ok(res, { warn: r.warn || '' });
  }
  if (p.startsWith('/api/folders/') && m === 'PATCH') { const f = db.folders.find((x) => x.id === p.split('/')[3] && x.userId === user.id); if (f && ['r', 'rw', 'off'].includes(b.access)) { f.access = b.access; store.save(); } return ok(res); }
  if (p.startsWith('/api/folders/') && m === 'DELETE') { db.folders = db.folders.filter((x) => !(x.id === p.split('/')[3] && x.userId === user.id)); store.save(); return ok(res); }
  if (p === '/api/open' && m === 'POST') {
    const allowed = db.folders.some((f) => f.userId === user.id && f.access !== 'off' && sys.inside(path.resolve(b.path || ''), f.path)) || (b.path === store.dataDir());
    if (!allowed) return bad(res, 'Milo can only open folders you’ve added.');
    sys.openPath(path.resolve(b.path)); return ok(res);
  }

  // ---- projects ----
  // ---- the AI team on a project, and automations ----
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/team$/)) && m === 'GET') { r = team.forProject(user.id, mm[1]); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/diagnose' && m === 'POST') { if (!needAdmin()) return; return ok(res, b.full ? await diagnose.full(user.id) : await diagnose.run(user.id)); }
  if (p === '/api/backups' && m === 'GET') { if (!needAdmin()) return; return ok(res, { backups: backup.list() }); }
  if (p === '/api/backups' && m === 'POST') { if (!needAdmin()) return; return ok(res, backup.make('daily')); }
  if (p === '/api/backups/restore' && m === 'POST') {
    if (!needAdmin()) return; if (req.remote) return bad(res, 'Restore on the computer itself.');
    r = backup.restore(b.file); if (r.error) return bad(res, r.error);
    store.log(user.id, 'admin', 'Restored a backup: ' + b.file); ok(res, { ok: true, restarting: true });
    setTimeout(() => { if (process.env.MILO_LAUNCHER === 'loop') process.exit(75); }, 800); return;
  }
  if (p === '/api/diagnose/cleanup' && m === 'GET') { if (!needAdmin()) return; return ok(res, diagnose.cleanupPreview()); }
  if (p === '/api/diagnose/cleanup' && m === 'POST') { if (!needAdmin()) return; if (req.remote) return bad(res, 'Clean up on the computer itself.'); const r2 = diagnose.cleanup(); store.log(user.id, 'admin', `Cleaned up ${r2.removed} leftover files (${r2.freed})`); return ok(res, r2); }
  if (p === '/api/team/all' && m === 'GET') { // every connected AI and how much room it has (Home's AI health box)
    const wk = Date.now() - 7 * 864e5; const avail = engines.available(user.id);
    const list = avail.map((e) => ({ id: e.id, name: e.name, kind: e.kind, recent: db.runs.filter((r) => r.userId === user.id && r.engine === e.id && Date.parse(r.startedAt || 0) > wk).length, health: team.health(user.id, e.id) }));
    list.sort((a, b) => b.recent - a.recent || (a.health.pct ?? 100) - (b.health.pct ?? 100));
    return ok(res, { list });
  }
  if (p === '/api/team/budget' && m === 'POST') { const v = db.vault.find((x) => 'key:' + x.id === b.engine && x.userId === user.id); if (!v) return bad(res, 'Only API keys have a budget.'); v.budget = Math.max(0, Math.min(100000, Number(b.budget) || 0)); store.save(); return ok(res, team.health(user.id, b.engine)); }
  if (p === '/api/automations' && m === 'GET') return ok(res, { automations: automations.list(user.id).map((x) => ({ id: x.id, name: x.name, about: x.about || '', trigger: x.trigger || { type: 'manual', label: 'Only when you press Run' }, lastRun: x.lastRun || null, steps: x.tasks.length, running: x.tasks.some((t) => ['running', 'queued'].includes(t.status)), waiting: x.tasks.some((t) => t.status === 'needs-check'), brand: brand.summary(x) })), starters: Object.entries(automations.STARTERS).map(([k, v]) => ({ k, name: v.name, what: v.what })) });
  if (p === '/api/automations' && m === 'POST') { r = automations.create(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/automations\/([^/]+)\/(trigger|run)$/)) && m === 'POST') { r = mm[2] === 'run' ? automations.runNow(user.id, mm[1]) : automations.setTrigger(user.id, mm[1], b); if (r.error) return bad(res, r.error); return ok(res, r); }
  // ---- a project's brand kit and marketing pieces ----
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/brand(?:\/([a-z]+)(?:\/([a-z]+))?)?$/))) {
    const [, pid, sub, k] = mm;
    if (!sub && m === 'GET') { r = brand.get(user.id, pid); if (r.error) return bad(res, r.error); return ok(res, r); }
    if (!sub && m === 'POST') { r = brand.save(user.id, pid, b); if (r.error) return bad(res, r.error); return ok(res, r); }
    if (sub === 'logo' && m === 'GET') { const f = brand.logoFile(user.id, pid, url.searchParams.get('f')); if (!f) return send(res, 404, { error: 'No logo.' }); const ext = path.extname(f).toLowerCase(); res.writeHead(200, { 'Content-Type': ext === '.svg' ? 'image/svg+xml' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" }); return res.end(fs.readFileSync(f)); }
    if (sub === 'logo' && m === 'POST') { r = brand.upload(user.id, pid, b.data); if (r.error) return bad(res, r.error); return ok(res, r); }
    if (sub === 'make' && m === 'POST') { r = b.what === 'kit' ? brand.makeKit(user.id, pid, b) : b.what === 'logo' ? brand.makeLogo(user.id, pid, b) : brand.makeDoc(user.id, pid, { ...b, kind: b.what }); if (r.error) return bad(res, r.error); return ok(res, r); }
    if (sub === 'doc' && k && m === 'GET') { r = brand.readDoc(user.id, pid, k); if (r.error) return bad(res, r.error); return ok(res, { name: r.name, text: r.text }); }
    if (sub === 'open' && m === 'POST') { if (req.remote) return bad(res, 'Open it on the computer.'); r = b.k === 'folder' ? { file: (brand.get(user.id, pid) || {}).folder } : brand.readDoc(user.id, pid, b.k); if (!r || r.error || !r.file) return bad(res, (r && r.error) || 'Not found.'); sys.openPath(r.file); return ok(res); }
  }
  if (p === '/api/projects' && m === 'GET') return ok(res, { projects: projects.list(user.id).map((x) => ({ id: x.id, name: x.name, kind: x.kind || '', brand: brand.summary(x), dir: x.dir, createdAt: x.createdAt, tasks: x.tasks.length, done: x.tasks.filter((t) => t.status === 'done').length, running: x.tasks.filter((t) => ['running', 'queued'].includes(t.status)).length, attention: x.tasks.filter((t) => ['needs-check', 'failed'].includes(t.status)).length, pinned: !!x.pinned, updatedAt: x.updatedAt || x.createdAt })) });
  if (p === '/api/projects' && m === 'POST') { r = b.adopt ? projects.adopt(user.id, b.path) : projects.create(user.id, b.name, b.parent); if (r.error) return bad(res, r.error); return ok(res, { id: r.project.id }); }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/engine$/)) && m === 'POST') { r = projects.switchEngine(user.id, mm[1], String(b.engine || '')); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)$/))) {
    const pr = projects.get(user.id, mm[1]); if (!pr) return send(res, 404, { error: 'Project not found.' });
    if (m === 'GET') { if (pr.kind !== 'automation') projects.ensureMemory(pr); return ok(res, { project: pr, handoffs: projects.handoffs(user.id, pr.id), runs: db.runs.filter((x) => x.projectId === pr.id).slice(0, 50) }); }
    if (m === 'PATCH') { if ('pinned' in b) { pr.pinned = !!b.pinned; store.save(); } if (typeof b.name === 'string' && b.name.trim()) { pr.name = b.name.trim().slice(0, 80); store.save(); } if ('auto' in b) projects.setAuto(user.id, pr.id, b.auto); if ('mode' in b || 'maxHelpers' in b || 'maxSpend' in b) projects.setMode(user.id, pr.id, b); if (Array.isArray(b.develop)) { pr.develop = [...new Set(b.develop.map(String).filter((x) => /^[a-z-]{2,20}$/.test(x)))].slice(0, 30); store.save(); } return ok(res); }
    if (m === 'DELETE') { projects.archive(user.id, pr.id); return ok(res); }
  }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/git(\/link|\/push)?$/))) {
    const pr = projects.get(user.id, mm[1]); if (!pr) return send(res, 404, { error: 'Not found' });
    if (!mm[2] && m === 'GET') return ok(res, { status: git.status(pr.dir), tools: git.tools() });
    if (mm[2] === '/link' && m === 'POST') { r = git.link(pr.dir, b.repo, !!b.create); if (r.error) return bad(res, r.error); store.log(user.id, 'github', `${pr.name}: linked to ${b.repo}`); return ok(res, r); }
    if (mm[2] === '/push' && m === 'POST') { r = git.push(pr.dir, b.message); if (r.error) return bad(res, r.error); store.log(user.id, 'github', `${pr.name}: pushed to GitHub`); return ok(res, r); }
  }
  // ---- a project's own reports (its 08_reports folder, plus each step's handoff) ----
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/reports$/)) && m === 'GET') {
    const pr = projects.get(user.id, mm[1]); if (!pr) return send(res, 404, { error: 'Project not found.' });
    const rd = path.join(pr.dir, '08_reports'); const out = [];
    const walk = (d, pre) => { let it = []; try { it = fs.readdirSync(d, { withFileTypes: true }); } catch {} for (const e of it) { if (e.name.startsWith('.')) continue; const f = path.join(d, e.name); if (e.isDirectory() && !pre) walk(f, e.name + '/'); else if (e.isFile() && /\.(md|txt|html?|csv|json)$/i.test(e.name)) { const st = fs.statSync(f); out.push({ name: pre + e.name, at: st.mtime.toISOString(), size: st.size }); } } };
    walk(rd, '');
    const steps = pr.tasks.filter((t) => t.handoff).map((t) => ({ id: t.id, title: t.title, at: t.doneAt || '', text: t.handoff, swarm: t.swarmRun && t.swarmRun.pieces.length ? { pieces: t.swarmRun.pieces.length, passed: t.swarmRun.pieces.filter((x) => x.status === 'passed').length, fixed: t.swarmRun.pieces.filter((x) => x.fixed).length } : null }));
    return ok(res, { files: out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200), steps });
  }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/reports\/file$/)) && m === 'GET') {
    const pr = projects.get(user.id, mm[1]); if (!pr) return send(res, 404, { error: 'Project not found.' });
    const rd = path.join(pr.dir, '08_reports'); const f = path.resolve(rd, String(url.searchParams.get('name') || ''));
    if (!sys.inside(f, rd) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(res, 404, { error: 'Report not found.' });
    return ok(res, { name: path.relative(rd, f), text: fs.readFileSync(f, 'utf8').slice(0, 200000) });
  }
  // ---- talk mode: phone as the microphone, computer as the screen and voice ----
  if (p === '/api/migrate' && m === 'GET') return ok(res, { list: migrate.list(user.id), steps: migrate.STEPS, apps: migrate.APPS, home: home.get(user.id), drive: !!sync.status(user.id).root });
  if (p === '/api/migrate/discover' && m === 'GET') return ok(res, { found: migrate.discover(user.id) });
  if (p === '/api/migrate' && m === 'POST') { r = migrate.add(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/migrate\/([^/]+)\/pack$/)) && m === 'POST') {
    if (!rawPack) return bad(res, 'Drop the zip on your computer, not your phone.');
    const buf = await new Promise((resolve, reject) => { const ch = []; let n = 0; req.on('data', (c) => { n += c.length; if (n > 3e9) { reject(new Error('That zip is bigger than 3 GB.')); req.destroy(); } else ch.push(c); }); req.on('end', () => resolve(Buffer.concat(ch))); req.on('error', reject); }).catch((e) => ({ error: e.message }));
    if (buf.error) return bad(res, buf.error);
    r = migrate.importZip(user.id, mm[1], buf); if (r.error) return bad(res, r.error); return ok(res, r);
  }
  if ((mm = p.match(/^\/api\/migrate\/([^/]+)\/(\w+)$/)) && m === 'POST') {
    const [, mid, act] = mm;
    if (act === 'project') r = migrate.makeProject(user.id, mid, b);
    else if (act === 'ask') r = migrate.askOldChat(user.id, mid);
    else if (act === 'handoff') r = migrate.pasteHandoff(user.id, mid, b.text);
    else if (act === 'find') r = migrate.findPack(user.id, mid);
    else if (act === 'gather') r = migrate.gather(user.id, mid);
    else if (act === 'plan') r = migrate.plan(user.id, mid);
    else if (act === 'drive') r = await migrate.drive(user.id, mid, !!b.skip);
    else if (act === 'github') r = migrate.github(user.id, mid, b);
    else if (act === 'finish') r = migrate.finish(user.id, mid);
    else if (act === 'activate') r = migrate.makeActive(user.id, mid);
    else return bad(res, 'Unknown step.');
    if (r.error) return send(res, 400, r); return ok(res, r);
  }
  if ((mm = p.match(/^\/api\/migrate\/([^/]+)\/github$/)) && m === 'GET') return ok(res, migrate.githubInfo(user.id, mm[1]));
  if ((mm = p.match(/^\/api\/migrate\/([^/]+)$/)) && m === 'DELETE') { migrate.remove(user.id, mm[1]); return ok(res); }
  if (p === '/api/look' && m === 'POST') { const tk = orbToken(user, req, b.question); if (tk) { const id = store.id('lk_'); setTimeout(() => events.emit(user.id, 'look', { id, state: 'reply', text: tk }), 50); return ok(res, { id }); } r = await look.ask(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/pulse(\/read|\/stripe)?$/))) {
    const pr = projects.get(user.id, mm[1]); if (!pr) return send(res, 404, { error: 'Not found' });
    if (!mm[2] && m === 'GET') return ok(res, pulse.view(pr));
    if (!mm[2] && m === 'POST') { r = pulse.setup(user.id, pr.id, b); if (r.error) return bad(res, r.error); store.log(user.id, 'project', 'Turned on Milo Pulse for ' + pr.name); return ok(res, r); }
    if (!mm[2] && m === 'DELETE') { pulse.off(user.id, pr.id); return ok(res); }
    if (mm[2] === '/read' && m === 'POST') return ok(res, await pulse.read(pr));
    if (mm[2] === '/stripe' && m === 'POST') { r = pulse.setStripe(user.id, pr.id, b.key); if (r.error) return bad(res, r.error); return ok(res, pulse.view(pr)); }
  }
  if (p === '/api/langs' && m === 'GET') return ok(res, { langs: i18n.LANGS, current: i18n.of(user.id) });
  if ((mm = p.match(/^\/api\/i18n\/([a-z]{2})$/)) && m === 'GET') return ok(res, { dict: i18n.dict(mm[1]) });
  if (p === '/api/i18n' && m === 'POST') return ok(res, { dict: await i18n.translate(user.id, String(b.lang || ''), b.strings) });
  if (p === '/api/buddy' && m === 'GET') return ok(res, buddy.status());
  if (p === '/api/buddy/session' && m === 'POST') { if (!req.buddy) return bad(res, 'Only for the desktop orb.'); return ok(res, { token: auth.createSession(user) }); } // so the orb can open the full Milo app
  if (p === '/api/buddy/install' && m === 'POST') { r = buddy.install(user.id, PORT); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/buddy' && m === 'POST') { if (req.buddy) return bad(res, 'Not from the orb itself.'); r = buddy.enable(user.id, !!b.on, PORT); if (r.error) return bad(res, r.error); return ok(res, buddy.status()); }
  if (p === '/api/voice' && m === 'GET') return ok(res, tts.status(user.id));
  if (p === '/api/voice/install' && m === 'POST') { r = tts.install(user.id); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/tts' && m === 'POST') { r = await tts.speak(user.id, b.text, b.voice); if (r.error === 'browser') return ok(res, { browser: true }); if (r.error) return bad(res, r.error); return ok(res, { audio: r.audio.toString('base64'), type: r.type }); }
  if (p === '/api/stt' && m === 'POST') { const buf = Buffer.from(String(b.pcm || ''), 'base64'); if (buf.length < 3200 || buf.length % 4) return bad(res, 'No sound came through.'); r = await tts.hear(new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)), i18n.of(user.id)).catch((e) => ({ error: e.message })); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/levels' && m === 'GET') return ok(res, { levels: level.LEVELS.map(({ n, name, sample }) => ({ n, name, sample })), current: level.of(user.id).n });
  if (p === '/api/orb/act' && m === 'POST') { r = look.act(user.id, String(b.id || '')); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/hardware' && m === 'GET') return ok(res, await hardware.read(user.id));
  if (p === '/api/placement' && m === 'GET') return ok(res, await placement.list());
  if (p === '/api/placement/move' && m === 'POST') { if (user.role !== 'admin') return bad(res, 'Only the owner can move AIs.'); r = placement.move(user.id, String(b.model || ''), { driveRoot: b.driveRoot ? String(b.driveRoot) : '', gpu: String(b.gpu || 'all'), freeOld: !!b.freeOld }); if (r.error) return bad(res, r.error); setTimeout(() => refreshLocal(true), 1000); return ok(res, r); }
  if (p === '/api/placement/job' && m === 'GET') { const j = placement.job(); if (j && j.done) refreshLocal(true); return ok(res, { job: j }); }
  if (p === '/api/placement/later' && m === 'POST') return ok(res, b.all ? placement.unsnooze() : placement.dismiss(b.id));
  if (p === '/api/hardware/unload' && m === 'POST') return ok(res, await hardware.unload(String(b.model || '')));
  if (p === '/api/look' && m === 'GET') { await refreshLocal(); return ok(res, { engines: look.visionEngines(user.id), all: look.orbEngines(user.id), using: look.orbPick(user.id), pick: (((store.get().profiles[user.id] || {}).prefs || {}).orbEngine) || '' }); }
  if (p === '/api/perms' && m === 'GET') return ok(res, { perms: web.perms(user.id), home: home.get(user.id), suggest: home.suggest(), parts: home.PARTS });
  if (p === '/api/perms' && m === 'POST') { web.setPerms(user.id, b); return ok(res, { perms: web.perms(user.id) }); }
  if (p === '/api/milo-folder' && m === 'POST') { r = home.setup(user.id, b.path); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/permission\/([^/]+)$/)) && m === 'POST') { r = web.answer(user.id, mm[1], b.choice); if (r.error) return bad(res, r.error); return ok(res); }
  if (p === '/api/cloud' && m === 'GET') return ok(res, { presets: cloud.PRESETS, servers: cloud.list(user.id), catalog: local.CATALOG });
  if (p === '/api/cloud' && m === 'POST') { r = await cloud.connect(user.id, b); if (r.error) return bad(res, r.error); store.log(user.id, 'vault', 'Connected cloud AI ' + r.entry.name); return ok(res, r); }
  if ((mm = p.match(/^\/api\/cloud\/([^/]+)\/pull$/)) && m === 'POST') { r = await cloud.pull(user.id, mm[1], b.model); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/cloud\/([^/]+)$/)) && m === 'DELETE') { cloud.remove(user.id, mm[1]); return ok(res); }
  if (p === '/api/update' && m === 'GET') return ok(res, { ...updater.status(), updated: UPDATED, auto: { ...autoCfg(), waitingFor: autoBlockers() } });
  if (p === '/api/active' && m === 'POST') return ok(res);
  // ---- Characters (the orb's other looks) ----
  if (p === '/api/characters' && m === 'GET') return ok(res, { characters: chars.list(user.id) });
  if (p === '/api/characters' && m === 'POST') { r = await chars.make(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/characters\/([^/]+)$/))) {
    if (m === 'GET') { const c = chars.get(user.id, mm[1]); return c ? ok(res, { id: c.id, name: c.name, svg: c.svg }) : bad(res, 'Not found.'); }
    if (m === 'DELETE') return ok(res, chars.remove(user.id, mm[1]));
  }
  if ((mm = p.match(/^\/api\/characters\/([^/]+)\/redo$/)) && m === 'POST') { r = await chars.redo(user.id, mm[1], b); if (r.error) return bad(res, r.error); return ok(res, r); }
  // ---- Brains ----
  if (p === '/api/brains' && m === 'GET') return ok(res, { brains: brains.list(user.id) });
  if (p === '/api/brains' && m === 'POST') { r = brains.create(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/brains/search' && m === 'POST') return ok(res, await brains.search(user.id, b.q, { brainId: b.brainId, limit: 20 }));
  if ((mm = p.match(/^\/api\/brains\/([^/]+)$/))) {
    if (m === 'GET') { const x = brains.get(user.id, mm[1]); return x ? ok(res, { brain: x }) : bad(res, 'Brain not found.'); }
    if (m === 'PATCH') { r = brains.update(user.id, mm[1], b); if (r.error) return bad(res, r.error); return ok(res, r); }
    if (m === 'DELETE') { r = brains.remove(user.id, mm[1]); if (r.error) return bad(res, r.error); return ok(res, r); }
  }
  if ((mm = p.match(/^\/api\/brains\/([^/]+)\/sources$/)) && m === 'POST') { if (req.remote && b.type === 'folder') return bad(res, 'Add folders on the computer itself.'); r = brains.addSource(user.id, mm[1], b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/brains\/([^/]+)\/sources\/([^/]+)$/)) && m === 'DELETE') { r = brains.removeSource(user.id, mm[1], mm[2]); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/brains\/([^/]+)\/suggest$/)) && m === 'POST') {
    const x = brains.get(user.id, mm[1]); if (!x) return bad(res, 'Brain not found.');
    const ar = await ai.run(user.id, { need: 'deep', kind: 'brains', web: true, readOnly: true, title: 'Find sources for a Brain', system: 'You find free, legal, high-quality sources for an offline knowledge library.',
      prompt: `The user is building an offline library called "${x.name}"${x.about ? ` (${x.about})` : ''}${b.want ? `. They want: ${String(b.want).slice(0, 600)}` : ''}.\nSearch the web and suggest up to 12 sources that are free to download: public GitHub repositories, open documentation sites, public-domain or openly licensed manuals and guides. Only include addresses you have checked exist.\nReply with only JSON: [{"type":"github"|"url","ref":"owner/repo or https://...","title":"short name","why":"one short line"}]` });
    let list = []; try { list = JSON.parse((String(ar.text || '').match(/\[[\s\S]*\]/) || ['[]'])[0]).filter((y) => y && ['github', 'url'].includes(y.type) && y.ref).slice(0, 12); } catch {}
    if (!list.length) return bad(res, ar.error || 'Milo couldn’t find sources this time. Try describing what you want in more detail.');
    return ok(res, { list });
  }
  // ---- Cowork & Crew ----
  if (p === '/api/cowork' && m === 'GET') return ok(res, cowork.state(user.id));
  if (p === '/api/cowork/friends' && m === 'POST') { r = cowork.addFriend(user.id, b.code); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/cowork\/friends\/([^/]+)$/)) && m === 'DELETE') return ok(res, cowork.removeFriend(user.id, mm[1]));
  if ((mm = p.match(/^\/api\/cowork\/requests\/([^/]+)$/)) && m === 'POST') { r = cowork.answerRequest(user.id, mm[1], !!b.yes); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/cowork/share' && m === 'POST') { r = cowork.share(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/cowork\/share\/([^/]+)$/)) && m === 'DELETE') { r = cowork.stopShare(user.id, mm[1]); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/cowork\/share\/([^/]+)\/send$/)) && m === 'POST') { r = cowork.sendToFriend(user.id, mm[1], b.friend); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/cowork/join' && m === 'POST') { r = cowork.join(user.id, b.code); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/cowork\/joined\/([^/]+)$/))) {
    if (m === 'GET') { const x = cowork.joinedView(user.id, mm[1]); return x ? ok(res, x) : bad(res, 'Not found.'); }
    if (m === 'DELETE') return ok(res, cowork.leave(user.id, mm[1]));
  }
  if ((mm = p.match(/^\/api\/cowork\/joined\/([^/]+)\/(accept|refresh|act|copy)$/)) && m === 'POST') {
    r = mm[2] === 'accept' ? cowork.accept(user.id, mm[1]) : mm[2] === 'refresh' ? cowork.refresh(user.id, mm[1]) : mm[2] === 'copy' ? cowork.importCopy(user.id, mm[1]) : await cowork.act(user.id, mm[1], b);
    if (r.error) return bad(res, r.error); return ok(res, r);
  }

  if (p === '/api/update/auto' && m === 'POST') {
    if (user.role !== 'admin') return send(res, 403, { error: 'Only the admin can change this.' });
    db.settings.autoUpdate = { on: !!b.on, when: b.when === 'night' ? 'night' : 'free' }; store.save();
    store.log(user.id, 'settings', `Automatic updates ${b.on ? 'on' : 'off'}`); return ok(res, autoCfg());
  }
  if (p === '/api/update/channel' && m === 'POST') {
    if (user.role !== 'admin') return send(res, 403, { error: 'Only the admin can change this.' });
    db.settings.updateChannel = b.channel === 'beta' ? 'beta' : 'stable'; store.save();
    store.log(user.id, 'settings', `Update channel: ${db.settings.updateChannel}`); return ok(res, await updater.check());
  }
  if (p === '/api/update/check' && m === 'POST') return ok(res, { ...(await updater.check()), updated: UPDATED, auto: { ...autoCfg(), waitingFor: autoBlockers() } }); // keep the auto-update setting in every answer, so the switch never shows off by mistake
  if (p === '/api/update/apply' && m === 'POST') {
    if (user.role !== 'admin') return send(res, 403, { error: 'Only the admin can update Milo.' });
    if (b.cancel) { updater.cancelWait(); return ok(res, updater.status()); }
    r = b.now ? await updater.apply(() => store.saveNow()) : await updater.applyWhenIdle(busyCount, () => store.saveNow()); if (r.error) return bad(res, r.error); return ok(res, r);
  }
  if (p === '/api/update/rollback' && m === 'POST') { if (user.role !== 'admin') return send(res, 403, { error: 'Only the admin can do that.' }); r = updater.rollback(() => store.saveNow()); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/starter' && m === 'GET') { let st = await local.status();
    // Ollama already on this computer but not running (say Milo restarted mid-setup): start it hidden so its AIs are found
    if (st.installed && !st.running) { starter.serveHidden(); for (let i = 0; i < 12 && !st.running; i++) { await new Promise((r) => setTimeout(r, 500)); st = await local.status(); } } const have = (b) => st.models.some((x) => x.name === b.model || x.name === b.model + ':latest'); return ok(res, { job: starter.state(), ...starter.scan(), ready: st.running && (starter.BRAINS.some(have) || st.models.length > 0), models: st.models.map((x) => x.name), installed: st.installed, running: st.running }); }
  if (p === '/api/starter' && m === 'POST') { r = await starter.start(user.id, () => refreshLocal(true), String(b.brain || '')); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/talk' && m === 'POST') { r = talk.handle(user.id, b, req.deviceName); if (r.error) return bad(res, r.error); return ok(res, r); }
  // ---- Milo, the helper in the corner ----
  if (p === '/api/helper' && m === 'GET') return ok(res, { messages: helper.history(user.id) });
  if (p === '/api/helper' && m === 'POST') { const tk = orbToken(user, req, b.text); if (tk) { helper.note(user.id, 'sbp_•••• (Supabase token, not kept)', tk); return ok(res, { ok: true }); } r = helper.ask(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/helper' && m === 'DELETE') return ok(res, helper.clear(user.id));
  if (p === '/api/helper/apply' && m === 'POST') { r = helper.apply(user.id, String(b.id || ''), Array.isArray(b.skip) ? b.skip.map(Number) : []); if (r.error) return bad(res, r.error); return ok(res, r); }
  // ---- routines (scheduled workflow runs) ----
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/routines$/))) {
    if (m === 'GET') { const l = routines.list(user.id, mm[1]); if (!l) return send(res, 404, { error: 'Project not found.' }); return ok(res, { routines: l, every: routines.EVERY, days: routines.DAYS }); }
    if (m === 'POST') { r = routines.save(user.id, mm[1], b); if (r.error) return bad(res, r.error); return ok(res, r); }
  }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/routines\/([^/]+)(\/run)?$/))) {
    if (mm[3] && m === 'POST') { r = routines.runNow(user.id, mm[1], mm[2]); if (r.error) return bad(res, r.error); return ok(res, r); }
    if (!mm[3] && m === 'PATCH') { r = routines.save(user.id, mm[1], b, mm[2]); if (r.error) return bad(res, r.error); return ok(res, r); }
    if (!mm[3] && m === 'DELETE') { r = routines.remove(user.id, mm[1], mm[2]); if (r.error) return bad(res, r.error); return ok(res); }
  }
  // ---- sync & continue on another computer ----
  if (p === '/api/sync' && m === 'GET') return ok(res, sync.status(user.id));
  if (p === '/api/sync/setup' && m === 'POST') { r = sync.setup(user.id, b.folder); if (r.error) return bad(res, r.error); return ok(res, sync.status(user.id)); }
  if (p === '/api/sync/auto' && m === 'POST') { sync.setAuto(user.id, b.on); return ok(res, sync.status(user.id)); }
  if (p === '/api/sync/device' && m === 'POST') { sync.setDeviceName(b.name); return ok(res, sync.status(user.id)); }
  if (p === '/api/sync/continue' && m === 'POST') { r = await sync.continueHere(user.id, b.key, b.parent, !!b.force); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/sync(\/now|\/release)?$/)) && m === 'POST') {
    if (!mm[2]) r = sync.enable(user.id, mm[1], b);
    else if (mm[2] === '/now') r = await sync.checkpoint(user.id, mm[1], 'Saved by you');
    else r = await sync.release(user.id, mm[1]);
    if (r.error) return bad(res, r.error); return ok(res, r);
  }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/tasks$/)) && m === 'POST') { r = projects.addTask(user.id, mm[1], b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/handbook$/)) && m === 'POST') { r = projects.addTask(user.id, mm[1], { ...projects.HANDBOOK_TASK, engine: b.engine }); if (r.error) return bad(res, r.error); const rr = projects.runTask(user.id, mm[1], r.task.id); if (rr.error) return bad(res, rr.error); return ok(res); }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/tasks\/([^/]+)\/run$/)) && m === 'POST') {
    if (b.trust) { r = projects.trustTask(user.id, mm[1], mm[2]); if (r.error) return bad(res, r.error); }
    r = projects.runTask(user.id, mm[1], mm[2]); if (r.needsOk) return send(res, 409, r); if (r.error) return bad(res, r.error); return ok(res);
  }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/workflow\/run$/)) && m === 'POST') { r = projects.runWorkflow(user.id, mm[1]); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/workflow\/template$/)) && m === 'POST') { r = projects.applyTemplate(user.id, mm[1], b.template, b.engine); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/tasks\/([^/]+)$/))) {
    if (m === 'DELETE') { projects.removeTask(user.id, mm[1], mm[2]); return ok(res); }
    if (m === 'PATCH' && !b.status) { r = projects.updateTask(user.id, mm[1], mm[2], b); if (r.error) return bad(res, r.error); return ok(res, r); }
    if (m === 'PATCH' && ['done', 'todo'].includes(b.status)) { projects.markTask(user.id, mm[1], mm[2], b.status); return ok(res); }
  }

  // ---- runs ----
  if (p === '/api/runs' && m === 'GET') return ok(res, { runs: db.runs.filter((x) => x.userId === user.id).slice(0, 200) });
  if ((mm = p.match(/^\/api\/runs\/([^/]+)$/)) && m === 'GET') { const run = db.runs.find((x) => x.id === mm[1] && x.userId === user.id); if (!run) return send(res, 404, { error: 'Not found' }); return ok(res, { run, log: engines.readLog(run.id) }); }
  if ((mm = p.match(/^\/api\/runs\/([^/]+)\/stop$/)) && m === 'POST') { engines.stop(mm[1], user.id); return ok(res); }
  if (p === '/api/usage' && m === 'GET') return ok(res, insights.usage(user.id, { chatId: url.searchParams.get('chat') || '', projectId: url.searchParams.get('project') || '', days: url.searchParams.get('days') }));
  if (p === '/api/playbook' && m === 'GET') return ok(res, insights.playbook(user.id));
  if ((mm = p.match(/^\/api\/cloud\/([^/]+)\/stop$/)) && m === 'POST') { r = cloud.stop(user.id, mm[1]); if (r.error) return bad(res, r.error); return ok(res); }
  // ---- your Milo on other computers ----
  if (p === '/api/pair' && m === 'GET') { if (!needAdmin()) return; return ok(res, pair.status()); }
  if (p === '/api/pair' && m === 'POST') { if (!needAdmin()) return; if (req.remote) return bad(res, 'Do this on your computer itself.'); r = pair.start(user.id); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/pair/answer' && m === 'POST') { if (!needAdmin()) return; if (req.remote) return bad(res, 'Do this on your computer itself.'); r = await pair.answer(!!b.allow); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/pair' && m === 'DELETE') { if (!needAdmin()) return; return ok(res, pair.stop()); }
  if (p === '/api/transfer/places' && m === 'GET') { if (!needAdmin()) return; return ok(res, { places: transfer.places() }); }
  if (p === '/api/transfer' && m === 'POST') { if (!needAdmin()) return; if (req.remote) return bad(res, 'Do this on the computer itself.'); r = transfer.create(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/transfer/remove' && m === 'POST') { if (!needAdmin()) return; if (req.remote) return bad(res, 'Do this on the computer itself.'); r = transfer.removeHere(b.confirm); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/integrity' && m === 'GET') return ok(res, integrity.status());
  if (p === '/api/integrity/check' && m === 'POST') { if (!needAdmin()) return; return ok(res, await integrity.check()); }
  if (p === '/api/integrity/repair' && m === 'POST') { if (!needAdmin()) return; if (req.remote) return bad(res, 'Do this on the computer itself.'); r = await updater.apply(() => store.saveNow(), true); if (r.error) return bad(res, r.error); return ok(res, r); }
  // ---- quit (Settings › Admin) ----
  // ---- best AI for a job ----
  if (p === '/api/ai/ranked' && m === 'GET') return ok(res, { ranked: ai.ranked(user.id, url.searchParams.get('need') || 'deep') });
  // ---- memory ----
  if (p === '/api/blocked/allow' && m === 'POST') { // the person said yes to changing the setting that stopped Milo
    if (b.setting === 'web') { web.setPerms(user.id, { web: 'ask' }); return ok(res, { ok: true }); }
    if (b.setting === 'control') { if (user.role !== 'admin') return bad(res, 'Only the owner of this Milo can turn that on.'); control.setEnabled(true); return ok(res, { ok: true, setup: !control.usable() }); }
    return bad(res, 'Unknown setting.');
  }
  if (p === '/api/memory/ask' && m === 'POST') { r = memory.answer(user.id, String(b.id || ''), !!b.yes); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/memory' && m === 'GET') return ok(res, { on: memory.on(user.id), list: memory.list(user.id), ask: memory.pending(user.id), tidy: memory.tidyStatus(user.id) });
  if (p === '/api/memory/tidy' && m === 'POST') { if ('on' in b) { prof.prefs = { ...(prof.prefs || {}), memoryTidy: !!b.on }; store.save(); return ok(res); } r = await memory.tidy(user.id, ai, 'you'); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/memory/tidy/undo' && m === 'POST') { r = memory.undoTidy(user.id); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/memory' && m === 'POST') { if ('on' in b) { prof.prefs = { ...(prof.prefs || {}), memory: !!b.on }; store.save(); return ok(res); } r = memory.add(user.id, b.text, 'you'); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/memory/clear' && m === 'POST') return ok(res, memory.clear(user.id));
  if ((mm = p.match(/^\/api\/memory\/([^/]+)$/))) { if (m === 'DELETE') return ok(res, memory.remove(user.id, mm[1])); if (m === 'PATCH') { r = memory.update(user.id, mm[1], String(b.text || '')); if (r.error) return bad(res, r.error); return ok(res); } }
  // ---- Milo Minis ----
  if ((mm = p.match(/^\/api\/minis\/([^/]+)\/run$/)) && m === 'POST') { r = minis.runNow(user.id, mm[1]); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/minis' && m === 'GET') return ok(res, { minis: minis.list(user.id), starters: minis.STARTERS });
  if (p === '/api/minis' && m === 'POST') { r = minis.save(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/minis\/([^/]+)$/))) { if (m === 'PATCH') { r = minis.save(user.id, b, mm[1]); if (r.error) return bad(res, r.error); return ok(res, r); } if (m === 'DELETE') return ok(res, minis.remove(user.id, mm[1])); }
  if ((mm = p.match(/^\/api\/minis\/([^/]+)\/chat$/)) && m === 'POST') { r = minis.chat(user.id, mm[1], b.text); if (r.error) return bad(res, r.error); return ok(res, r); }
  // ---- Studio ----
  if (p === '/api/studio' && m === 'GET') return ok(res, { research: studio.researchList(user.id), handoffs: studio.handoffList(user.id), meetings: studio.meetingList(user.id), listens: studio.listenList(user.id), tools: studio.toolList(user.id).map((x) => ({ ...x, data: undefined })), watchers: watchers.list(user.id), photos: photos.list(user.id), library: photos.LIBRARY, mac: process.platform === 'darwin' });
  if (p === '/api/studio/research' && m === 'POST') { r = studio.research(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/studio\/(research|meetings)\/([^/]+)$/)) && m === 'GET') { r = studio.readFile(user.id, mm[1], mm[2]); if (!r) return send(res, 404, { error: 'Not found.' }); return ok(res, r); }
  if (p === '/api/studio/handoff' && m === 'POST') { if (req.remote && b.browser) return bad(res, 'Start browser tasks on the computer.'); r = studio.handoff(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/studio/meeting' && m === 'POST') { r = studio.meeting(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/studio\/meetings\/([^/]+)\/project$/)) && m === 'POST') { r = studio.meetingToProject(user.id, mm[1], b.projectId); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/studio/listen' && m === 'POST') { r = studio.listen(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/studio\/listen\/([^/]+)\/audio$/)) && m === 'GET') { const a = studio.listenAudio(user.id, mm[1]); if (!a) return send(res, 404, { error: 'No audio.' }); if (url.searchParams.get('b64')) return ok(res, { type: a.type, data: fs.readFileSync(a.file).toString('base64') }); res.writeHead(200, { 'Content-Type': a.type, 'Cache-Control': 'no-store' }); return fs.createReadStream(a.file).pipe(res); }
  if ((mm = p.match(/^\/api\/studio\/listen\/([^/]+)$/)) && m === 'GET') { const x = (store.get().listens || []).find((y) => y.id === mm[1] && y.userId === user.id); if (!x) return send(res, 404, { error: 'Not found.' }); return ok(res, { ...x, audio: !!x.audio }); }
  if (p === '/api/studio/tools' && m === 'POST') { r = studio.tool(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/studio\/tools\/([^/]+)$/)) && m === 'DELETE') return ok(res, studio.toolRemove(user.id, mm[1]));
  if ((mm = p.match(/^\/api\/studio\/tools\/([^/]+)\/page$/)) && m === 'GET') { const html = studio.toolPage(user.id, mm[1]); if (!html) return send(res, 404, { error: 'Not found.' }); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; sandbox allow-scripts allow-forms allow-modals allow-downloads" }); return res.end(html); }
  if ((mm = p.match(/^\/api\/studio\/tools\/([^/]+)\/data$/)) && m === 'POST') { r = studio.toolData(user.id, mm[1], b.op, b.key, b.value); if (r.error) return bad(res, r.error); return ok(res, r); }
  // ---- AI superpowers ----
  if (p === '/api/powers' && m === 'GET') return ok(res, { powers: powers.status(user.id), history: powers.history(user.id) });
  if (p === '/api/powers' && m === 'POST') { r = await powers.ask(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/powers\/([^/]+)\/image$/)) && m === 'GET') { const f = powers.imageFile(user.id, mm[1]); if (!f) return send(res, 404, { error: 'Not found.' }); if (url.searchParams.get('b64')) return ok(res, { type: 'image/png', data: fs.readFileSync(f).toString('base64') }); res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400' }); return fs.createReadStream(f).pipe(res); }
  if (p === '/api/powers/edit' && m === 'POST') { try { r = await powers.editImage(user.id, b); } catch (e) { return bad(res, e.message); } return ok(res, r); }
  // ---- Studio: video tools ----
  if (p === '/api/video' && m === 'GET') return ok(res, { ready: video.ready(), ops: video.OPS, jobs: video.list(user.id), installing: (installer.job('ffmpeg') || {}).status === 'running' });
  if (p === '/api/video' && m === 'POST') { r = video.run(user.id, b); if (r.error) return bad(res, r.error, { needTool: r.needTool }); return ok(res, r); }
  if ((mm = p.match(/^\/api\/video\/([^/]+)\/show$/)) && m === 'POST') { const j = video.list(user.id).find((x) => x.id === mm[1]); if (!j) return bad(res, 'Not found.'); sys.openPath(path.dirname(j.out)); return ok(res, { ok: true }); }
  // ---- watchers ----
  if (p === '/api/watchers' && m === 'POST') { r = watchers.save(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/watchers\/([^/]+)$/))) { if (m === 'DELETE') return ok(res, watchers.remove(user.id, mm[1])); if (m === 'PATCH') { r = watchers.save(user.id, b, mm[1]); if (r.error) return bad(res, r.error); return ok(res, r); } }
  if ((mm = p.match(/^\/api\/watchers\/([^/]+)\/check$/)) && m === 'POST') { r = await watchers.runNow(user.id, mm[1], ai); if (r.error) return bad(res, r.error); return ok(res, r); }
  // ---- photo finder ----
  if (p === '/api/photos' && m === 'POST') { if (req.remote && b.library) { /* fine from the phone too: it runs on the computer */ } r = photos.start(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/photos\/([^/]+)\/stop$/)) && m === 'POST') return ok(res, photos.stop(user.id, mm[1]));
  if ((mm = p.match(/^\/api\/photos\/([^/]+)\/preview$/)) && m === 'GET') { const f = photos.preview(user.id, mm[1], url.searchParams.get('f') || ''); if (!f) return send(res, 404, { error: 'Not found.' }); if (url.searchParams.get('b64')) return ok(res, { type: f.type, data: fs.readFileSync(f.file).toString('base64') }); res.writeHead(200, { 'Content-Type': f.type, 'Cache-Control': 'private, max-age=3600' }); return fs.createReadStream(f.file).pipe(res); }
  if (p === '/api/photos/mac-access' && m === 'POST') { if (req.remote || process.platform !== 'darwin') return bad(res, 'Do this on the Mac.'); sys.openUrl('x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles'); return ok(res); }
  // ---- push and the morning briefing ----
  if (p === '/api/push' && m === 'GET') return ok(res, { key: push.publicKey(), phones: push.list(user.id), briefing: (prof.prefs || {}).briefing || { on: false, time: '07:30', days: 'every' }, last: push.lastBriefing(user.id) });
  if (p === '/api/push/subscribe' && m === 'POST') { r = push.subscribe(user.id, b.sub, b.name); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/push\/([^/]+)$/)) && m === 'DELETE') return ok(res, push.unsubscribe(user.id, mm[1]));
  if (p === '/api/push/test' && m === 'POST') return ok(res, await push.send(user.id, { title: 'Milo', body: 'Notifications are working. 👋' }));
  if (p === '/api/briefing' && m === 'POST') { prof.prefs = { ...(prof.prefs || {}), briefing: { on: !!b.on, time: /^\d\d:\d\d$/.test(b.time || '') ? b.time : '07:30', days: b.days === 'weekdays' ? 'weekdays' : 'every' } }; store.save(); return ok(res); }
  if (p === '/api/briefing/now' && m === 'POST') { r = await push.briefNow(user.id, ai); if (r.error) return bad(res, r.error); return ok(res, r); }
  // ---- problems ----
  if (p === '/api/problems' && m === 'GET') return ok(res, { problems: problems.list(user.id) });
  if (p === '/api/problems/clear' && m === 'POST') return ok(res, problems.clear(user.id));
  if ((mm = p.match(/^\/api\/problems\/([^/]+)$/)) && m === 'POST') { r = problems.set(user.id, mm[1], b.status); if (r.error) return bad(res, r.error); return ok(res); }
  // ---- suggestions ----
  if (p === '/api/suggestions' && m === 'GET') { const out = { owner: feedback.isOwner(), sent: feedback.sent(user.id) }; if (out.owner && user.role === 'admin') { try { Object.assign(out, await feedback.inbox()); } catch (e) { out.error = e.message; } } return ok(res, out); }
  if (p === '/api/suggestions' && m === 'POST') { r = await feedback.send(user.id, { ...b, version: VERSION, name: b.anonymous ? '' : (prof.name || '') }); if (r.error) return bad(res, r.error); return ok(res); }
  if ((mm = p.match(/^\/api\/suggestions\/(\d+)$/)) && m === 'POST') { if (!needAdmin()) return; try { r = await feedback.mark(mm[1], b.status); } catch (e) { return bad(res, e.message); } if (r.error) return bad(res, r.error); return ok(res); }
  // ---- devices & connectors overview ----
  if (p === '/api/devices/nickname' && m === 'POST') { // your own names for your computers and phones
    const key = String(b.key || '').slice(0, 120); if (!/^(pc|phone|orb):/.test(key)) return bad(res, 'Unknown device.');
    const st = db.settings; st.nicknames = st.nicknames || {}; const nm = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (nm) st.nicknames[key] = nm; else delete st.nicknames[key]; store.save(); return ok(res, { nicknames: st.nicknames });
  }
  if (p === '/api/devices' && m === 'GET') { const rs = relay.status(); return ok(res, { nicknames: db.settings.nicknames || {}, miloId: transfer.miloId(), owner: feedback.isOwner(), me: { ...sync.device(), kind: sync.kind(), platform: process.platform }, computers: sync.computers(user.id), syncOn: !!sync.status(user.id).root, phoneOn: rs.enabled, phones: user.role === 'admin' ? rs.devices : [], orb: (() => { try { return buddy.status(user.id); } catch { return null; } })() }); }

  // ---- chats ----
  // ---- connections (MCP servers) ----
  if (p === '/api/connections' && m === 'GET') return ok(res, connections.view());
  if (p === '/api/connections' && m === 'POST') { if (user.role !== 'admin') return send(res, 403, { error: 'Only the admin can add connections.' }); r = connections.add(b); if (r.error) return bad(res, r.error); store.log(user.id, 'connections', 'Connected ' + (b.name || b.preset)); return ok(res, r); }
  if (p === '/api/connections/sync' && m === 'POST') { if (user.role !== 'admin') return send(res, 403, { error: 'Only the admin can do that.' }); return ok(res, connections.sync()); }
  if ((mm = p.match(/^\/api\/connections\/([^/]+)\/signin$/)) && m === 'POST') { r = connections.signIn(mm[1]); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/connections\/([^/]+)$/)) && m === 'DELETE') { if (user.role !== 'admin') return send(res, 403, { error: 'Only the admin can remove connections.' }); connections.remove(mm[1]); return ok(res); }
  // ---- think tank ----
  if (p === '/api/thinktank' && m === 'GET') return ok(res, { tanks: thinktank.all(user.id) });
  if (p === '/api/thinktank' && m === 'POST') { r = thinktank.deploy(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/thinktank\/([^/]+)$/))) {
    if (m === 'GET') { const t = thinktank.get(user.id, mm[1]); if (!t) return send(res, 404, { error: 'Not found' }); return ok(res, { tank: t }); }
    if (m === 'DELETE') { thinktank.remove(user.id, mm[1]); return ok(res); }
  }
  if (p === '/api/chats' && m === 'GET') return ok(res, { chats: chats.list(user.id) });
  if (p === '/api/search' && m === 'GET') { // the magnifying glass: chats (titles and words in them), projects, Minis
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 100); if (q.length < 2) return ok(res, { hits: [] });
    const hits = [];
    for (const c of db.chats) { if (c.userId !== user.id) continue; const t = String(c.title || '').toLowerCase(); let snip = '';
      if (!t.includes(q)) { const mm2 = (c.messages || []).find((x) => String(x.text || '').toLowerCase().includes(q)); if (!mm2) continue; const tx = String(mm2.text); const i = tx.toLowerCase().indexOf(q); snip = (i > 40 ? '…' : '') + tx.slice(Math.max(0, i - 40), i + 80).replace(/\s+/g, ' '); }
      hits.push({ k: 'chat', id: c.id, title: c.title, snip, at: c.updatedAt }); if (hits.length > 40) break; }
    for (const x of db.projects) if (x.userId === user.id && !x.archived && String(x.name).toLowerCase().includes(q)) hits.push({ k: 'project', id: x.id, title: x.name });
    for (const x of (db.minis || [])) if (x.userId === user.id && String(x.name).toLowerCase().includes(q)) hits.push({ k: 'mini', id: x.id, title: `${x.icon || ''} ${x.name}`.trim() });
    return ok(res, { hits: hits.slice(0, 50) });
  }
  if (p === '/api/chats' && m === 'POST') { const c = chats.create(user.id, b.engine, b.projectId); if (b.text) chats.send(user.id, c.id, b.text, await brains.contextFor(user.id, b.text)); return ok(res, { id: c.id }); }
  if ((mm = p.match(/^\/api\/chats\/([^/]+)$/))) {
    if (m === 'GET') { const c = chats.get(user.id, mm[1]); if (!c) return send(res, 404, { error: 'Not found' }); return ok(res, { chat: c }); }
    if (m === 'PATCH') { chats.update(user.id, mm[1], b); return ok(res); }
    if (m === 'DELETE') { chats.remove(user.id, mm[1]); return ok(res); }
  }
  if ((mm = p.match(/^\/api\/chats\/([^/]+)\/send$/)) && m === 'POST') { r = chats.send(user.id, mm[1], b.text, await brains.contextFor(user.id, String(b.text || ''))); if (r.error) return bad(res, r.error); return ok(res, r); }

  // ---- settings ----
  if (p === '/api/always' && m === 'GET') { if (!needAdmin()) return; return ok(res, { keepAwake: db.settings.keepAwake !== false, awake: always.isAwake(), autostart: always.autostartOn(), platform: process.platform }); }
  if (p === '/api/always' && m === 'POST') {
    if (!needAdmin()) return;
    if ('keepAwake' in b) { db.settings.keepAwake = !!b.keepAwake; applyAwake(); store.log(user.id, 'settings', `Keep awake ${b.keepAwake ? 'on' : 'off'}`); }
    if ('autostart' in b) { try { always.setAutostart(!!b.autostart); } catch (e) { return bad(res, 'Couldn’t change the startup setting: ' + e.message); } store.log(user.id, 'settings', `Start with computer ${b.autostart ? 'on' : 'off'}`); }
    store.save(); return ok(res, { keepAwake: db.settings.keepAwake !== false, awake: always.isAwake(), autostart: always.autostartOn() });
  }
  if (p === '/api/phone' && m === 'GET') { if (!needAdmin()) return; return ok(res, relay.status()); }
  if (p === '/api/phone' && m === 'POST') { if (!needAdmin()) return;
    // Phones go through your own relay (your free Supabase project), not anyone else's. Already on? It keeps working.
    if (b.enabled && !relay.status().enabled && !(relay.status().relay || {}).own && !process.env.MILO_TEST) return bad(res, 'Set up your own relay first (step 1 above). It’s free and takes about a minute.');
    relay.setEnabled(!!b.enabled); applyAwake(); store.log(user.id, 'phone', b.enabled ? 'Turned on phone access' : 'Turned off phone access'); return ok(res, relay.status()); }
  if (p === '/api/orb/locate' && m === 'POST') { r = await locate.locate(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); } // where to click, from a screenshot
  if (p === '/api/orb/point' && m === 'POST') { // the desktop orb flies over to a spot on the screen and points at it
    const x = Math.round(+b.x), y = Math.round(+b.y); if (!Number.isFinite(x) || !Number.isFinite(y)) return bad(res, 'Where?');
    events.emit(user.id, 'orb-point', { x, y, w: Math.max(0, Math.round(+b.w || 0)), h: Math.max(0, Math.round(+b.h || 0)), label: String(b.label || '').slice(0, 80) }); return ok(res, { orb: !!buddy.status().connected });
  }
  if (p === '/api/network' && m === 'GET') return ok(res, network.status());
  if (p === '/api/network' && m === 'POST') { if (!needAdmin()) return; return ok(res, network.setCfg(b)); }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/workflow\/(pause|configure)$/)) && m === 'POST') { r = mm[2] === 'pause' ? projects.pauseFlow(user.id, mm[1]) : projects.configureFlow(user.id, mm[1]); if (r.error) return bad(res, r.error); return ok(res, r); }
  if ((mm = p.match(/^\/api\/projects\/([^/]+)\/tasks\/([^/]+)\/send$/)) && m === 'POST') { r = await network.send(user.id, mm[1], mm[2], String(b.to || '')); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/studio/flows' && m === 'GET') return ok(res, studioflows.list(user.id));
  if ((mm = p.match(/^\/api\/brains\/([^/]+)\/workflow$/)) && m === 'POST') { // fill a Brain with a workflow (a research team, say)
    const br = (db.brains || []).find((x) => x.id === mm[1] && x.userId === user.id); if (!br) return bad(res, 'Brain not found.');
    r = studioflows.runFor(user.id, { workflow: b.workflow, preset: b.workflow ? '' : (b.preset || 'research-team'), name: `Build the ${br.name} Brain`, brief: `Gather knowledge for the Brain “${br.name}”${br.about ? ' (' + br.about + ')' : ''}. ${String(b.focus || '').slice(0, 3000)}`, link: { feedBrain: br.id } });
    if (r.error) return bad(res, r.error); br.buildProject = r.id; store.save(); return ok(res, r);
  }
  if ((mm = p.match(/^\/api\/minis\/([^/]+)\/workflow$/)) && m === 'POST') { // a Mini runs its workflow
    const mn = (db.minis || []).find((x) => x.id === mm[1] && x.userId === user.id); if (!mn) return bad(res, 'Mini not found.');
    if (!mn.workflow) return bad(res, 'Pick a workflow for this Mini first.');
    const [kind, ref] = String(mn.workflow).split(':');
    r = studioflows.runFor(user.id, { workflow: kind === 'w' ? ref : '', preset: kind === 'p' ? ref : '', name: `${mn.name} · ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`, brief: `${mn.instructions}\n\n${mn.notes || ''}\n\n${String(b.focus || '')}`, link: { forMini: mn.id } });
    if (r.error) return bad(res, r.error); mn.lastFlow = r.id; store.save(); return ok(res, r);
  }
  if (p === '/api/studio/flows/attach' && m === 'POST') { r = studioflows.attach(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/studio/flows' && m === 'POST') { r = studioflows.create(user.id, b); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/orb/show' && m === 'POST') { events.emit(user.id, 'orb-show', {}); return ok(res, { orb: !!buddy.status().connected }); }
  if (p === '/api/orb/about' && m === 'POST') { events.emit(user.id, 'orb-about', { feature: String(b.feature || '').replace(/\s+/g, ' ').trim().slice(0, 60), ask: String(b.ask || '').slice(0, 600) }); return ok(res, { orb: !!buddy.status().connected }); } // "Talk to the orb about this" on any page
  if (p === '/api/orb/help' && m === 'POST') { // "Have the orb walk me through it": a job on another website, handed from a chat to the desktop orb
    const url = /^https?:\/\//i.test(String(b.url || '')) ? String(b.url).slice(0, 1000) : '';
    events.emit(user.id, 'orb-help', { goal: String(b.goal || '').replace(/\s+/g, ' ').trim().slice(0, 300), url, notes: String(b.notes || '').slice(0, 3000) }); return ok(res, { orb: !!buddy.status().connected });
  }
  if (p === '/api/orb/guide' && m === 'POST') { // a walkthrough step, shown on the desktop orb too
    events.emit(user.id, 'orb-guide', b.end ? { end: true, done: !!b.done } : { text: String(b.text || '').slice(0, 600), i: +b.i || 0, n: +b.n || 1, title: String(b.title || '').slice(0, 60) }); return ok(res);
  }
  if (p === '/api/orb/guide/ctl' && m === 'POST') { events.emit(user.id, 'guide-ctl', b.do === 'find' ? { do: 'find', q: String(b.q || '').slice(0, 200) } : b.do === 'start' ? { do: 'start', name: String(b.name || '').slice(0, 30) } : { do: b.do === 'stop' ? 'stop' : b.do === 'back' ? 'back' : 'next' }); return ok(res); } // the desktop orb's Next button
  if (p === '/api/orb/tip' && m === 'POST') { // setup: the desktop orb says what this step is for
    const TIPS = {
      orb: 'Hi, I’m your Milo orb. I float over every app. Drag me anywhere, and click me to ask anything. I’ll walk you through setup.',
      ai: 'Next, connect an AI you already use. If you pay for ChatGPT or Claude, pick that one. Not sure? Ask me.',
      how: 'This page shows how Milo’s AIs work together. Have a quick read, then press Next.',
      perms: 'Here you choose what Milo may do on this computer. Turn on only what you’re comfortable with. You can change it any time.',
      accounts: 'Connect the apps you use, like Gmail or Google Drive, so your AIs can work with them. Skip any you don’t need.',
      bring: 'Started projects in ChatGPT, Claude or Gemini? Milo can move them in. Or skip this for now.',
      phone: 'Want Milo on your phone? First press Set up my own under Relay, so everything runs on your own free Supabase account. You can even paste your Supabase token straight into me.',
      done: 'You’re all set! Press Start the tour for a one-minute look around. I’m here whenever you need me.',
      _nofind: 'I couldn’t find that on the page Milo is showing. Open the page it’s on, or tell me a bit more.'
    };
    const t = TIPS[String(b.step || '')]; if (t) events.emit(user.id, 'orb-tip', { text: t, step: b.step }); return ok(res, { ok: !!t });
  }
  if (p === '/api/relay/auto' && m === 'GET') { if (!needAdmin()) return; return ok(res, { ...supa.status(), oauth: (await supa.oauthInfo()).enabled }); }
  if (p === '/api/relay/connect' && m === 'POST') { if (!needAdmin()) return; if (req.remote) return bad(res, 'Do this on the computer itself.'); r = await supa.oauthBegin(user.id, PORT, relaySwitched); if (r.error) return bad(res, r.error); return ok(res, r); }
  if (p === '/api/relay/auto' && m === 'POST') { // "Set it up for me" on the person's own Supabase account
    if (!needAdmin()) return; if (req.remote) return bad(res, 'Set this up on the computer itself.');
    r = supa.start(user.id, b, relaySwitched);
    if (r.error) return bad(res, r.error); return ok(res, { ...r, restarts: process.env.MILO_LAUNCHER === 'loop' });
  }
  if (p === '/api/relay/device/forget' && m === 'POST') { if (!needAdmin()) return; return ok(res, relay.forgetDevice(String(b.id || ''))); }
  if (p === '/api/relay' && m === 'POST') { // use your own relay, or go back to Milo's
    if (!needAdmin()) return; if (req.remote) return bad(res, 'Change this on the computer itself.');
    if (b.off) { relay.setOwn(null); store.log(user.id, 'phone', 'Back to Milo’s relay'); ok(res, { ok: true, restarting: process.env.MILO_LAUNCHER === 'loop' }); }
    else {
      const url = String(b.url || '').trim().replace(/\/+$/, ''); const key = String(b.key || '').trim();
      if (!/^https:\/\/[\w.-]+(:\d+)?$/.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) return bad(res, 'The project URL looks like https://abcd.supabase.co');
      if (key.length < 20 || key.length > 400 || /\s/.test(key)) return bad(res, 'Paste the project’s publishable (anon) key.');
      if (/service_role|sb_secret_/i.test(key) || (() => { try { return JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString()).role === 'service_role'; } catch { return false; } })()) return bad(res, 'That’s the secret key. Use the publishable (anon) key instead: it’s the one that’s safe to share.');
      const t = await relay.test(url, key); if (t.error) return bad(res, t.error);
      if (b.testOnly) return ok(res, { ok: true });
      relay.setOwn({ url, key }); store.log(user.id, 'phone', 'Switched to your own relay'); ok(res, { ok: true, restarting: process.env.MILO_LAUNCHER === 'loop' });
    }
    // Cowork listens on the relay too; restarting picks up the change everywhere.
    if (process.env.MILO_LAUNCHER === 'loop') setTimeout(() => { store.saveNow(); process.exit(75); }, 800);
    return;
  }
  if (p === '/api/phone/reset' && m === 'POST') { if (!needAdmin()) return; relay.reset(); store.log(user.id, 'phone', 'Signed out all phones (new pairing code)'); return ok(res, relay.status()); }
  if (p === '/api/settings' && m === 'GET') return ok(res, { guard: db.settings.guard, features: db.settings.features, sysName: db.settings.sysName, dataDir: store.dataDir(), isAdmin: user.role === 'admin' });
  if (p === '/api/export' && m === 'GET') {
    const mine = { exportedAt: new Date().toISOString(), profile: prof, folders: db.folders.filter((f) => f.userId === user.id), projects: projects.list(user.id), chats: db.chats.filter((c) => c.userId === user.id), runs: db.runs.filter((x) => x.userId === user.id), keys: vault.list(user.id).map((k) => ({ name: k.name, mask: k.mask })) };
    return send(res, 200, mine, { 'Content-Disposition': 'attachment; filename="milo-export.json"' });
  }
  if (p === '/api/account' && m === 'DELETE') {
    if (user.role === 'admin' && db.users.filter((u) => u.role === 'admin').length === 1 && db.users.length > 1) return bad(res, 'Make someone else an admin before deleting the only admin account.');
    const uid = user.id;
    db.users = db.users.filter((u) => u.id !== uid); db.sessions = db.sessions.filter((s) => s.userId !== uid); db.vault = db.vault.filter((v) => v.userId !== uid);
    db.folders = db.folders.filter((f) => f.userId !== uid); db.chats = db.chats.filter((c) => c.userId !== uid); delete db.profiles[uid];
    db.projects.forEach((x) => { if (x.userId === uid) x.archived = true; });
    store.log(uid, 'auth', 'Account deleted'); store.save(); res.setHeader('Set-Cookie', 'jsid=; Path=/; Max-Age=0'); return ok(res);
  }

  // ---- admin ----
  if (p === '/api/admin' && m === 'GET') {
    if (!needAdmin()) return;
    const d = engines.detect();
    return ok(res, {
      users: db.users.map((u) => ({ id: u.id, email: u.email, role: u.role, disabled: u.disabled, createdAt: u.createdAt, lastLogin: u.lastLogin, name: (db.profiles[u.id] || {}).name || '', projects: db.projects.filter((x) => x.userId === u.id && !x.archived).length, runs: db.runs.filter((x) => x.userId === u.id).length })),
      settings: { sysName: db.settings.sysName, registration: db.settings.registration, email: { provider: db.settings.email.provider, from: db.settings.email.from, hasKey: !!db.settings.email.apiKey }, googleClientId: db.settings.googleClientId, features: db.settings.features, guard: db.settings.guard, theme: db.settings.theme },
      invites: db.invites,
      system: { version: VERSION, node: process.version, platform: `${process.platform} ${os.release()}`, dataDir: store.dataDir(), uptimeMin: Math.round((Date.now() - startedAt) / 60000), port: PORT, claude: d.claude, codex: d.codex, totals: { users: db.users.length, projects: db.projects.filter((x) => !x.archived).length, runs: db.runs.length, chats: db.chats.length } },
      activity: db.activity.slice(0, 100).map((a) => ({ ...a, email: (db.users.find((u) => u.id === a.userId) || {}).email || '' }))
    });
  }
  if (p === '/api/admin/settings' && m === 'POST') {
    if (!needAdmin()) return;
    const s = db.settings;
    if (b.sysName) s.sysName = String(b.sysName).slice(0, 24);
    if (['open', 'invite', 'closed'].includes(b.registration)) s.registration = b.registration;
    if (b.theme) s.theme = b.theme;
    if (b.email) { if (['none', 'resend'].includes(b.email.provider)) s.email.provider = b.email.provider; if ('from' in b.email) s.email.from = String(b.email.from); if (b.email.apiKey) s.email.apiKey = String(b.email.apiKey); }
    if ('googleClientId' in b) s.googleClientId = String(b.googleClientId).trim();
    if (b.features) s.features = { ...s.features, ...b.features };
    if (b.guard) { const g = b.guard; if ('projectLock' in g) s.guard.projectLock = !!g.projectLock; if (g.maxParallel) s.guard.maxParallel = Math.min(8, Math.max(1, Number(g.maxParallel))); if (['acceptEdits', 'default', 'plan', 'dontAsk', 'bypassPermissions'].includes(g.claudePermissionMode)) s.guard.claudePermissionMode = g.claudePermissionMode; if (['read-only', 'workspace-write'].includes(g.codexSandbox)) s.guard.codexSandbox = g.codexSandbox; if (['default', 'auto_edit', 'yolo', 'plan'].includes(g.geminiApproval)) s.guard.geminiApproval = g.geminiApproval; }
    store.log(user.id, 'admin', 'Updated settings'); store.save(); return ok(res);
  }
  if (p === '/api/admin/invites' && m === 'POST') {
    if (!needAdmin()) return;
    const code = Math.random().toString(36).slice(2, 6).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    db.invites.unshift({ code, createdAt: new Date().toISOString(), createdBy: user.id, usedBy: null, note: String(b.note || '').slice(0, 60) }); store.save(); return ok(res, { code });
  }
  if ((mm = p.match(/^\/api\/admin\/invites\/([^/]+)$/)) && m === 'DELETE') { if (!needAdmin()) return; db.invites = db.invites.filter((i) => i.code !== mm[1]); store.save(); return ok(res); }
  if ((mm = p.match(/^\/api\/admin\/users\/([^/]+)$/))) {
    if (!needAdmin()) return;
    const u = db.users.find((x) => x.id === mm[1]); if (!u) return send(res, 404, { error: 'Not found' });
    const admins = db.users.filter((x) => x.role === 'admin' && !x.disabled);
    if (m === 'PATCH') {
      if (b.role && ['admin', 'member'].includes(b.role)) { if (u.role === 'admin' && b.role === 'member' && admins.length === 1) return bad(res, 'There has to be at least one admin.'); u.role = b.role; }
      if ('disabled' in b) { if (u.id === user.id) return bad(res, 'You can’t turn off your own account.'); u.disabled = !!b.disabled; if (u.disabled) db.sessions = db.sessions.filter((s) => s.userId !== u.id); }
      store.log(user.id, 'admin', `Changed ${u.email}`); store.save(); return ok(res);
    }
    if (m === 'DELETE') {
      if (u.id === user.id) return bad(res, 'Delete your own account from Settings, Your data.');
      db.users = db.users.filter((x) => x.id !== u.id); db.sessions = db.sessions.filter((s) => s.userId !== u.id); db.vault = db.vault.filter((v) => v.userId !== u.id); db.folders = db.folders.filter((f) => f.userId !== u.id); db.chats = db.chats.filter((c) => c.userId !== u.id); delete db.profiles[u.id];
      db.projects.forEach((x) => { if (x.userId === u.id) x.archived = true; });
      store.log(user.id, 'admin', `Removed ${u.email}`); store.save(); return ok(res);
    }
  }
  if (p === '/api/admin/open-data' && m === 'POST') { if (!needAdmin()) return; sys.openPath(store.dataDir()); return ok(res); }

  return send(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  const t0 = performance.now();
  try {
    const url = new URL(req.url, `http://${HOST}:${PORT}`);
    if (url.pathname.startsWith('/api/') && url.pathname !== '/api/events') diagnose.doing(req.method + ' ' + url.pathname);
    if (url.pathname.startsWith('/api/') && url.pathname !== '/api/events') res.on('finish', () => diagnose.timing(req.method, url.pathname, performance.now() - t0, res.statusCode));
    // Only this computer may talk to Milo.
    const hostOk = /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || '');
    if (!hostOk) return send(res, 403, 'Forbidden');
    if (url.pathname.startsWith('/api/')) {
      // The desktop orb signs its requests with its own private key.
      const bkey = req.headers['x-milo-buddy'];
      if (bkey) { const bu = buddy.userFor(bkey); if (!bu) return send(res, 403, { error: 'Unknown desktop orb.' }); req.buddy = true; return await api(req, res, url, bu, ''); }
      // Milo's own app window asks Milo to stop when you choose Quit (with the secret it started Milo with).
      if (url.pathname === '/api/shell-quit' && req.method === 'POST') {
        const t = String(req.headers['x-milo-shell'] || ''), want = process.env.MILO_SHELL_TOKEN || '';
        if (!want || t.length !== want.length || !crypto.timingSafeEqual(Buffer.from(t), Buffer.from(want))) return send(res, 403, { error: 'No.' });
        store.saveNow(); send(res, 200, { ok: true }); setTimeout(() => { try { fs.rmSync(path.join(store.dataDir(), 'milo.pid'), { force: true }); } catch {} process.exit(0); }, 150); return;
      }
      if (req.method !== 'GET' && req.headers['x-milo'] !== '1') return send(res, 403, { error: 'Bad request origin.' });
      const token = cookies(req).jsid;
      const user = auth.userFromToken(token);
      return await api(req, res, url, user, token);
    }
    serveStatic(req, res, decodeURIComponent(url.pathname));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, { error: 'Something went wrong inside Milo. Check the Milo window for details.' });
  }
});

// ---------- phone access: requests that arrive through the encrypted relay ----------
// Things that must be done on the computer itself are refused when they come from a phone.
const PHONE_BLOCKED = [/^\/api\/video/, /^\/api\/agents\//, /^\/api\/transfer/, /^\/api\/integrity\/repair/, /^\/api\/events/, /^\/api\/export/, /^\/api\/auth\/register/, /^\/api\/phone/, /^\/api\/account$/, /^\/api\/admin\/users\//, /^\/api\/vault/, /^\/api\/folders/, /^\/api\/always/, /^\/api\/engines\/custom/, /^\/api\/control/, /^\/api\/install/, /^\/api\/starter/, /^\/api\/milo-folder$/, /^\/api\/voice\/install$/, /^\/api\/buddy/, /^\/api\/migrate\/[^/]+\/(project|ask|github|pack|find|gather)$/, /^\/api\/update\/(apply|rollback)/, /^\/api\/local\/(pull|team)/, /^\/api\/repos\/(install|uninstall|forget|open|mine\/clone)/, /^\/api\/connections/, /^\/api\/sync\/(setup|continue|device)/];
const PHONE_READ_OK = [/^\/api\/vault\/providers$/, /^\/api\/folders$/];
const loginTries = [];
relay.start(async (msg) => {
  if (msg.t === 'hello') { relay.touchDevice(msg.dev, msg.name); return relay.send({ t: 'hello', re: msg.id, sysName: store.get().settings.sysName, computer: os.hostname().replace(/\.local$/, ''), platform: process.platform, version: VERSION }); }
  if (msg.t !== 'req' || typeof msg.path !== 'string' || !msg.path.startsWith('/api/')) return;
  const method = ['GET', 'POST', 'PATCH', 'DELETE'].includes(msg.method) ? msg.method : 'GET';
  const url = new URL(msg.path, 'http://relay');
  const p = url.pathname;
  const reply = (status, body) => relay.send({ t: 'res', re: msg.id, status, body });
  const readOk = method === 'GET' && PHONE_READ_OK.some((rx) => rx.test(p));
  if (!readOk && PHONE_BLOCKED.some((rx) => rx.test(p))) return reply(403, { error: 'For safety, do this on your computer.' });
  if (p === '/api/auth/login') {
    const now = Date.now(); while (loginTries.length && now - loginTries[0] > 15 * 60000) loginTries.shift();
    if (loginTries.length >= 10) return reply(429, { error: 'Too many sign-in tries from phones. Wait 15 minutes.' });
    loginTries.push(now);
  }
  relay.touchDevice(msg.dev, msg.name);
  const token = typeof msg.token === 'string' ? msg.token : '';
  const user = auth.userFromToken(token);
  const out = { status: 200, headers: {}, data: '', headersSent: false,
    setHeader(k, v) { this.headers[k] = v; }, writeHead(st, h) { this.status = st; Object.assign(this.headers, h || {}); this.headersSent = true; },
    write() {}, end(d) { this.data = d ? String(d) : ''; } };
  try { await api({ method, headers: {}, remote: true, deviceName: String(msg.name || 'your phone').slice(0, 40), on() {} }, out, url, user, token, method === 'GET' ? {} : (msg.body || {})); }
  catch (e) { console.error(e); return reply(500, { error: 'Something went wrong inside Milo.' }); }
  let body = out.data; try { body = JSON.parse(out.data); } catch {}
  const ck = out.headers['Set-Cookie'];
  if (ck && body && typeof body === 'object') { const mm = /jsid=([^;]*)/.exec(ck); body._token = mm ? mm[1] : ''; }
  reply(out.status, body);
});
// Live updates for paired phones. Log lines are bundled so the relay isn't flooded.
const logBuf = new Map();
events.hooks.add((userId, type, data) => {
  if (!relay.status().connected) return;
  if (type === 'runlog') {
    const e = logBuf.get(data.id) || { userId, lines: [] }; e.lines.push(data.text); logBuf.set(data.id, e);
    if (!e.timer) e.timer = setTimeout(() => { logBuf.delete(data.id); relay.send({ t: 'ev', type: 'runlog', uid: e.userId, data: { id: data.id, text: e.lines.join('\n').slice(-6000) } }); }, 700);
    return;
  }
  if (type === 'pull' && !data.done && !data.error) return;
  relay.send({ t: 'ev', type, uid: userId, data });
});

// Keep the computer awake only while phone access is on (that's when you need it reachable).
function applyAwake() { always.setAwake(store.get().settings.keepAwake !== false && relay.cfg().enabled); }
applyAwake();
setInterval(() => { try { boards.tick(); } catch (e) { console.error(e); } }, 60000);
setInterval(() => { try { routines.tick(); } catch (e) { console.error(e); } }, 30000);
sync.startBackground();
let listenTries = 0;
server.listen(PORT, HOST, () => {
  try { updater.trialStart(() => store.saveNow()); } catch {}
  setTimeout(() => starter.autostartOllama(), 4000); setTimeout(() => home.writeGuides(), 6000); // Milo runs Ollama quietly when it's the one in charge of it
  const link = `http://localhost:${PORT}`;
  console.log(`\n  ${store.get().settings.sysName} is running at ${link}`);
  console.log(`  Your data is saved in: ${store.dataDir()}`);
  console.log('  Keep this window open while you use it. Close it to stop.\n');
  if (process.argv.includes('--open') && !UPDATED) sys.openUrl(link);
  if (UPDATED) console.log(`  Updated from ${UPDATED.from} to ${UPDATED.to}.\n`);
  // so "Quit Milo" (Start menu) can find this copy
  try { fs.writeFileSync(path.join(store.dataDir(), 'milo.pid'), String(process.pid)); } catch {}
});
updater.setDefaultChannel(feedback.isOwner() ? 'beta' : 'stable');
updater.start();
try { cowork.start(); } catch (e) { console.log('  Cowork: ' + e.message); }
backup.start();
// ---- Automatic updates (off unless turned on in Settings › Updates & system) ----
// Milo only installs by itself when ALL of these are true, checked twice a few minutes apart:
//   no AI run, chat reply, Pod build or computer scan is in progress; no routine is due in the next 20 minutes;
//   nobody has clicked or typed in Milo for 15 minutes; and (if chosen) it's between 1 and 6 am.
// The download is checked against its fingerprint like a normal update, the current version is backed up
// first (Settings › Go back a version undoes it), and a failed attempt isn't retried for 6 hours.
let LAST_ACTIVE = Date.now(), AUTO_OK = 0, AUTO_FAIL = 0;
function autoCfg() { const a = store.get().settings.autoUpdate || {}; return { on: !!a.on, when: a.when === 'night' ? 'night' : 'free' }; }
function autoBlockers() {
  const db = store.get(); const why = [];
  const n = busyCount(); if (n) why.push(`${n} AI job${n === 1 ? '' : 's'} running`);
  if ((db.tools || []).some((t) => t.status === 'building')) why.push('a Pod is being built');
  if ((scan.status() || {}).status === 'running') why.push('the AI tool scan is running');
  const soon = Date.now() + 20 * 60e3;
  if (db.projects.some((p) => !p.archived && (p.routines || []).some((r) => r.enabled && r.next && Date.parse(r.next) < soon))) why.push('a routine is about to run');
  if (Date.now() - LAST_ACTIVE < 15 * 60e3) why.push('you’re using Milo');
  if (autoCfg().when === 'night') { const hr = new Date().getHours(); if (hr < 1 || hr >= 6) why.push('waiting for the night (1–6 am)'); }
  return why;
}
setInterval(async () => {
  const u = updater.status(); const a = autoCfg();
  if (!a.on || !u.latest || u.busy || u.waiting || Date.now() - AUTO_FAIL < 6 * 3600e3) { AUTO_OK = 0; return; }
  if (autoBlockers().length) { AUTO_OK = 0; return; }
  if (++AUTO_OK < 2) return; // quiet for two checks in a row (about 5 minutes) before going ahead
  AUTO_OK = 0; console.log(`  Updating to Milo ${u.latest} by itself (nothing is running).`);
  const r = await updater.apply(() => store.saveNow());
  if (r && r.error) { AUTO_FAIL = Date.now(); console.log('  Automatic update didn’t work: ' + r.error); }
}, 5 * 60e3);
// how many things are mid-way right now (AI runs, chat replies being written), so an update can wait for them
function busyCount() { const db = store.get(); const fresh = (t, h) => Date.now() - Date.parse(t || 0) < h * 3600e3; return db.runs.filter((x) => (x.status === 'running' || x.status === 'queued') && fresh(x.createdAt, 6)).length + db.chats.filter((c) => (c.messages || []).some((m) => m.pending && fresh(m.at, 0.5))).length; }
cloud.startIdleWatch();
problems.start((id) => engines.readLog(id));
memory.startTidy(ai);
network.start();
projects.onAllDone((pr) => { // a workflow that was filling a Brain finished: the Brain learns everything it made
  if (pr.feedBrain) { for (const sub of ['07_exports', '03_research']) { const f = path.join(pr.dir, sub); if (fs.existsSync(f)) brains.addSource(pr.userId, pr.feedBrain, { type: 'folder', ref: f }); } events.emit(pr.userId, 'notice', { text: `“${pr.name}” finished: its findings are going into the Brain now.`, go: 'brains/' + pr.feedBrain }); }
  if (pr.forMini) events.emit(pr.userId, 'notice', { text: `${pr.name}: the workflow finished.`, go: 'project/' + pr.id });
});
integrity.start();
watchers.start(ai);
minis.start();
automations.start();
push.briefingStart(ai);
transfer.miloId();
feedback.start().then(() => feedback.watch());
migrate.watchInbox();
buddy.autostart(PORT);
pulse.start();
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && (process.env.MILO_RESTART || UPDATED) && (listenTries = (listenTries || 0) + 1) < 40) { setTimeout(() => server.listen(PORT, HOST), 500); return; } // the old copy is still closing
  if (e.code === 'EADDRINUSE') { console.log(`\n  Milo is already running. Opening it...\n`); if (process.argv.includes('--open')) sys.openUrl(`http://localhost:${PORT}`); setTimeout(() => process.exit(0), 1500); }
  else { console.error(e); process.exit(1); }
});
process.on('SIGINT', () => { store.saveNow(); process.exit(0); });
process.on('SIGTERM', () => { store.saveNow(); process.exit(0); });
