// Bring projects in: move projects from other AI chats (Claude Code, Codex, ChatGPT, Claude.ai…) into Milo,
// one at a time, so the work continues here.
// For each project Milo: makes a Milo project (copying the folder if there is one; the original is never changed),
// asks the chat that built it for a full handoff, turns that into a brief and a task list,
// sets up its Google Drive sync folder and its own private GitHub repo, then moves to the next one.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import * as store from './store.js';
import * as events from './events.js';
import * as projects from './projects.js';
import * as engines from './engines.js';
import * as home from './home.js';
import * as sync from './sync.js';
import * as git from './git.js';
import * as sys from './system.js';

export const STEPS = [
  ['project', 'Make the Milo project'],
  ['handoff', 'Get the handoff from the old chat'],
  ['plan', 'Turn it into a brief and tasks'],
  ['drive', 'Back it up to Google Drive'],
  ['github', 'Give it its own GitHub repo'],
  ['done', 'Check it and carry on']
];
export const APPS = ['ChatGPT', 'Claude', 'Gemini', 'Grok', 'Perplexity', 'Other'];
const SKIP = new Set(['node_modules', '.venv', 'venv', '__pycache__', '.DS_Store', '.next', '.cache', '.turbo', '.parcel-cache']);

const all = () => { const db = store.get(); db.migrations = db.migrations || []; return db.migrations; };
const mine = (userId) => all().filter((m) => m.userId === userId);
const find = (userId, id) => all().find((m) => m.userId === userId && m.id === id);
const emit = (m) => events.emit(m.userId, 'migrate', { id: m.id });
const note = (m, text) => { m.log = m.log || []; m.log.push({ at: new Date().toISOString(), text }); };
const save = (m) => { store.save(); emit(m); };

// ---- finding projects other AIs worked on, on this computer ----
function firstLines(file, n = 40) {
  try { const fd = fs.openSync(file, 'r'); const buf = Buffer.alloc(64000); const k = fs.readSync(fd, buf, 0, buf.length, 0); fs.closeSync(fd); return buf.slice(0, k).toString('utf8').split('\n').slice(0, n); } catch { return []; }
}
const cwdIn = (lines) => { for (const l of lines) { const m = l.match(/"cwd"\s*:\s*"((?:[^"\\]|\\.)*)"/); if (m) { try { return JSON.parse('"' + m[1] + '"'); } catch { return m[1]; } } } return ''; };

export function discover(userId) {
  const found = new Map();
  const add = (dir, tool, at) => {
    if (!dir || dir === os.homedir() || !fs.existsSync(dir)) return;
    const f = found.get(dir) || { path: dir, name: path.basename(dir), tools: [], lastUsed: 0, sessions: 0 };
    if (!f.tools.includes(tool)) f.tools.push(tool); f.lastUsed = Math.max(f.lastUsed, at); f.sessions++; found.set(dir, f);
  };
  // Claude Code keeps one folder of conversations per project folder.
  const cc = path.join(os.homedir(), '.claude', 'projects');
  try {
    for (const d of fs.readdirSync(cc)) {
      const files = fs.readdirSync(path.join(cc, d)).filter((x) => x.endsWith('.jsonl')).map((x) => path.join(cc, d, x)).map((f) => ({ f, t: fs.statSync(f).mtimeMs })).sort((a, b) => b.t - a.t);
      if (files.length) add(cwdIn(firstLines(files[0].f)), 'Claude Code', files[0].t);
    }
  } catch {}
  // Codex keeps conversations by date; each starts with the folder it ran in.
  const walk = (dir, depth) => { let items = []; try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; } for (const it of items) { const p = path.join(dir, it.name); if (it.isDirectory() && depth < 4) walk(p, depth + 1); else if (it.name.endsWith('.jsonl')) { try { add(cwdIn(firstLines(p, 5)), 'Codex', fs.statSync(p).mtimeMs); } catch {} } } };
  walk(path.join(os.homedir(), '.codex', 'sessions'), 0);
  const db = store.get();
  const inMilo = new Set(db.projects.filter((p) => p.userId === userId && !p.archived).map((p) => p.dir));
  const queued = new Set(mine(userId).map((m) => m.source.path).filter(Boolean));
  const appDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  return [...found.values()].filter((f) => !inMilo.has(f.path) && f.path !== appDir && !f.path.startsWith(store.dataDir()))
    .map((f) => ({ ...f, queued: queued.has(f.path), lastUsed: new Date(f.lastUsed).toISOString() }))
    .sort((a, b) => b.lastUsed.localeCompare(a.lastUsed)).slice(0, 60);
}

