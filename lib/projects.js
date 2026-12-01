// Projects: a folder on the user's computer with a fixed layout, a task board,
// and a handoffs folder that Milo watches to start the next task.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as sys from './system.js';
import * as engines from './engines.js';
import * as writer from './writer.js';
import * as control from './control.js';
import * as events from './events.js';

export const LAYOUT = ['00_brief', '01_tasks/cards', '02_handoffs', '03_research', '04_refs', '05_assets', '06_builds', '07_exports', '08_reports'];

const slug = (s) => String(s).trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, ' ').slice(0, 60) || 'Project';

function rules(name, engineFile) {
  return `# ${name} — rules for every AI engine working in this folder

You were started by Milo to do ONE task. Your task card is in \`01_tasks/cards/\`.

## The folder
- \`00_brief/\` — the goal, the handbook, what "done" means. Read BRIEF.md first.
- \`01_tasks/board.json\` — every task and its status. Read only. Milo updates it.
- \`02_handoffs/\` — one note per finished task. Write yours LAST.
- \`03_research/\`, \`04_refs/\`, \`05_assets/\`, \`06_builds/\`, \`07_exports/\` — the work.
- \`08_reports/\` — audits and reports.

## Rules
1. Only work inside this project folder.
2. Save outputs exactly where your task card says. Never overwrite another task's files; add a version number instead (name_v002.ext).
3. If something is unclear, write your best attempt and list the open questions in your handoff.
4. Never put passwords, API keys or customer data into any file.
5. When everything is saved, write \`02_handoffs/<TASK-ID>.md\` with:
   - STATUS: done | partial | blocked
   - MADE: the files you created or changed (paths)
   - NOTES: anything the next engine or the owner needs to know
   - OPEN: anything unfinished
   Write this file LAST. It is the signal that your work is complete.

(${engineFile} is kept in sync by Milo.)
`;
}

function brief(name) {
  return `# ${name}

## Goal
_(What is this project for? Who is it for?)_

## What "done" looks like
_(How will we know it worked?)_

## Constraints
_(Budget, deadlines, tools, style, anything to avoid.)_
`;
}

export function create(userId, name, parent) {
  const db = store.get();
  const folders = db.folders.filter((f) => f.userId === userId && f.access === 'rw');
  const root = folders.find((f) => sys.inside(path.resolve(parent || ''), f.path));
  if (!root) return { error: 'Pick a folder you’ve given Milo read & write access to. Add one in Settings, Files & folders.' };
  const nm = slug(name);
  let dir = path.join(path.resolve(parent), nm);
  let n = 2; while (fs.existsSync(dir)) dir = path.join(path.resolve(parent), `${nm} ${n++}`);
  for (const d of LAYOUT) fs.mkdirSync(path.join(dir, d), { recursive: true });
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), rules(nm, 'AGENTS.md'));
  fs.writeFileSync(path.join(dir, 'AGENTS.md'), rules(nm, 'CLAUDE.md'));
  fs.writeFileSync(path.join(dir, '00_brief', 'BRIEF.md'), brief(nm));
  const p = { id: store.id('p_'), userId, name: nm, dir, createdAt: new Date().toISOString(), auto: true, tasks: [], next: 1, archived: false };
  db.projects.push(p);
  writeBoard(p);
  store.log(userId, 'project', `Created project ${nm}`);
  store.save();
  watch(p);
  return { project: p };
}

export function adopt(userId, dir) {
  // Use an existing folder as a project (e.g. an app's code folder).
  const db = store.get();
  const abs = path.resolve(dir);
  const ok = db.folders.some((f) => f.userId === userId && f.access === 'rw' && sys.inside(abs, f.path));
  if (!ok) return { error: 'That folder isn’t inside a folder Milo can write to.' };
  if (db.projects.some((p) => p.dir === abs && !p.archived)) return { error: 'That folder is already a project.' };
  const nm = slug(path.basename(abs));
  for (const d of LAYOUT) fs.mkdirSync(path.join(abs, d), { recursive: true });
  if (!fs.existsSync(path.join(abs, 'CLAUDE.md'))) fs.writeFileSync(path.join(abs, 'CLAUDE.md'), rules(nm, 'AGENTS.md'));
  else fs.appendFileSync(path.join(abs, 'CLAUDE.md'), '\n\n' + rules(nm, 'AGENTS.md'));
  if (!fs.existsSync(path.join(abs, 'AGENTS.md'))) fs.writeFileSync(path.join(abs, 'AGENTS.md'), rules(nm, 'CLAUDE.md'));
  if (!fs.existsSync(path.join(abs, '00_brief', 'BRIEF.md'))) fs.writeFileSync(path.join(abs, '00_brief', 'BRIEF.md'), brief(nm));
  const p = { id: store.id('p_'), userId, name: nm, dir: abs, createdAt: new Date().toISOString(), auto: true, tasks: [], next: 1, archived: false };
  db.projects.push(p); writeBoard(p); store.log(userId, 'project', `Added existing folder as project ${nm}`); store.save(); watch(p);
  return { project: p };
}

