// Projects: a folder on the user's computer with a fixed layout, a task board,
// and a handoffs folder that Milo watches to start the next task.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as sys from './system.js';
import * as engines from './engines.js';
import * as ai from './ai.js';
import * as writer from './writer.js';
import * as control from './control.js';
import * as events from './events.js';
import * as swarm from './swarm.js';
import { TOOLS, EFFORT } from './creative.js';

export const LAYOUT = ['00_brief', '01_tasks/cards', '02_handoffs', '03_research', '04_refs', '05_assets', '06_builds', '07_exports', '08_reports'];

// ---- The project's memory (00_brief/MEMORY.md) ----
// One file that keeps every AI on the same page, whichever AI works on the project next: where things stand, how it's
// built, the decisions made, and every mistake with how it was fixed (so it isn't made again). The AI updates it at
// the end of each step, and Milo adds to it too (what finished, what failed, what fixed it), so it stays true even
// when an AI forgets. It lives in the project folder, so it travels with the project to GitHub or Drive.
const MEM_REL = '00_brief/MEMORY.md';
export function memoryFile(p) { return path.join(p.dir, ...MEM_REL.split('/')); }
function memoryTemplate(name) {
  return `# ${name}: project memory

Every AI working on this project reads this first and updates it last. Keep it short and true.

## Where we are
_(What works now, what's in progress, what's next.)_

## How it's built
_(Tools, languages, services, folder layout, how to run it, how to deploy it.)_

## Decisions
_(What was chosen and why, so nobody undoes it by accident.)_

## Never again (mistakes and fixes)
_(What went wrong, why, how it was fixed, and the rule that stops it happening again.)_

## Log
`;
}
export function ensureMemory(p) { try { const f = memoryFile(p); if (!fs.existsSync(f)) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, memoryTemplate(p.name)); } } catch {} }
// Milo's own lines at the end of the Log (trimmed so the file never gets huge).
export function memoryLog(p, line) {
  try {
    ensureMemory(p); const f = memoryFile(p); let txt = fs.readFileSync(f, 'utf8');
    const day = new Date().toISOString().slice(0, 16).replace('T', ' ');
    if (!/^## Log\s*$/m.test(txt)) txt += '\n## Log\n';
    txt = txt.replace(/\s*$/, '') + `\n- ${day} · ${String(line).replace(/\s+/g, ' ').slice(0, 600)}\n`;
    const i = txt.search(/^## Log\s*$/m); const head = txt.slice(0, i), log = txt.slice(i).split('\n');
    if (log.length > 160) txt = head + [log[0], '- (older log lines trimmed)', ...log.slice(-140)].join('\n');
    fs.writeFileSync(f, txt);
  } catch {}
}
export function memoryNever(p, line) {
  try { ensureMemory(p); const f = memoryFile(p); let txt = fs.readFileSync(f, 'utf8');
    if (!/^## Never again/m.test(txt)) txt += '\n## Never again (mistakes and fixes)\n';
    txt = txt.replace(/^(## Never again[^\n]*\n)/m, (m0) => m0 + `- ${String(line).replace(/\s+/g, ' ').slice(0, 600)}\n`);
    fs.writeFileSync(f, txt); } catch {}
}
const slug = (s) => String(s).trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, ' ').slice(0, 60) || 'Project';

function rules(name, engineFile) {
  return `# ${name} — rules for every AI engine working in this folder

You were started by Milo to do ONE task. Your task card is in \`01_tasks/cards/\`.

## The folder
- \`00_brief/\` — the goal, the handbook, what "done" means. Read BRIEF.md first.
- \`00_brief/MEMORY.md\` — the project's memory: where things stand, how it's built, decisions, and mistakes that
  must not happen again. READ IT BEFORE YOU START, follow its "Never again" rules, and UPDATE IT when you finish.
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
6. Before the handoff, update \`00_brief/MEMORY.md\`: "Where we are", anything new under "How it's built" and
   "Decisions", and under "Never again" anything that went wrong and how you fixed it. Keep it short and true.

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
  if (!String(name || '').trim()) name = store.nextName('Project', db.projects.filter((x) => x.userId === userId && !x.archived).map((x) => x.name));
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

// Team mode: how hard Milo throws AI at this project (set on the Workflow tab).
export const MODES = {
  rush: 'Fast & premium',
  craft: 'Best quality, no rush',
  swarm: 'Fast & cheap',
};
function teamMode(p) {
  if (!p.mode && !p.maxHelpers && !p.maxSpend) return '';
  const n = Math.max(1, Math.min(20, Number(p.maxHelpers) || 4));
  const lines = {
    rush: `Fast & premium. Finish quickly and to a high standard. If you can run helper agents (sub-agents), split the work across up to ${n} of them working at the same time, all on your strongest model.`,
    craft: `Best quality, no rush. Work carefully, one step at a time, using at most ${n} helper agents. Review your own work before you hand off.`,
    swarm: `Fast & cheap. Split the work into small pieces handled by up to ${n} quick helper agents on a light, low-cost model, then check every piece yourself as the final reviewer before you hand off.`,
  };
  return `\n## Team mode\n${lines[p.mode] || `Use at most ${n} helper agents at once.`}${p.maxSpend ? `\nStay under about $${Number(p.maxSpend)} of AI usage for this task. If you'd need more, stop and say so in your handoff.` : ''}\n`;
}
export function setMode(userId, pid, body) {
  const p = get(userId, pid); if (!p) return { error: 'Project not found.' };
  if ('mode' in body) p.mode = MODES[body.mode] ? body.mode : null;
  if ('maxHelpers' in body) p.maxHelpers = Math.max(1, Math.min(20, Number(body.maxHelpers) || 1));
  if ('maxSpend' in body) p.maxSpend = Math.max(0, Math.min(1000, Number(body.maxSpend) || 0));
  store.save(); events.emit(userId, 'project', { id: p.id });
  return { ok: true };
}

export function cardFor(p, t) { return card(p, t); }
// When this computer is flat out, the network can offer to (or, if you said so, just) send a step to a free computer.
let offerHook = null; export const setOffer = (fn) => { offerHook = fn; };
function card(p, t) {
  return `# ${t.id}: ${t.title}

**Engine:** ${engines.name(t.engine, p.userId)}${t.control ? '\n**Computer control:** allowed for this task' : ''}
**Project folder:** this folder (${p.name})

## Goal
${t.goal || t.title}

## Read these first
- ${MEM_REL} (the project's memory: where things stand, how it's built, and mistakes not to repeat)
${(t.inputs || []).length ? t.inputs.map((x) => '- ' + x).join('\n') : '- 00_brief/BRIEF.md'}
${(t.dependsOn || []).length ? t.dependsOn.map((d) => `- 02_handoffs/${d}.md (the handoff from ${d})`).join('\n') : ''}

## Save your work here
${(t.outputs || []).length ? t.outputs.map((x) => '- ' + x).join('\n') : '- Choose sensible paths in the right numbered folder and list them in your handoff.'}

${t.tool && TOOLS[t.tool] && !['any', 'write'].includes(t.tool) ? `## Tool\nUse ${TOOLS[t.tool].hint || TOOLS[t.tool].name} for this step. If it isn’t available, say so in your handoff and do the closest thing you can.\n\n` : ''}${t.effort && EFFORT[t.effort] ? `## Effort\n${EFFORT[t.effort]}\n\n` : ''}## Done means
${(t.checks || []).length ? t.checks.map((x) => '- ' + x).join('\n') : '- The goal is met and every output is saved.'}
${t.swarm && t.swarm.on ? `\n## Swarm\nThis step runs as a swarm: a lead agent splits it into pieces, up to ${t.swarm.helpers || p.maxHelpers || 4} helpers work on them at the same time, the lead checks every piece, then merges them.\n` : teamMode(p)}${t.pilot ? '\n## Pilot first\nMake only 2 examples, write your handoff with STATUS: partial, and stop. The owner approves before the rest.\n' : ''}
${t.resume ? `\n## Picking up where it left off\nAn earlier run of this step was stopped part-way (${t.resume}). Look at what’s already in this folder and in 02_handoffs, keep what’s good, and finish the job.\n` : ''}${t.feedback ? `\n## Fix these first (from the checker, round ${t.reviewRound || 1})\n${t.feedback}\n` : ''}## When finished
1. Update \`${MEM_REL}\`: "Where we are", "How it's built" and "Decisions" if anything changed, and "Never again" for anything that went wrong and how you fixed it.
2. Write \`02_handoffs/${t.id}.md\` LAST, following the format in CLAUDE.md / AGENTS.md.
`;
}

export function addTask(userId, pid, body) {
  const p = get(userId, pid); if (!p) return { error: 'Project not found.' };
  const title = String(body.title || '').trim(); if (!title) return { error: 'Give the task a name.' }; p.dirty = true;
  const kind = body.kind === 'approve' ? 'approve' : 'task';
  const engine = kind === 'approve' ? '' : String(body.engine || '');
  if (kind === 'task' && !engines.valid(engine, userId)) return { error: 'Pick an AI that’s connected.' };
  const ctl = kind === 'task' && !!body.control && engines.isAgent(engine);
  const lines = (v) => (Array.isArray(v) ? v : String(v || '').split('\n')).map((s) => String(s).trim()).filter(Boolean);
  const t = { id: 'T' + (p.next++), title, engine, goal: String(body.goal || '').trim(), inputs: lines(body.inputs), outputs: lines(body.outputs), checks: lines(body.checks),
    dependsOn: (Array.isArray(body.dependsOn) ? body.dependsOn : []).filter((d) => p.tasks.some((x) => x.id === d)), pilot: !!body.pilot, control: ctl, status: 'todo', runId: null, createdAt: new Date().toISOString(), handoff: '', kind, icon: String(body.icon || '').slice(0, 16), ...(body.fromOutside ? { fromOutside: String(body.fromOutside).slice(0, 60) } : {}) };
  if (Number.isFinite(+body.x) && Number.isFinite(+body.y) && body.x !== undefined) { t.x = Math.round(+body.x); t.y = Math.round(+body.y); }
  if (['quick', 'balanced', 'best'].includes(body.effort)) t.effort = body.effort;
  if (typeof body.tool === 'string' && body.tool) t.tool = body.tool.slice(0, 30);
  if (kind === 'task' && body.swarm && body.swarm.on) { const e = setSwarm(t, body.swarm, userId); if (e && !body.swarmSoft) return { error: e }; }
  if (kind === 'task' && body.review) setReview(t, body.review, userId);
  p.tasks.push(t);
  if (kind === 'task') fs.writeFileSync(path.join(p.dir, '01_tasks', 'cards', t.id + '.md'), card(p, t));
  writeBoard(p); store.save();
  events.emit(userId, 'project', { id: p.id });
  if (p.auto && store.get().settings.features.autoRun) startReady(p);
  return { task: t };
}

export function removeTask(userId, pid, tid) {
  { const p0 = get(userId, pid); if (p0) p0.dirty = true; }
  const p = get(userId, pid); if (!p) return;
  p.tasks = p.tasks.filter((t) => t.id !== tid);
  p.tasks.forEach((t) => { t.dependsOn = t.dependsOn.filter((d) => d !== tid); });
  writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id });
}

// A swarm step: the step's AI leads, up to N helpers (any connected AI, even free local ones) do the pieces.
function setSwarm(t, s, userId) {
  if (!s.on) { t.swarm = { ...(t.swarm || {}), on: false }; return ''; }
  const helper = s.engine && engines.valid(s.engine, userId) ? s.engine : '';
  t.swarm = { on: true, helpers: Math.max(2, Math.min(swarm.MAX_HELPERS, Number(s.helpers) || 4)), engine: helper };
  return '';
}

// An audit loop: when a step finishes, another AI checks it against "Done means". If it isn't right, the
// step goes back to its AI with the checker's list of fixes, up to N rounds. Then it's done (or it asks you).
function setReview(t, r, userId) {
  if (!r.on) { t.review = { ...(t.review || {}), on: false }; return; }
  t.review = { on: true, rounds: Math.max(1, Math.min(5, Number(r.rounds) || 2)), engine: r.engine && engines.valid(r.engine, userId) ? r.engine : '' };
}
function review(p, t, hf, finish) {
  const rv = t.review; const engine = rv.engine || t.engine;
  t.status = 'running'; t.reviewing = true; t.reviewRound = (t.reviewRound || 0) + 1;
  writeBoard(p); store.save(); events.emit(p.userId, 'project', { id: p.id });
  let handoff = ''; try { handoff = fs.readFileSync(hf, 'utf8').slice(0, 12000); } catch {}
  const agent = engines.isAgent(engine) || engine.startsWith('cli:');
  ai.run(p.userId, { engine, cwd: p.dir, projectDir: p.dir, readOnly: true, web: false, kind: 'review', title: `${p.name} · checking ${t.id} ${t.title} (round ${t.reviewRound})`,
    system: 'You are a strict but fair reviewer. You check work; you never change files.',
    prompt: `Check step ${t.id} "${t.title}" of the project "${p.name}".\n\nWhat it had to do:\n${t.goal || t.title}\n\nDone means:\n${(t.checks || []).length ? t.checks.map((x) => '- ' + x).join('\n') : '- The goal is met and every output is saved.'}\n\nIts handoff note:\n${handoff || '(none)'}\n${agent ? '\nOpen and read the files the handoff lists before you decide.' : ''}\n\nReply with PASS on the first line if it's good enough to hand on. Otherwise reply with FIX on the first line, then a short numbered list of exactly what to fix.` }).then((r) => {
    t.reviewing = false;
    const txt = String(r.text || '').trim(); const pass = /^\W*pass\b/i.test(txt);
    t.reviewLog = [...(t.reviewLog || []), { round: t.reviewRound, pass, notes: txt.slice(0, 1500), engine, at: new Date().toISOString() }].slice(-10);
    if (r.error && !txt) { t.status = 'needs-check'; t.feedback = ''; }
    else if (pass) { t.feedback = ''; finish(); return; }
    else if (t.reviewRound < rv.rounds) { t.feedback = txt.replace(/^\W*fix\W*/i, '').slice(0, 3000); t.status = 'todo'; writeBoard(p); store.save(); const rr = runTask(p.userId, p.id, t.id, true); if (rr.error) { t.status = 'needs-check'; } }
    else { t.status = 'needs-check'; store.log(p.userId, 'project', `${p.name}: ${t.id} still has fixes after ${rv.rounds} checks · it needs your look`); events.emit(p.userId, 'handoff', { projectId: p.id, taskId: t.id, title: t.title, project: p.name, ask: true }); }
    writeBoard(p); store.save(); events.emit(p.userId, 'project', { id: p.id });
  });
}

function depsDone(p, t) { return t.dependsOn.every((d) => { const x = p.tasks.find((y) => y.id === d); return x && x.status === 'done'; }); }

export function runTask(userId, pid, tid, again) {
  if (!again) { const p0 = get(userId, pid); const t0 = p0 && p0.tasks.find((x) => x.id === tid); if (t0) { t0.reviewRound = 0; t0.feedback = ''; } }
  const p = get(userId, pid); if (!p) return { error: 'Project not found.' };
  const t = p.tasks.find((x) => x.id === tid); if (!t) return { error: 'Task not found.' };
  if (t.status === 'running' || t.status === 'queued') return { error: 'Already running.' };
  if (p.paused) return { error: 'This workflow is paused. Press Continue when you’re ready.' };
  // A step someone else wrote (shared to you, or added by a guest) only runs once you've read it and said OK:
  // its instructions go to an AI that can work in your folders.
  if (t.fromOutside && t.kind !== 'approve') return { error: `“${t.title}” was written by ${t.fromOutside}. Open it and check what it asks the AI to do, then press Run.`, needsOk: true, taskId: t.id };
  if (!depsDone(p, t)) return { error: 'This step is waiting on: ' + t.dependsOn.map((d) => (p.tasks.find((x) => x.id === d) || {}).title || d).join(', ') };
  if (t.kind === 'approve') {
    t.status = 'needs-check'; t.askedAt = new Date().toISOString();
    store.log(userId, 'project', `${p.name}: “${t.title}” is waiting for you`);
    events.emit(userId, 'handoff', { projectId: p.id, taskId: t.id, title: t.title, project: p.name, ask: true });
    writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id });
    return { run: null };
  }
  ensureMemory(p);
  if (offerHook) { try { const o = offerHook(userId, p, t); if (o && o.sent) return { run: null, remote: o.sent }; } catch {} }
  fs.writeFileSync(path.join(p.dir, '01_tasks', 'cards', t.id + '.md'), card(p, t));
  const hf = path.join(p.dir, '02_handoffs', t.id + '.md');
  if (fs.existsSync(hf)) fs.renameSync(hf, path.join(p.dir, '02_handoffs', `${t.id}.previous-${Date.now()}.md`));
  const prompt = `You are working inside the project folder "${p.name}". Read CLAUDE.md (or AGENTS.md), then read and do the task card at 01_tasks/cards/${t.id}.md. When everything is saved, write the handoff note 02_handoffs/${t.id}.md last.`;
  t.status = 'queued';
  if (!engines.valid(t.engine, userId)) return { error: `${t.engine} isn’t connected any more. Pick another engine for ${t.id}.` };
  if (t.control && !control.usable()) { if (!control.status().enabled) events.emit(userId, 'blocked', { setting: 'control', what: 'use the screen, mouse and keyboard for “' + String(t.title || 'this task').slice(0, 60) + '”', why: 'Computer control is off', change: 'Turn computer control on' }); return { error: 'This task uses computer control, which is off. Turn it on in Settings › Computer control.' }; }
  if (t.swarm && t.swarm.on) {
    t.status = 'queued';
    const r = swarm.start(p, t, {
      done: (hf2) => { if (t.status !== 'done') markDone(p, t, hf2); },
      saved: () => { writeBoard(p); if (t.status === 'done' && p.auto && store.get().settings.features.autoRun) startReady(p); },
    });
    if (r.error) { t.status = 'todo'; return { error: r.error }; }
    writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id });
    return r;
  }
  let write = null;
  if (!engines.isAgent(t.engine) && !t.engine.startsWith('cli:')) {
    const w = writer.taskPrompt(p, t, card(p, t));
    const nm = engines.name(t.engine, userId);
    write = { system: w.system, messages: w.messages, finish: (text) => writer.saveTask(p, t, w.outs, text, nm) };
  }
  t.ranOn = ''; delete t.resume;
  const run = engines.start({ userId, engine: t.engine, cwd: p.dir, projectDir: p.dir, prompt, write, control: !!t.control, title: `${p.name} · ${t.id} ${t.title}`, projectId: p.id, taskId: t.id,
    onDone: (r) => {
      if (t.runId !== r.id) return; // this step was moved and started again elsewhere: the old run's end changes nothing
      const has = fs.existsSync(hf);
      if (t.status !== 'done') {
        if (r.status === 'stopped') t.status = 'todo';
        else if (has && t.review && t.review.on) { review(p, t, hf, () => { markDone(p, t, hf); writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id }); if (p.auto && store.get().settings.features.autoRun) startReady(p); }); return; }
        else if (has) markDone(p, t, hf);
        else t.status = r.status === 'done' ? 'needs-check' : 'failed';
        if (t.status === 'failed') { t.failedBefore = { at: new Date().toISOString(), engine: engines.name(t.engine, userId), error: String(r.error || '').slice(0, 300) }; memoryLog(p, `${t.id} “${t.title}” FAILED with ${t.failedBefore.engine}: ${t.failedBefore.error || 'no error message'}`); }
      }
      writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id });
      if (t.status === 'done' && p.auto && store.get().settings.features.autoRun) startReady(p);
    } });
  t.runId = run.id; t.status = 'queued';
  writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id });
  return { run };
}

