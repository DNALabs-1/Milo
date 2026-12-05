// "Hey Milo, what am I looking at?" — answers about the person's screen.
// The Milo pop-out window captures screenshots only while the person is sharing their screen with it
// (the browser shows that it's being shared, and they can stop any time). One screenshot for a question,
// or a series of them when Milo is watching something (a video, someone's steps). Screenshots are kept
// in Milo's data folder for a day so the AI can open them, then deleted.
import fs from 'node:fs';
import path from 'node:path';
import * as memory from './memory.js';
import * as powers from './powers.js';
import * as store from './store.js';
import * as engines from './engines.js';
import * as writer from './writer.js';
import * as events from './events.js';
import * as level from './level.js';
import * as chats from './chats.js';
import * as projects from './projects.js';
import * as home from './home.js';
import * as jarvis from './jarvis.js';
import * as pulse from './pulse.js';
import * as guide from './guide.js';
import os from 'node:os';
import * as minis from './minis.js';
import * as studio from './studio.js';
import * as automations from './automations.js';
import * as brains from './brains.js';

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
// The orb's AI: the one you picked (Settings › Orb, or the orb's own AI menu). For a screenshot it has to be one
// that can see pictures; if yours can't, the best one that can looks instead.
function pick(userId, vision = true) {
  const pr = (store.get().profiles[userId] || {}).prefs || {}; const pref = pr.orbEngine || pr.visionEngine;
  if (!vision && pref && engines.available(userId).some((e) => e.id === pref)) return pref;
  const vs = visionEngines(userId);
  return (vs.find((e) => e.id === pref) || vs[0] || {}).id || '';
}
// Every AI the orb can use, and whether it can see your screen.
export function orbEngines(userId) {
  const vs = new Set(visionEngines(userId).map((e) => e.id));
  return engines.available(userId).map((e) => ({ id: e.id, name: e.id.startsWith('ollama:') ? 'Milo’s own AI · ' + e.id.slice(7) : e.name, sees: vs.has(e.id) }));
}
export function orbPick(userId) { return pick(userId, false); }

