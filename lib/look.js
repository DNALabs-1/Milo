// "Hey Milo, what am I looking at?" — answers about the person's screen.
// The Milo pop-out window captures screenshots only while the person is sharing their screen with it
// (the browser shows that it's being shared, and they can stop any time). One screenshot for a question,
// or a series of them when Milo is watching something (a video, someone's steps). Screenshots are kept
// in Milo's data folder for a day so the AI can open them, then deleted.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as engines from './engines.js';
import * as writer from './writer.js';
import * as events from './events.js';
import * as level from './level.js';
import * as chats from './chats.js';
import * as projects from './projects.js';
import * as home from './home.js';

const VISION_LOCAL = /gemma[34]|qwen3\.[5-9]|muse-glimmer|llava|minicpm-v|[-:]vl|vision|kimi-k3|mistral-medium-3/i;
const VISION_KEY = ['openai', 'anthropic', 'google', 'openrouter', 'xai', 'meta'];
const dir = () => path.join(store.dataDir(), 'look');

// AIs that can see pictures, best first: the person's choice, Claude Code, Codex, API keys, local models.
export function visionEngines(userId) {
  const av = engines.available(userId);
  const db = store.get();
  const rank = (e) => e.id.startsWith('ollama:') ? 0 : e.id === 'claude' ? 1 : e.id === 'codex' ? 2 : 3; // Milo's own local brain first
  return av.filter((e) => {
    if (e.id === 'claude' || e.id === 'codex') return true;
    if (e.id.startsWith('ollama:')) return VISION_LOCAL.test(e.id);
    if (e.id.startsWith('key:')) { const k = db.vault.find((v) => v.id === e.id.slice(4)); return k && (VISION_KEY.includes(k.provider) || (k.cloud && VISION_LOCAL.test(k.defaultModel || ''))); }
    return false;
  }).sort((a, b) => rank(a) - rank(b)).map((e) => e.id.startsWith('ollama:') ? { ...e, name: 'Milo (local) · ' + e.id.slice(7) } : e);
}
function pick(userId) {
  const vs = visionEngines(userId);
  const pr = (store.get().profiles[userId] || {}).prefs || {}; const pref = pr.orbEngine || pr.visionEngine;
  return (vs.find((e) => e.id === pref) || vs[0] || {}).id || '';
}

