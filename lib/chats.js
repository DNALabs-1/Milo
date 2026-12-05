// Chats: talk to Claude Code or Codex directly. Each message starts a run;
// Claude Code keeps the thread by resuming its session.
import * as level from './level.js';
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as engines from './engines.js';
import * as projects from './projects.js';
import * as events from './events.js';
import * as memory from './memory.js';
import * as ai from './ai.js';
import * as minis from './minis.js';
import * as guide from './guide.js';
import * as look from './look.js';
import os from 'node:os';

export function list(userId) {
  return store.get().chats.filter((c) => c.userId === userId).map((c) => ({ id: c.id, title: c.title, engine: c.engine, projectId: c.projectId, saved: c.saved, pinned: !!c.pinned, updatedAt: c.updatedAt, count: c.messages.length }));
}
export function get(userId, id) { return store.get().chats.find((c) => c.id === id && c.userId === userId); }

export function create(userId, engine, projectId) {
  const c = { id: store.id('c_'), userId, title: 'New chat', engine: engines.valid(engine, userId) ? engine : (engines.available(userId)[0] || {}).id || 'claude', projectId: projectId || null, saved: false, sessionId: '', messages: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  store.get().chats.unshift(c); store.save();
  return c;
}

export function update(userId, id, body) {
  const c = get(userId, id); if (!c) return;
  if ('saved' in body) c.saved = !!body.saved;
  if ('pinned' in body) c.pinned = !!body.pinned;
  if ('title' in body) c.title = String(body.title).slice(0, 80) || c.title;
  if ('engine' in body && engines.valid(body.engine, userId) && body.engine !== c.engine) { c.engine = body.engine; c.sessionId = ''; }
  if ('projectId' in body) { c.projectId = body.projectId || null; c.sessionId = ''; }
  if ('miniId' in body) { const db = store.get(); const ok = !body.miniId || (db.minis || []).some((m) => m.id === body.miniId && m.userId === userId); if (ok) { c.miniId = body.miniId || null; c.sessionId = ''; } }
  store.save();
}

export function remove(userId, id) { const db = store.get(); db.chats = db.chats.filter((c) => !(c.id === id && c.userId === userId)); store.save(); }

export function send(userId, id, text, brainCtx = '') {
  const c = get(userId, id); if (!c) return { error: 'Chat not found.' };
  text = String(text || '').trim(); if (!text) return { error: 'Type a message.' };
  if (!c.messages.length) c.title = c.miniId ? `${c.title.split(' · ')[0]} · ${text.slice(0, 50)}` : text.slice(0, 60);
  memory.catchRemember(userId, text);
  c.messages.push({ role: 'you', text, at: new Date().toISOString() });
  // No AI connected yet: say so plainly instead of failing on an AI that isn't there.
  if (!engines.valid(c.engine, userId) && !engines.available(userId).length) {
    c.messages.push({ role: 'ai', text: 'You haven’t connected an AI yet, so there’s nobody to answer. Connect one in Settings › Engines (it takes about a minute; Antigravity is free with a Google account), then send this again. The Milo orb can answer questions about Milo meanwhile.', at: new Date().toISOString(), guide: true });
    store.save(); events.emit(userId, 'chat', { id: c.id }); return { ok: true };
  }
  const p = c.projectId ? projects.get(userId, c.projectId) : null;
  const mini = minis.system(userId, c);
  const cwd = p ? p.dir : minis.folderOf(userId, c) || path.join(store.CHATS_DIR, c.id);
  fs.mkdirSync(cwd, { recursive: true });
  let prompt, write = null, full = '';
  const resumable = c.engine === 'claude' || c.engine === 'gemini';
  if (!engines.isAgent(c.engine) && !c.engine.startsWith('cli:')) {
    let ctx = '';
    if (p) for (const f of ['00_brief/MEMORY.md', '00_brief/BRIEF.md', '00_brief/HANDBOOK.md']) { try { ctx += `\n\n=== ${f} ===\n` + fs.readFileSync(path.join(p.dir, f), 'utf8').slice(0, 20000); } catch {} }
    const style = level.rule(c.userId) + ' Answer briefly unless asked for detail.';
    // Facts so even a small local AI answers right: which computer this is, today's date, and Milo's own how-tos for the question.
    const OSN = { win32: 'Windows', darwin: 'macOS', linux: 'Linux' }[process.platform] || process.platform;
    const howto = /milo|orb|mic|microphone|voice|setup|set up|settings|connect|brain|pod|mini|automation|phone|relay|project|chat/i.test(text) ? guide.context(text) : '';
    const facts = `\nFacts: the user is on a ${OSN} computer (${os.release()}), using the Milo app. Today is ${new Date().toDateString()}.${howto ? `\nHow Milo works, for this question (use it; it is correct):\n${howto}` : ''}`;
    write = { system: `You are a helpful assistant inside Milo, an AI dashboard. ${style}${facts}${look.BUILD_ACTIONS}${mini}${p ? `\nYou're chatting about the project "${p.name}". What's known about it:${ctx}` : ''}${brainCtx}`,
      messages: c.messages.filter((m) => !m.pending && !m.error).slice(-20).map((m) => ({ role: m.role === 'you' ? 'user' : 'assistant', content: m.text })), finish: (t) => { full = t; } };
    prompt = text;
  } else if (resumable) {
    prompt = c.sessionId ? text + brainCtx : `${look.BUILD_ACTIONS.trim()}\n\n${mini ? mini.trim() + '\n\n' : ''}${p ? `You are chatting about the project "${p.name}". Its files and rules (CLAUDE.md) are in this folder. ` : ''}${level.rule(c.userId)} Don't change files unless the user asks.\n\n${text}${brainCtx}`;
  } else {
    const convo = p ? path.join(cwd, '08_reports/.chat-' + c.id + '.md') : path.join(store.CHATS_DIR, c.id, 'conversation.md');
    fs.mkdirSync(path.dirname(convo), { recursive: true });
    fs.writeFileSync(convo, c.messages.slice(-12).map((m) => `## ${m.role === 'you' ? 'User' : 'Assistant'}\n${m.text}\n`).join('\n'));
    prompt = `${look.BUILD_ACTIONS.trim()}\n\n${mini ? mini.trim() + '\n\n' : ''}Read ${p ? path.relative(cwd, convo).replace(/\\/g, '/') + ' in this folder' : convo} and reply to the last user message. ${level.rule(c.userId)} Don't change files unless the user asks.${brainCtx}`;
  }
  const pending = { role: 'ai', text: '', at: new Date().toISOString(), runId: null, engine: c.engine, pending: true };
  c.messages.push(pending);
  c.updatedAt = new Date().toISOString();
  const run = engines.start({ userId, engine: c.engine, cwd, projectDir: p ? p.dir : null, prompt, write, resumeId: resumable ? c.sessionId : '', title: 'Chat · ' + c.title, chatId: c.id,
    onDone: (r) => {
      pending.pending = false;
      pending.text = r.status === 'stopped' ? (full ? full + '\n\n(Stopped.)' : 'Stopped.') : full || r.summary || (r.error ? 'Something went wrong: ' + r.error : 'Done. (No text reply.)');
      pending.error = r.status !== 'stopped' && (!!r.error || r.status === 'failed');
      if (resumable && r.sessionId) c.sessionId = r.sessionId;
      if (!pending.error) { const at = look.attach(userId, pending.text); pending.text = at.text; if (at.action) pending.action = at.action; } // “Yes: make the Mini…”
      c.updatedAt = new Date().toISOString(); store.save();
      events.emit(userId, 'chat', { id: c.id });
      if (!pending.error) memory.learn(userId, c, ai);
    } });
  pending.runId = run.id; store.save();
  return { ok: true, runId: run.id };
}
