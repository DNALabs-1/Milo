// Milo, the helper in the corner of every page. Two jobs:
//  ask()    answer questions about whatever page you're on (it gets the page's text as context)
//  assist() change a project's workflow from plain words: Milo proposes add / rename / retask / AI / swarm / remove,
//           you look at the list and press Apply. Nothing changes until you do.
// It uses your default AI (Settings › Account), whichever kind it is.
import * as level from './level.js';
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as engines from './engines.js';
import * as events from './events.js';
import * as projects from './projects.js';
import * as guide from './guide.js';

const ME = `You are Milo, the user's AI operator inside the Milo app (one place where all their AIs live and work: projects with workflows, AI agents and swarms, the Think Tank, chats, reports, routines, sync and phone access). Be warm, brief and practical.

Where things are in Milo (use this to answer "how do I…" and "where is…"):
- Sidebar: New chat, Project button, Home, Chats, Projects, Milo Minis, Studio, Think Tank, More (Workers, Reports, Usage, Playbook, Suggestions), Boards (+ makes one), Recent chats (⋯ to pin, rename, add to a project), Settings at the bottom.
- Header: what you're in (pencil renames it; in a chat: Add to project, Send to Think Tank; in a project: Think Tank session), Search (Ctrl+K), New tab, Web browser (in the Milo app; "Ask Milo about this page" or "Let Milo do it"), bell.
- Home: one Talk to Milo box; Talk mode button next to send.
- Projects: each is a folder with a workflow of steps, each step on an AI. Project page lists its chats and Minis. Projects › Bring projects in moves work from ChatGPT, Claude or Gemini.
- Milo Minis: little Milos for one job, own instructions/files, can run on a schedule, can belong to a project.
- Studio: deep research, hand-off tasks, photo finder, meeting notes, listen, make a tool, watchers, photo edit, video tools.
- Think Tank: several AIs pressure-test an idea, chat or project and return one report.
- Settings › Engines: connect AIs; "Find AIs on this computer" is a one-time read-only scan. Settings › Orb: sounds and the desktop orb. Settings › Updates & system: updates.
- Updates: the orb shows "Update" when a new version is ready; if AIs are working, Milo waits until they finish, then updates.
- Characters (Settings › Orb): the orb can be Byte (robot), Wisp, Nimbus (storm cloud), Blob or Sprout, or a custom character drawn by the user's AI from a description and optional reference photo.
- Cowork (sidebar): share projects, automations and Pods with other Milo users. Your Crew = people you've swapped Milo codes with. Share as a copy, or live with view, comment or edit access. Join with a share code (starts cw1.).
- Brains (sidebar): offline knowledge libraries on this computer (GitHub repos, websites, folders, notes). Milo searches them in every chat, offline too. "Suggest sources" finds free sources. Nothing goes into memory unless asked.
- Pods (sidebar): Personal On-Demand Software. Describe a game, tool, calculator, tracker, dashboard, quiz or visual and an AI builds it; it runs inside Milo. Change it by saying what to change.
- Automations (sidebar): a team of AIs on a schedule, on new files in a folder, or on Run.
- The orb itself can: check for updates ("check for updates"), run a check-up of every AI and connector ("run a diagnostic"), and quit Milo ("quit").
- Tours: How to use › Replay the tour / Tour of Settings. You can also offer to explain any part again.`;

function pick(userId) {
  const prof = store.get().profiles[userId] || {};
  const list = engines.available(userId);
  const pref = (prof.prefs || {}).defaultEngine;
  return (list.find((e) => e.id === pref) || list[0] || {}).id || '';
}
const hist = (userId) => { const db = store.get(); db.helper = db.helper || {}; return (db.helper[userId] = db.helper[userId] || { messages: [] }); };
const isText = (e) => !engines.isAgent(e) && !String(e).startsWith('cli:');
const dir = () => { const d = path.join(store.CHATS_DIR, '_milo'); fs.mkdirSync(d, { recursive: true }); return d; };

function run(userId, engine, system, user, title, done) {
  let full = '';
  const write = isText(engine) ? { system, messages: [{ role: 'user', content: user }], finish: (t) => { full = t; } } : null;
  const prompt = `${system}\n\nDo not create or change any files. Just reply.\n\n${user}`;
  engines.start({ userId, engine, cwd: dir(), prompt, write, title, web: !/workflow help/i.test(title), onDone: (r) => done(full || r.summary || '', r) });
}

export function history(userId) { return hist(userId).messages.slice(-30); }
export function clear(userId) { hist(userId).messages = []; store.save(); return { ok: true }; }

// What the person pointed at with "Point at something", in a line an AI can use.
function cleanTarget(t) {
  if (!t || typeof t !== 'object') return null;
  const c = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const o = { text: c(t.text, 300), label: c(t.label, 80), kind: c(t.kind, 30), step: c(t.step, 20), section: c(t.section, 80) };
  return o.text || o.step || o.label ? o : null;
}
const targetLine = (t) => t ? `They pointed at ${t.step ? `workflow step ${t.step}` : `this ${t.kind || 'part of the page'}`}${t.label ? ` (labelled “${t.label}”)` : ''}${t.section ? ` in the “${t.section}” section` : ''}${t.text ? `, which shows: “${t.text}”` : ''}. Their request is about that.` : '';

