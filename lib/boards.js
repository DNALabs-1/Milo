// "My tabs": custom pages people build inside Milo: dashboards, graphs, daily reports,
// checklists, notes, links and project cards. Everything is saved on this computer.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as engines from './engines.js';
import * as events from './events.js';

export const TYPES = ['stat', 'chart', 'report', 'note', 'checklist', 'links', 'project'];
export const METRICS = {
  runs_today: 'Runs today', running: 'Running right now', needs_check: 'Tasks that need a look', tasks_done_7d: 'Tasks done (7 days)',
  projects: 'Projects', tokens_7d: 'Tokens used (7 days)', hours_7d: 'Engine hours (7 days)'
};
export const SERIES = { runs_14d: 'Runs per day (14 days)', tokens_14d: 'Tokens per day (14 days)', tasks_by_status: 'Tasks by status', time_by_project: 'Time by project (30 days)', runs_by_engine: 'Runs by engine (30 days)' };

const list = () => { const db = store.get(); if (!db.boards) db.boards = []; return db.boards; };
const mine = (userId) => list().filter((b) => b.userId === userId);
export const get = (userId, id) => list().find((b) => b.id === id && b.userId === userId);
const clip = (v, n) => String(v == null ? '' : v).slice(0, n);

export function summaries(userId) { return mine(userId).map((b) => ({ id: b.id, name: b.name, icon: b.icon, count: b.widgets.length, home: !!b.home })); }

export function create(userId, name, icon) {
  const b = { id: store.id('b_'), userId, name: clip(name, 40).trim() || store.nextName('Board', list().filter((x) => x.userId === userId).map((x) => x.name)), icon: clip(icon, 4) || '◆', widgets: [], createdAt: new Date().toISOString() };
  list().push(b); store.save(); return b;
}

export function remove(userId, id) { const db = store.get(); db.boards = list().filter((b) => !(b.id === id && b.userId === userId)); store.save(); }

