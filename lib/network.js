// One Milo on all your computers. Every computer with Milo and the same Google Drive folder (Settings › Sync &
// devices) sees the others: how busy each one is, its AIs and what's inside it. A step of a project can run on
// another of your computers: Milo puts just what that step needs into the shared folder (the task card, the brief,
// the project memory, the files it reads), the other computer runs it with its own AI in a scratch folder, and the
// finished work comes back into the project. The job's folder is deleted afterwards, so the shared folder never fills up.
//
// Safety: a computer only takes work if you switched that on there, and only from computers you've allowed there.
// The work runs in a scratch folder on the other computer, never in its own files. Keys and passwords never travel.
// Milo memory can travel too (on by default once the network is on): what one computer learns, the others know.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import * as store from './store.js';
import * as events from './events.js';
import * as engines from './engines.js';
import * as projects from './projects.js';
import * as sync from './sync.js';
import * as hardware from './hardware.js';
import * as memory from './memory.js';

const ONLINE_MS = 4 * 60e3, MAX_SEND = 400 * 1024 * 1024, STALE_MS = 2 * 86400e3;
const SKIP = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', '.next', '.cache', '.turbo']);
const SECRET = (n) => /^\.env/.test(n) || /\.(pem|key|p12|pfx)$/i.test(n) || n === 'settings.local.json';

export function cfg() { const db = store.get(); if (!db.network) db.network = { accept: false, trusted: [], offer: 'ask', share: true, asked: [] }; return db.network; }
const owner = () => (store.get().users.find((u) => u.role === 'admin') || store.get().users[0] || {}).id;
const root = () => { const u = owner(); return u ? sync.rootOf(u) : ''; };
const jobsDir = () => path.join(root(), 'jobs');
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const writeJson = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = f + '.tmp-' + process.pid; fs.writeFileSync(tmp, JSON.stringify(o, null, 2)); fs.renameSync(tmp, f); };

// ---- what this computer tells the others ----
let LOAD = null;
async function sample() { try { const u = owner(); const h = await hardware.read(u); LOAD = { cpu: h.cpu.load, mem: Math.round(h.memory.usedGB / h.memory.totalGB * 100), gpu: h.gpu && Number.isFinite(h.gpu.util) ? h.gpu.util : null, memGB: h.memory.totalGB, gpuName: h.gpu ? h.gpu.name : '', gpuGB: h.gpu ? h.gpu.totalGB || h.gpu.vramGB || 0 : 0, chip: (h.inside && h.inside.chip && h.inside.chip.name) || h.cpu.name, cores: h.cpu.cores, drives: (h.drives || []).map((d) => ({ name: d.name, freeGB: d.freeGB, totalGB: d.totalGB, external: d.external })) }; } catch {} return LOAD; }
export const load = () => LOAD;
export const busy = (l = LOAD) => !!l && (l.cpu >= 90 || l.mem >= 92 || (l.gpu != null && l.gpu >= 92));
sync.setPresenceExtra(() => { const u = owner(); const c = cfg(); return { load: LOAD, accepts: !!c.accept, trusts: c.trusted || [], ais: u ? engines.available(u).map((e) => ({ id: e.id, name: e.name, agent: engines.isAgent(e.id) })).slice(0, 20) : [], version: (() => { try { return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version; } catch { return ''; } })(), jobs: running.size }; });

// ---- your computers ----
export function devices() {
  const r = root(); if (!r) return [];
  const me = sync.device();
  let files = []; try { files = fs.readdirSync(path.join(r, 'devices')).filter((f) => f.endsWith('.json')); } catch {}
  return files.map((f) => readJson(path.join(r, 'devices', f))).filter(Boolean).map((d) => ({ ...d, me: d.id === me.id, online: d.id === me.id || Date.now() - new Date(d.lastSeen).getTime() < ONLINE_MS, trusted: (cfg().trusted || []).includes(d.id), takesFromMe: !!d.accepts && (d.trusts || []).includes(me.id) }))
    .sort((a, b) => (b.me - a.me) || String(a.name).localeCompare(String(b.name)));
}
export function status() { const c = cfg(); return { on: !!root(), root: root(), accept: !!c.accept, offer: c.offer || 'ask', share: c.share !== false, me: sync.device(), load: LOAD, busy: busy(), devices: devices(), jobs: listJobs() }; }
export function setCfg(b) {
  const c = cfg();
  if ('accept' in b) c.accept = !!b.accept;
  if ('offer' in b) c.offer = ['ask', 'auto', 'never'].includes(b.offer) ? b.offer : 'ask';
  if ('share' in b) c.share = !!b.share;
  if (b.trust && typeof b.trust === 'string') { const s = new Set(c.trusted || []); if (b.on === false) s.delete(b.trust); else s.add(b.trust); c.trusted = [...s]; }
  store.save(); try { sync.presenceNow(owner()); } catch {} return status();
}

