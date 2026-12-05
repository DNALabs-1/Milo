// One way for Milo's features to ask an AI for something, and to pick the strongest AI available.
//  - best(userId, need): the strongest connected AI for the job. 'deep' = research, reports, tools, summaries;
//    'agent' = needs to work in files or a browser; 'fast' = cheap, quick jobs (free and local first); 'vision' = sees pictures.
//  - run(userId, opts): runs it and resolves with the full text answer.
// The person can always pick a different AI; 'auto' means "the best one I have".
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as engines from './engines.js';
import * as look from './look.js';

const AGENT = { claude: 100, codex: 96, grok: 88, gemini: 82, agy: 78 };
function keyScore(e) {
  const m = String(e.defaultModel || '').toLowerCase() + ' ' + (e.models || []).slice(0, 1).join(' ').toLowerCase();
  const p = e.provider;
  if (e.cloud) { const b = Number((m.match(/(\d+)\s*b\b/) || [])[1]) || 30; return 50 + Math.min(40, b / 4); }
  if (p === 'anthropic') return /opus/.test(m) ? 98 : 92;
  if (p === 'openai') return /gpt-5/.test(m) ? 95 : 85;
  if (p === 'google') return /pro/.test(m) ? 90 : 80;
  if (p === 'xai') return 88; if (p === 'moonshot') return 85; if (p === 'deepseek') return 82; if (p === 'meta') return 80;
  if (p === 'openrouter') return /claude|gpt-5|gemini.*pro/.test(m) ? 90 : 75;
  if (p === 'mistral') return 76; if (p === 'perplexity') return 72; if (p === 'together') return 74;
  if (p === 'groq' || p === 'cerebras') return 70;
  return 65;
}
const FREE = new Set(['google', 'groq', 'cerebras', 'mistral', 'openrouter']);
const size = (id) => Number((String(id).match(/:(\d+(?:\.\d+)?)b/) || [])[1]) || 4;

export function ranked(userId, need = 'deep') {
  const db = store.get();
  const out = [];
  for (const e of engines.available(userId)) {
    let s = 0, cost = 2;
    if (AGENT[e.id]) { s = AGENT[e.id]; cost = e.id === 'gemini' || e.id === 'agy' ? 0 : 1; }
    else if (e.id.startsWith('cli:')) { s = 60; cost = 1; }
    else if (e.id.startsWith('ollama:')) { s = 30 + Math.min(45, size(e.id) * 1.2); cost = 0; }
    else if (e.id.startsWith('key:')) { const v = db.vault.find((x) => x.id === e.id.slice(4)); s = v ? keyScore(v) : 50; cost = v && FREE.has(v.provider) ? 0 : 2; }
    const agent = !!AGENT[e.id] || e.id.startsWith('cli:');
    if (need === 'agent' && !agent) continue;
    let score = s;
    if (need === 'fast') score = (cost === 0 ? 60 : cost === 1 ? 30 : 0) + Math.min(s, 80) / 2 - (agent ? 15 : 0); // free and quick first, still sensible
    if (need === 'research' && v_isPerplexity(db, e.id)) score += 12;
    out.push({ id: e.id, name: e.id.startsWith('ollama:') ? 'Local · ' + e.id.slice(7) : e.name, score, agent, free: cost === 0 });
  }
  if (need === 'vision') { const vs = look.visionEngines(userId).map((x) => x.id); return out.filter((x) => vs.includes(x.id)).sort((a, b) => b.score - a.score); }
  return out.sort((a, b) => b.score - a.score);
}
const v_isPerplexity = (db, id) => id.startsWith('key:') && (db.vault.find((x) => x.id === id.slice(4)) || {}).provider === 'perplexity';

export function best(userId, need = 'deep', choice) {
  const r = ranked(userId, need);
  if (choice && choice !== 'auto' && engines.valid(choice, userId)) return choice;
  return (r[0] || {}).id || '';
}

// Run one AI job and get its whole answer back. Agents write long answers to a file (outFile) so nothing is cut.
export function run(userId, o) {
  return new Promise((resolve) => {
    const engine = o.engine && o.engine !== 'auto' ? o.engine : best(userId, o.need || 'deep');
    if (!engine) return resolve({ error: 'Connect an AI first (Settings › Engines).' });
    const isText = !engines.isAgent(engine) && !engine.startsWith('cli:');
    const cwd = o.cwd || path.join(store.dataDir(), 'jobs', o.kind || 'misc');
    fs.mkdirSync(cwd, { recursive: true });
    const outFile = !isText && o.long ? path.join(cwd, `answer-${Date.now()}.md`) : '';
    let text = '';
    const run_ = engines.start({
      userId, engine, cwd, title: o.title || 'Milo job', readOnly: !!o.readOnly, web: o.web !== false, addDirs: o.addDirs, allowTools: o.allowTools, projectDir: o.projectDir, images: o.images,
      prompt: `${o.system || ''}\n\n${o.prompt}${outFile ? `\n\nWrite your complete answer, in Markdown, to this file: ${outFile}. Then reply with one short sentence.` : ''}`,
      write: isText ? { system: o.system || 'You are a helpful assistant.', messages: [{ role: 'user', content: o.content || o.prompt }], finish: (t) => { text = t; return []; } } : undefined,
      onDone: (r) => {
        if (outFile) { try { text = fs.readFileSync(outFile, 'utf8'); } catch {} }
        if (!text) text = r.summary || '';
        resolve({ text: String(text).trim(), engine, engineName: engines.name(engine, userId), error: r.status === 'failed' ? (r.error || 'The AI stopped with an error.') : '', runId: r.id });
      }
    });
    if (o.onStart) o.onStart(run_, engine);
  });
}

// Pull a JSON object or array out of an AI answer.
export function json(text) {
  const t = String(text || '');
  const m = t.match(/```(?:json)?\s*([\s\S]*?)```/) || t.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  try { return JSON.parse(m ? m[1] : t); } catch { return null; }
}