// The orb is Milo: everything said to it is kept in one saved chat ("Milo orb") you can open in Chats,
// and it can start projects, run them, open pages and start chats (asking you first for anything that changes things).
// The orb can have up to 3 chats open at once (tabs): each tab keeps its own saved chat. `want.chatId` continues
// a tab's chat, `want.fresh` starts a new one (a new tab, or a tab left alone for a few hours).
const lastOrb = new Map();
export function orbChat(userId, want) {
  const all = store.get().chats; const mine = (x) => x && x.userId === userId && x.orb;
  let c = want && want.chatId ? all.find((x) => x.id === want.chatId && mine(x)) : null;
  if (!c && !(want && want.fresh)) c = all.find((x) => x.id === lastOrb.get(userId) && mine(x)) || all.find(mine);
  if (!c) { c = chats.create(userId, pick(userId) || undefined); c.orb = true; c.title = 'Milo orb'; c.saved = true; store.save(); }
  if (c.title === 'Milo orb' && want && want.question && c.messages.length < 2) c.title = 'Orb · ' + String(want.question).replace(/\s+/g, ' ').slice(0, 40);
  lastOrb.set(userId, c.id);
  return c;
}
// Making things in Milo from any chat: "make me a Mini that writes quotes", "build a Pod that…", "set up an automation…".
const BUILD_LINES = `ACTION: {"type":"new_mini","name":"short name","does":"what it does, as instructions to it","knows":"facts it should keep in mind (optional)"}
ACTION: {"type":"new_pod","name":"short name","description":"what the small app/tool/game should do"}
ACTION: {"type":"new_automation","name":"short name","what":"what it should do, and how often"}
ACTION: {"type":"new_brain","name":"short name","about":"what it will know about"}`;
export const BUILD_ACTIONS = `\nYou can also make things in Milo for the user. When they ask you to make, build or set up a Milo Mini, a Pod (a small app, tool or game), an automation, a Brain or a project, write your answer (and ask anything you need to know first), then end with ONE line exactly like one of these, nothing after it:
${BUILD_LINES}
ACTION: {"type":"new_project","name":"short name","idea":"what they want to build"}
Only when they ask for one. Milo asks them to confirm before it makes anything.`;
const ACTIONS = `You are Milo itself, not a separate helper: you can do anything Milo can. When they ask you to do something, end your answer with ONE line exactly like one of these (nothing after it):
ACTION: {"type":"begin_work","project":"existing project name, or a short name for a new one","idea":"what to build or do, in their words"}   (use when, after talking an idea through, they say things like "ok let's do this", "let's build it", "go for it": Milo saves this conversation into the project, makes the plan and starts the work)
ACTION: {"type":"do_task","project":"project name or empty","what":"exactly what to do"}   (any real work: change code, deploy, update a site, check GitHub, Supabase or Vercel, research something; a capable AI agent does it with the connections they've set up)
ACTION: {"type":"new_project","name":"short name","idea":"what they want to build"}
ACTION: {"type":"run_project","project":"project name"}
ACTION: {"type":"new_chat","text":"what to ask in the new chat"}
ACTION: {"type":"open","page":"home|chats|projects|thinktank|reports|usage|settings|project name"}
${BUILD_LINES}
Only use an action when they ask for something to be done. Milo asks them to confirm before starting, running or changing anything.`;
const pending = new Map(); // action id -> { userId, action }
function parseAction(text) {
  const m = String(text).match(/\n?\s*ACTION:\s*(\{[\s\S]*?\})\s*$/);
  if (!m) return { text, action: null };
  let a = null; try { a = JSON.parse(m[1]); } catch {}
  const clean = String(text).slice(0, m.index).trim();
  if (!a || !['new_project', 'run_project', 'new_chat', 'open', 'begin_work', 'do_task', 'new_mini', 'new_pod', 'new_automation', 'new_brain'].includes(a.type)) return { text: clean || text, action: null };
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
  if (a.type === 'begin_work') { const p = findProject(userId, a.project); return { label: p ? `Save this talk to “${p.name}”, plan it and start the work` : `Start “${String(a.project || 'New project').slice(0, 50)}”, plan it and start the work`, confirm: true }; }
  if (a.type === 'new_mini') return { label: `Make the Mini “${String(a.name || 'New Mini').slice(0, 40)}”`, confirm: true };
  if (a.type === 'new_pod') return { label: `Build the Pod “${String(a.name || 'New Pod').slice(0, 40)}”`, confirm: true };
  if (a.type === 'new_automation') return { label: `Set up the automation “${String(a.name || 'New automation').slice(0, 40)}”`, confirm: true };
  if (a.type === 'new_brain') return { label: `Make the Brain “${String(a.name || 'New Brain').slice(0, 40)}”`, confirm: true };
  if (a.type === 'do_task') { const p = a.project ? findProject(userId, a.project) : null; return { label: `${String(a.what || 'Do it').slice(0, 90)}${p ? ` (in “${p.name}”)` : ''}`, confirm: true }; }
  return null;
}
// A normal chat's answer that ends with an ACTION line: the line comes off, and a "Yes: …" button goes on the message.
export function attach(userId, text) {
  const { text: clean, action } = parseAction(text); if (!action) return { text, action: null };
  const dsc = describe(userId, action); if (!dsc) return { text: clean, action: null };
  const aid = store.id('oa_'); pending.set(aid, { userId, action }); setTimeout(() => pending.delete(aid), 6 * 3600e3);
  return { text: clean, action: { id: aid, ...dsc } };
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
  if (a.type === 'begin_work') return beginWork(userId, a);
  if (a.type === 'do_task') return doTask(userId, a);
  if (a.type === 'new_mini') { const r = minis.save(userId, { name: a.name || 'New Mini', instructions: String(a.does || a.what || a.name || '').padEnd(10, '.'), notes: a.knows || '' }); if (r.error) return r; return { ok: true, say: `Made the Mini “${a.name}”. You can change how it looks or make it run on its own.`, open: '#/minis/' + r.id }; }
  if (a.type === 'new_pod') { const r = studio.tool(userId, { name: String(a.name || '').slice(0, 40), description: String(a.description || a.what || a.name || '') }); if (r.error) return r; return { ok: true, say: `Building “${a.name}”. It takes a minute or two; I’ll tap you when it’s ready.`, open: '#/pods' }; }
  if (a.type === 'new_automation') { const r = automations.create(userId, { name: a.name || 'New automation', starter: 'blank', about: String(a.what || '') }); if (r.error) return r; const pid = (r.project || {}).id || r.id; return { ok: true, say: `Set up “${a.name}”. Open it to check the steps and when it runs.`, open: pid ? '#/project/' + pid : '#/automations' }; }
  if (a.type === 'new_brain') { const r = brains.create(userId, { name: a.name || 'New Brain', about: a.about || '' }); if (r.error) return r; return { ok: true, say: `Made the Brain “${a.name}”. Add notes, links, folders or a GitHub repo to it.`, open: '#/brains' }; }
  if (a.type === 'new_chat') { const c = chats.create(userId, ((store.get().profiles[userId] || {}).prefs || {}).defaultEngine); chats.send(userId, c.id, String(a.text || '').slice(0, 4000)); return { ok: true, say: 'Started the chat.', open: '#/chats/' + c.id }; }
  return { error: 'I can’t do that one.' };
}