// ---- sending a step to another computer ----
const rel = (p, f) => path.relative(p, f).split(path.sep).join('/');
async function copyIn(src, dst, budget) {
  let st; try { st = await fsp.stat(src); } catch { return 0; }
  if (st.isDirectory()) { let n = 0; for (const it of await fsp.readdir(src, { withFileTypes: true })) { if (SKIP.has(it.name) || SECRET(it.name) || it.isSymbolicLink()) continue; n += await copyIn(path.join(src, it.name), path.join(dst, it.name), budget); if (budget.left <= 0) break; } return n; }
  if (!st.isFile() || SECRET(path.basename(src)) || st.size > budget.left) return 0;
  await fsp.mkdir(path.dirname(dst), { recursive: true }); await fsp.copyFile(src, dst); budget.left -= st.size; return 1;
}
export async function send(userId, pid, tid, toId) {
  if (!root()) return { error: 'Set up the shared Google Drive folder first (Settings › Sync & devices), on every computer.' };
  const p = projects.get(userId, pid); if (!p) return { error: 'Project not found.' };
  const t = p.tasks.find((x) => x.id === tid); if (!t) return { error: 'Step not found.' };
  if (t.kind === 'approve') return { error: 'That step is yours to OK.' };
  if (['running', 'queued'].includes(t.status)) return { error: 'It’s already running.' };
  const d = devices().find((x) => x.id === toId && !x.me); if (!d) return { error: 'That computer isn’t in your Milo network.' };
  if (!d.online) return { error: `${d.name} isn’t on right now.` };
  if (!d.takesFromMe) return { error: `${d.name} hasn’t allowed this computer to send it work yet. On ${d.name}: Settings › Sync & devices › turn on “Take work from my other computers” and allow ${sync.device().name}.` };
  const id = 'j_' + crypto.randomBytes(5).toString('hex'); const dir = path.join(jobsDir(), id); const inn = path.join(dir, 'in');
  projects.ensureMemory(p);
  fs.mkdirSync(path.join(inn, '01_tasks', 'cards'), { recursive: true });
  fs.writeFileSync(path.join(inn, '01_tasks', 'cards', t.id + '.md'), projects.cardFor(p, t));
  const budget = { left: MAX_SEND }; let files = 1;
  const want = ['00_brief', 'CLAUDE.md', 'AGENTS.md', ...(t.inputs || []), ...(t.dependsOn || []).map((x) => `02_handoffs/${x}.md`)];
  for (const w of [...new Set(want)]) { const src = path.resolve(p.dir, w); if (!src.startsWith(path.resolve(p.dir))) continue; files += await copyIn(src, path.join(inn, ...w.split('/')), budget); }
  const prompt = `You are working inside the project folder "${p.name}" (a copy with only what this step needs). Read CLAUDE.md (or AGENTS.md) and 00_brief/MEMORY.md, then do the task card at 01_tasks/cards/${t.id}.md. When everything is saved, update 00_brief/MEMORY.md and write the handoff note 02_handoffs/${t.id}.md last.`;
  writeJson(path.join(dir, 'job.json'), { id, from: sync.device(), to: { id: d.id, name: d.name }, project: { id: p.id, name: p.name }, task: { id: t.id, title: t.title }, engine: t.engine, engineName: engines.name(t.engine, userId), prompt, files, at: new Date().toISOString() });
  projects.remoteStarted(p, t, { job: id, to: d.name });
  events.emit(userId, 'notice', { text: `Sent “${t.title}” to ${d.name}. Its work comes back here when it’s done.`, go: 'project/' + p.id });
  return { ok: true, job: id, files };
}
function listJobs() {
  const me = sync.device().id; let ds = []; try { ds = fs.readdirSync(jobsDir()); } catch {}
  return ds.map((x) => readJson(path.join(jobsDir(), x, 'job.json'))).filter(Boolean).filter((j) => j.from.id === me || j.to.id === me)
    .map((j) => ({ id: j.id, task: j.task.title, project: j.project.name, from: j.from.name, to: j.to.name, mine: j.from.id === me, at: j.at, claimed: !!readJson(path.join(jobsDir(), j.id, 'claimed.json')), done: !!readJson(path.join(jobsDir(), j.id, 'result.json')) }));
}