// Something waiting for a whole project to finish (a Brain fed by a workflow, a Mini's workflow run).
const doneHooks = []; export const onAllDone = (fn) => doneHooks.push(fn);
function allDoneCheck(p) { if (p.allDoneAt || !p.tasks.length || !p.tasks.every((x) => x.status === 'done')) return; p.allDoneAt = new Date().toISOString(); for (const f of doneHooks) { try { f(p); } catch {} } }
function markDone(p, t, hf) {
  t.status = 'done'; t.doneAt = new Date().toISOString();
  try { t.handoff = fs.readFileSync(hf, 'utf8').slice(0, 2000); } catch {}
  { const nm = engines.name(t.engine, p.userId); const pick = (k) => ((t.handoff || '').match(new RegExp('^\\s*[-*]?\\s*\\**' + k + '\\**:?\\s*(.+)$', 'mi')) || [])[1] || '';
    memoryLog(p, `${t.id} “${t.title}” done by ${nm}.${pick('MADE') ? ' Made: ' + pick('MADE') : ''}${pick('NOTES') ? ' Notes: ' + pick('NOTES') : ''}${pick('OPEN') ? ' Open: ' + pick('OPEN') : ''}`);
    if (t.failedBefore) { memoryNever(p, `${t.id} “${t.title}” failed (${t.failedBefore.engine}: ${t.failedBefore.error || 'no message'}), then worked with ${nm}. ${pick('NOTES') ? 'What fixed it: ' + pick('NOTES') : 'See 02_handoffs/' + t.id + '.md for what changed.'}`); delete t.failedBefore; } }
  store.log(p.userId, 'handoff', `${p.name}: ${t.id} handed off`);
  setTimeout(() => allDoneCheck(p), 0);
  events.emit(p.userId, 'handoff', { projectId: p.id, taskId: t.id, title: t.title, project: p.name });
}

