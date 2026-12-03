// Talk mode: your phone is the microphone (a giant Milo orb), your computer is the screen and the voice.
// The phone sends what you say (live, as you speak) through the encrypted link; the computer shows it, Milo answers
// out loud on the computer, and the phone shows the answer too. Like a Jarvis setup.
import * as level from './level.js';
import fs from 'node:fs';
import path from 'node:path';
import * as memory from './memory.js';
import * as store from './store.js';
import * as engines from './engines.js';
import * as events from './events.js';
import * as projects from './projects.js';
import * as guide from './guide.js';

const sessions = new Map(); // userId -> { history, busy, device }

function pick(userId) {
  const prof = store.get().profiles[userId] || {};
  const list = engines.available(userId);
  return (list.find((e) => e.id === (prof.prefs || {}).defaultEngine) || list[0] || {}).id || '';
}
function digest(userId) {
  const ps = projects.list(userId);
  if (!ps.length) return 'They have no projects yet.';
  return ps.slice(0, 8).map((p) => {
    const done = p.tasks.filter((t) => t.status === 'done').length;
    const run = p.tasks.filter((t) => ['running', 'queued'].includes(t.status)).map((t) => t.title);
    const ask = p.tasks.filter((t) => t.status === 'needs-check').map((t) => t.title);
    return `- ${p.name}: ${done}/${p.tasks.length} steps done${run.length ? `; working on: ${run.join(', ')}` : ''}${ask.length ? `; waiting for them: ${ask.join(', ')}` : ''}`;
  }).join('\n');
}

// Where the answer is said out loud. The phone asks for 'auto' (the computer if it can), 'phone' or 'both'.
// The computer's talk screen checks in every few seconds with whether its voice is on and it has speakers.
// If the computer can't speak (screen closed, voice off, no speakers), the phone says it instead.
function speakOn(s) {
  const want = s.want || 'auto';
  if (want === 'phone' || want === 'both') return want;
  const sc = s.screen;
  const pcCan = sc && Date.now() - sc.at < 30000 && sc.voice && sc.speakers;
  return pcCan ? 'computer' : 'phone';
}
function reply(userId, s, text) {
  events.emit(userId, 'talk', { type: 'reply', text: text.slice(0, 1500), speakOn: speakOn(s) });
}

export function handle(userId, body, device) {
  const type = String(body.type || '');
  const s = sessions.get(userId) || { history: [], busy: false };
  sessions.set(userId, s);
  if (device) s.device = device;
  const from = s.device || 'your phone';
  if (type === 'screen') { s.screen = { at: Date.now(), voice: !!body.voice, speakers: body.speakers !== false }; return { ok: true, speakOn: speakOn(s) }; }
  if (['auto', 'phone', 'both'].includes(body.want)) s.want = body.want;
  else if (type === 'final' && !device) s.want = 'auto'; // typed on the computer itself
  if (type === 'start' || type === 'end' || type === 'partial' || type === 'level') {
    events.emit(userId, 'talk', { type, text: String(body.text || '').slice(0, 600), level: Number(body.level) || 0, from });
    return { ok: true };
  }
  if (type !== 'final') return { error: 'Unknown talk message.' };
  const text = String(body.text || '').trim().slice(0, 2000); if (!text) return { ok: true };
  const engine = pick(userId);
  events.emit(userId, 'talk', { type: 'heard', text, from });
  memory.catchRemember(userId, text);
  if (!engine) { reply(userId, s, guide.answer(text).text); return { ok: true }; }
  if (s.busy) return { error: 'Milo is still answering. Give it a second.' };
  s.busy = true;
  s.history.push({ role: 'user', content: text }); s.history = s.history.slice(-12);
  events.emit(userId, 'talk', { type: 'thinking' });
  const prof = store.get().profiles[userId] || {};
  const system = `You are Milo, ${prof.name ? prof.name.split(' ')[0] + '’s' : 'the user’s'} AI operator, speaking out loud through their computer like a calm, capable Jarvis. They're talking to you from their phone. Answer in 1 to 3 short spoken sentences. No lists, no markdown, no emojis. ${level.rule(userId)} If they ask you to do something in the app, say what you'd do and where, and offer to set it up.\nWhat's going on in their projects right now:\n${digest(userId)}${guide.context(text) ? `\nFacts about Milo that may help:\n${guide.context(text)}` : ''}`;
  const isText = !engines.isAgent(engine) && !String(engine).startsWith('cli:');
  let full = '';
  const dir = path.join(store.CHATS_DIR, '_talk'); fs.mkdirSync(dir, { recursive: true });
  const convo = s.history.map((m) => `${m.role === 'user' ? 'User' : 'Milo'}: ${m.content}`).join('\n');
  engines.start({ userId, engine, cwd: dir, title: 'Talk · ' + text.slice(0, 50),
    write: isText ? { system, messages: s.history.map((m) => ({ role: m.role, content: m.content })), finish: (t) => { full = t; } } : null,
    prompt: `${system}\n\nDo not create or change any files. Just answer.\n\nConversation so far:\n${convo}\n\nReply as Milo to the last thing the user said.`,
    onDone: (r) => {
      s.busy = false;
      const answer = String(full || r.summary || '').replace(/[*#`_>]/g, '').trim() || (r.error ? 'Sorry, I hit a problem: ' + r.error : 'Sorry, I didn’t catch that.');
      s.history.push({ role: 'assistant', content: answer });
      reply(userId, s, answer);
    } });
  return { ok: true };
}