// ---- taking work from another computer ----
const running = new Map();
async function snap(dir) { const m = new Map(); const walk = async (d) => { let its = []; try { its = await fsp.readdir(d, { withFileTypes: true }); } catch { return; } for (const it of its) { const f = path.join(d, it.name); if (it.isDirectory()) { if (!SKIP.has(it.name)) await walk(f); } else if (it.isFile()) { try { m.set(f, (await fsp.stat(f)).mtimeMs); } catch {} } } }; await walk(dir); return m; }
async function take(j, dir) {
  const me = sync.device(); const c = cfg(); const uid = owner();
  if (!c.accept || !(c.trusted || []).includes(j.from.id)) {
    const k = j.from.id + (c.accept ? ':t' : ':a'); if (!(c.asked || []).includes(k)) { c.asked = [...(c.asked || []), k].slice(-50); store.save(); events.emit(uid, 'notice', { text: c.accept ? `${j.from.name} wants to send work to this computer (“${j.task.title}”). Allow it in Settings › Sync & devices.` : `${j.from.name} wants to send work here. Turn on “Take work from my other computers” in Settings › Sync & devices to let it.`, go: 'settings/sync' }); }
    return;
  }
  writeJson(path.join(dir, 'claimed.json'), { by: me, at: new Date().toISOString() });
  const work = path.join(store.dataDir(), 'network', j.id); await fsp.rm(work, { recursive: true, force: true }); await copyIn(path.join(dir, 'in'), work, { left: MAX_SEND * 2 });
  fs.mkdirSync(path.join(work, '02_handoffs'), { recursive: true });
  const before = await snap(work);
  const av = engines.available(uid); const pick = av.find((e) => e.id === j.engine) || av.find((e) => e.name === j.engineName) || av.find((e) => engines.isAgent(e.id)) || av[0]; // same AI if it's here (by name: a key's id differs per computer)
  if (!pick) { writeJson(path.join(dir, 'result.json'), { ok: false, error: `${me.name} has no AI connected.`, by: me.name }); return; }
  const agent = engines.isAgent(pick.id) || pick.id.startsWith('cli:');
  let card = ''; try { card = fs.readFileSync(path.join(work, '01_tasks', 'cards', j.task.id + '.md'), 'utf8'); } catch {}
  let brief = ''; for (const f of ['00_brief/MEMORY.md', '00_brief/BRIEF.md']) { try { brief += `\n\n=== ${f} ===\n` + fs.readFileSync(path.join(work, ...f.split('/')), 'utf8').slice(0, 15000); } catch {} }
  const write = agent ? null : { system: 'You are doing one step of a project for the user. Write the finished work in full.', messages: [{ role: 'user', content: `${card}${brief}` }], finish: (text) => { try { fs.mkdirSync(path.join(work, '07_exports'), { recursive: true }); fs.writeFileSync(path.join(work, '07_exports', `${j.task.id}-result.md`), text); fs.writeFileSync(path.join(work, '02_handoffs', j.task.id + '.md'), `STATUS: done\nMADE: 07_exports/${j.task.id}-result.md\nNOTES: Written by ${pick.name} on ${me.name}.\n`); } catch {} return []; } };
  running.set(j.id, true);
  events.emit(uid, 'notice', { text: `Working on “${j.task.title}” for ${j.from.name} (${j.project.name}).` });
  engines.start({ userId: uid, engine: pick.id, cwd: work, projectDir: work, prompt: j.prompt, write, title: `For ${j.from.name} · ${j.project.name} · ${j.task.title}`,
    onDone: async (run) => {
      try {
        const after = await snap(work); const out = path.join(dir, 'out'); let n = 0;
        for (const [f, t] of after) { if (before.get(f) === t) continue; const r = rel(work, f); if (r.startsWith('01_tasks/')) continue; const to = path.join(out, ...r.split('/')); await fsp.mkdir(path.dirname(to), { recursive: true }); await fsp.copyFile(f, to); n++; }
        writeJson(path.join(dir, 'result.json'), { ok: run.status === 'done' && fs.existsSync(path.join(work, '02_handoffs', j.task.id + '.md')), error: run.error || '', engine: pick.name, by: me.name, files: n, at: new Date().toISOString() });
      } catch (e) { try { writeJson(path.join(dir, 'result.json'), { ok: false, error: e.message, by: me.name }); } catch {} }
      running.delete(j.id); await fsp.rm(work, { recursive: true, force: true }).catch(() => {});
    } });
}

