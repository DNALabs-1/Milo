// What Milo knows right now, for "Hello Milo, what do you have today?", "How far did we get last night?",
// "Pull up this week's sales". A short, fresh summary handed to whichever AI is answering.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as projects from './projects.js';
import * as routines from './routines.js';
import * as pulse from './pulse.js';

const ago = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };

export function digest(userId) {
  const db = store.get(); const now = new Date();
  const lastEvening = new Date(now); lastEvening.setDate(now.getDate() - 1); lastEvening.setHours(18, 0, 0, 0);
  const ps = projects.list(userId);
  const lines = [`Right now it is ${now.toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`];
  if (!ps.length) lines.push('They have no projects in Milo yet.');
  for (const p of ps.slice(0, 15)) {
    const done = p.tasks.filter((t) => t.status === 'done').length;
    const running = p.tasks.filter((t) => t.status === 'running' || t.status === 'queued').map((t) => t.title);
    const needs = p.tasks.filter((t) => t.status === 'needs-check' || t.status === 'failed').map((t) => `${t.title} (${t.status === 'failed' ? 'failed' : 'needs their check'})`);
    const next = p.tasks.find((t) => t.status === 'todo');
    let rts = []; try { rts = routines.list(userId, p.id).filter((r) => r.enabled && r.next && new Date(r.next).toDateString() === now.toDateString()).map((r) => `${r.name} at ${new Date(r.next).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`); } catch {}
    const m = pulse.summary(p);
    lines.push(`Project “${p.name}”: ${done} of ${p.tasks.length} steps done${running.length ? `; working on: ${running.join(', ')}` : ''}${needs.length ? `; needs them: ${needs.join(', ')}` : ''}${next && !running.length ? `; next up: ${next.title}` : ''}${rts.length ? `; routines today: ${rts.join(', ')}` : ''}${m ? `; live numbers: ${m}` : ''}.`);
  }
  const night = db.runs.filter((r) => r.userId === userId && r.endedAt && new Date(r.endedAt) >= lastEvening && r.projectId && (r.status === 'done' || r.status === 'failed')).slice(0, 12);
  if (night.length) lines.push(`Finished since yesterday evening: ${night.map((r) => `${r.title} (${r.status}, ${ago(r.endedAt)})${r.summary ? ': ' + String(r.summary).replace(/\s+/g, ' ').slice(0, 160) : ''}`).join(' | ')}`);
  else lines.push('Nothing finished since yesterday evening.');
  const reports = [];
  for (const p of ps) { try { for (const f of fs.readdirSync(path.join(p.dir, '08_reports'))) if (/\.(md|html|pdf|csv)$/i.test(f)) { const st = fs.statSync(path.join(p.dir, '08_reports', f)); if (Date.now() - st.mtimeMs < 7 * 864e5) reports.push(`${p.name}: ${f}`); } } catch {} }
  if (reports.length) lines.push(`Reports from this week: ${reports.slice(0, 12).join(', ')}.`);
  const probs = (db.problems || []).filter((x) => x.userId === userId && x.status === 'open').slice(0, 5);
  if (probs.length) lines.push(`Open problems (things that failed): ${probs.map((x) => `${x.title} — ${x.why}`).join('; ')}`);
  return lines.join('\n');
}
