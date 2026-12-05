// "Run a diagnostic": checks every AI, connector and the parts Milo depends on, and says what to fix.
// Read-only and cheap: it looks things up and asks each API key's service for its model list. It never
// runs a paid AI job.
import fs from 'node:fs';
import * as store from './store.js';
import * as engines from './engines.js';
import * as installer from './installer.js';
import * as vault from './vault.js';
import * as local from './local.js';
import * as connections from './connections.js';
import * as relay from './relay.js';
import * as updater from './updater.js';
import * as sys from './system.js';
import path from 'node:path';
import os from 'node:os';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import * as integrity from './integrity.js';

export async function run(userId) {
  const out = []; const add = (area, name, state, detail, fix) => out.push({ area, name, state, detail: detail || '', fix: fix || '' });
  const d = engines.detect(true);
  for (const [k, v] of Object.entries(engines.AGENTS)) {
    const c = d[k]; if (!c || !c.installed) continue;
    let signed = null; try { signed = installer.signedIn(k); } catch {}
    if (signed === false) add('AI', v.name, 'warn', 'Installed, but not signed in.', 'settings/engines');
    else add('AI', v.name, 'ok', c.version ? `Ready · ${c.version}` : 'Ready');
  }
  for (const x of d.extras || []) add('AI', x.name, 'ok', 'Found on this computer');
  for (const c of engines.listCustom()) { const cmd = String(c.template || '').split(' ')[0]; add('AI', c.name, sys.which(cmd) ? 'ok' : 'bad', sys.which(cmd) ? 'Ready' : `Can’t find “${cmd}” on this computer.`, 'settings/engines'); }
  const keys = store.get().vault.filter((v) => v.userId === userId);
  await Promise.all(keys.map(async (e) => {
    let r; try { r = await Promise.race([vault.refresh(userId, e.id), new Promise((z) => setTimeout(() => z({ error: 'No answer in 15 seconds.' }), 15000))]); } catch (er) { r = { error: er.message }; }
    if (r.error) add('AI', e.name, 'bad', /401|403|invalid|unauthor/i.test(r.error) ? 'The key was refused. It may have expired or been removed.' : r.error, 'settings/engines');
    else add('AI', e.name, 'ok', `Key works · ${(r.entry.models || []).length} models`);
  }));
  try { const ls = await local.status(); if (ls.installed) add('AI', 'Local models (Ollama)', ls.running ? 'ok' : 'warn', ls.running ? `${ls.models.length} model${ls.models.length === 1 ? '' : 's'} ready` : 'Installed but not running. Open Ollama.', 'settings/local'); } catch {}
  if (!out.some((x) => x.area === 'AI')) add('AI', 'Your AIs', 'bad', 'No AI is connected yet.', 'settings/engines');

  const cv = connections.view();
  for (const c of cv.connections) {
    const res = Object.entries(c.results || {}); const bad = res.filter(([, v]) => v !== 'ok' && v !== true && !(v && v.ok));
    if (!res.length) add('Connector', c.name, 'warn', 'Not added to any AI yet.', 'settings/connections');
    else if (bad.length) add('Connector', c.name, 'warn', `Didn’t connect to ${bad.map(([a]) => a).join(', ')}: ${String(bad[0][1]).slice(0, 120)}`, 'settings/connections');
    else add('Connector', c.name, 'ok', `Connected to ${res.map(([a]) => a).join(', ')}`);
    if (c.signIn) add('Connector', c.name, 'warn', 'Needs you to sign in.', 'settings/connections');
  }
  if (cv.connections.length && !cv.tools.npx) add('Connector', 'npx', 'warn', 'Some connectors need Node’s npx, which Milo can’t find.', 'settings/connections');

  const folders = store.get().folders.filter((f) => f.userId === userId && f.access !== 'off');
  for (const f of folders) { let ok = true; try { fs.accessSync(f.path, f.access === 'rw' ? fs.constants.W_OK : fs.constants.R_OK); } catch { ok = false; } if (!ok) add('Folder', f.name, 'bad', `Milo can’t ${f.access === 'rw' ? 'write to' : 'read'} ${f.path}. It may have moved.`, 'settings/files'); }
  if (!folders.some((f) => f.access === 'rw')) add('Folder', 'A folder to work in', 'warn', 'Milo has no folder it can save work to.', 'settings/files');

  const r = relay.status(); if (r.enabled) add('Phone', 'Phone access', r.connected ? 'ok' : 'warn', r.connected ? 'Connected to the relay' : (r.error || 'Not connected to the relay right now. It keeps retrying.'), 'settings/phone');
  try { const u = await updater.check(); add('Milo', 'Updates', u.latest ? 'warn' : u.error ? 'warn' : 'ok', u.latest ? `Milo ${u.latest} is ready to install.` : u.error ? `Couldn’t check: ${u.error}` : `Up to date (${u.current})`, u.latest ? 'update' : ''); } catch {}
  const probs = (store.get().problems || []).filter((p) => p.userId === userId && p.status === 'open').length;
  if (probs) add('Milo', 'Problems', 'warn', `${probs} open problem${probs === 1 ? '' : 's'} Milo noticed.`, 'settings/problems');
  const order = { bad: 0, warn: 1, ok: 2 };
  out.sort((a, b) => order[a.state] - order[b.state]);
  return { at: new Date().toISOString(), items: out, bad: out.filter((x) => x.state === 'bad').length, warn: out.filter((x) => x.state === 'warn').length, ok: out.filter((x) => x.state === 'ok').length };
}

