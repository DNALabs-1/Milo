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
import { execFile } from 'node:child_process';
import * as git from './git.js';
import * as mesh from './mesh.js';
// git runs alongside Milo, never in its way: a clone or push can take minutes, and Milo keeps answering meanwhile.
const G = (cwd, args, ms = 300000) => new Promise((res) => { try { execFile('git', args, { cwd, encoding: 'utf8', timeout: ms, windowsHide: true, maxBuffer: 64e6 }, (e, out, err) => res({ ok: !e, out: String(out || '').trim(), err: String(err || (e && e.message) || '').trim() })); } catch (e) { res({ ok: false, out: '', err: e.message }); } });

// How long since someone last touched this computer's mouse or keyboard (seconds). Infinity if we can't tell.
// Measured in the background (on Windows it takes PowerShell a second or two), and read instantly when needed.
const IDLE = { at: 0, v: Infinity, busy: false };
const runOut = (cmd, args, ms) => new Promise((res) => { try { execFile(cmd, args, { encoding: 'utf8', timeout: ms, windowsHide: true }, (e, out) => res(String(out || ''))); } catch { res(''); } });
async function measureIdle() {
  if (IDLE.busy) return; IDLE.busy = true;
  try {
    let v = Infinity;
    if (process.platform === 'win32') { const n = Number((await runOut('powershell', ['-NoProfile', '-Command', 'Add-Type -Name I -Namespace W -MemberDefinition \'[StructLayout(LayoutKind.Sequential)] public struct L { public uint s; public uint t; } [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref L l);\'; $l = New-Object W.I+L; $l.s = 8; [void][W.I]::GetLastInputInfo([ref]$l); [math]::Round(([Environment]::TickCount - $l.t) / 1000)'], 15000)).trim()); v = Number.isFinite(n) && n >= 0 ? n : Infinity; }
    else if (process.platform === 'darwin') { const m = (await runOut('ioreg', ['-c', 'IOHIDSystem', '-d', '4'], 5000)).match(/"HIDIdleTime"\s*=\s*(\d+)/); v = m ? Number(m[1]) / 1e9 : Infinity; }
    else { const n = Number((await runOut('xprintidle', [], 3000)).trim()); v = Number.isFinite(n) ? n / 1000 : Infinity; }
    IDLE.v = v; IDLE.at = Date.now();
  } finally { IDLE.busy = false; }
}
function idleSeconds() {
  if (Date.now() - IDLE.at > 10000) measureIdle();
  return IDLE.at && Number.isFinite(IDLE.v) ? IDLE.v + (Date.now() - IDLE.at) / 1000 : Infinity; // the first answer arrives a moment later
}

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
sync.setPresenceExtra(() => { const u = owner(); const c = cfg(); let g = {}; try { g = git.tools(); } catch {} return { git: !!g.git, gh: !!g.ghUser, load: LOAD, accepts: !!c.accept, trusts: c.trusted || [], ais: u ? engines.available(u).map((e) => ({ id: e.id, name: e.name, agent: engines.isAgent(e.id) })).slice(0, 20) : [], version: (() => { try { return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version; } catch { return ''; } })(), jobs: running.size }; });