// "OK, let's do this": keep the conversation as a document in the project, plan from it, start the work.
function beginWork(userId, a) {
  let p = findProject(userId, a.project); let made = false;
  if (!p) {
    const parent = home.dir(userId, 'Projects') || (store.get().folders.find((f) => f.userId === userId && f.access === 'rw') || {}).path;
    if (!parent) return { error: 'Set up your Milo folder first (Settings › Permissions).' };
    fs.mkdirSync(parent, { recursive: true });
    const r = projects.create(userId, String(a.project || 'New project').slice(0, 60), parent); if (r.error) return r; p = r.project; made = true;
  }
  const chat = orbChat(userId);
  const talk = chat.messages.filter((x) => !x.pending && x.text).slice(-40);
  const day = new Date().toISOString().slice(0, 10);
  const doc = `# Conversation with Milo · ${day}\n\nWhat they decided: ${String(a.idea || '').trim() || '(see below)'}\n\n${talk.map((x) => `**${x.role === 'you' ? 'You' : 'Milo'}:** ${x.text}`).join('\n\n')}\n`;
  const rel = `00_brief/CONVERSATION-${day}.md`;
  try { fs.writeFileSync(path.join(p.dir, ...rel.split('/')), doc); } catch (e) { return { error: 'Couldn’t save the conversation: ' + e.message }; }
  planFrom(userId, p, doc, (n) => {
    if (n) projects.runWorkflow(userId, p.id);
    events.emit(userId, 'look', { id: 'bw', state: 'reply', text: n ? `The plan for “${p.name}” is ready: ${n} steps. I’ve started the first ones and I’ll tell you when they finish.` : `I saved our conversation to “${p.name}”, but couldn’t make the plan. Open the project to plan it.`, chat: '#/project/' + p.id });
  });
  return { ok: true, say: `${made ? `Started “${p.name}”. ` : ''}I saved our conversation in the project and I’m writing the plan now. Then I’ll start the work.`, open: '#/project/' + p.id };
}
// Brief and next steps from any text, with the best AI they have.
function planFrom(userId, p, text, done) {
  const pr = (store.get().profiles[userId] || {}).prefs || {};
  const av = engines.available(userId); const engine = (av.find((e) => e.id === pr.defaultEngine) || av[0] || {}).id;
  if (!engine) { projects.addTask(userId, p.id, { title: 'Plan the work from the conversation', goal: 'Read the newest 00_brief/CONVERSATION file and plan the next steps.' }); return done(1); }
  let out = '';
  const ask = `Here is a conversation where the user decided what to do in the project "${p.name}":\n\n${text.slice(0, 30000)}\n\nWrite: 1) a project brief in Markdown (Goal, What "done" looks like, Constraints, Decisions made); 2) the first 3 to 10 steps to do it, each small enough for one AI to finish.\nReply with ONLY JSON: {"brief":"…markdown…","tasks":[{"title":"…","goal":"what to do and what to make"}]}`;
  engines.start({ userId, engine, cwd: p.dir, projectDir: p.dir, readOnly: engines.isAgent(engine), web: false, prompt: ask, title: `Plan · ${p.name}`,
    write: engines.isAgent(engine) || String(engine).startsWith('cli:') ? undefined : { system: 'You turn conversations into a project brief and steps. Reply with JSON only.', messages: [{ role: 'user', content: ask }], finish: (t) => { out = t; return []; } },
    onDone: (r) => {
      const j = String(out || r.summary || '').match(/\{[\s\S]*\}/); let o = null; try { o = j ? JSON.parse(j[0]) : null; } catch {}
      if (!o || !Array.isArray(o.tasks) || !o.tasks.length) return done(0);
      if (o.brief) { try { fs.writeFileSync(path.join(p.dir, '00_brief', 'BRIEF.md'), String(o.brief).trim() + '\n'); } catch {} }
      for (const t of o.tasks.slice(0, 12)) projects.addTask(userId, p.id, { title: String(t.title || '').slice(0, 120), goal: String(t.goal || '').slice(0, 1500) });
      done(Math.min(12, o.tasks.length));
    } });
}
// Real work with a capable agent (Claude Code, Codex…) and the connections they've set up (GitHub, Supabase, Vercel…).
function doTask(userId, a) {
  const pr = (store.get().profiles[userId] || {}).prefs || {};
  const av = engines.available(userId).filter((e) => engines.isAgent(e.id) || e.id.startsWith('cli:'));
  const engine = (av.find((e) => e.id === pr.defaultEngine) || av[0] || {}).id;
  if (!engine) return { error: 'Real work needs Claude Code, Codex or another agent connected (Settings › Engines).' };
  const p = a.project ? findProject(userId, a.project) : null;
  const cwd = p ? p.dir : home.get(userId); if (!cwd) return { error: 'Set up your Milo folder first, or say which project.' };
  const what = String(a.what || '').slice(0, 4000);
  const chat = orbChat(userId);
  engines.start({ userId, engine, cwd, projectDir: p ? p.dir : null, projectId: p ? p.id : null, title: `Milo orb · ${what.slice(0, 60)}`,
    prompt: `${what}\n\nYou're working for the user through Milo${p ? ` in the project "${p.name}"` : ''}. Use the tools and connections you have. Before anything that deletes data, publishes or goes live, spends money or messages someone, stop and explain what you would do instead of doing it. When you finish, reply with a short summary of what you did. ${level.rule(userId)}`,
    onDone: (r) => {
      const text = r.status === 'done' ? (String(r.summary || 'Done.').trim().slice(0, 3000)) : `That didn’t finish${r.error ? ': ' + r.error : '.'}`;
      chat.messages.push({ role: 'ai', text, at: new Date().toISOString(), engine }); store.save();
      events.emit(userId, 'look', { id: 'dt', state: 'reply', text, chat: '#/chats/' + chat.id });
    } });
  return { ok: true, say: `On it. ${engines.name ? engines.name(engine, userId) : 'An agent'} is working on it. I’ll tell you when it’s done.`, open: p ? '#/project/' + p.id : '#/workers' };
}