// ======================= The full internal check (Settings › Admin › Diagnostic) =======================
// Everything above, plus how Milo itself is doing: speed, memory, data, disk, background jobs and errors,
// with plain suggestions for what to improve. It only reads. Cleaning up is a separate step you confirm.

// How long each kind of request takes (ids replaced, so /api/projects/p_123 and /p_456 count together).
const T = new Map(); const SLOW = [];
// Freeze watchdog: Milo checks its own pulse 4 times a second. A late pulse means something held Milo up, so the
// page would have felt stuck; it's noted with what Milo was doing, for the diagnostic above.
const FREEZES = []; let NOW_DOING = '';
export const doing = (what) => { NOW_DOING = what; };
{ let last = performance.now(); const t = setInterval(() => { const now = performance.now(); const late = now - last - 250; last = now; if (late > 300) { FREEZES.push({ at: new Date().toISOString(), ms: Math.round(late), during: NOW_DOING }); if (FREEZES.length > 50) FREEZES.shift(); } }, 250); if (t.unref) t.unref(); }
export function timing(method, p, ms, code) {
  const key = method + ' ' + p.replace(/\/(p_|t_|c_|u_|ch_|br_|src_|sh_|jn_|fr_|rq_|tl_|mi_|r_|b_|w_)[\w-]+/g, '/:id').replace(/\/[0-9a-f]{12,}/g, '/:id');
  const e = T.get(key) || { n: 0, total: 0, max: 0, errors: 0 }; e.n++; e.total += ms; e.max = Math.max(e.max, ms); if (code >= 500) e.errors++; T.set(key, e);
  if (ms > 1000) { SLOW.unshift({ key, ms: Math.round(ms), at: new Date().toISOString() }); SLOW.length = Math.min(SLOW.length, 30); }
}
const loop = monitorEventLoopDelay({ resolution: 20 }); loop.enable();
const STARTED = Date.now();

