// Milo Minis: little Milos you set up for one job ("Flood quote writer", "Gold market watcher").
// Each has its own instructions, optional notes and files it knows, a starter list of things to ask,
// and an AI (by default the best one you have). Talking to a Mini is a normal chat that follows its instructions.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as chats from './chats.js';
import * as ai from './ai.js';
import * as push from './push.js';
import * as home from './home.js';

const all = () => { const db = store.get(); if (!db.minis) db.minis = []; return db.minis; };
export const list = (userId) => all().filter((m) => m.userId === userId);
export const get = (userId, id) => all().find((m) => m.id === id && m.userId === userId);

export const STARTERS = [
  { name: 'Quote writer', icon: '🧾', instructions: 'You write clear, professional customer quotes. Ask for the job details you need (measurements, materials, location), then produce a quote with line items, totals, timeline and terms. Keep the tone friendly and confident.' },
  { name: 'Market watcher', icon: '📈', instructions: 'You follow a market for the user. Look up the latest news and prices on the web, explain what moved and why in plain words, and flag risks. Never tell them to buy or sell; give the facts they need to decide.' },
  { name: 'Social post maker', icon: '📣', instructions: 'You write short social posts in the user’s voice for their business. Offer 3 options each time: one punchy, one friendly, one informative. Include a call to action and a few relevant hashtags.' },
  { name: 'Email helper', icon: '✉️', instructions: 'You draft and reply to emails. Keep them short, clear and polite, match the tone of the email you were given, and always end with a clear next step.' },
  { name: 'Idea Farming', icon: '🌱', instructions: 'You farm ideas with the user. Start by asking what they care about, what they are good at and what they have to work with. Then grow ideas: spin out 5 fresh ones, pick the strongest, poke holes in it, find the cheapest way to test it this week, and finish with 3 concrete next steps. Keep a running list of every idea so none get lost.' },
  { name: 'Content planner', icon: '🗓️', instructions: 'You plan content for the user’s business. Build a weekly calendar of posts, short videos and emails, each with a hook, the main point, and a call to action. Reuse one idea across platforms.' },
  { name: 'Video script writer', icon: '🎬', instructions: 'You write short video scripts (15 to 90 seconds) for YouTube, TikTok and Reels: a hook in the first 2 seconds, the main beats, on-screen text, and a call to action. Offer 2 versions.' },
  { name: 'Research assistant', icon: '🔎', instructions: 'You research anything on the web for the user and come back with a short, sourced answer: the key facts, what the sources disagree on, and what to do with it. Always list your sources.' },
  { name: 'Customer reply helper', icon: '💬', instructions: 'You help answer customers: reviews, texts, emails and complaints. Stay calm, warm and short, fix the problem, and suggest what to offer when something went wrong.' },
  { name: 'Sales follow-up', icon: '🤝', instructions: 'You help close deals. Write follow-ups for quotes that went quiet, handle objections, and suggest the best time and channel to reach out. Never pushy; always helpful.' },
  { name: 'Meeting prep', icon: '📋', instructions: 'You prepare the user for meetings: who they are meeting, what that person or company cares about (look it up), 5 smart questions to ask, and the one outcome to aim for.' },
  { name: 'Code buddy', icon: '🧑‍💻', instructions: 'You help with code in the user’s project folder: explain what files do in plain words, find bugs, and make small careful changes. Always say what you changed and why.' },
  { name: 'Learning tutor', icon: '🎓', instructions: 'You teach the user anything step by step, like a patient tutor. Explain simply, check understanding with a quick question, and build up from there. Use real examples from their work.' },
  { name: 'Daily planner', icon: '☀️', instructions: 'You plan the user’s day. Ask what is on their plate, sort it by what matters most, block out time, and keep them honest about what can wait. End with the top 3 for today.' },
  { name: 'Finance helper', icon: '💵', instructions: 'You help with business numbers: pricing, margins, simple budgets and cash flow. Explain in plain words and show the math. You are not a licensed advisor and say so when it matters.' },
  { name: 'Hiring helper', icon: '🧑‍🔧', instructions: 'You help hire people: write the job post, the interview questions, and a simple scorecard. Flag anything that could be unfair or illegal to ask.' }
];