// ---- the queue ----
export function list(userId) {
  const ms = mine(userId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return ms.map((m) => ({ ...m, prompt: m.status === 'active' ? handoffPrompt(m) : undefined }));
}

export function add(userId, b) {
  const kind = b.kind === 'local' ? 'local' : 'web';
  const name = String(b.name || (b.path ? path.basename(b.path) : '') || '').trim().slice(0, 60);
  if (!name) return { error: 'Give the project a name.' };
  let src = { kind, app: APPS.includes(b.app) ? b.app : 'Other', tool: '', path: '' };
  if (kind === 'local') {
    const abs = path.resolve(String(b.path || '').replace(/^~(?=$|[\\/])/, os.homedir()));
    if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) return { error: 'That folder doesn’t exist on this computer.' };
    if (abs === os.homedir() || abs === path.parse(abs).root) return { error: 'Pick the project’s own folder, not your whole home folder.' };
    if (mine(userId).some((m) => m.source.path === abs && m.status !== 'skipped')) return { error: 'That folder is already in your list.' };
    const tools = Array.isArray(b.tools) ? b.tools : [];
    src = { kind, app: tools.includes('Claude Code') ? 'Claude Code' : tools.includes('Codex') ? 'Codex' : 'Folder', tool: tools.includes('Claude Code') && engines.detect().claude.installed ? 'claude' : tools.includes('Codex') && engines.detect().codex.installed ? 'codex' : '', path: abs };
  }
  const m = { id: store.id('mg_'), userId, name, source: src, status: mine(userId).some((x) => x.status === 'active') ? 'queued' : 'active', step: 'project', steps: {}, projectId: null, createdAt: new Date().toISOString(), log: [] };
  all().push(m); note(m, 'Added to the list.'); save(m);
  return { ok: true, migration: m };
}

export function remove(userId, id) {
  const m = find(userId, id); if (!m) return { error: 'Not found.' };
  const db = store.get(); db.migrations = all().filter((x) => x !== m);
  if (m.status === 'active') nextUp(userId);
  store.save(); emit(m); return { ok: true };
}
export function makeActive(userId, id) {
  const m = find(userId, id); if (!m || m.status === 'done') return { error: 'Not found.' };
  for (const x of mine(userId)) if (x.status === 'active' && x !== m) x.status = 'queued';
  m.status = 'active'; save(m); return { ok: true };
}
function nextUp(userId) { const n = mine(userId).find((x) => x.status === 'queued'); if (n) { n.status = 'active'; note(n, 'Now the project being moved.'); } }
const done = (m, step, info) => { m.steps[step] = { done: true, at: new Date().toISOString(), ...(info || {}) }; const i = STEPS.findIndex((s) => s[0] === step); m.step = (STEPS[i + 1] || ['done'])[0]; };

// ---- step 1: the Milo project ----
function copyTree(from, to) {
  let files = 0, bytes = 0;
  const walk = (src, dst) => {
    fs.mkdirSync(dst, { recursive: true });
    for (const it of fs.readdirSync(src, { withFileTypes: true })) {
      if (SKIP.has(it.name) || /^\.env(\.|$)/.test(it.name) || it.isSymbolicLink()) continue;
      const a = path.join(src, it.name), b = path.join(dst, it.name);
      if (it.isDirectory()) walk(a, b);
      else if (it.isFile()) { fs.copyFileSync(a, b); files++; bytes += fs.statSync(a).size; }
    }
  };
  walk(from, to);
  return { files, bytes };
}
function folderSize(dir, cap = 4e9) {
  let n = 0;
  const walk = (d) => { let items = []; try { items = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const it of items) { if (n > cap) return; if (SKIP.has(it.name) || it.isSymbolicLink()) continue; const p = path.join(d, it.name); if (it.isDirectory()) walk(p); else { try { n += fs.statSync(p).size; } catch {} } } };
  walk(dir); return n;
}