// ---- the work coming back ----
async function collect(j, dir) {
  const r = readJson(path.join(dir, 'result.json')); if (!r) return;
  const uid = owner(); const p = projects.get(uid, j.project.id);
  if (p && fs.existsSync(path.join(dir, 'out'))) await copyIn(path.join(dir, 'out'), p.dir, { left: Infinity });
  if (p) projects.remoteDone(uid, p.id, j.task.id, r);
  events.emit(uid, 'notice', { text: r.ok ? `“${j.task.title}” came back from ${r.by}: done.` : `“${j.task.title}” didn’t finish on ${r.by}: ${r.error || 'no handoff'}.`, go: p ? 'project/' + p.id : '' });
  await fsp.rm(dir, { recursive: true, force: true }).catch(() => {}); // the shared folder is cleaned straight away
}

// ---- Milo memory on every computer ----
function shareMemory() {
  const r = root(); const c = cfg(); const uid = owner(); if (!r || !uid || c.share === false || !memory.on(uid)) return;
  const me = sync.device(); const dir = path.join(r, 'memory'); const norm = (t) => String(t).toLowerCase().replace(/\s+/g, ' ').trim();
  const forgot = store.get().memoryForgot || [];
  try { writeJson(path.join(dir, me.id + '.json'), { lines: memory.list(uid).map((m) => ({ text: m.text, source: m.source, at: m.at })), forgot: forgot.slice(-500), at: new Date().toISOString() }); } catch {}
  let files = []; try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== me.id + '.json'); } catch {}
  const gone = new Set(forgot.map(norm)); const others = files.map((f) => readJson(path.join(dir, f))).filter(Boolean);
  for (const o of others) for (const t of o.forgot || []) gone.add(norm(t));
  for (const m of memory.list(uid)) if (gone.has(norm(m.text))) memory.remove(uid, m.id, true); // forgotten on another computer
  const have = new Set(memory.list(uid).map((m) => norm(m.text)));
  for (const o of others) for (const l of o.lines || []) { const k = norm(l.text); if (!have.has(k) && !gone.has(k)) { memory.add(uid, l.text, l.source || 'learned'); have.add(k); } }
}

let ticking = false;
async function tick() {
  if (ticking || !root()) return; ticking = true;
  try {
    await sample(); sync.presenceNow(owner());
    const me = sync.device().id; let ds = []; try { ds = fs.readdirSync(jobsDir()); } catch {}
    for (const x of ds) {
      const dir = path.join(jobsDir(), x); const j = readJson(path.join(dir, 'job.json')); if (!j) continue;
      if (j.to.id === me && !fs.existsSync(path.join(dir, 'claimed.json')) && !running.has(j.id)) await take(j, dir);
      else if (j.from.id === me && fs.existsSync(path.join(dir, 'result.json'))) await collect(j, dir);
      else if (j.from.id === me && Date.now() - Date.parse(j.at) > STALE_MS) { // never finished: give up, clean up
        projects.remoteDone(owner(), j.project.id, j.task.id, { ok: false, error: `${j.to.name} didn’t finish it within 2 days`, by: j.to.name });
        await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
      }
    }
    shareMemory();
  } catch {} finally { ticking = false; }
}

// When this computer is flat out and a step is about to start, offer (or, if you said so, just do) the move to a
// free computer that takes work from this one.
export function offerFor(userId, p, t) {
  const c = cfg(); if (!root() || c.offer === 'never' || !busy()) return null;
  const free = devices().filter((d) => !d.me && d.online && d.takesFromMe && !busy(d.load)).sort((a, b) => ((a.load || {}).cpu || 0) - ((b.load || {}).cpu || 0))[0];
  if (!free) return null;
  if (c.offer === 'auto') { send(userId, p.id, t.id, free.id).catch(() => {}); return { sent: free.name }; }
  events.emit(userId, 'notice', { text: `This computer is working flat out. ${free.name} is free: open “${t.title}” and press “Run on ${free.name}” to send it there.`, go: 'project/' + p.id });
  return { offered: free.name };
}

export function start() { projects.setOffer(offerFor); setTimeout(tick, 8000); setInterval(tick, 20000); }