// Add a question and answer to the orb chat without asking an AI (used for things Milo handles itself).
export function note(userId, you, milo) {
  const h = hist(userId); const at = new Date().toISOString();
  h.messages.push({ role: 'you', text: you, at }, { role: 'milo', text: milo, guide: true, at }); store.save(); events.emit(userId, 'helper', { done: true });
}
export function ask(userId, body) {
  const text = String(body.text || '').trim().slice(0, 4000); if (!text) return { error: 'Type a question.' };
  const target = cleanTarget(body.target);
  const engine = pick(userId);
  const h = hist(userId);
  if (!engine) { // no AI yet: the built-in guide answers
    const g = guide.answer(text);
    h.messages.push({ role: 'you', text, at: new Date().toISOString(), page: String(body.page || ''), target });
    h.messages.push({ role: 'milo', text: g.text, actions: g.actions, guide: true, at: new Date().toISOString() });
    store.save(); events.emit(userId, 'helper', { done: true });
    return { ok: true, guide: true };
  }
  if (body.projectId && (body.change || (target && target.step))) return assist(userId, body.projectId, text, target);
  h.messages.push({ role: 'you', text, at: new Date().toISOString(), page: String(body.page || ''), target });
  const pending = { role: 'milo', text: '', pending: true, at: new Date().toISOString() };
  h.messages.push(pending); if (h.messages.length > 60) h.messages.splice(0, h.messages.length - 60);
  store.save();
  const recent = h.messages.slice(-9, -2).map((m) => `${m.role === 'you' ? 'User' : 'Milo'}: ${m.text}`).join('\n');
  const facts = guide.context(text + ' ' + (target ? target.text : ''));
  const user = `${facts ? `Facts about Milo that may help:\n${facts}\n\n` : ''}The user is on this page of the app: ${String(body.page || 'Home').slice(0, 80)}.\n${target ? targetLine(target) + '\n' : ''}What's on their screen right now:\n"""\n${String(body.pageText || '').slice(0, 3500)}\n"""\n${recent ? `Earlier in this conversation:\n${recent}\n` : ''}\nUser: ${text}\nReply as Milo in a few short sentences. If they want something done, say exactly where to click.`;
  run(userId, engine, ME + ' ' + level.rule(userId), user, 'Milo helper', (reply, r) => {
    pending.pending = false; pending.text = reply.trim() || (r.error ? 'I couldn’t answer that: ' + r.error : 'I’m not sure. Try asking another way.'); pending.error = !!r.error;
    store.save(); events.emit(userId, 'helper', { done: true });
  });
  events.emit(userId, 'helper', { pending: true });
  return { ok: true };
}

