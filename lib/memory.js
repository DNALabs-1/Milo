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
// `synced`: removed because another of your computers forgot it (so it isn't passed on again as a new forget)
export function remove(userId, id, synced) { const db = store.get(); const m = all().find((x) => x.id === id && x.userId === userId); if (m && !synced) db.memoryForgot = [...(db.memoryForgot || []), m.text].slice(-500); db.memory = all().filter((x) => !(x.id === id && x.userId === userId)); store.save(); return { ok: true }; }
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

// ---- Tidying up in the background ----
// Every so often Milo reviews its memory: it merges lines that say the same thing and removes ones a newer line has
// replaced ("works at A" → "now works at B"). Nothing you wrote yourself is removed unless a newer line you can see
// replaces it. Every tidy is written down in Settings › Memory, and the last one can be undone.
const tidyOn = (userId) => ((((store.get().profiles[userId] || {}).prefs) || {}).memoryTidy !== false);
const tidyLog = () => { const db = store.get(); if (!db.memoryTidy) db.memoryTidy = []; return db.memoryTidy; };
export const tidyStatus = (userId) => { const l = tidyLog().filter((t) => t.userId === userId); return { on: tidyOn(userId), last: l[l.length - 1] || null, running: tidying.has(userId) }; };
const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(the|a|an|is|are|their|his|her|my|user|stephen)\b/g, ' ').replace(/\s+/g, ' ').trim();
const tidying = new Set();
export async function tidy(userId, ai, why = 'auto') {
  if (!on(userId) || tidying.has(userId)) return { ok: true, skipped: true };
  const mine = list(userId); if (mine.length < 2) return { ok: true, merged: 0, dropped: 0 };
  tidying.add(userId); events.emit(userId, 'memory-tidy', { running: true });
  const byId = new Map(mine.map((m) => [m.id, m])); const removed = []; const changes = [];
  const gone = (m) => { removed.push({ ...m }); byId.delete(m.id); const db0 = store.get(); db0.memoryForgot = [...(db0.memoryForgot || []), m.text].slice(-500); }; // other computers drop it too
  try {
    // 1. exact duplicates (same words, different spacing or punctuation): keep the newest, no AI needed
    const seen = new Map();
    for (const m of mine.slice().sort((a, b) => String(b.at).localeCompare(String(a.at)))) { const k = norm(m.text); if (!k) continue; if (seen.has(k)) { gone(m); changes.push({ kind: 'merge', was: [m.text], now: seen.get(k).text }); } else seen.set(k, m); }
    // 2. the AI pass: merge lines that mean the same thing, drop lines a newer one has replaced
    const rest = [...byId.values()].slice(-200);
    if (ai && rest.length >= 3) {
      const r = await ai.run(userId, { need: 'fast', kind: 'memory', web: false, readOnly: true, title: 'Tidying Milo memory',
        system: 'You tidy a personal memory list for an assistant. Be conservative: when unsure, leave a line alone. Reply with JSON only.',
        prompt: `Memory lines (id | date | text):\n${rest.map((m) => `${m.id} | ${String(m.at || '').slice(0, 10)} | ${m.text}`).join('\n')}\n\nReply with JSON: {"merge": [{"ids": ["id", "id"], "text": "one line that keeps every detail of them"}], "drop": [{"id": "old id", "by": "id of the newer line that replaces it"}]}\n- merge: 2 or more lines that say the same thing or overlap heavily. The new text must keep every detail, in the user's style, under 300 characters.\n- drop: a line that's out of date because a NEWER line says something different about the same thing (a new job, a new tool, a plan that changed). "by" must be that newer line's id.\n- Don't merge lines that are just about the same topic but say different things. Don't drop anything only because it's old.\nUse empty arrays when nothing applies.` });
      const j = ai.json(r.text) || {};
      for (const g of (Array.isArray(j.merge) ? j.merge : []).slice(0, 30)) {
        const ms = [...new Set((g && Array.isArray(g.ids) ? g.ids : []).map(String))].map((id) => byId.get(id)).filter(Boolean);
        const text = String((g && g.text) || '').replace(/\s+/g, ' ').trim().slice(0, 300);
        if (ms.length < 2 || text.length < 4 || BLOCK.test(text)) continue;
        const keep = ms.sort((a, b) => String(b.at).localeCompare(String(a.at)))[0]; // the newest stays (with the merged text)
        removed.push({ ...keep }); changes.push({ kind: 'merge', was: ms.map((m) => m.text), now: text });
        { const db0 = store.get(); db0.memoryForgot = [...(db0.memoryForgot || []), keep.text].slice(-500); } keep.text = text; if (ms.some((m) => m.source !== 'learned')) keep.source = 'you';
        for (const m of ms) if (m !== keep) gone(m);
      }
      for (const d of (Array.isArray(j.drop) ? j.drop : []).slice(0, 30)) {
        const m = byId.get(String((d && d.id) || '')), by = byId.get(String((d && d.by) || ''));
        if (!m || !by || m === by || String(by.at) < String(m.at)) continue; // only when a newer line replaces it
        gone(m); changes.push({ kind: 'drop', was: [m.text], now: by.text });
      }
    }
    if (removed.length) { const db = store.get(); const ids = new Set(removed.filter((x) => !byId.has(x.id)).map((x) => x.id)); db.memory = all().filter((x) => !ids.has(x.id)); }
    const merged = changes.filter((c) => c.kind === 'merge').length, dropped = changes.filter((c) => c.kind === 'drop').length;
    const entry = { id: store.id('mt_'), userId, at: new Date().toISOString(), why, before: mine.length, after: list(userId).length, merged, dropped, changes: changes.slice(0, 60), undo: removed };
    tidyLog().push(entry); const db = store.get(); const others = tidyLog().filter((t) => t.userId !== userId), mineLog = tidyLog().filter((t) => t.userId === userId).slice(-10); db.memoryTidy = [...others, ...mineLog];
    db.memoryTidyAt = { ...(db.memoryTidyAt || {}), [userId]: { at: entry.at, n: list(userId).length } };
    store.save();
    return { ok: true, merged, dropped };
  } catch (e) { return { error: e.message }; }
  finally { tidying.delete(userId); events.emit(userId, 'memory-tidy', { running: false }); }
}
// Put back everything the last tidy changed.
export function undoTidy(userId) {
  const l = tidyLog().filter((t) => t.userId === userId); const t = l[l.length - 1]; if (!t || t.undone) return { error: 'Nothing to undo.' };
  for (const old of t.undo || []) { const cur = all().find((x) => x.id === old.id); if (cur) Object.assign(cur, old); else all().push({ ...old }); }
  t.undone = true; store.save(); return { ok: true };
}
// In the background: a few minutes after Milo starts, then once a day, but only when memory has changed since the
// last tidy (at least 5 new lines, or a day's worth of changes) and there's enough of it to be worth it.
export function startTidy(ai) {
  const tick = () => {
    const db = store.get(); const at = db.memoryTidyAt || {};
    for (const u of db.users || []) {
      if (!on(u.id) || !tidyOn(u.id)) continue; const n = list(u.id).length; const last = at[u.id];
      if (n < 8) continue;
      const due = !last || (Date.now() - Date.parse(last.at) > 864e5 && n !== last.n) || Math.abs(n - last.n) >= 15;
      if (due) tidy(u.id, ai, 'auto').catch(() => {});
    }
  };
  setTimeout(tick, 5 * 60e3); setInterval(tick, 3 * 3600e3);
}