export function get(userId, id) { return store.get().projects.find((p) => p.id === id && p.userId === userId && !p.archived); }
export function list(userId) { return store.get().projects.filter((p) => p.userId === userId && !p.archived); }

function writeBoard(p) {
  try {
    fs.writeFileSync(path.join(p.dir, '01_tasks', 'board.json'), JSON.stringify({ project: p.name, updated: new Date().toISOString(), tasks: p.tasks.map((t) => ({ id: t.id, title: t.title, engine: t.engine, status: t.status, dependsOn: t.dependsOn, outputs: t.outputs })) }, null, 2));
  } catch {}
}

function card(p, t) {
  return `# ${t.id}: ${t.title}

**Engine:** ${engines.name(t.engine, p.userId)}${t.control ? '\n**Computer control:** allowed for this task' : ''}
**Project folder:** this folder (${p.name})

## Goal
${t.goal || t.title}

## Read these first
${(t.inputs || []).length ? t.inputs.map((x) => '- ' + x).join('\n') : '- 00_brief/BRIEF.md'}
${(t.dependsOn || []).length ? t.dependsOn.map((d) => `- 02_handoffs/${d}.md (the handoff from ${d})`).join('\n') : ''}

## Save your work here
${(t.outputs || []).length ? t.outputs.map((x) => '- ' + x).join('\n') : '- Choose sensible paths in the right numbered folder and list them in your handoff.'}

## Done means
${(t.checks || []).length ? t.checks.map((x) => '- ' + x).join('\n') : '- The goal is met and every output is saved.'}
${t.pilot ? '\n## Pilot first\nMake only 2 examples, write your handoff with STATUS: partial, and stop. The owner approves before the rest.\n' : ''}
## When finished
Write \`02_handoffs/${t.id}.md\` LAST, following the format in CLAUDE.md / AGENTS.md.
`;
}

export function addTask(userId, pid, body) {
  const p = get(userId, pid); if (!p) return { error: 'Project not found.' };
  const title = String(body.title || '').trim(); if (!title) return { error: 'Give the task a name.' };
  const engine = String(body.engine || '');
  if (!engines.valid(engine, userId)) return { error: 'Pick an engine that’s connected.' };
  const ctl = !!body.control && engines.isAgent(engine);
  const lines = (v) => (Array.isArray(v) ? v : String(v || '').split('\n')).map((s) => String(s).trim()).filter(Boolean);
  const t = { id: 'T' + (p.next++), title, engine, goal: String(body.goal || '').trim(), inputs: lines(body.inputs), outputs: lines(body.outputs), checks: lines(body.checks),
    dependsOn: (Array.isArray(body.dependsOn) ? body.dependsOn : []).filter((d) => p.tasks.some((x) => x.id === d)), pilot: !!body.pilot, control: ctl, status: 'todo', runId: null, createdAt: new Date().toISOString(), handoff: '' };
  p.tasks.push(t);
  fs.writeFileSync(path.join(p.dir, '01_tasks', 'cards', t.id + '.md'), card(p, t));
  writeBoard(p); store.save();
  events.emit(userId, 'project', { id: p.id });
  if (p.auto && store.get().settings.features.autoRun) startReady(p);
  return { task: t };
}

export function removeTask(userId, pid, tid) {
  const p = get(userId, pid); if (!p) return;
  p.tasks = p.tasks.filter((t) => t.id !== tid);
  p.tasks.forEach((t) => { t.dependsOn = t.dependsOn.filter((d) => d !== tid); });
  writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id });
}

function depsDone(p, t) { return t.dependsOn.every((d) => { const x = p.tasks.find((y) => y.id === d); return x && x.status === 'done'; }); }

