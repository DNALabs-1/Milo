// Automations: a small team of AIs that does a job on its own. Each automation is a project (so it has the
// same workflow board, AI team and audit loops) with a trigger: on a schedule, when files land in a folder,
// or only when you press Run. They live in your Milo folder under "Automations".
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as projects from './projects.js';
import * as routines from './routines.js';
import * as events from './events.js';
import * as ai from './ai.js';

// Starters: name, what it's for, trigger, steps [title, goal, deps, icon, review?]
export const STARTERS = {
  news: { name: 'Morning news brief', what: 'Every morning: finds today’s news on your topics and writes you a short brief.', trigger: { type: 'schedule', every: 'day', time: '07:30' },
    steps: [['Find today’s news', 'Search the web for the most important news from the last 24 hours on the topics in 00_brief/BRIEF.md. Save the best 8–12 items with links to 03_research/news.md.', [], 'search'],
      ['Write the brief', 'Turn 03_research/news.md into a short brief: 5 bullets that matter most, why each matters, then links. Save to 05_outputs/brief.md.', [1], 'write', true]] },
  inbox: { name: 'File sorter', what: 'When new files land in a folder: reads each one, writes a summary and suggests where it belongs.', trigger: { type: 'folder' },
    steps: [['Read the new files', 'Read every file listed in 00_brief/INBOX.md. For each one write what it is, who it’s from, dates, amounts and any action needed. Save to 05_outputs/new-files.md.', [], 'inbox', true],
      ['Suggest next steps', 'From 05_outputs/new-files.md, list what the owner should do, most urgent first. Save to 05_outputs/to-do.md.', [1], 'check']] },
  social: { name: 'Weekly social posts', what: 'Every Monday: writes a week of social posts and checks them before you see them.', trigger: { type: 'schedule', every: 'week', day: 1, time: '08:00' },
    steps: [['Plan the week', 'Plan 7 social posts for this week from 00_brief/BRIEF.md: topic, angle and platform for each. Save to 03_research/plan.md.', [], 'trend'],
      ['Write the posts', 'Write the 7 posts from 03_research/plan.md with hashtags and an image idea for each. Save to 05_outputs/posts.md.', [1], 'write', true]] },
  leads: { name: 'Lead follow-ups', what: 'Every weekday: drafts friendly follow-ups for leads that haven’t heard back.', trigger: { type: 'schedule', every: 'weekdays', time: '09:00' },
    steps: [['Find who needs a follow-up', 'Read the lead list in 00_brief/ (or the files listed there) and find everyone who hasn’t been contacted in 3+ days. Save the list to 03_research/follow-up.md.', [], 'inbox'],
      ['Draft the messages', 'Write a short, friendly follow-up for each person in 03_research/follow-up.md. Don’t send anything. Save to 05_outputs/drafts.md.', [1], 'write', true]] },
  watch: { name: 'Competitor watch', what: 'Every Friday: checks your competitors’ sites and tells you what changed.', trigger: { type: 'schedule', every: 'week', day: 5, time: '10:00' },
    steps: [['Check the competitors', 'Visit each competitor listed in 00_brief/BRIEF.md: prices, offers, new products, reviews. Save notes with links to 03_research/competitors.md.', [], 'search'],
      ['Write what changed', 'Compare with last week’s 05_outputs/changes.md if it exists, and write what changed and what to do about it. Save to 05_outputs/changes.md.', [1], 'report', true]] },
  blank: { name: 'My automation', what: 'Start empty and add your own steps.', trigger: { type: 'manual' }, steps: [] }
};

const home = (userId) => {
  const db = store.get(); const pref = ((db.profiles[userId] || {}).prefs || {}).home;
  const rw = db.folders.filter((f) => f.userId === userId && f.access === 'rw');
  const base = pref && rw.some((f) => pref === f.path || pref.startsWith(f.path + path.sep)) ? pref : (rw[0] || {}).path;
  if (!base) return null; const d = path.join(base, 'Automations'); fs.mkdirSync(d, { recursive: true }); return d;
};
export const list = (userId) => store.get().projects.filter((p) => p.userId === userId && !p.archived && p.kind === 'automation');

