// Milo Studio: the bigger jobs Milo can do for you, each run by the best AI you have (or the one you pick).
//  - Deep research: a question in, a sourced report out, saved to your project or Milo/Research.
//  - Hand-off tasks: "clean up my Downloads", "fill in this spreadsheet". An AI agent works in a folder you
//    chose, optionally with its own web browser, and reports back. It never deletes (unwanted files go to a
//    _to_delete folder) and stops before buying, sending, publishing or submitting anything.
//  - Meeting notes: a recording's transcript becomes notes, decisions and action items.
//  - Listen: any project or report turned into a short spoken briefing.
//  - Make me a tool: describe a small app (a quote calculator, a tracker) and it appears as a board.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as events from './events.js';
import * as projects from './projects.js';
import * as home from './home.js';
import * as ai from './ai.js';
import * as tts from './tts.js';
import * as connections from './connections.js';
import * as jarvis from './jarvis.js';

const coll = (k) => { const db = store.get(); if (!db[k]) db[k] = []; return db[k]; };
const mine = (k, userId) => coll(k).filter((x) => x.userId === userId);
const slug = (s) => String(s || 'item').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'item';
const emit = (userId, d) => events.emit(userId, 'studio', d);
function saveDir(userId, projectId, sub) {
  const p = projectId ? projects.get(userId, projectId) : null;
  const d = p ? path.join(p.dir, '03_research', sub) : (home.dir(userId, 'Studio') ? path.join(home.dir(userId, 'Studio'), sub) : path.join(store.dataDir(), 'studio', sub));
  fs.mkdirSync(d, { recursive: true }); return d;
}