// A step that ran on another of your computers (network.js): it started there, and later its work came back.
export function remoteStarted(p, t, info) { t.runId = null; t.status = 'running'; t.ranOn = info.toId || 'remote'; delete t.resume; t.remote = { ...info, at: new Date().toISOString() }; writeBoard(p); store.save(); events.emit(p.userId, 'project', { id: p.id }); }
export function remoteDone(userId, pid, tid, r) {
  const p = get(userId, pid); if (!p) return; const t = p.tasks.find((x) => x.id === tid); if (!t) return;
  const hf = path.join(p.dir, '02_handoffs', t.id + '.md'); const by = r.by || 'another computer';
  if (r.ok && fs.existsSync(hf)) { markDone(p, t, hf); memoryLog(p, `${t.id} “${t.title}” ran on ${by}${r.engine ? ' with ' + r.engine : ''}.`); }
  else { t.status = 'failed'; memoryLog(p, `${t.id} “${t.title}” FAILED on ${by}: ${r.error || 'no handoff came back'}`); t.failedBefore = { at: new Date().toISOString(), engine: (r.engine || '') + ' on ' + by, error: String(r.error || '').slice(0, 300) }; }
  t.remote = { ...(t.remote || {}), done: true };
  writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id });
  if (t.status === 'done' && p.auto && store.get().settings.features.autoRun) startReady(p);
}
// ---- Pause, then Continue / Configure ----
// Pause: nothing new starts, and steps that are running stop where they are (on this computer or another one).
// While paused you can change anything: move a step to another computer, add a branch, send it back through a check.
// Continue (or Configure, when it isn't paused) checks the whole board, then sends out the changes: a step that now
// belongs on a different computer is stopped where it was and picked up there from where it got to.
let remoteCtl = null; export const setRemoteCtl = (o) => { remoteCtl = o; };
export function pauseFlow(userId, pid) {
  const p = get(userId, pid); if (!p) return { error: 'Project not found.' };
  p.paused = true; let held = 0;
  for (const t of p.tasks) {
    if (!['running', 'queued'].includes(t.status)) continue;
    if (t.remote && !t.remote.done && remoteCtl) { remoteCtl.hold(t.remote.job, true); t.held = true; held++; continue; }
    const run = t.runId && store.get().runs.find((r) => r.id === t.runId);
    if (run && run.status === 'queued') { engines.stop(run.id, userId); t.status = 'todo'; continue; }
    if (t.runId && engines.pause(t.runId, true)) { t.held = true; held++; }
  }
  memoryLog(p, `Paused the workflow${held ? ` (${held} step${held === 1 ? '' : 's'} stopped where they were)` : ''}.`);
  writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id }); return { ok: true, held };
}
export function checkFlow(userId, p) {
  const errs = []; const devs = remoteCtl ? remoteCtl.devices() : [];
  for (const t of p.tasks) {
    if (t.kind === 'approve') continue;
    if (!t.device) { if (!engines.valid(t.engine, userId)) errs.push(`“${t.title}”: its AI isn’t connected on this computer.`); continue; }
    const d = devs.find((x) => x.id === t.device);
    if (!d) errs.push(`“${t.title}”: that computer isn’t in your Milo network any more.`);
    else if (!d.online) errs.push(`“${t.title}”: ${d.name} is off right now.`);
    else if (!d.takesFromMe) errs.push(`“${t.title}”: ${d.name} hasn’t allowed this computer to send it work.`);
    else if (t.rengine && !(d.ais || []).some((a) => a.id === t.rengine)) errs.push(`“${t.title}”: ${t.rengineName || 'its AI'} isn’t on ${d.name}.`);
  }
  for (const t of p.tasks) if (wouldLoop(p, t.id, t.dependsOn || [])) errs.push(`“${t.title}”: the steps go round in a loop.`);
  return errs;
}
export function configureFlow(userId, pid) {
  const p = get(userId, pid); if (!p) return { error: 'Project not found.' };
  const errs = checkFlow(userId, p); if (errs.length) return { error: 'Fix these first:\n' + errs.slice(0, 6).join('\n'), problems: errs };
  p.paused = false; p.dirty = false; let moved = 0, resumed = 0, started = 0;
  for (const t of p.tasks) {
    const live = ['running', 'queued'].includes(t.status); if (!live) { delete t.held; continue; }
    const now = t.device || ''; const was = t.ranOn || '';
    if (now !== was) { // it belongs somewhere else now: stop it where it is, pick it up there
      const where = was ? (t.remote && t.remote.to) || 'another computer' : 'this computer';
      if (t.remote && !t.remote.done && remoteCtl) { remoteCtl.cancel(t.remote.job); t.remote.done = true; }
      else if (t.runId) { const old = t.runId; t.runId = null; engines.pause(old, false); engines.stop(old, userId); }
      t.status = 'todo'; t.resume = `on ${where}`; delete t.held; moved++;
    } else if (t.held) { if (t.remote && !t.remote.done && remoteCtl) remoteCtl.hold(t.remote.job, false); else if (t.runId) engines.pause(t.runId, false); delete t.held; resumed++; }
  }
  for (const t of p.tasks) { if (t.status !== 'todo' || !depsDone(p, t)) continue; const r = runTask(userId, pid, t.id); if (!r.error) started++; }
  memoryLog(p, `Continued the workflow: ${[moved && `${moved} moved`, resumed && `${resumed} carried on`, started && `${started} started`].filter(Boolean).join(', ') || 'nothing to change'}.`);
  writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id }); return { ok: true, moved, resumed, started };
}
export function startReady(p) {
  if (p.paused) return;
  for (const t of p.tasks) if (t.status === 'todo' && depsDone(p, t) && t.dependsOn.length) runTask(p.userId, p.id, t.id);
}

