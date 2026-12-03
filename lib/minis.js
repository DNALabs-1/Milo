// Milo Minis: little Milos you set up for one job ("Flood quote writer", "Gold market watcher").
// Each has its own instructions, optional notes and files it knows, a starter list of things to ask,
// and an AI (by default the best one you have). Talking to a Mini is a normal chat that follows its instructions.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as chats from './chats.js';
import * as ai from './ai.js';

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
  const name = String(b.name || '').trim().slice(0, 40); if (!name) return { error: 'Give your Mini a name.' };
  const instructions = String(b.instructions || '').trim().slice(0, 6000); if (instructions.length < 10) return { error: 'Tell your Mini what it does, in a sentence or two.' };
  let m = id ? get(userId, id) : null;
  if (!m) { m = { id: store.id('mn_'), userId, at: new Date().toISOString() }; all().push(m); }
  let folder = String(b.folder || '').trim();
  if (folder) { folder = path.resolve(folder); const ok = store.get().folders.some((f) => f.userId === userId && f.access !== 'off' && (folder === f.path || folder.startsWith(f.path + path.sep))); if (!ok || !fs.existsSync(folder)) return { error: 'Its folder must be one you’ve added in Files & folders.' }; }
  Object.assign(m, { name, icon: String(b.icon || '✨').slice(0, 4), instructions, notes: String(b.notes || '').slice(0, 20000), folder, engine: b.engine || 'auto', starters: String(b.starters || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 6), web: b.web !== false, updatedAt: new Date().toISOString() });
  store.save(); return { ok: true, id: m.id };
}
export function remove(userId, id) { const db = store.get(); db.minis = all().filter((m) => !(m.id === id && m.userId === userId)); store.save(); return { ok: true }; }

// A new chat with this Mini.
export function chat(userId, id, text) {
  const m = get(userId, id); if (!m) return { error: 'Mini not found.' };
  const engine = ai.best(userId, m.folder ? 'agent' : 'deep', m.engine) || ai.best(userId, 'deep', m.engine);
  if (!engine) return { error: 'Connect an AI first.' };
  const c = chats.create(userId, engine, null);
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