export function makeProject(userId, id, b = {}) {
  const m = find(userId, id); if (!m) return { error: 'Not found.' };
  if (m.projectId && projects.get(userId, m.projectId)) return { error: 'This one already has its Milo project.' };
  const parent = home.dir(userId, 'Projects') || (store.get().folders.find((f) => f.userId === userId && f.access === 'rw') || {}).path;
  if (!parent) return { error: 'Set up your Milo folder first (Settings › Permissions), so Milo has somewhere to put projects.' };
  fs.mkdirSync(parent, { recursive: true });
  let p;
  if (m.source.kind === 'local') {
    const size = folderSize(m.source.path);
    if (size > 3e9 && !b.big) return { error: `That folder is about ${(size / 1e9).toFixed(1)} GB. Copying it will take a while and use that much space. Press again to copy it anyway.`, big: true };
    let dir = path.join(parent, m.name.replace(/[^\w\- ]+/g, '').trim() || 'Project'); let n = 2; while (fs.existsSync(dir)) dir = path.join(parent, `${m.name} ${n++}`);
    const c = copyTree(m.source.path, dir);
    const r = projects.adopt(userId, dir); if (r.error) return r;
    p = r.project; p.name = m.name;
    note(m, `Copied ${c.files} files (${(c.bytes / 1e6).toFixed(1)} MB) into ${dir}. The original folder wasn’t changed. Left out: installed packages and .env files with secrets.`);
  } else {
    const r = projects.create(userId, m.name, parent); if (r.error) return r;
    p = r.project;
    fs.mkdirSync(path.join(p.dir, '04_refs', 'from-chat'), { recursive: true });
    note(m, `Made ${p.dir}. Save files from the old chat into 04_refs/from-chat inside it.`);
  }
  p.migratedFrom = { app: m.source.app, path: m.source.path || '', at: new Date().toISOString() };
  m.projectId = p.id; done(m, 'project', { dir: p.dir });
  const log = home.dir(userId, 'Migrations'); if (log) { try { fs.mkdirSync(log, { recursive: true }); fs.writeFileSync(path.join(log, `${m.name}.md`), `# Moving ${m.name} into Milo\n\nFrom: ${m.source.app}${m.source.path ? ' (' + m.source.path + ')' : ''}\nMilo project: ${p.dir}\nStarted: ${m.createdAt}\n`); } catch {} }
  save(m); return { ok: true, dir: p.dir };
}

// ---- step 2: the handoff ----
export function handoffPrompt(m) {
  const p = m.projectId ? store.get().projects.find((x) => x.id === m.projectId) : null;
  const web = m.source.kind === 'web';
  return `I'm moving this project ("${m.name}") into Milo, my AI workspace, so I can keep working on it there with other AIs. Write a complete handoff so a new AI can pick up exactly where we left off. Use these headings:

# ${m.name}
## Goal
## Who it's for
## Where it stands (done / in progress / not started)
## Key decisions and why
## How it's built (tools, services, accounts used: names only, never passwords or keys)
## Files and where they are
## Open problems and bugs
## Next steps (numbered, most important first)
## Things to watch out for

Be specific and complete. Only include what we actually did or decided; don't invent anything.${web ? `

Then list every file I should save from this chat (code, documents, images), with its file name, so I can put them in this folder: ${p ? path.join(p.dir, '04_refs', 'from-chat') : 'the project folder Milo made'}` : ''}`;
}