export function runTask(userId, pid, tid) {
  const p = get(userId, pid); if (!p) return { error: 'Project not found.' };
  const t = p.tasks.find((x) => x.id === tid); if (!t) return { error: 'Task not found.' };
  if (t.status === 'running' || t.status === 'queued') return { error: 'Already running.' };
  if (!depsDone(p, t)) return { error: 'This task is waiting on: ' + t.dependsOn.join(', ') };
  fs.writeFileSync(path.join(p.dir, '01_tasks', 'cards', t.id + '.md'), card(p, t));
  const hf = path.join(p.dir, '02_handoffs', t.id + '.md');
  if (fs.existsSync(hf)) fs.renameSync(hf, path.join(p.dir, '02_handoffs', `${t.id}.previous-${Date.now()}.md`));
  const prompt = `You are working inside the project folder "${p.name}". Read CLAUDE.md (or AGENTS.md), then read and do the task card at 01_tasks/cards/${t.id}.md. When everything is saved, write the handoff note 02_handoffs/${t.id}.md last.`;
  t.status = 'queued';
  if (!engines.valid(t.engine, userId)) return { error: `${t.engine} isn’t connected any more. Pick another engine for ${t.id}.` };
  if (t.control && !control.usable()) return { error: 'This task uses computer control, which is off. Turn it on in Settings › Computer control.' };
  let write = null;
  if (!engines.isAgent(t.engine) && !t.engine.startsWith('cli:')) {
    const w = writer.taskPrompt(p, t, card(p, t));
    const nm = engines.name(t.engine, userId);
    write = { system: w.system, messages: w.messages, finish: (text) => writer.saveTask(p, t, w.outs, text, nm) };
  }
  const run = engines.start({ userId, engine: t.engine, cwd: p.dir, projectDir: p.dir, prompt, write, control: !!t.control, title: `${p.name} · ${t.id} ${t.title}`, projectId: p.id, taskId: t.id,
    onDone: (r) => {
      const has = fs.existsSync(hf);
      if (t.status !== 'done') {
        if (r.status === 'stopped') t.status = 'todo';
        else if (has) markDone(p, t, hf);
        else t.status = r.status === 'done' ? 'needs-check' : 'failed';
      }
      writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id });
      if (t.status === 'done' && p.auto && store.get().settings.features.autoRun) startReady(p);
    } });
  t.runId = run.id; t.status = 'queued';
  writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id });
  return { run };
}

function markDone(p, t, hf) {
  t.status = 'done'; t.doneAt = new Date().toISOString();
  try { t.handoff = fs.readFileSync(hf, 'utf8').slice(0, 2000); } catch {}
  store.log(p.userId, 'handoff', `${p.name}: ${t.id} handed off`);
  events.emit(p.userId, 'handoff', { projectId: p.id, taskId: t.id, title: t.title, project: p.name });
}

export function startReady(p) {
  for (const t of p.tasks) if (t.status === 'todo' && depsDone(p, t) && t.dependsOn.length) runTask(p.userId, p.id, t.id);
}

export function setAuto(userId, pid, on) { const p = get(userId, pid); if (p) { p.auto = !!on; store.save(); if (on) startReady(p); } }

export function markTask(userId, pid, tid, status) {
  const p = get(userId, pid); if (!p) return;
  const t = p.tasks.find((x) => x.id === tid); if (!t) return;
  t.status = status; if (status === 'done') t.doneAt = new Date().toISOString();
  writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id });
  if (status === 'done' && p.auto) startReady(p);
}

// ---------- watching for handoffs ----------
const watchers = new Map();
export function watch(p) {
  if (watchers.has(p.id)) return;
  const dir = path.join(p.dir, '02_handoffs');
  if (!fs.existsSync(dir)) return;
  const timers = {};
  try {
    const w = fs.watch(dir, (ev, file) => {
      if (!file || !/^T\d+\.md$/.test(file)) return;
      clearTimeout(timers[file]);
      timers[file] = setTimeout(() => {
        const hf = path.join(dir, file);
        const t = p.tasks.find((x) => x.id + '.md' === file);
        if (!t || !fs.existsSync(hf) || t.status === 'done') return;
        markDone(p, t, hf);
        writeBoard(p); store.save(); events.emit(p.userId, 'project', { id: p.id });
        if (p.auto && store.get().settings.features.autoRun) startReady(p);
      }, 1200);
    });
    w.on('error', () => {});
    watchers.set(p.id, w);
  } catch {}
}

export function watchAll() { for (const p of store.get().projects) if (!p.archived) watch(p); }

export function handoffs(userId, pid) {
  const p = get(userId, pid); if (!p) return [];
  const dir = path.join(p.dir, '02_handoffs');
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => {
      const st = fs.statSync(path.join(dir, f));
      return { file: f, at: st.mtime.toISOString(), text: fs.readFileSync(path.join(dir, f), 'utf8').slice(0, 1500) };
    }).sort((a, b) => b.at.localeCompare(a.at));
  } catch { return []; }
}

export function archive(userId, pid) { const p = get(userId, pid); if (p) { p.archived = true; const w = watchers.get(p.id); if (w) w.close(); watchers.delete(p.id); store.save(); } }

export const HANDBOOK_TASK = {
  title: 'Write the project handbook',
  goal: `Write 00_brief/HANDBOOK.md: everything someone needs to run, maintain, fix and update this project, based on the files in this folder (code, docs, history). Sections: What it is (purpose, users, business rules) · How it is built (stack, hosting, repos, data and tables, every service it uses, by name only) · How to run, deploy and roll back · How to fix and update it (where the logs are, common problems and fixes) · Current state (version, known issues, open tasks, decisions so far). Mark anything you are not sure of with [UNSURE]. Note where each fact came from. Never include passwords, keys or customer data.`,
  outputs: ['00_brief/HANDBOOK.md'],
  checks: ['Every section is filled in or marked [UNSURE]', 'No secrets anywhere in the file', 'Facts point to the file they came from']
};
