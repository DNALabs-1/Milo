// Chats: talk to Claude Code or Codex directly. Each message starts a run;
// Claude Code keeps the thread by resuming its session.
import * as level from './level.js';
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as engines from './engines.js';
import * as projects from './projects.js';
import * as events from './events.js';
import * as writer from './writer.js';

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
  store.save();
}

export function remove(userId, id) { const db = store.get(); db.chats = db.chats.filter((c) => !(c.id === id && c.userId === userId)); store.save(); }

export function send(userId, id, text) {
  const c = get(userId, id); if (!c) return { error: 'Chat not found.' };
  text = String(text || '').trim(); if (!text) return { error: 'Type a message.' };
  if (!c.messages.length) c.title = text.slice(0, 60);
  c.messages.push({ role: 'you', text, at: new Date().toISOString() });
  const p = c.projectId ? projects.get(userId, c.projectId) : null;
  const cwd = p ? p.dir : path.join(store.CHATS_DIR, c.id);
  fs.mkdirSync(cwd, { recursive: true });
  let prompt, write = null, full = '';
  const resumable = c.engine === 'claude' || c.engine === 'gemini';
  if (!engines.isAgent(c.engine) && !c.engine.startsWith('cli:')) {
    let ctx = '';
    if (p) for (const f of ['00_brief/BRIEF.md', '00_brief/HANDBOOK.md']) { try { ctx += `\n\n=== ${f} ===\n` + fs.readFileSync(path.join(p.dir, f), 'utf8').slice(0, 20000); } catch {} }
    const style = level.rule(c.userId) + ' Answer briefly unless asked for detail.';
    write = { system: `You are a helpful assistant inside Milo, an AI dashboard. ${style}${p ? `\nYou're chatting about the project "${p.name}". What's known about it:${ctx}` : ''}`,
      messages: c.messages.filter((m) => !m.pending && !m.error).slice(-20).map((m) => ({ role: m.role === 'you' ? 'user' : 'assistant', content: m.text })), finish: (t) => { full = t; } };
    prompt = text;
  } else if (resumable) {
    prompt = c.sessionId ? text : `${p ? `You are chatting about the project "${p.name}". Its files and rules (CLAUDE.md) are in this folder. ` : ''}${level.rule(c.userId)} Don't change files unless the user asks.\n\n${text}`;
  } else {
    const convo = path.join(cwd, p ? '08_reports/.chat-' + c.id + '.md' : 'conversation.md');
    fs.mkdirSync(path.dirname(convo), { recursive: true });
    fs.writeFileSync(convo, c.messages.slice(-12).map((m) => `## ${m.role === 'you' ? 'User' : 'Assistant'}\n${m.text}\n`).join('\n'));
    prompt = `Read ${path.relative(cwd, convo).replace(/\\/g, '/')} in this folder and reply to the last user message. ${level.rule(c.userId)} Don't change files unless the user asks.`;
  }
  const pending = { role: 'ai', text: '', at: new Date().toISOString(), runId: null, engine: c.engine, pending: true };
  c.messages.push(pending);
  c.updatedAt = new Date().toISOString();
  const run = engines.start({ userId, engine: c.engine, cwd, projectDir: p ? p.dir : null, prompt, write, resumeId: resumable ? c.sessionId : '', title: 'Chat · ' + c.title, chatId: c.id,
    onDone: (r) => {
      pending.pending = false;
      pending.text = full || r.summary || (r.error ? 'Something went wrong: ' + r.error : 'Done. (No text reply.)');
      pending.error = !!r.error || r.status === 'failed';
      if (resumable && r.sessionId) c.sessionId = r.sessionId;
      c.updatedAt = new Date().toISOString(); store.save();
      events.emit(userId, 'chat', { id: c.id });
    } });
  pending.runId = run.id; store.save();
  return { ok: true, runId: run.id };
}