export function askOldChat(userId, id) {
  const m = find(userId, id); if (!m) return { error: 'Not found.' };
  if (m.source.kind !== 'local' || !m.source.tool) return { error: 'Copy the message into the old chat, then paste its answer here.' };
  if (m.asking) return { error: 'Already asking.' };
  m.asking = true; note(m, `Asking ${m.source.app} in the original folder for a handoff (read-only: it can’t change anything there).`); save(m);
  let out = '';
  engines.start({
    userId, engine: m.source.tool, cwd: m.source.path, readOnly: true, continueLast: m.source.tool === 'claude',
    prompt: handoffPrompt(m) + '\n\nReply with the handoff only, in Markdown. Don’t change any files.', title: `Moving ${m.name} · handoff`,
    onDone: (r) => {
      m.asking = false;
      out = String(r.summary || '').trim();
      if (r.status !== 'done' || out.length < 40) { note(m, `${m.source.app} didn’t send a usable handoff${r.error ? ': ' + r.error : ''}. You can paste one instead.`); save(m); return; }
      saveHandoff(userId, m, out, m.source.app);
    }
  });
  return { ok: true };
}

function saveHandoff(userId, m, text, from) {
  const p = projects.get(userId, m.projectId); if (!p) return { error: 'Make the Milo project first.' };
  const file = path.join(p.dir, '00_brief', 'HANDOFF.md');
  fs.writeFileSync(file, `<!-- Handoff from ${from}, ${new Date().toISOString().slice(0, 10)} -->\n\n${text.trim()}\n`);
  done(m, 'handoff', { from, chars: text.length });
  note(m, `Saved the handoff from ${from} to 00_brief/HANDOFF.md.`);
  save(m); return { ok: true };
}
export function pasteHandoff(userId, id, text) {
  const m = find(userId, id); if (!m) return { error: 'Not found.' };
  text = String(text || '');
  if (text.trim().length < 40) return { error: 'Paste the whole answer from the old chat.' };
  if (text.length > 200000) return { error: 'That’s very long. Paste just the handoff.' };
  return saveHandoff(userId, m, text, m.source.app);
}

// ---- step 3: brief and tasks ----
const pick = (userId) => { const pref = ((store.get().profiles[userId] || {}).prefs || {}).defaultEngine; const av = engines.available(userId); return (av.find((e) => e.id === pref) || av[0] || {}).id || ''; };
export function plan(userId, id) {
  const m = find(userId, id); if (!m) return { error: 'Not found.' };
  const p = projects.get(userId, m.projectId); if (!p) return { error: 'Make the Milo project first.' };
  let handoff = ''; try { handoff = fs.readFileSync(path.join(p.dir, '00_brief', 'HANDOFF.md'), 'utf8'); } catch { return { error: 'Get the handoff first.' }; }
  const engine = pick(userId);
  const finishWith = (brief, tasks, how) => {
    if (brief) fs.writeFileSync(path.join(p.dir, '00_brief', 'BRIEF.md'), brief.trim() + '\n');
    for (const t of tasks.slice(0, 12)) projects.addTask(userId, p.id, { title: String(t.title || '').slice(0, 120), goal: String(t.goal || '').slice(0, 1500), engine: t.engine || '' });
    m.planning = false; done(m, 'plan', { tasks: tasks.length }); note(m, how); save(m);
  };
  if (!engine) { finishWith('', [{ title: 'Read the handoff and plan next steps', goal: 'Read 00_brief/HANDOFF.md and write the next steps as tasks.' }], 'No AI connected, so Milo added one task to plan from the handoff.'); return { ok: true }; }
  m.planning = true; save(m);
  let text = '';
  engines.start({
    userId, engine, cwd: p.dir, projectDir: p.dir, web: false, readOnly: engines.isAgent(engine),
    prompt: `Here is the handoff for the project "${m.name}", moved into Milo from ${m.source.app}:\n\n${handoff.slice(0, 30000)}\n\nWrite: 1) a project brief in Markdown (Goal, What "done" looks like, Constraints, Where it stands); 2) the next 3 to 10 tasks to carry on from where it stands, each small enough for one AI to finish.\nReply with ONLY JSON: {"brief":"…markdown…","tasks":[{"title":"…","goal":"what to do and what to make"}]}`,
    write: { system: 'You turn project handoffs into a brief and a task list. Reply with JSON only.', messages: [{ role: 'user', content: `Handoff for "${m.name}":\n\n${handoff.slice(0, 30000)}\n\nReply with ONLY JSON: {"brief":"…markdown…","tasks":[{"title":"…","goal":"…"}]} with 3 to 10 next tasks.` }], finish: (t) => { text = t; return []; } },
    title: `Moving ${m.name} · plan`,
    onDone: (r) => {
      const raw = text || r.summary || '';
      const j = raw.match(/\{[\s\S]*\}/);
      let o = null; try { o = j ? JSON.parse(j[0]) : null; } catch {}
      if (!o || !Array.isArray(o.tasks)) { finishWith('', [{ title: 'Read the handoff and plan next steps', goal: 'Read 00_brief/HANDOFF.md and write the next steps as tasks.' }], 'The AI’s plan couldn’t be read, so Milo added one task to plan from the handoff.'); return; }
      finishWith(String(o.brief || ''), o.tasks, `Wrote the brief and ${o.tasks.length} next tasks.`);
    }
  });
  return { ok: true };
}