// The orb is Milo: everything said to it is kept in one saved chat ("Milo orb") you can open in Chats,
// and it can start projects, run them, open pages and start chats (asking you first for anything that changes things).
export function orbChat(userId) {
  let c = store.get().chats.find((x) => x.userId === userId && x.orb);
  if (!c) { c = chats.create(userId, pick(userId) || undefined); c.orb = true; c.title = 'Milo orb'; c.saved = true; store.save(); }
  return c;
}
const ACTIONS = `You can also do things for them. When they clearly ask you to, end your answer with ONE line exactly like one of these (nothing after it):
ACTION: {"type":"new_project","name":"short name","idea":"what they want to build, in their words"}
ACTION: {"type":"run_project","project":"project name"}
ACTION: {"type":"new_chat","text":"what to ask in the new chat"}
ACTION: {"type":"open","page":"home|chats|projects|thinktank|reports|usage|settings|project name"}
Only use an action when they ask for it. Milo asks them to confirm before starting or running anything.`;
const pending = new Map(); // action id -> { userId, action }
function parseAction(text) {
  const m = String(text).match(/\n?\s*ACTION:\s*(\{[\s\S]*?\})\s*$/);
  if (!m) return { text, action: null };
  let a = null; try { a = JSON.parse(m[1]); } catch {}
  const clean = String(text).slice(0, m.index).trim();
  if (!a || !['new_project', 'run_project', 'new_chat', 'open'].includes(a.type)) return { text: clean || text, action: null };
  return { text: clean, action: a };
}
const findProject = (userId, name) => { const n = String(name || '').toLowerCase().trim(); const ps = projects.list(userId); return ps.find((p) => p.name.toLowerCase() === n) || ps.find((p) => p.name.toLowerCase().includes(n) || n.includes(p.name.toLowerCase())); };
function openHash(userId, page) {
  const pg = String(page || '').toLowerCase().trim();
  if (['home', 'chats', 'projects', 'thinktank', 'reports', 'usage', 'settings', 'talk'].includes(pg)) return '#/' + pg;
  const p = findProject(userId, page); return p ? '#/project/' + p.id : '#/projects';
}
function describe(userId, a) {
  if (a.type === 'new_project') return { label: `Start the project “${String(a.name || 'New project').slice(0, 60)}”`, confirm: true };
  if (a.type === 'run_project') { const p = findProject(userId, a.project); return p ? { label: `Run the workflow for “${p.name}”`, confirm: true } : null; }
  if (a.type === 'new_chat') return { label: 'Start a new chat about this', confirm: true };
  if (a.type === 'open') return { label: 'Open it in Milo', confirm: false, open: openHash(userId, a.page) };
  return null;
}
export function act(userId, id) {
  const pa = pending.get(id); if (!pa || pa.userId !== userId) return { error: 'That has expired. Ask me again.' };
  pending.delete(id); const a = pa.action;
  if (a.type === 'new_project') {
    const parent = home.dir(userId, 'Projects') || (store.get().folders.find((f) => f.userId === userId && f.access === 'rw') || {}).path;
    if (!parent) return { error: 'Set up your Milo folder first (Settings › Permissions).' };
    fs.mkdirSync(parent, { recursive: true });
    const r = projects.create(userId, String(a.name || 'New project').slice(0, 60), parent); if (r.error) return r;
    if (a.idea) { try { fs.writeFileSync(path.join(r.project.dir, '00_brief', 'IDEA.md'), `# Idea\n\n${String(a.idea).slice(0, 4000)}\n\n(Started from the Milo orb.)\n`); } catch {} }
    return { ok: true, say: `Started “${r.project.name}”. Open it to build the game plan.`, open: '#/project/' + r.project.id };
  }
  if (a.type === 'run_project') { const p = findProject(userId, a.project); if (!p) return { error: 'I couldn’t find that project.' }; const r = projects.runWorkflow(userId, p.id); if (r && r.error) return r; return { ok: true, say: `Running “${p.name}”. I’ll tell you when a step finishes.`, open: '#/project/' + p.id }; }
  if (a.type === 'new_chat') { const c = chats.create(userId, ((store.get().profiles[userId] || {}).prefs || {}).defaultEngine); chats.send(userId, c.id, String(a.text || '').slice(0, 4000)); return { ok: true, say: 'Started the chat.', open: '#/chats/' + c.id }; }
  return { error: 'I can’t do that one.' };
}

function clean() { try { for (const d of fs.readdirSync(dir())) { const p = path.join(dir(), d); if (Date.now() - fs.statSync(p).mtimeMs > 864e5) fs.rmSync(p, { recursive: true, force: true }); } } catch {} }