// ---------- changing a workflow with Milo ----------
function parse(text) {
  const s = String(text || '').replace(/```(?:json)?/gi, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}
export function assist(userId, pid, text, target) {
  const p = projects.get(userId, pid); if (!p) return { error: 'Project not found.' };
  const engine = pick(userId); if (!engine) return { error: 'Connect an AI first.' };
  const h = hist(userId);
  h.messages.push({ role: 'you', text, at: new Date().toISOString(), page: `Workflow · ${p.name}`, target: target || null });
  const pending = { role: 'milo', text: '', pending: true, at: new Date().toISOString(), projectId: p.id };
  h.messages.push(pending); store.save();
  const ais = engines.available(userId).map((e) => `${e.id} = ${e.name}`).join('; ');
  const steps = p.tasks.map((t) => ({ id: t.id, title: t.title, kind: t.kind === 'approve' ? 'your-ok' : 'step', ai: t.engine, goal: (t.goal || '').slice(0, 300), waitsFor: t.dependsOn, swarm: t.swarm && t.swarm.on ? t.swarm.helpers : 0, status: t.status }));
  const user = `The user is editing the workflow of the project "${p.name}". Current steps:\n${JSON.stringify(steps, null, 1)}\nAIs they can use: ${ais}\n${target ? targetLine(target) + '\n' : ''}\nThey said: "${text}"\n\nPropose the changes. Reply with ONLY JSON in exactly this shape:
{"say":"one or two friendly sentences about what you'd change","changes":[
 {"op":"add","title":"…","goal":"what the step should do, in plain words","ai":"<ai id, optional>","after":"<step id it should wait for, optional>","swarm":0},
 {"op":"rename","id":"T2","title":"…"},
 {"op":"retask","id":"T2","goal":"…"},
 {"op":"ai","id":"T2","ai":"<ai id>"},
 {"op":"swarm","id":"T2","helpers":6},
 {"op":"approve","title":"You approve …","after":"T3"},
 {"op":"remove","id":"T4"},
 {"op":"project-name","title":"…"}
]}
Only include changes they asked for or clearly need. Use existing step ids. Swarm helpers 0 means no swarm.`;
  run(userId, engine, ME, user, `Milo · workflow help · ${p.name}`, (reply, r) => {
    const j = parse(reply);
    pending.pending = false;
    if (!j || !Array.isArray(j.changes)) { pending.text = r.error ? 'I couldn’t do that: ' + r.error : (reply.trim().slice(0, 1500) || 'I didn’t catch that. Try saying it another way.'); pending.error = !j; }
    else {
      const ops = j.changes.filter((c) => c && ['add', 'rename', 'retask', 'ai', 'swarm', 'approve', 'remove', 'project-name'].includes(c.op)).slice(0, 20);
      pending.text = String(j.say || 'Here’s what I’d change.').slice(0, 800);
      pending.proposal = { id: store.id('pr_'), projectId: p.id, changes: ops.map((c) => ({ ...c, label: label(p, c, userId) })), applied: false };
    }
    store.save(); events.emit(userId, 'helper', { done: true });
  });
  events.emit(userId, 'helper', { pending: true });
  return { ok: true };
}
function label(p, c, userId) {
  const t = (id) => (p.tasks.find((x) => x.id === id) || {}).title || id;
  const ai = (id) => (id ? engines.name(id, userId) : '');
  switch (c.op) {
    case 'add': return `Add step “${c.title}”${c.after ? ` after “${t(c.after)}”` : ''}${c.ai ? ` · ${ai(c.ai)}` : ''}${c.swarm ? ` · swarm of ${c.swarm}` : ''}`;
    case 'approve': return `Add a stop for your OK${c.after ? ` after “${t(c.after)}”` : ''}`;
    case 'rename': return `Rename “${t(c.id)}” to “${c.title}”`;
    case 'retask': return `Change what “${t(c.id)}” does: ${String(c.goal || '').slice(0, 140)}`;
    case 'ai': return `Give “${t(c.id)}” to ${ai(c.ai)}`;
    case 'swarm': return Number(c.helpers) > 1 ? `Run “${t(c.id)}” as a swarm of ${c.helpers}` : `Stop running “${t(c.id)}” as a swarm`;
    case 'remove': return `Remove “${t(c.id)}”`;
    case 'project-name': return `Rename the project to “${c.title}”`;
  }
  return c.op;
}

export function apply(userId, proposalId, skip = []) {
  const m = hist(userId).messages.find((x) => x.proposal && x.proposal.id === proposalId);
  if (!m) return { error: 'That suggestion is gone. Ask Milo again.' };
  if (m.proposal.applied) return { error: 'Already applied.' };
  const p = projects.get(userId, m.proposal.projectId); if (!p) return { error: 'Project not found.' };
  const engine = pick(userId); const errs = []; let done = 0;
  m.proposal.changes.forEach((c, i) => {
    if (skip.includes(i)) return;
    let r = {};
    const exists = (id) => p.tasks.some((x) => x.id === id);
    if (c.op === 'add' || c.op === 'approve') {
      const after = c.after && exists(c.after) ? p.tasks.find((x) => x.id === c.after) : null;
      const sib = after ? p.tasks.filter((q) => q.dependsOn.includes(after.id)).length : 0;
      const x = after ? (after.x || 0) + 290 : 40 + p.tasks.length * 30, y = after ? (after.y || 0) + sib * 140 : 40;
      const ai = c.ai && engines.valid(c.ai, userId) ? c.ai : engine;
      r = projects.addTask(userId, p.id, { kind: c.op === 'approve' ? 'approve' : 'task', title: c.title || 'New step', goal: c.goal || '', engine: ai, dependsOn: after ? [after.id] : [], x, y, swarm: Number(c.swarm) > 1 ? { on: true, helpers: Number(c.swarm) } : null, swarmSoft: true });
    } else if (c.op === 'project-name') { const n = String(c.title || '').trim().slice(0, 80); if (n) p.name = n; else r = { error: 'No name given.' }; }
    else if (!exists(c.id)) r = { error: `${c.id} isn’t a step any more.` };
    else if (c.op === 'rename') r = projects.updateTask(userId, p.id, c.id, { title: String(c.title || ''), quiet: true });
    else if (c.op === 'retask') r = projects.updateTask(userId, p.id, c.id, { goal: String(c.goal || ''), quiet: true });
    else if (c.op === 'ai') r = projects.updateTask(userId, p.id, c.id, { engine: String(c.ai || ''), quiet: true });
    else if (c.op === 'swarm') r = projects.updateTask(userId, p.id, c.id, { swarm: { on: Number(c.helpers) > 1, helpers: Number(c.helpers) || 4 }, quiet: true });
    else if (c.op === 'remove') { projects.removeTask(userId, p.id, c.id); r = {}; }
    if (r && r.error) errs.push(`${c.label}: ${r.error}`); else done++;
  });
  m.proposal.applied = true; m.proposal.result = { done, errs };
  store.log(userId, 'project', `${p.name}: applied ${done} change${done === 1 ? '' : 's'} from Milo`);
  store.save(); events.emit(userId, 'project', { id: p.id }); events.emit(userId, 'helper', { done: true });
  return { ok: true, done, errs };
}