// Cleans a widget coming from the page or from an AI so only known shapes are stored.
export function clean(w) {
  if (!w || !TYPES.includes(w.type)) return null;
  const c = w.cfg || {};
  const out = { id: w.id && /^w_/.test(w.id) ? w.id : store.id('w_'), type: w.type, title: clip(w.title, 60), size: ['s', 'm', 'l'].includes(w.size) ? w.size : (w.type === 'chart' || w.type === 'report' ? 'm' : 's'), cfg: {} };
  if (w.type === 'stat') out.cfg = { source: c.source === 'manual' ? 'manual' : 'metric', metric: METRICS[c.metric] ? c.metric : 'runs_today', value: clip(c.value, 30), note: clip(c.note, 60) };
  if (w.type === 'chart') out.cfg = { kind: c.kind === 'bar' ? 'bar' : 'line', source: c.source === 'data' ? 'data' : 'metric', metric: SERIES[c.metric] ? c.metric : 'runs_14d', data: clip(c.data, 4000) };
  if (w.type === 'note') out.cfg = { text: clip(c.text, 4000) };
  if (w.type === 'checklist') out.cfg = { items: (Array.isArray(c.items) ? c.items : []).slice(0, 50).map((i) => ({ t: clip(typeof i === 'string' ? i : i.t, 120), done: !!(i && i.done) })).filter((i) => i.t) };
  if (w.type === 'links') out.cfg = { items: (Array.isArray(c.items) ? c.items : []).slice(0, 30).map((i) => ({ label: clip(i.label, 60), url: /^https?:\/\//.test(i.url || '') ? clip(i.url, 500) : '' })).filter((i) => i.url) };
  if (w.type === 'project') out.cfg = { projectId: clip(c.projectId, 40) };
  if (w.type === 'report') out.cfg = { prompt: clip(c.prompt, 2000), engine: clip(c.engine, 80), time: /^\d\d:\d\d$/.test(c.time || '') ? c.time : '', last: c.last && typeof c.last === 'object' ? { text: clip(c.last.text, 20000), at: clip(c.last.at, 40), runId: clip(c.last.runId, 40), error: !!c.last.error } : null, lastDay: clip(c.lastDay, 10) };
  return out;
}

export function update(userId, id, body) {
  const b = get(userId, id); if (!b) return { error: 'Tab not found.' };
  if ('name' in body) b.name = clip(body.name, 40).trim() || b.name;
  if ('icon' in body) b.icon = clip(body.icon, 4) || b.icon;
  if ('home' in body) b.home = !!body.home;
  if (Array.isArray(body.widgets)) {
    const old = new Map(b.widgets.map((w) => [w.id, w]));
    b.widgets = body.widgets.slice(0, 60).map((w) => {
      const c = clean(w); if (!c) return null;
      // A report's saved result can't be overwritten from the page.
      const prev = old.get(c.id); if (c.type === 'report' && prev && prev.type === 'report') { c.cfg.last = prev.cfg.last; c.cfg.lastDay = prev.cfg.lastDay; }
      return c;
    }).filter(Boolean);
  }
  store.save(); return { board: b };
}

// ---------- numbers ----------
const DAY = 86400000;
const dayKey = (t) => new Date(t).toISOString().slice(0, 10);
function metric(userId, key) {
  const db = store.get(); const now = Date.now();
  const runs = db.runs.filter((r) => r.userId === userId);
  const projs = db.projects.filter((p) => p.userId === userId && !p.archived);
  const tasks = projs.flatMap((p) => p.tasks);
  switch (key) {
    case 'runs_today': return runs.filter((r) => dayKey(r.createdAt) === dayKey(now)).length;
    case 'running': return runs.filter((r) => ['running', 'queued'].includes(r.status)).length;
    case 'needs_check': return tasks.filter((t) => ['needs-check', 'failed'].includes(t.status)).length;
    case 'tasks_done_7d': return tasks.filter((t) => t.status === 'done' && t.doneAt && now - new Date(t.doneAt) < 7 * DAY).length;
    case 'projects': return projs.length;
    case 'tokens_7d': return runs.filter((r) => now - new Date(r.createdAt) < 7 * DAY).reduce((a, r) => a + (r.usage.input || 0) + (r.usage.output || 0), 0);
    case 'hours_7d': return Math.round(runs.filter((r) => now - new Date(r.createdAt) < 7 * DAY).reduce((a, r) => a + (r.durationMs || 0), 0) / 36e5 * 10) / 10;
  }
  return 0;
}
function series(userId, key) {
  const db = store.get(); const now = Date.now();
  const runs = db.runs.filter((r) => r.userId === userId);
  if (key === 'runs_14d' || key === 'tokens_14d') {
    const out = [];
    for (let i = 13; i >= 0; i--) {
      const k = dayKey(now - i * DAY);
      const rs = runs.filter((r) => dayKey(r.createdAt) === k);
      out.push({ label: k.slice(5), value: key === 'runs_14d' ? rs.length : rs.reduce((a, r) => a + (r.usage.input || 0) + (r.usage.output || 0), 0) });
    }
    return out;
  }
  if (key === 'tasks_by_status') {
    const counts = {};
    for (const p of db.projects.filter((x) => x.userId === userId && !x.archived)) for (const t of p.tasks) counts[t.status] = (counts[t.status] || 0) + 1;
    return Object.entries(counts).map(([label, value]) => ({ label, value }));
  }
  if (key === 'time_by_project' || key === 'runs_by_engine') {
    const m = {};
    for (const r of runs.filter((x) => now - new Date(x.createdAt) < 30 * DAY)) {
      const k = key === 'runs_by_engine' ? (r.engineName || r.engine) : ((db.projects.find((p) => p.id === r.projectId) || {}).name || 'Chats');
      m[k] = (m[k] || 0) + (key === 'runs_by_engine' ? 1 : Math.round((r.durationMs || 0) / 60000));
    }
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([label, value]) => ({ label, value }));
  }
  return [];
}
function parseData(text) {
  return String(text || '').split('\n').map((l) => l.split(/[,\t;]/)).filter((p) => p.length >= 2 && p[0].trim()).slice(0, 60)
    .map((p) => ({ label: p[0].trim().slice(0, 20), value: Number(String(p[1]).replace(/[^0-9.\-]/g, '')) || 0 }));
}

// Board with live numbers filled in for the page.
export function view(userId, id) {
  const b = get(userId, id); if (!b) return null;
  const db = store.get();
  const widgets = b.widgets.map((w) => {
    const d = {};
    if (w.type === 'stat' && w.cfg.source === 'metric') d.value = metric(userId, w.cfg.metric);
    if (w.type === 'chart') d.points = w.cfg.source === 'data' ? parseData(w.cfg.data) : series(userId, w.cfg.metric);
    if (w.type === 'project') { const p = db.projects.find((x) => x.id === w.cfg.projectId && x.userId === userId); if (p) d.project = { id: p.id, name: p.name, tasks: p.tasks.length, done: p.tasks.filter((t) => t.status === 'done').length, running: p.tasks.filter((t) => ['running', 'queued'].includes(t.status)).length, attention: p.tasks.filter((t) => ['needs-check', 'failed'].includes(t.status)).length, recent: p.tasks.slice(-5).map((t) => ({ id: t.id, title: t.title, status: t.status })) }; }
    if (w.type === 'report') { const r = w.cfg.last && w.cfg.last.runId ? db.runs.find((x) => x.id === w.cfg.last.runId) : null; d.running = !!(r && ['running', 'queued'].includes(r.status)); d.engineName = w.cfg.engine ? engines.name(w.cfg.engine, userId) : ''; }
    return { ...w, data: d };
  });
  return { ...b, widgets };
}

// ---------- daily reports ----------
function context(userId) {
  const db = store.get();
  const projs = db.projects.filter((p) => p.userId === userId && !p.archived);
  const runs = db.runs.filter((r) => r.userId === userId && Date.now() - new Date(r.createdAt) < DAY);
  return `Milo status right now (${new Date().toLocaleString()}):
Projects:
${projs.map((p) => `- ${p.name}: ${p.tasks.filter((t) => t.status === 'done').length}/${p.tasks.length} tasks done; running: ${p.tasks.filter((t) => ['running', 'queued'].includes(t.status)).map((t) => t.title).join(', ') || 'none'}; needs a look: ${p.tasks.filter((t) => ['needs-check', 'failed'].includes(t.status)).map((t) => t.title).join(', ') || 'none'}`).join('\n') || '- none'}
Last 24 hours: ${runs.length} runs (${runs.filter((r) => r.status === 'done').length} done, ${runs.filter((r) => r.status === 'failed').length} failed).
Recent results:
${runs.slice(0, 8).map((r) => `- ${r.title}: ${r.status}${r.summary ? ' — ' + r.summary.slice(0, 200).replace(/\n/g, ' ') : ''}`).join('\n') || '- none'}`;
}

export function runReport(userId, boardId, wid) {
  const b = get(userId, boardId); if (!b) return { error: 'Tab not found.' };
  const w = b.widgets.find((x) => x.id === wid && x.type === 'report'); if (!w) return { error: 'Report not found.' };
  if (!w.cfg.prompt) return { error: 'Write what the report should cover first.' };
  const eng = w.cfg.engine && engines.valid(w.cfg.engine, userId) ? w.cfg.engine : (engines.available(userId)[0] || {}).id;
  if (!eng) return { error: 'Connect an engine first (Settings › Engines).' };
  const cwd = path.join(store.dataDir(), 'reports', b.id); fs.mkdirSync(cwd, { recursive: true });
  const ctx = context(userId);
  const ask = `${w.cfg.prompt}\n\nWrite the report now, in short plain language with clear headings or bullets. Reply with the report only.`;
  let full = '';
  const agent = engines.isAgent(eng) || eng.startsWith('cli:');
  if (agent) fs.writeFileSync(path.join(cwd, 'milo-status.md'), ctx);
  const run = engines.start({
    userId, engine: eng, cwd, title: `Report · ${w.title || b.name}`,
    prompt: agent ? `Read milo-status.md in this folder for the current state of my work. You may also use your own tools (like web search) if the report needs outside information. Don't change any files.\n\n${ask}` : ask,
    write: agent ? null : { system: 'You write short, useful daily reports for a busy business owner.\n\n' + ctx, messages: [{ role: 'user', content: ask }], finish: (t) => { full = t; } },
    onDone: (r) => {
      const bb = get(userId, boardId); const ww = bb && bb.widgets.find((x) => x.id === wid); if (!ww) return;
      ww.cfg.last = { text: (full || r.summary || (r.error ? 'The report didn’t finish: ' + r.error : 'No text came back.')).slice(0, 20000), at: new Date().toISOString(), runId: r.id, error: r.status !== 'done' };
      store.save(); events.emit(userId, 'board', { id: boardId });
    }
  });
  w.cfg.last = { ...(w.cfg.last || {}), runId: run.id };
  store.save();
  return { runId: run.id };
}

// Runs each scheduled report once a day after its time. Checked every minute.
export function tick() {
  const now = new Date();
  const hhmm = now.toTimeString().slice(0, 5);
  const today = dayKey(now.getTime() - now.getTimezoneOffset() * 60000);
  for (const b of list()) for (const w of b.widgets) {
    if (w.type !== 'report' || !w.cfg.time || !w.cfg.prompt) continue;
    if (w.cfg.lastDay === today || hhmm < w.cfg.time) continue;
    const u = store.get().users.find((x) => x.id === b.userId); if (!u || u.disabled) continue;
    w.cfg.lastDay = today; store.save();
    runReport(b.userId, b.id, w.id);
  }
}

// ---------- build with AI ----------
export function buildWithAI(userId, boardId, engine, text) {
  const b = get(userId, boardId); if (!b) return { error: 'Tab not found.' };
  if (!engines.valid(engine, userId)) return { error: 'Pick an engine that’s connected.' };
  text = clip(text, 1500).trim(); if (!text) return { error: 'Describe what you want on this board.' };
  const projs = store.get().projects.filter((p) => p.userId === userId && !p.archived).map((p) => `${p.id} = ${p.name}`).join(', ') || 'none';
  const spec = `You design tabs for Milo, an AI dashboard. Reply with ONLY a JSON object, no other text: {"widgets":[...]}.
Widget shapes (pick what fits the request; 3 to 10 widgets; size is "s", "m" or "l"):
- {"type":"stat","title":"…","size":"s","cfg":{"source":"metric","metric":one of ${JSON.stringify(Object.keys(METRICS))}}}  or {"type":"stat","title":"…","cfg":{"source":"manual","value":"…","note":"…"}}
- {"type":"chart","title":"…","size":"m","cfg":{"kind":"line" or "bar","source":"metric","metric":one of ${JSON.stringify(Object.keys(SERIES))}}}  or {"type":"chart","cfg":{"kind":"bar","source":"data","data":"label,value\\nlabel,value"}}
- {"type":"report","title":"…","size":"m","cfg":{"prompt":"what the daily report should cover","time":"07:00"}}
- {"type":"checklist","title":"…","cfg":{"items":[{"t":"…"}]}}
- {"type":"note","title":"…","cfg":{"text":"…"}}
- {"type":"links","title":"…","cfg":{"items":[{"label":"…","url":"https://…"}]}}
- {"type":"project","title":"…","cfg":{"projectId": one of: ${projs}}}
Use metric sources for anything Milo tracks. Use manual stats or data charts only as clearly-labelled placeholders the owner will fill in.
The owner wants: ${text}`;
  let full = '';
  const agent = engines.isAgent(engine) || engine.startsWith('cli:');
  const cwd = path.join(store.dataDir(), 'reports', b.id); fs.mkdirSync(cwd, { recursive: true });
  const run = engines.start({
    userId, engine, cwd, title: `Build tab · ${b.name}`,
    prompt: spec + '\n\nDon’t create or change any files. Just reply with the JSON.',
    write: agent ? null : { system: 'You output strict JSON only.', messages: [{ role: 'user', content: spec }], finish: (t) => { full = t; } },
    onDone: (r) => {
      const raw = full || r.summary || '';
      const m = raw.match(/\{[\s\S]*\}/);
      let added = 0;
      try {
        const j = JSON.parse(m ? m[0] : '{}');
        const bb = get(userId, boardId);
        for (const w of (j.widgets || []).slice(0, 12)) { const c = clean(w); if (c) { bb.widgets.push(c); added++; } }
        store.save();
      } catch {}
      events.emit(userId, 'board', { id: boardId, built: added, error: added ? '' : 'The engine didn’t send back a usable layout. Try again or pick another engine.' });
    }
  });
  return { runId: run.id };
}