function dirSize(d, cap = 200000) {
  let bytes = 0, files = 0; const stack = [d];
  while (stack.length && files < cap) { const x = stack.pop(); let ents; try { ents = fs.readdirSync(x, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) { const f = path.join(x, e.name); if (e.isDirectory()) stack.push(f); else { try { bytes += fs.statSync(f).size; files++; } catch {} } } }
  return { bytes, files };
}
const mb = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : b >= 1e3 ? Math.round(b / 1e3) + ' KB' : 'under 1 KB';

// Things that can be cleaned up safely: run logs for runs Milo no longer lists, old scratch files from AI jobs,
// expired sign-in sessions. Nothing you made (projects, chats, files, keys) is ever touched.
function cleanable() {
  const db = store.get(); const runs = new Set(db.runs.map((r) => r.id)); const out = { orphanRuns: [], oldJobs: [], sessions: 0, bytes: 0 };
  try { for (const e of fs.readdirSync(store.RUNS_DIR, { withFileTypes: true })) { const id = e.name.replace(/\.log$/, ''); if (!runs.has(id)) { const f = path.join(store.RUNS_DIR, e.name); const sz = e.isDirectory() ? dirSize(f).bytes : (fs.statSync(f).size || 0); out.orphanRuns.push(f); out.bytes += sz; } } } catch {}
  const jobs = path.join(store.dataDir(), 'jobs'); const old = Date.now() - 14 * 86400e3;
  try { for (const k of fs.readdirSync(jobs)) { const d = path.join(jobs, k); let ents = []; try { ents = fs.readdirSync(d); } catch {} for (const f of ents) { const full = path.join(d, f); try { const st = fs.statSync(full); if (st.mtimeMs < old) { out.oldJobs.push(full); out.bytes += st.isDirectory() ? dirSize(full).bytes : st.size; } } catch {} } } } catch {}
  out.sessions = db.sessions.filter((x) => x.expires < Date.now()).length;
  return out;
}
export function cleanupPreview() { const c = cleanable(); return { runLogs: c.orphanRuns.length, jobFiles: c.oldJobs.length, sessions: c.sessions, size: mb(c.bytes), bytes: c.bytes }; }
export function cleanup() {
  const c = cleanable(); let n = 0;
  for (const f of [...c.orphanRuns, ...c.oldJobs]) { try { fs.rmSync(f, { recursive: true, force: true }); n++; } catch {} }
  const db = store.get(); db.sessions = db.sessions.filter((x) => x.expires >= Date.now()); store.saveNow();
  return { removed: n, sessions: c.sessions, freed: mb(c.bytes) };
}

export async function full(userId) {
  const base = await run(userId);
  const items = base.items.map((x) => ({ ...x, group: 'Connections' }));
  const add = (group, name, state, detail, fix, tip) => items.push({ group, area: group, name, state, detail: detail || '', fix: fix || '', tip: tip || '' });
  const db = store.get();
  // ---- speed ----
  const lag = loop.percentile(99) / 1e6; const mem = process.memoryUsage();
  add('Speed', 'Responsiveness', lag > 250 ? 'bad' : lag > 80 ? 'warn' : 'ok', `Milo answers within ${Math.max(1, Math.round(lag))} ms 99% of the time.`, '', lag > 80 ? 'Something heavy is running on Milo’s main thread. The slowest requests are listed below.' : '');
  const routes = [...T.entries()].map(([k, e]) => ({ k, avg: e.total / e.n, max: e.max, n: e.n, errors: e.errors })).sort((a, b) => b.avg - a.avg);
  const slow = routes.filter((r) => r.avg > 300 && r.n >= 2).slice(0, 5);
  add('Speed', 'Slowest screens', slow.length ? 'warn' : 'ok', slow.length ? slow.map((r) => `${r.k.replace('/api/', '')}: ${Math.round(r.avg)} ms on average`).join(' · ') : routes.length ? `Every request answered in under 300 ms on average (${routes.reduce((a, r) => a + r.n, 0)} checked).` : 'Not enough use yet to tell.');
  const errs = routes.filter((r) => r.errors).slice(0, 4);
  if (errs.length) add('Speed', 'Requests that failed', 'warn', errs.map((r) => `${r.k.replace('/api/', '')} (${r.errors})`).join(', '), 'settings/problems');
  add('Speed', 'Memory', mem.rss > 1.5e9 ? 'warn' : 'ok', `Milo is using ${mb(mem.rss)} of memory (${mb(mem.heapUsed)} for its own data).`, '', mem.rss > 1.5e9 ? 'Restart Milo to free memory (say “restart Milo” to the orb).' : '');
  { const fz = FREEZES.slice(-5); add('Speed', 'Freezes', fz.length ? 'warn' : 'ok', fz.length ? `Milo stopped answering ${FREEZES.length} time${FREEZES.length > 1 ? 's' : ''} for a moment. The longest: ${Math.round(Math.max(...FREEZES.map((f) => f.ms)))} ms${fz[fz.length - 1].during ? ', while doing ' + fz[fz.length - 1].during.replace('/api/', '') : ''}.` : 'Milo answered every click right away since it started.'); }
  const ss = store.saveStats; add('Speed', 'Saving', ss.max > 400 ? 'warn' : 'ok', ss.count ? `Saved ${ss.count} times since it started; the slowest save took ${ss.max} ms.` : 'Nothing saved yet since it started.', '', ss.max > 400 ? 'Your data file is getting big. See Data below.' : '');
  add('Speed', 'Running for', 'ok', `${Math.round((Date.now() - STARTED) / 3600e3 * 10) / 10} hours, on Node ${process.versions.node}, ${os.platform()} ${os.arch()}.`);
  // ---- data ----
  let storeSize = 0; try { storeSize = fs.statSync(path.join(store.dataDir(), 'store.json')).size; } catch {}
  add('Data', 'Milo’s data file', storeSize > 50e6 ? 'warn' : 'ok', `${mb(storeSize)}: ${db.projects.length} projects, ${db.chats.length} chats, ${db.runs.length} runs, ${(db.activity || []).length} activity entries.`, '', storeSize > 50e6 ? 'Archive or delete chats you no longer need to keep Milo quick.' : '');
  const bigChats = db.chats.filter((c) => c.userId === userId && (c.messages || []).length > 400);
  if (bigChats.length) add('Data', 'Very long chats', 'warn', `${bigChats.length} chat${bigChats.length === 1 ? ' has' : 's have'} over 400 messages (${bigChats.slice(0, 3).map((c) => `“${c.title || 'Untitled'}”`).join(', ')}).`, 'chats', 'Start a fresh chat for new topics: long chats are slower and cost more for the AI to read.');
  const cl = cleanupPreview();
  add('Data', 'Leftover files', cl.bytes > 50e6 ? 'warn' : 'ok', cl.runLogs || cl.jobFiles ? `${cl.runLogs} old run log${cl.runLogs === 1 ? '' : 's'} and ${cl.jobFiles} old scratch file${cl.jobFiles === 1 ? '' : 's'} (${cl.size}) can be cleaned up.` : 'Nothing to clean up.', cl.runLogs || cl.jobFiles ? 'cleanup' : '');
  try { const runsSz = dirSize(store.RUNS_DIR); add('Data', 'Run logs', runsSz.bytes > 2e9 ? 'warn' : 'ok', `${mb(runsSz.bytes)} in ${runsSz.files} files.`); } catch {}
  const bs = (db.brains || []).filter((b) => b.userId === userId); if (bs.length) { const bad = bs.flatMap((b) => b.sources.filter((x) => x.status === 'failed').map((x) => `${b.name}: ${x.ref}`)); add('Data', 'Brains', bad.length ? 'warn' : 'ok', bad.length ? `${bad.length} source${bad.length === 1 ? '' : 's'} didn’t load: ${bad.slice(0, 2).join(', ')}` : `${bs.length} Brain${bs.length === 1 ? '' : 's'}, all loaded.`, 'brains'); }
  // ---- disk ----
  try { const st = await fs.promises.statfs(store.dataDir()); const free = st.bavail * st.bsize; add('Disk', 'Free space', free < 2e9 ? 'bad' : free < 10e9 ? 'warn' : 'ok', `${mb(free)} free where Milo keeps its data.`, '', free < 10e9 ? 'Free up disk space: AIs and updates need room to work.' : ''); } catch {}
  // ---- Milo's own files ----
  const ig = integrity.status() || {};
  if (ig.status && ig.status !== 'unchecked') { const n = (ig.changed || []).length + (ig.missing || []).length + (ig.extra || []).length; add('Milo', 'Genuine check', ig.status === 'genuine' ? 'ok' : n ? 'bad' : 'warn', ig.status === 'genuine' ? 'Milo’s files match the published fingerprints.' : n ? `${n} of Milo’s files don’t match the published ones.` : ig.note || 'Milo couldn’t check its files right now.', n ? 'settings/admin' : '', n ? 'Press Repair Milo in Settings › Admin to put back the official files.' : ''); }
  add('Milo', 'Automatic updates', (db.settings.autoUpdate || {}).on ? 'ok' : 'warn', (db.settings.autoUpdate || {}).on ? 'On: Milo updates itself when it’s free.' : 'Off: Milo asks before every update.', 'settings/admin', (db.settings.autoUpdate || {}).on ? '' : 'Turn on “Update automatically?” so fixes arrive without you having to press anything.');
  // ---- background work ----
  const since = Date.now() - 86400e3; const runs24 = db.runs.filter((r) => r.userId === userId && Date.parse(r.startedAt || r.createdAt || 0) > since);
  const failed = runs24.filter((r) => r.status === 'failed');
  add('Work', 'AI jobs today', failed.length > 3 && failed.length > runs24.length / 3 ? 'warn' : 'ok', `${runs24.length} ran in the last 24 hours, ${failed.length} didn’t finish.`, failed.length ? 'workers' : '', failed.length ? `Most common reason: ${topReason(failed)}` : '');
  const stuck = db.runs.filter((r) => r.userId === userId && r.status === 'running' && Date.now() - Date.parse(r.startedAt || 0) > 3 * 3600e3);
  if (stuck.length) add('Work', 'Stuck jobs', 'warn', `${stuck.length} job${stuck.length === 1 ? ' has' : 's have'} been “running” for over 3 hours.`, 'workers', 'Open Workers and stop them, or restart Milo.');
  const autos = db.projects.filter((p) => p.userId === userId && p.kind === 'automation' && !p.archived);
  const autoErr = autos.filter((p) => p.lastRun && /error|fail|couldn|can.t/i.test(p.lastRun.note || ''));
  if (autos.length) add('Work', 'Automations', autoErr.length ? 'warn' : 'ok', autoErr.length ? `${autoErr.length} had a problem last time: ${autoErr.slice(0, 2).map((p) => `“${p.name}”`).join(', ')}.` : `${autos.length} automation${autos.length === 1 ? '' : 's'}, all fine last time they ran.`, 'automations');
  const keysNoBudget = db.vault.filter((v) => v.userId === userId && !v.budget);
  if (keysNoBudget.length) add('Work', 'Spending limits', 'warn', `${keysNoBudget.length} API key${keysNoBudget.length === 1 ? ' has' : 's have'} no monthly budget.`, 'settings/engines', 'Set a monthly budget on each paid key so the health bars can warn you before a surprise bill.');
  // ---- groups, best first ----
  const order = { bad: 0, warn: 1, ok: 2 };
  const groups = ['Connections', 'Speed', 'Data', 'Disk', 'Milo', 'Work'];
  items.sort((a, b) => order[a.state] - order[b.state] || groups.indexOf(a.group) - groups.indexOf(b.group));
  const improve = items.filter((x) => x.tip && x.state !== 'ok').map((x) => ({ name: x.name, tip: x.tip, fix: x.fix }));
  return { at: new Date().toISOString(), items, groups, improve, cleanup: cl, bad: items.filter((x) => x.state === 'bad').length, warn: items.filter((x) => x.state === 'warn').length, ok: items.filter((x) => x.state === 'ok').length };
}
function topReason(runs) {
  const c = {}; for (const r of runs) { const k = String(r.error || r.summary || 'Unknown').replace(/\s+/g, ' ').slice(0, 80); c[k] = (c[k] || 0) + 1; }
  const [k] = Object.entries(c).sort((a, b) => b[1] - a[1])[0] || ['Unknown']; return k;
}
