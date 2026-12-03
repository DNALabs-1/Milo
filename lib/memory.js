// Milo memory: what Milo knows about you, used by every AI you talk to through Milo.
// It learns from what you say ("remember that…", and lasting facts from your chats), and you can see,
// edit and delete every line in Settings › Memory, or turn it off. It never keeps passwords, card or
// account numbers, or health details. Everything stays on your computer.
import * as store from './store.js';

const BLOCK = /\b(password|passcode|pin code|ssn|social security|credit card|card number|cvv|bank account|routing number|iban|diagnos\w*|medication|prescription|therapy|illness|disease)\b/i;
const all = () => { const db = store.get(); if (!db.memory) db.memory = []; return db.memory; };
export const on = (userId) => ((((store.get().profiles[userId] || {}).prefs) || {}).memory !== false);
export const list = (userId) => all().filter((m) => m.userId === userId);

export function add(userId, text, source = 'you') {
  text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (text.length < 4) return { error: 'Write a little more.' };
  if (BLOCK.test(text)) return { error: 'Milo doesn’t keep passwords, account numbers or health details in memory.' };
  const low = text.toLowerCase();
  if (list(userId).some((m) => m.text.toLowerCase() === low)) return { ok: true, dup: true };
  const m = { id: store.id('m_'), userId, text, source, at: new Date().toISOString() };
  all().push(m); if (all().length > 2000) all().shift();
  store.save(); return { ok: true, memory: m };
}
export function update(userId, id, text) { const m = all().find((x) => x.id === id && x.userId === userId); if (!m) return { error: 'Not found.' }; if (BLOCK.test(text)) return { error: 'Milo doesn’t keep that kind of detail.' }; m.text = String(text).trim().slice(0, 300); store.save(); return { ok: true }; }
export function remove(userId, id) { const db = store.get(); db.memory = all().filter((x) => !(x.id === id && x.userId === userId)); store.save(); return { ok: true }; }
export function clear(userId) { const db = store.get(); db.memory = all().filter((x) => x.userId !== userId); store.save(); return { ok: true }; }

// The lines every AI gets.
export function context(userId) {
  if (!on(userId)) return '';
  const ms = list(userId).slice(-60);
  return ms.length ? `\nWhat you know about this user (from Milo memory; use it when it helps, don't repeat it back):\n${ms.map((m) => '- ' + m.text).join('\n')}` : '';
}

// "Remember that I…" / "remember: …" in anything they say to Milo.
export function catchRemember(userId, text) {
  const m = String(text || '').match(/\bremember(?: that|:)?\s+(.{4,280})/i);
  if (m && on(userId)) return add(userId, m[1].replace(/[.!]+$/, ''), 'you');
  return null;
}

// Every few messages, a quick AI pass picks out lasting facts the person said about themselves.
const lastLearn = new Map();
export function learn(userId, chat, ai) {
  if (!on(userId)) return;
  const mine = chat.messages.filter((m) => m.role === 'you');
  const done = lastLearn.get(chat.id) || 0;
  if (mine.length - done < 4) return;
  lastLearn.set(chat.id, mine.length);
  const said = mine.slice(-8).map((m) => '- ' + m.text.slice(0, 500)).join('\n');
  const known = list(userId).slice(-40).map((m) => '- ' + m.text).join('\n');
  ai.run(userId, { need: 'fast', kind: 'memory', web: false, readOnly: true, title: 'Milo memory',
    system: 'You pick out lasting facts a person said about themselves, their work, businesses, people, preferences and plans. Reply with JSON only.',
    prompt: `Here is what the user said recently:\n${said}\n\nAlready known:\n${known || '(nothing)'}\n\nReply with a JSON array of up to 5 short new facts worth remembering for months (written like "Owns a flood barrier company in Tampa"). Skip anything temporary, anything already known, and never include passwords, account numbers or health details. Reply [] if nothing.` })
    .then((r) => { const arr = ai.json(r.text); if (Array.isArray(arr)) for (const f of arr.slice(0, 5)) if (typeof f === 'string') add(userId, f, 'learned'); })
    .catch(() => {});
}
