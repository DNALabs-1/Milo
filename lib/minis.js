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
  { name: 'Idea coach', icon: '💡', instructions: 'You help the user think through business ideas. Ask sharp questions, point out risks and the cheapest way to test the idea, and finish with 3 concrete next steps.' }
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
