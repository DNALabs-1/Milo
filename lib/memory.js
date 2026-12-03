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

// Milo learns as you talk. Every couple of messages (and right away when you correct it) a quick AI pass:
//  - adds lasting facts worth knowing,
//  - fixes a memory you just corrected ("no, it's actually…"),
//  - and when something you said clashes with a memory but you didn't say to change it, asks you first.
import * as events from './events.js';
const asks = () => { const db = store.get(); if (!db.memoryAsk) db.memoryAsk = []; return db.memoryAsk; };
export const pending = (userId) => asks().filter((a) => a.userId === userId);
export function answer(userId, id, yes) {
  const a = asks().find((x) => x.id === id && x.userId === userId); if (!a) return { error: 'Not found.' };
  if (yes) { const m = all().find((x) => x.id === a.memId && x.userId === userId); if (m) { m.text = a.next; m.source = m.source || 'learned'; m.at = new Date().toISOString(); } else add(userId, a.next, 'learned'); }
  const db = store.get(); db.memoryAsk = asks().filter((x) => x !== a); store.save(); return { ok: true };
}
const CORRECT = /\b(actually|that'?s (wrong|not right|incorrect)|not true|no,? (i|it|we|my)|i meant|correction|you('| a)re wrong|update (that|your memory)|i (don'?t|no longer)|not anymore|changed? (my|our|to))\b/i;
const lastLearn = new Map();
export function learn(userId, chat, ai) {
  if (!on(userId)) return;
  const mine = chat.messages.filter((m) => m.role === 'you');
  const done = lastLearn.get(chat.id) || 0;
  const corrected = mine.length && CORRECT.test(mine[mine.length - 1].text || '');
  if (!corrected && mine.length - done < 2) return;
  lastLearn.set(chat.id, mine.length);
  const convo = chat.messages.slice(-10).map((m) => (m.role === 'you' ? 'USER: ' : 'MILO: ') + String(m.text || '').slice(0, 600)).join('\n');
  const known = list(userId).slice(-80);
  ai.run(userId, { need: 'fast', kind: 'memory', web: false, readOnly: true, title: 'Milo memory',
    system: 'You maintain a personal memory for an assistant. You only keep lasting, useful facts about the user: who they are, their work, businesses, people, tools, preferences, goals and plans. Reply with JSON only.',
    prompt: `Recent conversation:\n${convo}\n\nCurrent memory (id: text):\n${known.map((m) => `${m.id}: ${m.text}`).join('\n') || '(empty)'}\n\nReply with JSON: {"add": ["new lasting fact", ...], "fix": [{"id": "memory id", "text": "corrected fact"}], "ask": [{"id": "memory id", "text": "what the memory would become"}]}\n- add: up to 5 new facts the USER stated (not things Milo said), written like "Owns a flood barrier company in Tampa". Skip anything temporary or already known.\n- fix: when the user clearly corrected Milo or said a memory is wrong or out of date.\n- ask: when something the user said conflicts with a memory but they didn't say to change it.\nNever include passwords, account numbers or health details. Use empty arrays when nothing applies.` })
    .then((r) => {
      const j = ai.json(r.text) || {};
      for (const f of (Array.isArray(j.add) ? j.add : Array.isArray(j) ? j : []).slice(0, 5)) if (typeof f === 'string') add(userId, f, 'learned');
      for (const f of (Array.isArray(j.fix) ? j.fix : []).slice(0, 5)) if (f && f.id && typeof f.text === 'string') { const m = all().find((x) => x.id === f.id && x.userId === userId); if (m && !BLOCK.test(f.text)) { const was = m.text; m.text = f.text.trim().slice(0, 300); m.at = new Date().toISOString(); store.save(); events.emit(userId, 'notice', { text: `Got it. I updated my memory: “${m.text}” (was “${was}”).`, go: 'settings/memory' }); } }
      for (const f of (Array.isArray(j.ask) ? j.ask : []).slice(0, 3)) if (f && f.id && typeof f.text === 'string' && !BLOCK.test(f.text)) {
        const m = all().find((x) => x.id === f.id && x.userId === userId); if (!m || asks().some((a) => a.memId === m.id)) continue;
        const a = { id: store.id('ma_'), userId, memId: m.id, was: m.text, next: f.text.trim().slice(0, 300), at: new Date().toISOString() };
        asks().push(a); store.save();
        events.emit(userId, 'memory-ask', a);
      }
    })
    .catch(() => {});
}