function clean() { try { for (const d of fs.readdirSync(dir())) { const p = path.join(dir(), d); if (Date.now() - fs.statSync(p).mtimeMs > 864e5) fs.rmSync(p, { recursive: true, force: true }); } } catch {} }

export async function ask(userId, b) {
  const question = String(b.question || '').trim().slice(0, 2000) || 'What am I looking at?';
  memory.catchRemember(userId, question);
  // Questions only one AI can answer well go straight to it: posts on X (Grok), places and Google Maps (Gemini).
  if (!(Array.isArray(b.images) && b.images.length)) {
    const pw = powers.guess(question);
    if ((pw === 'x' || pw === 'maps') && powers.has(userId, pw)) {
      const id = store.id('lk_'); const chat = orbChat(userId, { chatId: b.chatId, fresh: b.fresh, question });
      chat.messages.push({ role: 'you', text: question, at: new Date().toISOString() });
      const pm = { role: 'ai', text: '', at: new Date().toISOString(), engine: pw === 'x' ? 'Grok' : 'Gemini', pending: true }; chat.messages.push(pm); store.save();
      events.emit(userId, 'look', { id, state: 'thinking' });
      powers.ask(userId, { question, power: pw }).then((r) => {
        const text = r.error ? 'I couldn’t answer: ' + r.error : `${r.text}${r.sources && r.sources.length ? '\n\nSources: ' + r.sources.slice(0, 5).map((x) => x.url).join(' ') : ''}`;
        pm.pending = false; pm.text = text; pm.error = !!r.error; chat.updatedAt = new Date().toISOString(); store.save();
        events.emit(userId, 'chat', { id: chat.id });
        events.emit(userId, 'look', { id, state: 'reply', text: text.slice(0, 4000), chat: '#/chats/' + chat.id, engine: pw === 'x' ? 'Grok · X search' : 'Gemini · Google Maps' });
      });
      return { ok: true, id, engine: pw === 'x' ? 'Grok' : 'Gemini' };
    }
  }
  const imgs = (Array.isArray(b.images) ? b.images : []).slice(0, 16).filter((x) => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(x)) && String(x).length < 4e6);
  const engine = imgs.length ? pick(userId) : (pick(userId, false) || (engines.available(userId)[0] || {}).id);
  if (!engine) return { error: imgs.length ? 'None of your connected AIs can see pictures yet. Claude Code, Codex, an OpenAI, Anthropic or Google key, or a local model like Gemma 4 or Qwen3.5 can.' : 'Connect an AI first.' };
  clean();
  const id = store.id('lk_'); const d = path.join(dir(), id); fs.mkdirSync(d, { recursive: true });
  const files = imgs.map((x, i) => { const m = x.match(/^data:image\/(\w+);base64,(.*)$/); const f = path.join(d, `frame-${i + 1}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`); fs.writeFileSync(f, Buffer.from(m[2], 'base64')); return f; });
  const watched = b.mode === 'watch' && files.length > 1;
  const span = Number(b.seconds) || 0;
  const about = !files.length ? '' : watched
    ? `These ${files.length} screenshots were taken from their screen over about ${Math.round(span)} seconds, in order, while Milo watched (for example a video or someone doing something step by step).`
    : 'This is a screenshot of their screen right now.';
  const chat = orbChat(userId, { chatId: b.chatId, fresh: b.fresh, question });
  if (/\b(sales|revenue|orders|traffic|visitors|sign ?ups|signups|metrics|numbers|stats|how .* doing)\b/i.test(question)) {
    const live = projects.list(userId).filter((p) => p.pulse && ((p.pulse.key && p.pulse.url) || p.pulse.stripe));
    await Promise.race([Promise.all(live.map((p) => pulse.read(p).catch(() => {}))), new Promise((r) => setTimeout(r, 9000))]);
  }
  const ps = projects.list(userId).slice(0, 30).map((p) => p.name);
  const topic = String(b.topic || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const howto = guide.context(topic ? topic + ' ' + question : question);
  const facts = ` They are on a ${{ win32: 'Windows', darwin: 'Mac (macOS)', linux: 'Linux' }[process.platform] || process.platform} computer (${os.release()}). Today is ${new Date().toDateString()}.${howto ? ` How Milo itself works, for this question (correct, use it):\n${howto}\n` : ''}`;
  const sys = `You are Milo, the user's assistant, talking through the Milo orb on their desktop.${facts} You can see their screen when they share it. ${about} Answer what they asked. Be short and practical. If they want to learn how to do something, give clear numbered steps. Your answer may be read out loud, so avoid tables and long lists of links. ${level.rule(userId)}
Their projects in Milo: ${ps.length ? ps.join(', ') : 'none yet'}.${home.get(userId) ? ` Their Milo folder is ${home.get(userId)}.` : ''}
What Milo knows right now (use it for things like "what do you have today", "how far did we get last night", "how are sales this week"; if a number isn't here, say so and offer to set it up):
${jarvis.digest(userId)}
${topic ? `\nThis conversation is about Milo's ${topic} feature: they opened it from that page. Help them understand it and turn their idea into something they can do with it. Ask one or two short questions when their goal isn't clear, then suggest a concrete workflow (which tools or AIs for each step, and where a check by an AI or by them helps). If what they want needs a project or automation, offer to set it up.` : ''}
You are answering with ${engines.name ? engines.name(engine, userId) : engine}. If this is a small local AI and the question needs real planning (a multi-step workflow, comparing tools, a big build), say in one short line that a stronger AI (like Claude Opus or GPT) would plan this better, and that they can switch the orb's AI in the box at the top of the chat for this question.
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
