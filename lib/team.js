// The AI team on a project: every AI its steps, checkers, chats and Minis use, what each one does there,
// and how much room each has left.
//  - Local models: no limit (they run on this computer).
//  - Plans (Claude Code, Codex, Gemini…): plans don't tell other apps what's left, so Milo watches. It counts
//    the AI time used in the plan's 5-hour window, and the first time the AI says "limit reached" it learns
//    roughly how much that plan allows. Until then it shows what's been used.
//  - API keys: money spent this month, against the monthly budget you set (if you set one).
import * as store from './store.js';
import * as engines from './engines.js';
import * as ai from './ai.js';

const LIMIT_RX = /(usage|rate|session|5-hour|weekly)\s*limit|limit (reached|exceeded)|quota|too many requests|429|resets? (at|in)\b/i;
const H5 = 5 * 3600e3;

function kindOf(id) {
  if (id.startsWith('ollama:')) return 'local';
  if (id.startsWith('key:')) return 'key';
  if (id.startsWith('cli:')) return 'cli';
  return 'plan';
}
const mins = (r) => (r.durationMs || 0) / 60000;

// When the AI's own message says when the limit lifts ("resets at 3pm", "try again in 2 hours",
// "resets in 45 minutes", "resets Monday 9am"), use that instead of guessing 5 hours.
export function resetAt(text, from = Date.now()) {
  const t = String(text || '');
  let m = /(?:reset|resets|try again|available again|back)\D{0,12}?in\s+(?:about\s+)?(\d+(?:\.\d+)?)\s*(h|hr|hrs|hours?|m|min|mins|minutes?)\b(?:\s*(?:and\s*)?(\d+)\s*(m|min|mins|minutes?)\b)?/i.exec(t);
  if (m) { const n = parseFloat(m[1]); let ms = /^h/i.test(m[2]) ? n * 3600e3 : n * 60e3; if (m[3]) ms += +m[3] * 60e3; return from + ms; }
  m = /(?:reset|resets|try again|available again|back)[\s,:]*(at|after|on)?\s*(?:(mon|tue|wed|thu|fri|sat|sun)\w*,?\s+)?(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/i.exec(t);
  if (m && (m[1] || m[4] || m[5])) {
    m = [m[0], m[2], m[3], m[4], (m[5] || '').replace(/\./g, '')];
    let hr = +m[2]; const min = +(m[3] || 0); const ap = (m[4] || '').toLowerCase();
    if (hr > 23 || min > 59) return null; if (ap === 'pm' && hr < 12) hr += 12; if (ap === 'am' && hr === 12) hr = 0;
    const d = new Date(from); d.setHours(hr, min, 0, 0);
    if (m[1]) { const want = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(m[1].toLowerCase().slice(0, 3)); while (d.getDay() !== want || d.getTime() <= from) d.setDate(d.getDate() + 1); }
    else if (d.getTime() <= from) d.setDate(d.getDate() + 1);
    if (d.getTime() - from > 8 * 86400e3) return null; return d.getTime();
  }
  return null;
}
const when = (ms) => { const d = new Date(ms); const today = new Date().toDateString() === d.toDateString(); return (today ? '' : d.toLocaleDateString([], { weekday: 'short' }) + ' ') + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };

export function health(userId, engine) {
  const db = store.get(); const k = kindOf(engine); const now = Date.now();
  const runs = db.runs.filter((r) => r.userId === userId && r.engine === engine && r.startedAt);
  if (k === 'local') return { kind: k, pct: 100, label: 'No limit · runs on this computer', tone: 'ok' };
  if (k === 'key') {
    const v = db.vault.find((x) => 'key:' + x.id === engine);
    const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
    const spent = runs.filter((r) => new Date(r.startedAt) >= month).reduce((a, r) => a + ((r.usage || {}).costUsd || 0), 0);
    const budget = Number(v && v.budget) || 0;
    if (budget) { const left = Math.max(0, 1 - spent / budget); return { kind: k, pct: Math.round(left * 100), label: `$${spent.toFixed(2)} of $${budget} this month`, tone: left < 0.15 ? 'bad' : left < 0.4 ? 'warn' : 'ok' }; }
    return { kind: k, pct: null, label: spent ? `$${spent.toFixed(2)} spent this month` : 'Pay as you go', tone: 'ok' };
  }
  // plans: learn the window from the times the AI said it hit its limit
  const hits = runs.filter((r) => r.status === 'failed' && LIMIT_RX.test(`${r.error || ''} ${r.summary || ''}`));
  const lastHit = hits.length ? hits[hits.length - 1] : null;
  const used = runs.filter((r) => now - new Date(r.startedAt).getTime() < H5).reduce((a, r) => a + mins(r), 0);
  if (lastHit) {
    const hitAt = new Date(lastHit.endedAt || lastHit.startedAt).getTime();
    const okSince = runs.some((r) => r.status === 'done' && new Date(r.startedAt).getTime() > hitAt);
    const said = resetAt(`${lastHit.error || ''} ${lastHit.summary || ''}`, hitAt);
    const back = said || hitAt + H5;
    if (now < back && !okSince) return { kind: k, pct: 0, label: `Limit reached · back ${said ? 'at' : 'about'} ${when(back)}`, tone: 'bad', backAt: new Date(back).toISOString() };
    const cap = runs.filter((r) => { const t = new Date(r.startedAt).getTime(); return t <= hitAt && hitAt - t < H5; }).reduce((a, r) => a + mins(r), 0);
    if (cap > 1) { const left = Math.max(0, 1 - used / cap); return { kind: k, pct: Math.round(left * 100), label: `About ${Math.round(left * 100)}% of this 5-hour window left`, tone: left < 0.15 ? 'bad' : left < 0.4 ? 'warn' : 'ok' }; }
  }
  return { kind: k, pct: null, label: used >= 1 ? `${Math.round(used)} min used in the last 5 hours` : 'Plenty of room right now', tone: 'ok', learning: true };
}

export function forProject(userId, pid) {
  const db = store.get(); const p = db.projects.find((x) => x.id === pid && x.userId === userId); if (!p) return { error: 'Project not found.' };
  const team = new Map();
  const add = (id, role) => { if (!id) return; if (id === 'auto') id = ai.best(userId, 'deep'); if (!id) return; const m = team.get(id) || { id, roles: [], runs: 0, minutes: 0, last: '' }; if (role && !m.roles.includes(role)) m.roles.push(role); team.set(id, m); };
  for (const t of p.tasks) {
    if (t.kind === 'approve') continue;
    add(t.engine, t.title);
    if (t.swarm && t.swarm.on) add(t.swarm.engine || t.engine, `Helps on “${t.title}”`);
    if (t.review && t.review.on) add(t.review.engine || t.engine, `Checks “${t.title}”`);
  }
  for (const c of db.chats.filter((c) => c.userId === userId && c.projectId === pid)) add(c.engine, 'Chats');
  for (const mi of (db.minis || []).filter((x) => x.userId === userId && x.projectId === pid)) add(mi.engine || 'auto', `Mini: ${mi.name}`);
  for (const r of db.runs.filter((r) => r.projectId === pid && r.userId === userId)) { add(r.engine); const m = team.get(r.engine); if (m) { m.runs++; m.minutes += mins(r); if (!m.last || r.startedAt > m.last) m.last = r.startedAt; } }
  const avail = new Set(engines.available(userId).map((e) => e.id));
  const list = [...team.values()].map((m) => ({ ...m, minutes: Math.round(m.minutes), name: engines.name(m.id, userId), kind: kindOf(m.id), connected: avail.has(m.id), health: health(userId, m.id) }));
  list.sort((a, b) => b.roles.length + b.runs - (a.roles.length + a.runs));
  const tools = (db.connections || []).filter((c) => c.enabled !== false).map((c) => c.name).slice(0, 12); // outside tools the AIs can use (Higgsfield, Tripo, Blender…)
  return { team: list, tools };
}