export function save(userId, b, id) {
  const name = String(b.name || '').trim().slice(0, 40) || (id && get(userId, id) ? get(userId, id).name : store.nextName('Mini', all().filter((x) => x.userId === userId).map((x) => x.name)));
  const instructions = String(b.instructions || '').trim().slice(0, 6000); if (instructions.length < 10) return { error: 'Tell your Mini what it does, in a sentence or two.' };
  let m = id ? get(userId, id) : null;
  if (!m) { m = { id: store.id('mn_'), userId, at: new Date().toISOString() }; all().push(m); }
  let folder = String(b.folder || '').trim();
  if (folder) { folder = path.resolve(folder); const ok = store.get().folders.some((f) => f.userId === userId && f.access !== 'off' && (folder === f.path || folder.startsWith(f.path + path.sep))); if (!ok || !fs.existsSync(folder)) return { error: 'Its folder must be one you’ve added in Files & folders.' }; }
  m.schedule = sched(b, m.schedule);
  const pid = String(b.projectId || ''); m.projectId = pid && store.get().projects.some((x) => x.id === pid && x.userId === userId && !x.archived) ? pid : null;
  if ('workflow' in b) m.workflow = /^[wp]:[\w-]+$/.test(String(b.workflow)) ? String(b.workflow) : '';
  if (b.look) { const [c, col] = String(b.look).split(':'); m.look = { c: Number(c) || 0, col: Number(col) || 0 }; }
  Object.assign(m, { name, icon: String(b.icon || '✨').slice(0, 4), instructions, notes: String(b.notes || '').slice(0, 20000), folder, engine: b.engine || 'auto', starters: String(b.starters || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 6), web: b.web !== false, updatedAt: new Date().toISOString() });
  store.save();
  // a readable copy in Milo folder › Minis › <name>
  { const d = home.place(userId, 'Minis', m.name, true); if (d) try { fs.writeFileSync(path.join(d, 'INSTRUCTIONS.md'), `# ${m.name}\n\n${m.instructions}\n${m.notes ? `\n## Notes\n\n${m.notes}\n` : ''}`); m.dir = d; store.save(); } catch {} }
  return { ok: true, id: m.id };
}
// ---------- Minis that run on their own ----------
// "Every weekday at 8:00, write my morning sales follow-ups." Each run is a normal chat with the Mini, and Milo
// taps you (orb, bell, phone) when it's done.
const EVERY = ['hour', 'day', 'weekdays', 'week', 'month'];
function sched(b, old) {
  const on = b.schedOn === true || b.schedOn === 'on' || b.schedOn === '1';
  const task = String(b.schedTask || '').trim().slice(0, 2000);
  if (!on) return old ? { ...old, on: false } : null;
  const every = EVERY.includes(b.schedEvery) ? b.schedEvery : 'day';
  const time = /^\d{1,2}:\d{2}$/.test(String(b.schedTime || '')) ? b.schedTime : '08:00';
  const day = Math.max(0, Math.min(6, Number(b.schedDay) || 1));
  const s = { on: true, every, time, day, task: task || 'Do your job for today and tell me what you did.', last: old && old.last || '' };
  s.next = nextRun(s, Date.now());
  return s;
}
export function nextRun(s, from) {
  const [hh, mm] = s.time.split(':').map(Number);
  if (s.every === 'hour') { const d = new Date(from); d.setMinutes(mm, 0, 0); if (d.getTime() <= from) d.setHours(d.getHours() + 1); return d.getTime(); }
  const d = new Date(from); d.setHours(hh, mm, 0, 0); if (d.getTime() <= from) d.setDate(d.getDate() + 1);
  for (let i = 0; i < 40; i++) {
    const wd = d.getDay();
    if (s.every === 'day' || (s.every === 'weekdays' && wd > 0 && wd < 6) || (s.every === 'week' && wd === s.day) || (s.every === 'month' && d.getDate() === 1)) break;
    d.setDate(d.getDate() + 1);
  }
  return d.getTime();
}
export function runNow(userId, id) {
  const m = get(userId, id); if (!m) return { error: 'Mini not found.' };
  const task = (m.schedule && m.schedule.task) || 'Do your job for today and tell me what you did.';
  const r = chat(userId, id, task); if (r.error) return r;
  const c = chats.get ? chats.get(userId, r.id) : null; if (c) { c.title = `⏰ ${m.name} · ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`; store.save(); }
  if (m.workflow) import('./studioflows.js').then((sf) => { const [k, ref] = m.workflow.split(':'); const w = sf.runFor(userId, { workflow: k === 'w' ? ref : '', preset: k === 'p' ? ref : '', name: `${m.name} · ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`, brief: `${m.instructions}\n\n${m.notes || ''}\n\n${task}`, link: { forMini: m.id } }); if (w && w.id) { m.lastFlow = w.id; store.save(); } }).catch(() => {}); // its workflow runs on the schedule too
  if (m.schedule) { m.schedule.last = new Date().toISOString(); store.save(); }
  push.notify(userId, `${m.name} ran its job`, String(task).slice(0, 120), 'chats/' + r.id);
  return r;
}
export function start() {
  setInterval(() => {
    for (const m of all()) {
      const s = m.schedule; if (!s || !s.on || !s.next || s.next > Date.now()) continue;
      s.next = nextRun(s, Date.now() + 60000); store.save();
      try { runNow(m.userId, m.id); } catch {}
    }
  }, 30000);
}
export function remove(userId, id) { const db = store.get(); db.minis = all().filter((m) => !(m.id === id && m.userId === userId)); store.save(); return { ok: true }; }

// A new chat with this Mini.
export function chat(userId, id, text) {
  const m = get(userId, id); if (!m) return { error: 'Mini not found.' };
  const engine = ai.best(userId, m.folder ? 'agent' : 'deep', m.engine) || ai.best(userId, 'deep', m.engine);
  if (!engine) return { error: 'Connect an AI first.' };
  const c = chats.create(userId, engine, m.projectId || null);
  c.miniId = m.id; c.title = `${m.icon} ${m.name}`; store.save();
  if (text) chats.send(userId, c.id, text);
  return { ok: true, id: c.id };
}

// What the Mini adds to the chat's instructions.
export function system(userId, c) {
  const m = c && c.miniId ? get(userId, c.miniId) : null; if (!m) return '';
  return `\n\nYou are "${m.name}", one of the user's Milo Minis. Your job:\n${m.instructions}${m.notes ? `\n\nWhat you know (from the user):\n${m.notes}` : ''}${m.folder ? `\n\nYour files are in ${m.folder}. Read them when they help. Don't change them unless asked.` : ''}`;
}
export const folderOf = (userId, c) => { const m = c && c.miniId ? get(userId, c.miniId) : null; return m && m.folder ? m.folder : ''; };