// ---------- deep research ----------
export function research(userId, b) {
  const q = String(b.question || '').trim(); if (q.length < 8) return { error: 'Ask a fuller question.' };
  const item = { id: store.id('rs_'), userId, question: q.slice(0, 2000), projectId: b.projectId || null, status: 'running', at: new Date().toISOString(), engine: '', file: '' };
  coll('research').unshift(item); store.save(); emit(userId, { kind: 'research', id: item.id });
  ai.run(userId, { need: 'research', engine: b.engine, kind: 'research', long: true, web: true, readOnly: true, allowTools: ['WebSearch', 'WebFetch'], title: 'Deep research · ' + q.slice(0, 50),
    system: 'You are a careful research analyst. Search the web widely (at least 8 different sources when the topic allows), read the most useful pages, cross-check facts and numbers, and note where sources disagree. Never invent sources.',
    prompt: `Research this thoroughly and write a report:\n\n${q}\n\nFormat (Markdown):\n# A clear title\n**Bottom line:** 2-3 sentences that answer the question.\n## Key findings\nBullets, each with a citation like [1].\n## Details\nShort sections with the evidence, numbers and dates.\n## Where sources disagree or are unsure\n## Sources\nNumbered list: [n] Title, publisher, date if known, full URL.\nWrite plainly for a busy non-technical reader.` })
    .then((r) => {
      item.engine = r.engineName || r.engine; item.status = r.error && !r.text ? 'failed' : 'done'; item.error = r.error || '';
      if (r.text) { const f = path.join(saveDir(userId, item.projectId, 'reports'), `${new Date().toISOString().slice(0, 10)}-${slug(q)}.md`); fs.writeFileSync(f, r.text); item.file = f; item.title = (r.text.match(/^#\s+(.+)$/m) || [])[1] || q.slice(0, 80); }
      store.save(); emit(userId, { kind: 'research', id: item.id, done: true });
      events.emit(userId, 'notice', { text: item.status === 'done' ? `Research ready: ${item.title}` : 'The research didn’t finish: ' + item.error, go: 'studio/research' });
    });
  return { ok: true, id: item.id };
}
export const researchList = (userId) => mine('research', userId).slice(0, 60);
export function readFile(userId, kind, id) {
  const x = mine(kind, userId).find((y) => y.id === id); if (!x || !x.file) return null;
  try { return { ...x, text: fs.readFileSync(x.file, 'utf8') }; } catch { return { ...x, text: '' }; }
}

// ---------- hand-off tasks (an agent works in a folder you chose) ----------
const RULES = `Rules you must follow:
- Work only inside this folder.
- Never delete anything. Move files you'd remove into a folder named _to_delete here, so the user can check them.
- Before anything that buys, pays, sends a message or email, publishes, or submits a form on a website: stop and write exactly what you would do under "Needs your OK" in your report instead of doing it.
- Never type passwords or payment details.
- When you finish, write a short plain report: what you did, what changed (file names), anything that needs the user's OK, and anything you couldn't do.`;
export function handoff(userId, b) {
  const job = String(b.job || '').trim(); if (job.length < 6) return { error: 'Say what you want done.' };
  const folder = path.resolve(String(b.folder || ''));
  const db = store.get();
  const ok = db.folders.some((f) => f.userId === userId && f.access === 'rw' && (folder === f.path || folder.startsWith(f.path + path.sep)));
  if (!ok || !fs.existsSync(folder)) return { error: 'Pick a folder you’ve let Milo change (Settings › Files & folders).' };
  if (b.browser && !connections.view().connections.some((c) => c.key === 'browser')) return { error: 'Connect the Web browser first (Settings › Connectors), so Milo can use its own browser.' };
  const engine = ai.best(userId, 'agent', b.engine);
  if (!engine) return { error: 'Hand-off tasks need an AI agent on this computer: Claude Code, Codex, Gemini CLI or Antigravity (Settings › Engines).' };
  const item = { id: store.id('ho_'), userId, job: job.slice(0, 3000), folder, browser: !!b.browser, status: 'running', at: new Date().toISOString(), engine, report: '' };
  coll('handoffs').unshift(item); store.save(); emit(userId, { kind: 'handoff', id: item.id });
  ai.run(userId, { engine, cwd: folder, kind: 'handoff', web: true, title: 'Hand-off · ' + job.slice(0, 50),
    prompt: `The user handed you this job:\n\n${job}\n\nYou're working in: ${folder}${b.browser ? '\nYou can use your web browser tool to visit websites, click and fill in forms.' : ''}\n\n${RULES}`,
    onStart: (run) => { item.runId = run.id; store.save(); } })
    .then((r) => { item.status = r.error && !r.text ? 'failed' : 'done'; item.report = r.text || r.error; item.engineName = r.engineName; item.endedAt = new Date().toISOString(); store.save(); emit(userId, { kind: 'handoff', id: item.id, done: true }); events.emit(userId, 'notice', { text: `Hand-off ${item.status === 'done' ? 'finished' : 'stopped'}: ${job.slice(0, 60)}`, go: 'studio/tasks' }); });
  return { ok: true, id: item.id };
}
export const handoffList = (userId) => mine('handoffs', userId).slice(0, 60);

// ---------- meeting notes ----------
export function meeting(userId, b) {
  const tx = String(b.transcript || '').trim(); if (tx.length < 40) return { error: 'The recording was too short or nothing was heard.' };
  const item = { id: store.id('mt_'), userId, title: String(b.title || 'Meeting').slice(0, 100), projectId: b.projectId || null, status: 'running', at: new Date().toISOString(), minutes: Number(b.minutes) || 0 };
  coll('meetings').unshift(item); store.save(); emit(userId, { kind: 'meeting', id: item.id });
  const dir = saveDir(userId, item.projectId, 'meetings');
  const base = `${new Date().toISOString().slice(0, 10)}-${slug(item.title)}`;
  fs.writeFileSync(path.join(dir, base + '-transcript.txt'), tx);
  ai.run(userId, { need: 'deep', engine: b.engine, kind: 'meeting', web: false, readOnly: true, title: 'Meeting notes · ' + item.title,
    system: 'You turn meeting transcripts into clear notes. Reply with JSON only.',
    prompt: `Transcript of "${item.title}":\n\n${tx.slice(0, 60000)}\n\nReply with JSON: {"summary":"3-5 sentences","decisions":["..."],"actions":[{"task":"short action","who":"name or empty","when":"date or empty"}],"notes":["key points"]}` })
    .then((r) => {
      const j = ai.json(r.text) || { summary: r.text || r.error, decisions: [], actions: [], notes: [] };
      item.notes = { summary: String(j.summary || ''), decisions: (j.decisions || []).slice(0, 30).map(String), actions: (j.actions || []).slice(0, 40).map((a) => ({ task: String(a.task || a), who: String(a.who || ''), when: String(a.when || '') })), notes: (j.notes || []).slice(0, 40).map(String) };
      const md = `# ${item.title}\n${new Date(item.at).toLocaleString()}\n\n## Summary\n${item.notes.summary}\n\n## Decisions\n${item.notes.decisions.map((x) => '- ' + x).join('\n') || '- none'}\n\n## Action items\n${item.notes.actions.map((a) => `- [ ] ${a.task}${a.who ? ' (' + a.who + ')' : ''}${a.when ? ' by ' + a.when : ''}`).join('\n') || '- none'}\n\n## Notes\n${item.notes.notes.map((x) => '- ' + x).join('\n')}\n`;
      item.file = path.join(dir, base + '.md'); fs.writeFileSync(item.file, md);
      item.status = 'done'; item.engine = r.engineName; store.save(); emit(userId, { kind: 'meeting', id: item.id, done: true });
      events.emit(userId, 'notice', { text: `Meeting notes ready: ${item.title} (${item.notes.actions.length} action items)`, go: 'studio/meetings' });
    });
  return { ok: true, id: item.id };
}
export const meetingList = (userId) => mine('meetings', userId).slice(0, 60);
export function meetingToProject(userId, id, pid) {
  const m = mine('meetings', userId).find((x) => x.id === id); const p = projects.get(userId, pid);
  if (!m || !m.notes || !p) return { error: 'Not found.' };
  let n = 0; for (const a of m.notes.actions) { const r = projects.addTask(userId, pid, { title: a.task.slice(0, 120), goal: `From the meeting "${m.title}"${a.who ? `, owner: ${a.who}` : ''}${a.when ? `, due ${a.when}` : ''}.` }); if (!r.error) n++; }
  return { ok: true, added: n };
}

// ---------- listen: a spoken briefing ----------
function wavJoin(bufs) {
  const parts = bufs.map((b) => { let i = 12; while (i < b.length - 8) { const id = b.toString('ascii', i, i + 4); const sz = b.readUInt32LE(i + 4); if (id === 'data') return { head: b.subarray(0, i), data: b.subarray(i + 8, i + 8 + sz) }; i += 8 + sz; } return null; }).filter(Boolean);
  if (!parts.length) return null;
  const data = Buffer.concat(parts.map((p) => p.data)); const head = Buffer.from(parts[0].head);
  head.writeUInt32LE(head.length + 8 + data.length - 8, 4);
  const sz = Buffer.alloc(8); sz.write('data', 0, 'ascii'); sz.writeUInt32LE(data.length, 4);
  return Buffer.concat([head, sz, data]);
}
export function listen(userId, b) {
  let src = '', title = 'Your briefing';
  if (b.projectId) { const p = projects.get(userId, b.projectId); if (!p) return { error: 'Project not found.' }; title = p.name; src = `Project "${p.name}". Steps: ${p.tasks.map((t) => `${t.title} (${t.status})${t.handoff ? ': ' + String(t.handoff).slice(0, 400) : ''}`).join('; ')}`; for (const f of ['00_brief/BRIEF.md']) { try { src += '\n' + fs.readFileSync(path.join(p.dir, f), 'utf8').slice(0, 6000); } catch {} } }
  else if (b.researchId) { const r = readFile(userId, 'research', b.researchId); if (!r) return { error: 'Report not found.' }; title = r.title || r.question; src = r.text.slice(0, 20000); }
  else { src = jarvis.digest(userId); title = 'Today'; }
  const item = { id: store.id('ls_'), userId, title, status: 'running', at: new Date().toISOString() };
  coll('listens').unshift(item); store.save(); emit(userId, { kind: 'listen', id: item.id });
  ai.run(userId, { need: 'deep', engine: b.engine, kind: 'listen', web: false, readOnly: true, title: 'Listen · ' + title,
    system: 'You write short spoken briefings, like a calm radio host. Plain sentences, no lists, no markdown, no URLs, numbers said naturally.',
    prompt: `Turn this into a spoken briefing of about ${Math.min(6, Math.max(1, Number(b.minutes) || 2))} minutes (about 140 words a minute). Start with the most important thing.\n\n${src}` })
    .then(async (r) => {
      item.script = (r.text || r.error || '').replace(/[#*_`>]/g, '').trim();
      try {
        const chunks = item.script.match(/[^.!?]+[.!?]+["”’]?\s*/g) || [item.script]; const groups = []; let cur = '';
        for (const c of chunks) { if ((cur + c).length > 900) { groups.push(cur); cur = ''; } cur += c; } if (cur.trim()) groups.push(cur);
        const outs = []; let type = '';
        for (const g of groups) { const a = await tts.speak(userId, g); if (a.error) throw new Error(a.error); outs.push(a.audio); type = a.type; }
        const buf = type === 'audio/wav' ? wavJoin(outs) : Buffer.concat(outs);
        if (buf) { const d = path.join(store.dataDir(), 'listen'); fs.mkdirSync(d, { recursive: true }); item.audio = path.join(d, item.id + (type === 'audio/wav' ? '.wav' : '.mp3')); fs.writeFileSync(item.audio, buf); item.type = type; }
      } catch { /* no voice installed: the app reads the script with the device's voice */ }
      item.status = 'done'; store.save(); emit(userId, { kind: 'listen', id: item.id, done: true });
      events.emit(userId, 'notice', { text: `Ready to listen: ${title}`, go: 'studio/listen' });
    });
  return { ok: true, id: item.id };
}
export const listenList = (userId) => mine('listens', userId).slice(0, 40).map((x) => ({ ...x, audio: !!x.audio }));
export function listenAudio(userId, id) { const x = mine('listens', userId).find((y) => y.id === id); return x && x.audio && fs.existsSync(x.audio) ? { file: x.audio, type: x.type } : null; }

// ---------- make me a tool / Pods (games, apps, visuals) ----------
const KIND_ICON = { game: '🎮', tool: '🧰', calc: '🧮', tracker: '✅', dash: '📊', quiz: '❓', timer: '⏱️', convert: '🔁', visual: '✨', story: '📖' };
const KIND_HINT = {
  game: 'It is a game: draw everything with canvas or CSS (no image files), 60fps with requestAnimationFrame, keyboard AND touch controls, a title screen, score, lives or a timer, sound with the Web Audio API (with a mute button), increasing difficulty, a game-over screen with restart, and a high score saved with miloStore.',
  tool: 'It is a handy tool: clear inputs, instant results, sensible defaults.',
  calc: 'It is a calculator: clear inputs with units, the answer big and clear, and how it was worked out.',
  tracker: 'It is a tracker: add, edit, tick off and delete items, totals and simple charts, everything saved with miloStore.',
  dash: 'It is a dashboard: cards with big numbers, simple charts drawn with SVG or canvas, editable data saved with miloStore.',
  quiz: 'It is a quiz or flashcards: questions, answers, a score and a review of mistakes.',
  timer: 'It is a timer or planner: big clear time, start, pause and reset, sounds when done, and settings saved with miloStore.',
  convert: 'It is a converter: type a value, see every unit at once, clear and instant.'
};
// No kind picked: work it out from what they asked for.
function guessKind(t) { t = String(t).toLowerCase(); return /\bgame|shooter|puzzle|snake|tetris|platformer|arcade|play\b/.test(t) ? 'game' : /calculat|mortgage|loan|interest|quote|estimate|price/.test(t) ? 'calc' : /track|habit|log\b|budget|expense|inventory|checklist|to-?do/.test(t) ? 'tracker' : /dashboard|chart|kpi|metrics|sales numbers/.test(t) ? 'dash' : /quiz|flashcard|trivia|learn|study/.test(t) ? 'quiz' : /timer|pomodoro|countdown|stopwatch|schedule|planner/.test(t) ? 'timer' : /convert|conversion|units/.test(t) ? 'convert' : 'tool'; }
const TDIR = () => path.join(store.dataDir(), 'tools');
export const toolList = (userId) => mine('tools', userId);
export function tool(userId, b) {
  const want = String(b.description || '').trim(); if (want.length < 8) return { error: 'Describe the tool in a sentence or two.' };
  if (!b.kind || !KIND_HINT[b.kind]) b = { ...b, kind: guessKind(want) };
  const prev = b.id ? mine('tools', userId).find((x) => x.id === b.id) : null;
  let old = ''; if (prev) { try { old = fs.readFileSync(path.join(TDIR(), prev.id + '.html'), 'utf8'); } catch {} }
  const item = prev || { id: store.id('tl_'), userId, name: String(b.name || shortName(want)).slice(0, 40), icon: String(b.icon || KIND_ICON[b.kind] || '🧰').slice(0, 4), kind: KIND_HINT[b.kind] ? b.kind : 'tool', at: new Date().toISOString() };
  item.status = 'building'; item.want = want;
  if (!prev) coll('tools').push(item); store.save(); emit(userId, { kind: 'tool', id: item.id });
  ai.run(userId, { need: 'deep', engine: b.engine, kind: 'tools', long: true, web: false, readOnly: true, title: (prev ? 'Improve tool · ' : 'Make a tool · ') + item.name,
    system: 'You build polished, self-contained web apps and games in one HTML file: the kind of thing people play with and show off.',
    prompt: `${prev ? `Here is the current version:\n\n${old.slice(0, 80000)}\n\nChange it like this: ${want}` : `Build this: ${want}`}
${KIND_HINT[b.kind || item.kind] || ''}

Requirements:
- One complete HTML file with inline <style> and <script>. No external files, fonts, scripts or network requests of any kind.
- Clean, modern, readable on a phone and a computer, dark and light friendly.
- To keep data between visits, use the async helpers window.miloStore.get(key) and window.miloStore.set(key, value) (values are JSON). Don't use localStorage or cookies.
- Plain-language labels. It should just work, with sensible starting values.
Reply with only the HTML file, inside one \`\`\`html code block.` })
    .then((r) => {
      const m = String(r.text || '').match(/```html\s*([\s\S]*?)```/i) || String(r.text || '').match(/(<!doctype html[\s\S]*<\/html>)/i);
      if (m) { fs.mkdirSync(TDIR(), { recursive: true }); fs.writeFileSync(path.join(TDIR(), item.id + '.html'), m[1]); const ti = /<title>([^<]{2,60})<\/title>/i.exec(m[1]); if (!prev && !b.name && ti && !/untitled|document/i.test(ti[1])) item.name = ti[1].trim().slice(0, 40);
        { const f = home.place(userId, 'Pods', item.name || 'Pod'); if (f) try { fs.writeFileSync(f + '.html', m[1]); item.file = f + '.html'; } catch {} } /* a copy in Milo folder › Pods */ item.status = 'ready'; item.updatedAt = new Date().toISOString(); item.engine = r.engineName; }
      else { item.status = prev ? 'ready' : 'failed'; item.error = r.error || 'The AI didn’t send back a tool. Try describing it differently.'; }
      store.save(); emit(userId, { kind: 'tool', id: item.id, done: true });
      events.emit(userId, 'notice', { text: item.status === 'ready' ? `Your tool is ready: ${item.name}` : item.error, go: 'tool/' + item.id });
    });
  return { ok: true, id: item.id };
}
// "A tip calculator: enter a bill and..." -> "A tip calculator"
function shortName(want) { const t = String(want || '').trim().split(/[:.\n—–]| - | that | which | where | to let /)[0].trim(); const w = t.split(/\s+/); return (w.length > 7 ? w.slice(0, 6).join(' ') + '…' : t) || 'My Pod'; }
export function toolRemove(userId, id) { const db = store.get(); db.tools = coll('tools').filter((x) => !(x.id === id && x.userId === userId)); try { fs.rmSync(path.join(TDIR(), id + '.html'), { force: true }); } catch {} store.save(); return { ok: true }; }
// The page served inside a locked-down frame, with miloStore talking to Milo through the parent window.
export function toolPage(userId, id) {
  if (!mine('tools', userId).some((x) => x.id === id)) return null;
  let html = ''; try { html = fs.readFileSync(path.join(TDIR(), id + '.html'), 'utf8'); } catch { return null; }
  const shim = `<script>(function(){var n=0,w={};addEventListener('message',function(e){var d=e.data||{};if(d.miloReply&&w[d.miloReply]){w[d.miloReply](d.value);delete w[d.miloReply];}});function ask(op,k,v){return new Promise(function(r){var id='r'+(++n);w[id]=r;parent.postMessage({miloTool:${JSON.stringify(id)},op:op,key:String(k),value:v,req:id},'*');});}window.miloStore={get:function(k){return ask('get',k)},set:function(k,v){return ask('set',k,v)}};})();</script>`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (h) => h + shim) : shim + html;
}
export function toolData(userId, id, op, key, value) {
  const t = mine('tools', userId).find((x) => x.id === id); if (!t) return { error: 'Not found.' };
  t.data = t.data || {}; key = String(key).slice(0, 100);
  if (op === 'set') { const s = JSON.stringify(value ?? null); if (s.length > 500000) return { error: 'Too big.' }; t.data[key] = value; store.save(); return { ok: true }; }
  return { value: t.data[key] ?? null };
}