export function ask(userId, b) {
  const question = String(b.question || '').trim().slice(0, 2000) || 'What am I looking at?';
  const imgs = (Array.isArray(b.images) ? b.images : []).slice(0, 16).filter((x) => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(x)) && String(x).length < 4e6);
  const engine = imgs.length ? pick(userId) : (pick(userId) || (engines.available(userId)[0] || {}).id);
  if (!engine) return { error: imgs.length ? 'None of your connected AIs can see pictures yet. Claude Code, Codex, an OpenAI, Anthropic or Google key, or a local model like Gemma 4 or Qwen3.5 can.' : 'Connect an AI first.' };
  clean();
  const id = store.id('lk_'); const d = path.join(dir(), id); fs.mkdirSync(d, { recursive: true });
  const files = imgs.map((x, i) => { const m = x.match(/^data:image\/(\w+);base64,(.*)$/); const f = path.join(d, `frame-${i + 1}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`); fs.writeFileSync(f, Buffer.from(m[2], 'base64')); return f; });
  const watched = b.mode === 'watch' && files.length > 1;
  const span = Number(b.seconds) || 0;
  const about = !files.length ? '' : watched
    ? `These ${files.length} screenshots were taken from their screen over about ${Math.round(span)} seconds, in order, while Milo watched (for example a video or someone doing something step by step).`
    : 'This is a screenshot of their screen right now.';
  const chat = orbChat(userId);
  const ps = projects.list(userId).slice(0, 30).map((p) => p.name);
  const sys = `You are Milo, the user's assistant, talking through the Milo orb on their desktop. You can see their screen when they share it. ${about} Answer what they asked. Be short and practical. If they want to learn how to do something, give clear numbered steps. Your answer may be read out loud, so avoid tables and long lists of links. ${level.rule(userId)}
Their projects in Milo: ${ps.length ? ps.join(', ') : 'none yet'}.${home.get(userId) ? ` Their Milo folder is ${home.get(userId)}.` : ''}
${ACTIONS}`;
  const history = chat.messages.filter((x) => !x.pending && !x.error && x.text).slice(-10);
  chat.messages.push({ role: 'you', text: question + (files.length ? (watched ? `  (watched ${files.length} moments of your screen)` : '  (looked at your screen)') : ''), at: new Date().toISOString() });
  const pendingMsg = { role: 'ai', text: '', at: new Date().toISOString(), engine, pending: true };
  chat.messages.push(pendingMsg); chat.updatedAt = new Date().toISOString(); store.save();
  const t = engine.startsWith('ollama:') || engine.startsWith('key:') ? writer.target(engine, userId) : null;
  const content = t && t.kind === 'anthropic'
    ? [...imgs.map((x) => { const m = x.match(/^data:(image\/\w+);base64,(.*)$/); return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } }; }), { type: 'text', text: question }]
    : [...imgs.map((x) => ({ type: 'image_url', image_url: { url: x } })), { type: 'text', text: question }];
  let answer = '';
  events.emit(userId, 'look', { id, state: 'thinking' });
  engines.start({
    userId, engine, cwd: (!t && home.get(userId)) || d, addDirs: !t && home.get(userId) ? [d] : undefined, readOnly: true, images: engine === 'codex' ? files : undefined, web: false,
    prompt: `${sys}\n\n${history.length ? `Recent conversation:\n${history.map((x) => `${x.role === 'you' ? 'User' : 'Milo'}: ${x.text.slice(0, 600)}`).join('\n')}\n\n` : ''}${files.length ? `The screenshot${files.length > 1 ? 's are' : ' is'}: ${files.join(', ')}. Open ${files.length > 1 ? 'each one, in order' : 'it'} and look carefully.\n\n` : ''}They asked: ${question}`,
    write: t ? { system: sys, messages: [...history.map((x) => ({ role: x.role === 'you' ? 'user' : 'assistant', content: x.text })), { role: 'user', content: imgs.length ? content : question }], finish: (txt) => { answer = txt; return []; } } : undefined,
    title: watched ? 'Milo watched your screen' : files.length ? 'Milo looked at your screen' : 'Milo question',
    onDone: (r) => {
      const raw = String(answer || r.summary || '').trim() || (r.error ? 'I couldn’t answer: ' + r.error : 'I didn’t get an answer back.');
      const { text, action } = parseAction(raw);
      let act_ = null;
      if (action) { const dsc = describe(userId, action); if (dsc) { const aid = store.id('oa_'); pending.set(aid, { userId, action }); setTimeout(() => pending.delete(aid), 30 * 60000); act_ = { id: aid, ...dsc }; } }
      pendingMsg.pending = false; pendingMsg.text = text + (act_ ? `\n\n→ ${act_.label}` : ''); pendingMsg.error = !!r.error; chat.updatedAt = new Date().toISOString(); store.save();
      events.emit(userId, 'chat', { id: chat.id });
      events.emit(userId, 'look', { id, state: 'reply', text: text.slice(0, 4000), action: act_, chat: '#/chats/' + chat.id, engine: engines.name ? engines.name(engine, userId) : engine });
    }
  });
  return { ok: true, id, engine };
}