// ---------- workflow editing (the node board in each project) ----------
function wouldLoop(p, tid, deps) {
  // true if any dep can already reach tid by following dependsOn backwards from the dep
  const seen = new Set(); const stack = [...deps];
  while (stack.length) { const d = stack.pop(); if (d === tid) return true; if (seen.has(d)) continue; seen.add(d); const x = p.tasks.find((y) => y.id === d); if (x) stack.push(...x.dependsOn); }
  return false;
}

// You've read a step someone else wrote and it's fine to run.
export function trustTask(userId, pid, tid) {
  const p = get(userId, pid); if (!p) return { error: 'Project not found.' };
  const t = p.tasks.find((x) => x.id === tid); if (!t) return { error: 'Step not found.' };
  delete t.fromOutside; store.log(userId, 'project', `${p.name}: OK’d “${t.title}” to run`); store.save(); events.emit(userId, 'project', { id: p.id }); return { ok: true };
}
// Out of usage with one AI (or want another): every step that isn't done yet moves to a different AI. The new AI
// reads the project memory, the handoffs and the files, so it carries on from where the last one stopped.
export function switchEngine(userId, pid, engine) {
  const p = get(userId, pid); if (!p) return { error: 'Project not found.' };
  if (!engines.valid(engine, userId)) return { error: 'That AI isn’t connected.' };
  let changed = 0; const was = new Set();
  for (const t of p.tasks) if (t.kind !== 'approve' && !['done', 'running', 'queued'].includes(t.status) && t.engine !== engine) { if (t.engine) was.add(engines.name(t.engine, userId)); t.engine = engine; if (!engines.isAgent(engine)) t.control = false; changed++; }
  if (changed) memoryLog(p, `Switched ${changed} remaining step${changed === 1 ? '' : 's'} to ${engines.name(engine, userId)}${was.size ? ' (from ' + [...was].join(', ') + ')' : ''}. Pick up from "Where we are" above.`);
  writeBoard(p); store.save(); events.emit(userId, 'project', { id: p.id });
  return { ok: true, changed };
}
export function updateTask(userId, pid, tid, body) {
  const p = get(userId, pid); if (!p) return { error: 'Project not found.' };
  if (!('x' in body && Object.keys(body).length <= 2)) p.dirty = true; // moving a step around isn't an edit to dispatch
  const t = p.tasks.find((x) => x.id === tid); if (!t) return { error: 'Step not found.' };
  if (body.fromOutside && (typeof body.goal === 'string' || typeof body.title === 'string')) t.fromOutside = String(body.fromOutside).slice(0, 60);
  if ('x' in body && 'y' in body && Number.isFinite(+body.x) && Number.isFinite(+body.y)) { t.x = Math.round(+body.x); t.y = Math.round(+body.y); }
  if (typeof body.title === 'string' && body.title.trim()) t.title = body.title.trim().slice(0, 120);
  if (typeof body.goal === 'string') t.goal = body.goal.trim();
  if (typeof body.icon === 'string') t.icon = body.icon.slice(0, 16);
  if (typeof body.engine === 'string' && t.kind !== 'approve') {
    if (!engines.valid(body.engine, userId)) return { error: 'That AI isn’t connected.' };
    t.engine = body.engine; if (!engines.isAgent(t.engine)) t.control = false;
  }
  if (body.swarm && t.kind !== 'approve') { const e = setSwarm(t, body.swarm, userId); if (e) return { error: e }; }
  if (body.review && t.kind !== 'approve') setReview(t, body.review, userId);
  if (typeof body.tool === 'string') t.tool = body.tool.slice(0, 30);
  if (typeof body.device === 'string' && t.kind !== 'approve') { t.device = body.device.slice(0, 40); t.rengine = t.device ? String(body.rengine || '').slice(0, 80) : ''; t.rengineName = t.device ? String(body.rengineName || '').slice(0, 80) : ''; } // run this step on another of your computers
  if (typeof body.effort === 'string') t.effort = ['quick', 'balanced', 'best'].includes(body.effort) ? body.effort : '';
  if (Array.isArray(body.dependsOn)) {
    const deps = [...new Set(body.dependsOn)].filter((d) => d !== tid && p.tasks.some((x) => x.id === d));
    if (wouldLoop(p, tid, deps)) return { error: 'That would make a loop. Steps can only flow forward.' };
    t.dependsOn = deps;
  }
  if (t.kind !== 'approve') try { fs.writeFileSync(path.join(p.dir, '01_tasks', 'cards', t.id + '.md'), card(p, t)); } catch {}
  writeBoard(p); store.save();
  if (!body.quiet) events.emit(userId, 'project', { id: p.id });
  return { task: t };
}