// ---- step 4: Google Drive ----
export async function drive(userId, id, skip) {
  const m = find(userId, id); if (!m) return { error: 'Not found.' };
  if (skip) { done(m, 'drive', { skipped: true }); note(m, 'Skipped Google Drive.'); save(m); return { ok: true }; }
  const st = sync.status(userId);
  if (!st.root) return { error: 'Set up Google Drive first in Settings › Sync & devices, then come back.', needSetup: true };
  let r = sync.enable(userId, m.projectId, { on: true }); if (r && r.error) return r;
  // Turning sync on starts the first backup by itself; wait for it so the step only ticks when it's saved.
  await new Promise((ok) => setTimeout(ok, 300));
  for (let i = 0; i < 600; i++) { r = await sync.checkpoint(userId, m.projectId, 'Moved into Milo'); if (!r || !/already being saved/.test(r.error || '')) break; await new Promise((ok) => setTimeout(ok, 1000)); }
  if (r && r.error) return r;
  done(m, 'drive'); note(m, 'Backed up to Google Drive (Milo Sync folder).'); save(m); return { ok: true };
}

// ---- step 5: GitHub ----
export function githubInfo(userId, id) {
  const m = find(userId, id); const p = m && projects.get(userId, m.projectId); if (!p) return {};
  const st = git.status(p.dir) || {};
  let login = '';
  if (sys.which('gh')) { try { const r = spawnSync(sys.which('gh'), ['api', 'user', '--jq', '.login'], { timeout: 15000, encoding: 'utf8' }); if (r.status === 0) login = String(r.stdout).trim(); } catch {} }
  return { remote: st.remote || '', login, suggest: (login ? login + '/' : '') + m.name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') };
}
export function github(userId, id, b) {
  const m = find(userId, id); if (!m) return { error: 'Not found.' };
  const p = projects.get(userId, m.projectId); if (!p) return { error: 'Make the Milo project first.' };
  if (b.skip) { done(m, 'github', { skipped: true }); note(m, 'Skipped GitHub.'); save(m); return { ok: true }; }
  if (b.keep) {
    const st = git.status(p.dir) || {}; if (!st.remote) return { error: 'This copy isn’t linked to a repo.' };
    const r = git.push(p.dir, 'Moved into Milo'); if (r.error) return r;
    done(m, 'github', { repo: st.remote }); note(m, `Kept its GitHub repo (${st.remote}) and pushed.`); save(m); return { ok: true };
  }
  const r = git.link(p.dir, b.repo, true); if (r.error) return r;
  const pr = git.push(p.dir, 'Moved into Milo'); if (pr.error) return pr;
  done(m, 'github', { repo: b.repo }); note(m, `Made the private repo ${b.repo} and pushed.`); save(m); return { ok: true };
}

// ---- step 6: finished ----
export function finish(userId, id) {
  const m = find(userId, id); if (!m) return { error: 'Not found.' };
  m.status = 'done'; m.step = 'done'; m.steps.done = { done: true, at: new Date().toISOString() }; note(m, 'Moved into Milo.');
  const log = home.dir(userId, 'Migrations');
  if (log) { try { fs.appendFileSync(path.join(log, `${m.name}.md`), `\nFinished: ${new Date().toISOString()}\n\n${m.log.map((l) => `- ${l.at.slice(0, 16).replace('T', ' ')} ${l.text}`).join('\n')}\n`); } catch {} }
  nextUp(userId); save(m); return { ok: true };
}