// ---- your computers ----
export function devices() {
  const r = root(); const me = sync.device();
  let files = []; if (r) { try { files = fs.readdirSync(path.join(r, 'devices')).filter((f) => f.endsWith('.json')); } catch {} }
  const viaDrive = files.map((f) => readJson(path.join(r, 'devices', f))).filter(Boolean);
  // computers joined with a code also find each other through the relay (lib/mesh.js), no Drive needed
  const meCard = { ...sync.presenceCard(), lastSeen: new Date().toISOString() };
  const all = new Map(); for (const d of [...(r ? [] : [meCard]), ...viaDrive, ...mesh.peers()]) { const o = all.get(d.id); if (!o || new Date(d.lastSeen) > new Date(o.lastSeen)) all.set(d.id, d); }
  if (!r && all.size <= 1) return [];
  return [...all.values()].map((d) => ({ ...d, me: d.id === me.id, online: d.id === me.id || Date.now() - new Date(d.lastSeen).getTime() < ONLINE_MS, trusted: (cfg().trusted || []).includes(d.id), takesFromMe: !!d.accepts && (d.trusts || []).includes(me.id) }))
    .sort((a, b) => (b.me - a.me) || String(a.name).localeCompare(String(b.name)));
}
export function status() { const c = cfg(); return { on: !!root() || mesh.peers().length > 0, viaRelay: !root(), root: root(), accept: !!c.accept, offer: c.offer || 'ask', share: c.share !== false, me: sync.device(), load: LOAD, busy: busy(), devices: devices(), jobs: listJobs() }; }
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
export async function send(userId, pid, tid, toId, opts = {}) {
  if (!root()) return { error: 'Set up the shared Google Drive folder first (Settings › Sync & devices), on every computer.' };
  const p = projects.get(userId, pid); if (!p) return { error: 'Project not found.' };
  const t = p.tasks.find((x) => x.id === tid); if (!t) return { error: 'Step not found.' };
  if (t.kind === 'approve') return { error: 'That step is yours to OK.' };
  if (['running', 'queued'].includes(t.status)) return { error: 'It’s already running.' };
  const d = devices().find((x) => x.id === toId && !x.me); if (!d) return { error: 'That computer isn’t in your Milo network.' };
  if (!d.online) return { error: `${d.name} isn’t on right now.` };
  if (!d.takesFromMe) return { error: `${d.name} hasn’t allowed this computer to send it work yet. On ${d.name}: Settings › Sync & devices › turn on “Take work from my other computers” and allow ${sync.device().name}.` };
  const id = 'j_' + crypto.randomBytes(5).toString('hex'); const dir = path.join(jobsDir(), id); const inn = path.join(dir, 'in');
  // A project on GitHub can go that way instead: the other computer works on its own branch (milo/work-…), pushes it,
  // and this computer merges it back. Only the small task note goes through Drive.
  let gh = null; const gs = (() => { try { return git.status(p.dir); } catch { return {}; } })();
  if (opts.via !== 'drive' && gs.repo && (/github\.com/i.test(gs.remote || '') || process.env.MILO_TEST_GIT) && d.git) {
    const br = 'milo/work-' + id.slice(2);
    await G(p.dir, ['add', '-A']); await G(p.dir, ['commit', '-m', `Milo: before sending “${t.title}” to ${d.name}`]);
    const pu = await G(p.dir, ['push', 'origin', 'HEAD:refs/heads/' + br]);
    if (pu.ok) gh = { repo: gs.remote, branch: br, base: gs.branch };
    else if (opts.via === 'github') return { error: 'Couldn’t push to GitHub: ' + (pu.err.split('\n').pop() || 'unknown error') };
  }
  projects.ensureMemory(p);
  fs.mkdirSync(path.join(inn, '01_tasks', 'cards'), { recursive: true });
  fs.writeFileSync(path.join(inn, '01_tasks', 'cards', t.id + '.md'), projects.cardFor(p, t));
  const budget = { left: MAX_SEND }; let files = 1;
  const want = gh ? [] : ['00_brief', 'CLAUDE.md', 'AGENTS.md', ...(t.inputs || []), ...(t.dependsOn || []).map((x) => `02_handoffs/${x}.md`)];
  for (const w of [...new Set(want)]) { const src = path.resolve(p.dir, w); if (!src.startsWith(path.resolve(p.dir))) continue; files += await copyIn(src, path.join(inn, ...w.split('/')), budget); }
  const prompt = `You are working inside the project folder "${p.name}" (a copy with only what this step needs). Read CLAUDE.md (or AGENTS.md) and 00_brief/MEMORY.md, then do the task card at 01_tasks/cards/${t.id}.md. When everything is saved, update 00_brief/MEMORY.md and write the handoff note 02_handoffs/${t.id}.md last.`;
  writeJson(path.join(dir, 'job.json'), { id, from: sync.device(), to: { id: d.id, name: d.name }, project: { id: p.id, name: p.name }, task: { id: t.id, title: t.title }, engine: opts.engine || t.engine, engineName: opts.engineName || engines.name(t.engine, userId), prompt, files, github: gh, at: new Date().toISOString() });
  projects.remoteStarted(p, t, { job: id, to: d.name, toId: d.id, via: gh ? 'GitHub' : 'Drive' });
  events.emit(userId, 'notice', { text: `Sent “${t.title}” to ${d.name}${gh ? ' through GitHub' : ''}. Its work comes back here when it’s done.`, go: 'project/' + p.id });
  return { ok: true, job: id, files, via: gh ? 'github' : 'drive' };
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
  const work = path.join(store.dataDir(), 'network', j.id); await fsp.rm(work, { recursive: true, force: true });
  if (j.github) {
    fs.mkdirSync(path.dirname(work), { recursive: true });
    const cl = await G(path.dirname(work), ['clone', '--depth', '1', '--branch', j.github.branch, j.github.repo, work], 900000);
    if (!cl.ok) { writeJson(path.join(dir, 'result.json'), { ok: false, error: `${me.name} couldn’t get the project from GitHub (is it signed in to GitHub there?): ${cl.err.split('\n').pop()}`, by: me.name }); return; }
  }
  await copyIn(path.join(dir, 'in'), work, { left: MAX_SEND * 2 });
  fs.mkdirSync(path.join(work, '02_handoffs'), { recursive: true });
  const before = await snap(work);
  const av = engines.available(uid); const pick = av.find((e) => e.id === j.engine) || av.find((e) => e.name === j.engineName) || av.find((e) => engines.isAgent(e.id)) || av[0]; // same AI if it's here (by name: a key's id differs per computer)
  if (!pick) { writeJson(path.join(dir, 'result.json'), { ok: false, error: `${me.name} has no AI connected.`, by: me.name }); return; }
  const agent = engines.isAgent(pick.id) || pick.id.startsWith('cli:');
  let card = ''; try { card = fs.readFileSync(path.join(work, '01_tasks', 'cards', j.task.id + '.md'), 'utf8'); } catch {}
  let brief = ''; for (const f of ['00_brief/MEMORY.md', '00_brief/BRIEF.md']) { try { brief += `\n\n=== ${f} ===\n` + fs.readFileSync(path.join(work, ...f.split('/')), 'utf8').slice(0, 15000); } catch {} }
  const write = agent ? null : { system: 'You are doing one step of a project for the user. Write the finished work in full.', messages: [{ role: 'user', content: `${card}${brief}` }], finish: (text) => { try { fs.mkdirSync(path.join(work, '07_exports'), { recursive: true }); fs.writeFileSync(path.join(work, '07_exports', `${j.task.id}-result.md`), text); fs.writeFileSync(path.join(work, '02_handoffs', j.task.id + '.md'), `STATUS: done\nMADE: 07_exports/${j.task.id}-result.md\nNOTES: Written by ${pick.name} on ${me.name}.\n`); } catch {} return []; } };
  events.emit(uid, 'notice', { text: `Working on “${j.task.title}” for ${j.from.name} (${j.project.name}).` });
  const run = engines.start({ userId: uid, engine: pick.id, low: true, cwd: work, projectDir: work, prompt: j.prompt, write, title: `For ${j.from.name} · ${j.project.name} · ${j.task.title}`,
    onDone: async (run) => {
      try {
        if (j.github) { // commit the work on the job's branch and push it; the sending computer merges it
          await G(work, ['add', '-A', '--', '.', ':!01_tasks/cards']); await G(work, ['-c', 'user.name=Milo', '-c', 'user.email=milo@localhost', 'commit', '-m', `Milo: “${j.task.title}” done on ${me.name}`]);
          const pu = await G(work, ['push', 'origin', 'HEAD:refs/heads/' + j.github.branch], 900000);
          writeJson(path.join(dir, 'result.json'), { ok: run.status === 'done' && pu.ok && fs.existsSync(path.join(work, '02_handoffs', j.task.id + '.md')), error: run.error || (pu.ok ? '' : 'Couldn’t push to GitHub: ' + pu.err.split('\n').pop()), engine: pick.name, by: me.name, github: true, at: new Date().toISOString() });
          running.delete(j.id); await fsp.rm(work, { recursive: true, force: true }).catch(() => {}); return;
        }
        const after = await snap(work); const out = path.join(dir, 'out'); let n = 0;
        for (const [f, t] of after) { if (before.get(f) === t) continue; const r = rel(work, f); if (r.startsWith('01_tasks/')) continue; const to = path.join(out, ...r.split('/')); await fsp.mkdir(path.dirname(to), { recursive: true }); await fsp.copyFile(f, to); n++; }
        writeJson(path.join(dir, 'result.json'), { ok: run.status === 'done' && fs.existsSync(path.join(work, '02_handoffs', j.task.id + '.md')), error: run.error || '', engine: pick.name, by: me.name, files: n, at: new Date().toISOString() });
      } catch (e) { try { writeJson(path.join(dir, 'result.json'), { ok: false, error: e.message, by: me.name }); } catch {} }
      running.delete(j.id); await fsp.rm(work, { recursive: true, force: true }).catch(() => {});
    } });
  running.set(j.id, { runId: run.id, dir, title: j.task.title, from: j.from.name, state: 'running', calm: 0 });
}