// Start every step that's ready, and keep going as each one hands off.
export function runWorkflow(userId, pid) {
  const p = get(userId, pid); if (!p) return { error: 'Project not found.' };
  p.auto = true; store.save();
  let started = 0; const errors = [];
  for (const t of p.tasks) {
    if (t.status !== 'todo' || !depsDone(p, t)) continue;
    const r = runTask(userId, pid, t.id);
    if (r.error) errors.push(`${t.title}: ${r.error}`); else started++;
  }
  if (!started && !errors.length) return { error: p.tasks.length ? 'Nothing is ready to start. Every step is done, running, or waiting on another step.' : 'Add a step first.' };
  return { started, errors };
}

// Ready-made workflows people can start from. Every step uses the AI they pick; they can change any step after.
export const TEMPLATES = {
  youtube: { name: 'YouTube channel', steps: [
    ['Find trending topics', 'Find 10 video ideas that are trending in this channel’s niche right now. Save them as a list with a one-line reason for each.', [], 'trend'],
    ['Write the script', 'Pick the best idea from the topic list and write a full video script with a strong hook in the first 10 seconds.', [0], 'write'],
    ['You approve the script', '', [1], 'you', 'approve'],
    ['Titles & thumbnail ideas', 'Write 5 title options and describe 3 thumbnail ideas for the approved script.', [2], 'image'],
    ['Shorts & captions', 'Turn the script into 3 short-video scripts (under 60 seconds) with captions.', [2], 'video'],
    ['Check everything', 'Read every output. Fix spelling, check facts, and list anything that still needs a human.', [3, 4], 'check'],
  ] },
  store: { name: 'Online store', steps: [
    ['Read new orders', 'Collect today’s new orders from the files in 04_refs and summarize them.', [], 'inbox'],
    ['Check stock', 'Compare orders with the stock list and flag anything running low.', [0], 'box'],
    ['Write product listings', 'Write or improve listings for every new or low-selling product: title, description, 5 bullet points and tags each.', [0], 'write', 'swarm'],
    ['Answer customers', 'Draft friendly replies to every customer question.', [0], 'chat'],
    ['You approve', '', [2, 3], 'you', 'approve'],
    ['Daily store report', 'Write a short report: orders, stock warnings, and what was done today.', [1, 4], 'report'],
  ] },
  business: { name: 'Business follow-ups', steps: [
    ['Collect new leads', 'Gather every new lead from the files in 04_refs into one list.', [], 'inbox'],
    ['Research each lead', 'For each lead, find who they are and what they likely need.', [0], 'search'],
    ['Write follow-ups', 'Write a short, friendly follow-up message for each lead.', [1], 'write'],
    ['You approve the messages', '', [2], 'you', 'approve'],
    ['Daily summary', 'Write a summary of today’s leads and which follow-ups are ready to send.', [3], 'report'],
  ] },
  simple: { name: 'Simple: research → write → check', steps: [
    ['Research', 'Research the topic in the brief and save your notes.', [], 'search'],
    ['Write it', 'Using the research notes, write the finished piece.', [0], 'write'],
    ['Check it', 'Check the writing for mistakes and make it clearer.', [1], 'check'],
  ] },
};