export function create(userId, b) {
  const st = STARTERS[b.starter] || STARTERS.blank;
  const parent = home(userId); if (!parent) return { error: 'Milo needs a folder it can write to first (Settings › Files & folders).' };
  const r = projects.create(userId, String(b.name || st.name).slice(0, 60), parent); if (r.error) return r;
  const p = r.project; p.kind = 'automation'; p.auto = true; p.about = st.what;
  if (b.about) { try { fs.appendFileSync(path.join(p.dir, '00_brief', 'BRIEF.md'), `\n\n## What this automation is for\n${String(b.about).slice(0, 3000)}\n`); } catch {} }
  const engine = ai.best(userId, 'agent') || ai.best(userId, 'deep');
  const checker = ai.ranked(userId, 'deep').map((x) => x.id).find((x) => x !== engine) || engine;
  const ids = [];
  for (const [title, goal, deps, icon, rev] of st.steps) {
    const t = projects.addTask(userId, p.id, { title, goal, engine, icon, dependsOn: deps.map((i) => ids[i - 1]).filter(Boolean), review: rev ? { on: true, rounds: 2, engine: checker } : undefined });
    if (t.task) ids.push(t.task.id);
  }
  setTrigger(userId, p.id, b.trigger || st.trigger);
  store.save(); return { id: p.id };
}

export function setTrigger(userId, pid, tr) {
  const p = projects.get(userId, pid); if (!p) return { error: 'Not found.' };
  tr = tr || {}; const type = ['schedule', 'folder', 'manual'].includes(tr.type) ? tr.type : 'manual';
  p.trigger = { type };
  p.routines = (p.routines || []).filter((r) => !r.fromTrigger);
  if (type === 'schedule') {
    p.trigger.every = tr.every; p.trigger.time = tr.time; p.trigger.day = tr.day;
    const r = { id: store.id('rt_'), fromTrigger: true, createdAt: new Date().toISOString(), every: routines.EVERY[tr.every] ? tr.every : 'day', time: /^\d{1,2}:\d{2}$/.test(String(tr.time || '')) ? String(tr.time).padStart(5, '0') : '09:00', day: Math.max(0, Math.min(6, Number(tr.day ?? 1))), enabled: true };
    r.name = routines.describe(r); r.next = routines.nextRun(r).toISOString(); p.routines.push(r); p.trigger.label = r.name;
  } else if (type === 'folder') {
    const f = String(tr.folder || '').trim(); const abs = f ? path.resolve(f) : '';
    const ok = abs && store.get().folders.some((x) => x.userId === userId && x.access !== 'off' && (abs === x.path || abs.startsWith(x.path + path.sep)));
    if (f && !ok) return { error: 'Pick a folder you’ve added in Settings › Files & folders.' };
    p.trigger.folder = abs; p.trigger.seen = abs ? snapshot(abs) : []; p.trigger.label = abs ? `When new files land in ${path.basename(abs)}` : 'Pick a folder to watch';
  } else p.trigger.label = 'Only when you press Run';
  store.save(); events.emit(userId, 'project', { id: p.id });
  return { ok: true, trigger: p.trigger };
}
const snapshot = (dir) => { try { return fs.readdirSync(dir).filter((f) => !f.startsWith('.')).slice(0, 2000); } catch { return []; } };

export function runNow(userId, pid, note) {
  const p = projects.get(userId, pid); if (!p) return { error: 'Not found.' };
  if (p.tasks.some((t) => ['running', 'queued'].includes(t.status))) return { error: 'It’s already running.' };
  for (const t of p.tasks) { t.status = 'todo'; delete t.runId; delete t.askedAt; }
  if (note) try { fs.writeFileSync(path.join(p.dir, '00_brief', 'INBOX.md'), note); } catch {}
  const r = projects.runWorkflow(userId, pid);
  p.lastRun = { at: new Date().toISOString(), note: r.error || `${r.started} step${r.started === 1 ? '' : 's'} started` }; store.save();
  events.emit(userId, 'project', { id: p.id });
  return r.error ? r : { ok: true, ...r };
}

// Folder triggers: checked every 30 seconds. New files start the automation, listed in 00_brief/INBOX.md.
export function tick() {
  for (const p of store.get().projects) {
    if (p.archived || p.kind !== 'automation' || !p.trigger || p.trigger.type !== 'folder' || !p.trigger.folder) continue;
    const now = snapshot(p.trigger.folder); const seen = new Set(p.trigger.seen || []);
    const fresh = now.filter((f) => !seen.has(f));
    if (!fresh.length) { if (now.length !== seen.size) { p.trigger.seen = now; store.save(); } continue; }
    if (p.tasks.some((t) => ['running', 'queued'].includes(t.status))) continue; // wait until the last run finishes
    p.trigger.seen = now;
    const note = `# New files\nThese files just arrived in ${p.trigger.folder}:\n${fresh.map((f) => '- ' + path.join(p.trigger.folder, f)).join('\n')}\n`;
    const r = runNow(p.userId, p.id, note);
    events.emit(p.userId, 'notice', { text: r.error ? `${p.name}: ${r.error}` : `${p.name} started: ${fresh.length} new file${fresh.length === 1 ? '' : 's'}.`, go: 'project/' + p.id });
  }
}
export function start() { setInterval(() => { try { tick(); } catch {} }, 30000); }