// ---- the work coming back ----
async function collect(j, dir) {
  const r = readJson(path.join(dir, 'result.json')); if (!r) return;
  const uid = owner(); const p = projects.get(uid, j.project.id);
  if (p && j.github) { // bring the branch back and remove it from GitHub
    const fe = await G(p.dir, ['fetch', 'origin', j.github.branch]);
    if (fe.ok) { const mg = await G(p.dir, ['merge', '--no-edit', 'FETCH_HEAD']); if (!mg.ok) { await G(p.dir, ['merge', '--abort']); r.ok = false; r.error = `the work is on GitHub in the branch ${j.github.branch}, but it clashes with changes made here. Ask Milo to merge it.`; } else await G(p.dir, ['push', 'origin', '--delete', j.github.branch]); }
    else { r.ok = false; r.error = 'couldn’t fetch the work from GitHub: ' + fe.err.split('\n').pop(); }
  }
  if (p && fs.existsSync(path.join(dir, 'out'))) await copyIn(path.join(dir, 'out'), p.dir, { left: Infinity });
  const wasCancelled = cancelled.has(j.id) || (cfg().cancelled || []).includes(j.id);
  if (wasCancelled) { await fsp.rm(dir, { recursive: true, force: true }).catch(() => {}); return; } // it was moved: its files came back, the step carries on elsewhere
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

// While this computer works for another one, it stays out of the way: the work runs at low priority, and if someone
// sits down and starts something heavy (a game, a render, a big export), it pauses until they're done. Light use
// (browsing, email) doesn't pause it. To tell the two apart it pauses for a moment and looks at how busy the computer
// is without it: still busy means the person needs the power.
const HEAVY = (l) => !!l && (l.cpu >= 80 || l.mem >= 92 || (l.gpu != null && l.gpu >= 80));
function guard() {
  if (!running.size) return;
  const uid = owner(); const anyUser = [...running.values()].some((r) => r.state !== 'held'); const idle = anyUser ? idleSeconds() : Infinity; const active = idle < 90;
  for (const [id, r] of running) {
    if (fs.existsSync(path.join(r.dir, 'cancel.json'))) { engines.pause(r.runId, false); engines.stop(r.runId, uid); continue; } // moved to another computer: stop (what's done so far still goes back)
    const want = fs.existsSync(path.join(r.dir, 'hold.json'));
    if (want && r.state !== 'held') { engines.pause(r.runId, true); r.before = r.state; r.state = 'held'; continue; }
    if (!want && r.state === 'held') { engines.pause(r.runId, false); r.state = 'running'; continue; }
    if (r.state === 'held') continue;
    if (r.state === 'running') engines.lower(r.runId);
    const mark = (paused) => { try { if (paused) writeJson(path.join(r.dir, 'paused.json'), { why: 'Someone is using this computer for something heavy', at: new Date().toISOString() }); else fs.rmSync(path.join(r.dir, 'paused.json'), { force: true }); } catch {} };
    if (r.state === 'running') { if (active && HEAVY(LOAD) && Date.now() - (r.cool || 0) > 5 * 60e3) { if (engines.pause(r.runId, true)) r.state = 'probing'; } }
    else if (r.state === 'probing') {
      if (HEAVY(LOAD)) { r.state = 'paused'; mark(true); events.emit(uid, 'notice', { text: `Paused “${r.title}” (work for ${r.from}): this computer is busy with something else. It carries on when that’s done.` }); }
      else { engines.pause(r.runId, false); r.state = 'running'; r.cool = Date.now(); } // it was only our own work making it busy
    } else if (r.state === 'paused') {
      if (!HEAVY(LOAD) || !active) { if (++r.calm >= 2) { engines.pause(r.runId, false); r.state = 'running'; r.calm = 0; r.cool = Date.now(); mark(false); } } else r.calm = 0;
    }
  }
}
let ticking = false;
async function tick() {
  if (ticking || !root()) return; ticking = true;
  try {
    await sample(); guard(); sync.presenceNow(owner());
    const me = sync.device().id; let ds = []; try { ds = fs.readdirSync(jobsDir()); } catch {}
    for (const x of ds) {
      const dir = path.join(jobsDir(), x); const j = readJson(path.join(dir, 'job.json')); if (!j) continue;
      if (j.to.id === me && !fs.existsSync(path.join(dir, 'claimed.json')) && !running.has(j.id)) await take(j, dir);
      else if (j.from.id === me && fs.existsSync(path.join(dir, 'result.json'))) await collect(j, dir);
      else if (j.from.id === me) { const pz = fs.existsSync(path.join(dir, 'paused.json')); const p = projects.get(owner(), j.project.id); const t = p && p.tasks.find((y) => y.id === j.task.id); if (t && t.remote && !!t.remote.paused !== pz) { t.remote.paused = pz; store.save(); events.emit(owner(), 'project', { id: p.id }); } }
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
  // a step set to run on another computer (Which computer? on the board) always goes there, with the AI picked there
  if (t.device && t.device !== sync.device().id && t.kind !== 'approve') {
    const d = devices().find((x) => x.id === t.device); const nm = d ? d.name : 'the other computer';
    send(userId, p.id, t.id, t.device, { engine: t.rengine, engineName: t.rengineName }).then((r) => { if (r && r.error) { t.status = 'failed'; store.save(); events.emit(userId, 'project', { id: p.id }); events.emit(userId, 'notice', { text: `Couldn’t send “${t.title}” to ${nm}: ${r.error}`, go: 'project/' + p.id }); } }).catch(() => {});
    return { sent: nm };
  }
  const c = cfg(); if (!root() || c.offer === 'never' || !busy() || (t.swarm && t.swarm.on)) return null;
  const free = devices().filter((d) => !d.me && d.online && d.takesFromMe && !busy(d.load)).sort((a, b) => ((a.load || {}).cpu || 0) - ((b.load || {}).cpu || 0))[0];
  if (!free) return null;
  if (c.offer === 'auto') { send(userId, p.id, t.id, free.id).catch(() => {}); return { sent: free.name }; }
  events.emit(userId, 'notice', { text: `This computer is working flat out. ${free.name} is free: open “${t.title}” and press “Run on ${free.name}” to send it there.`, go: 'project/' + p.id });
  return { offered: free.name };
}

// Pause / carry on / stop a step that's running on another computer (from the workflow's Pause and Continue).
const cancelled = new Set();
function hold(jobId, on) { const f = path.join(jobsDir(), jobId, 'hold.json'); try { if (on) writeJson(f, { at: new Date().toISOString() }); else fs.rmSync(f, { force: true }); } catch {} }
function cancel(jobId) { const dir = path.join(jobsDir(), jobId); cancelled.add(jobId); const c = cfg(); c.cancelled = [...(c.cancelled || []), jobId].slice(-200); store.save();
  try { if (!fs.existsSync(path.join(dir, 'claimed.json'))) fs.rmSync(dir, { recursive: true, force: true }); else writeJson(path.join(dir, 'cancel.json'), { at: new Date().toISOString() }); } catch {} }
export function start() { mesh.start(); projects.setOffer(offerFor); projects.setRemoteCtl({ hold, cancel, devices }); setTimeout(tick, 8000); setInterval(tick, 20000); }