export function applyTemplate(userId, pid, key, engine) {
  const p = get(userId, pid); if (!p) return { error: 'Project not found.' };
  const tpl = TEMPLATES[key]; if (!tpl) return { error: 'Unknown template.' };
  if (!engines.valid(engine, userId)) return { error: 'Pick an AI that’s connected.' };
  const ids = []; const depth = [];
  const baseY = p.tasks.reduce((m, t) => Math.max(m, (t.y || 0) + 160), 0);
  const rowOf = {};
  tpl.steps.forEach(([title, goal, deps, icon, kind0], i) => {
    const kind = kind0 === 'swarm' ? 'task' : kind0;
    depth[i] = deps.length ? Math.max(...deps.map((d) => depth[d])) + 1 : 0;
    const row = rowOf[depth[i]] = (rowOf[depth[i]] ?? -1) + 1;
    const r = addTask(userId, pid, { title, goal, engine, icon, kind, swarm: kind0 === 'swarm' ? { on: true, helpers: 6 } : null, swarmSoft: true, dependsOn: deps.map((d) => ids[d]), x: 40 + depth[i] * 290, y: baseY + 40 + row * 150 });
    if (r.error) return;
    ids.push(r.task.id);
  });
  // centre each column vertically against the tallest one
  const cols = {}; tpl.steps.forEach((_, i) => { (cols[depth[i]] = cols[depth[i]] || []).push(ids[i]); });
  const tall = Math.max(...Object.values(cols).map((c) => c.length));
  for (const c of Object.values(cols)) { const off = (tall - c.length) * 75; for (const id of c) { const t = p.tasks.find((x) => x.id === id); if (t) t.y += off; } }
  store.save(); events.emit(userId, 'project', { id: p.id });
  return { added: ids.length };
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
