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
  const sys = `You are Milo, a friendly assistant that can see the user's screen when they share it. ${about} Answer what they asked about it. Be short and practical. If they want to learn how to do something, give clear numbered steps. Your answer may be read out loud, so avoid tables and long lists of links. ${level.rule(userId)}`;
  const t = engine.startsWith('ollama:') || engine.startsWith('key:') ? writer.target(engine, userId) : null;
  const content = t && t.kind === 'anthropic'
    ? [...imgs.map((x) => { const m = x.match(/^data:(image\/\w+);base64,(.*)$/); return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } }; }), { type: 'text', text: question }]
    : [...imgs.map((x) => ({ type: 'image_url', image_url: { url: x } })), { type: 'text', text: question }];
  let answer = '';
  events.emit(userId, 'look', { id, state: 'thinking' });
  engines.start({
    userId, engine, cwd: d, readOnly: true, images: engine === 'codex' ? files : undefined, web: false,
    prompt: `${sys}\n\n${files.length ? `The screenshot${files.length > 1 ? 's are' : ' is'} in this folder: ${files.map((f) => path.basename(f)).join(', ')}. Open ${files.length > 1 ? 'each one, in order' : 'it'} and look carefully.\n\n` : ''}They asked: ${question}`,
    write: t ? { system: sys, messages: [{ role: 'user', content: imgs.length ? content : question }], finish: (txt) => { answer = txt; return []; } } : undefined,
    title: watched ? 'Milo watched your screen' : files.length ? 'Milo looked at your screen' : 'Milo question',
    onDone: (r) => {
      const text = String(answer || r.summary || '').trim() || (r.error ? 'I couldn’t answer: ' + r.error : 'I didn’t get an answer back.');
      events.emit(userId, 'look', { id, state: 'reply', text: text.slice(0, 4000), engine: engines.name ? engines.name(engine, userId) : engine });
    }
  });
  return { ok: true, id, engine };
}
