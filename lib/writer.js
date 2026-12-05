// Runs engines that answer with text: any API-key service (Grok, Gemini, ChatGPT, Claude API,
// Perplexity, OpenRouter, Groq, custom) and local models through Ollama.
// For project tasks, Milo hands them the task card and the input files, then saves their
// answer into the output files and writes the handoff note for them.
import fs from 'node:fs';
import path from 'node:path';
import * as vault from './vault.js';
import * as web from './web.js';
import * as cloud from './cloud.js';
import * as placement from './placement.js';

const BASE = {
  openai: 'https://api.openai.com/v1',
  xai: 'https://api.x.ai/v1',
  groq: 'https://api.groq.com/openai/v1',
  mistral: 'https://api.mistral.ai/v1',
  deepseek: 'https://api.deepseek.com/v1',
  cerebras: 'https://api.cerebras.ai/v1',
  together: 'https://api.together.xyz/v1',
  meta: 'https://api.meta.ai/v1',
  moonshot: 'https://api.moonshot.ai/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  perplexity: 'https://api.perplexity.ai',
  google: 'https://generativelanguage.googleapis.com/v1beta/openai',
  ollama: 'http://127.0.0.1:11434/v1'
};

// Resolves an engine id ("key:<vaultId>" or "ollama:<model>") to connection details.
export function target(engineId, userId) {
  if (engineId.startsWith('ollama:')) { const model = engineId.slice(7); const w = placement.where(model); // its spot: which drive and graphics card (see placement.js)
    return { kind: 'openai', base: w.base + '/v1', root: w.base, local: true, cpu: !!w.cpu, missing: w.missing || '', key: 'ollama', model, name: 'Local · ' + model }; }
  if (engineId.startsWith('key:')) {
    const e = vault.raw(userId, engineId.slice(4));
    if (!e) return null;
    if (e.cloud) cloud.touch(e);
    const model = e.defaultModel || vault.pickModel(e);
    if (!model) return null;
    if (e.provider === 'anthropic') return { kind: 'anthropic', key: vault.decrypt(e.secret), model, name: `${e.name} · ${model}` };
    const base = e.provider === 'custom' ? e.baseUrl.replace(/\/$/, '') : BASE[e.provider];
    if (e.cloud) { e.lastUsed = Date.now(); e.reminded = false; } // for the idle reminder on rented GPUs
    return { kind: 'openai', base, key: vault.decrypt(e.secret), model, name: `${e.name} · ${model}`, ollama: !!(e.cloud && e.cloud.server) };
  }
  return null;
}

async function* sse(res) {
  const dec = new TextDecoder(); let buf = '';
  for await (const chunk of res.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const d = line.slice(5).trim();
      if (d === '[DONE]') return;
      try { yield JSON.parse(d); } catch {}
    }
  }
}

// Streams a reply. onText gets each piece of text. Returns { text, usage }.
// How every AI in Milo should sound: like Claude or ChatGPT. Clear, warm, plain; no emoji.
const TONE = '\n\nTone: write like a thoughtful, capable assistant (the way Claude or ChatGPT answer): clear, friendly and plain-spoken, confident without hype. No emoji, no exclamation-mark enthusiasm, no filler. Answer the question directly first, then add only what helps.';

// Milo's own AI on this computer talks to Ollama directly (not its ChatGPT-style door), so "thinking" can really be
// switched off and the model stays loaded between questions. Both made small models take a minute to say anything.
async function ollamaNative(t, system, messages, onText, signal, tools) {
  let text = ''; const usage = { input: 0, output: 0 };
  const conv = (m) => { if (!Array.isArray(m.content)) return { role: m.role, content: m.content };
    const txt = m.content.filter((x) => x.type === 'text').map((x) => x.text).join('\n');
    const imgs = m.content.filter((x) => x.type === 'image_url').map((x) => String((x.image_url || {}).url || '').replace(/^data:[^,]+,/, '')).filter(Boolean);
    return { role: m.role, content: txt, ...(imgs.length ? { images: imgs } : {}) }; };
  const useTools = !!(tools && web.perms(tools.userId).web !== 'off');
  const msgs = [{ role: 'system', content: system + (useTools ? web.PROMPT : '') }, ...messages.map(conv)];
  let retried = false;
  for (let round = 0; round < 7; round++) {
    const withTools = useTools && !!tools && round < 5;
    const res = await fetch((t.root || 'http://127.0.0.1:11434') + '/api/chat', { method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: t.model, messages: msgs, stream: true, think: false, keep_alive: '30m', options: { num_ctx: 8192, ...(t.cpu ? { num_gpu: 0 } : {}) }, ...(withTools ? { tools: web.TOOLS } : {}) }) });
    if (!res.ok) {
      const err = await errText(res);
      if (withTools && /tool|function/i.test(err)) { tools = null; msgs[0].content = system; continue; }
      if (/think/i.test(err)) return complete({ ...t, native: false }, system, messages, onText, signal, tools); // an old Ollama: use the other door
      throw new Error(err);
    }
    const calls = []; let said = ''; let buf = '';
    const dec = new TextDecoder();
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true }); let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
        let ev; try { ev = JSON.parse(line); } catch { continue; }
        if (ev.error) throw new Error(ev.error);
        const m = ev.message || {};
        if (m.content) { text += m.content; said += m.content; onText(m.content); }
        for (const tc of m.tool_calls || []) calls.push({ id: 'call_' + calls.length, type: 'function', function: { name: (tc.function || {}).name || '', arguments: typeof (tc.function || {}).arguments === 'string' ? tc.function.arguments : JSON.stringify((tc.function || {}).arguments || {}) } });
        if (ev.done) { usage.input += ev.prompt_eval_count || 0; usage.output += ev.eval_count || 0; }
      }
    }
    if (!calls.length || !useTools || !tools) {
      if (!text.trim() && !retried && !(signal && signal.aborted)) { retried = true; tools = null; msgs[0].content = system; msgs.push({ role: 'user', content: 'Answer my last message now, directly, in plain words.' }); continue; }
      break;
    }
    msgs.push({ role: 'assistant', content: said, tool_calls: calls.map((c) => ({ function: { name: c.function.name, arguments: (() => { try { return JSON.parse(c.function.arguments || '{}'); } catch { return {}; } })() } })) });
    for (const c of calls) { const out = await web.runTool(tools.userId, tools.ctx, c.function.name, c.function.arguments, tools.say); msgs.push({ role: 'tool', content: out.slice(0, 14000), tool_name: c.function.name }); }
    if (said) { text += '\n'; onText('\n'); }
  }
  return { text, usage };
}

export async function complete(t, system, messages, onText, signal, tools) {
  if (!String(system || '').includes('Tone: write like')) system = String(system || '') + TONE;
  if (t.missing) throw new Error(`This AI lives on ${t.missing}, which isn’t plugged in. Plug it in, or move the AI back on the Hardware page.`);
  if (t.local && t.native !== false) return ollamaNative(t, system, messages, onText, signal, tools);
  let text = ''; const usage = { input: 0, output: 0 };
  if (t.kind === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal,
      headers: { 'x-api-key': t.key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: t.model, max_tokens: 16000, system, messages: messages.map((m) => ({ role: m.role, content: m.content })), stream: true })
    });
    if (!res.ok) throw new Error(await errText(res));
    for await (const ev of sse(res)) {
      if (ev.type === 'message_start' && ev.message && ev.message.usage) usage.input += ev.message.usage.input_tokens || 0;
      if (ev.type === 'content_block_delta' && ev.delta && ev.delta.text) { text += ev.delta.text; onText(ev.delta.text); }
      if (ev.type === 'message_delta' && ev.usage) usage.output = ev.usage.output_tokens || usage.output;
      if (ev.type === 'error') throw new Error((ev.error && ev.error.message) || 'The service returned an error.');
    }
    return { text, usage };
  }
  // Web tools (search, read a page) when the person allows them. The AI may call them a few times before answering.
  const useTools = !!(tools && web.perms(tools.userId).web !== 'off');
  const msgs = [{ role: 'system', content: system + (useTools ? web.PROMPT : '') }, ...messages];
  let retried = false;
  for (let round = 0; round < 7; round++) {
    const withTools = useTools && !!tools && round < 5;
    const res = await fetch(t.base + '/chat/completions', {
      method: 'POST', signal,
      headers: { Authorization: 'Bearer ' + t.key, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://milo.app', 'X-Title': 'Milo' },
      body: JSON.stringify({ model: t.model, stream: true, messages: msgs, ...(withTools ? { tools: web.TOOLS } : {}), ...(t.local || t.ollama ? { think: false } : {}) })
    });
    if (!res.ok) {
      const err = await errText(res);
      if (withTools && /tool|function/i.test(err)) { tools = null; msgs[0].content = system; continue; } // this model can't use tools: answer without them
      throw new Error(err);
    }
    const calls = []; let said = '';
    for await (const ev of sse(res)) {
      const d = ev.choices && ev.choices[0] && ev.choices[0].delta;
      const piece = d && (d.content || '');
      if (piece) { text += piece; said += piece; onText(piece); }
      for (const tc of (d && d.tool_calls) || []) {
        const i = tc.index ?? calls.length; const c = calls[i] = calls[i] || { id: tc.id || 'call_' + i, type: 'function', function: { name: '', arguments: '' } };
        if (tc.id) c.id = tc.id; if (tc.function && tc.function.name) c.function.name += tc.function.name;
        if (tc.function && tc.function.arguments) c.function.arguments += typeof tc.function.arguments === 'string' ? tc.function.arguments : JSON.stringify(tc.function.arguments);
      }
      if (ev.usage) { usage.input += ev.usage.prompt_tokens || 0; usage.output += ev.usage.completion_tokens || 0; }
    }
    if (!calls.length || !useTools || !tools) {
      // Small local AIs sometimes 'think' and say nothing: ask once more, plainly, without tools.
      if (!text.trim() && !retried && !(signal && signal.aborted)) { retried = true; tools = null; msgs[0].content = system; msgs.push({ role: 'user', content: 'Answer my last message now, directly, in plain words.' }); continue; }
      break;
    }
    msgs.push({ role: 'assistant', content: said, tool_calls: calls.filter(Boolean) });
    for (const c of calls.filter(Boolean)) {
      const out = await web.runTool(tools.userId, tools.ctx, c.function.name, c.function.arguments, tools.say);
      msgs.push({ role: 'tool', tool_call_id: c.id, content: out.slice(0, 14000) });
    }
    if (said) { text += '\n'; onText('\n'); }
  }
  return { text, usage };
}

async function errText(res) {
  let msg = `The service answered with an error (${res.status}).`;
  try { const j = await res.json(); const m = (j.error && (j.error.message || j.error)) || j.message; if (m) msg += ' ' + String(m).slice(0, 300); } catch {}
  if (res.status === 401 || res.status === 403) msg = 'The service rejected the key. Check it in Settings › Engines.';
  if (res.status === 429) msg = 'The service says you’ve hit a rate or usage limit. Try again later or pick another engine.';
  return msg;
}

// ---------- project tasks ----------
const MAX_FILE = 60000, MAX_TOTAL = 220000;
const inside = (root, p) => { const r = path.resolve(root, p); return r === root || r.startsWith(root + path.sep) ? r : null; };

function tree(dir, depth = 0, out = [], base = dir) {
  if (out.length > 200 || depth > 3) return out;
  let items = []; try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const it of items) {
    if (it.name.startsWith('.') || it.name === 'node_modules') continue;
    const p = path.join(dir, it.name);
    out.push(path.relative(base, p).replace(/\\/g, '/') + (it.isDirectory() ? '/' : ''));
    if (it.isDirectory()) tree(p, depth + 1, out, base);
  }
  return out;
}

export function taskPrompt(p, t, cardText) {
  const root = path.resolve(p.dir);
  let rules = '';
  for (const f of ['CLAUDE.md', 'AGENTS.md']) { try { rules = fs.readFileSync(path.join(root, f), 'utf8'); break; } catch {} }
  const parts = []; let total = 0;
  for (const f of ['00_brief/MEMORY.md', '00_brief/BRIEF.md', '00_brief/HANDBOOK.md', ...t.inputs]) {
    const abs = inside(root, f); if (!abs) continue;
    try { const s = fs.statSync(abs); if (!s.isFile()) continue; let c = fs.readFileSync(abs, 'utf8'); if (c.length > MAX_FILE) c = c.slice(0, MAX_FILE) + '\n…(cut off)'; if (total + c.length > MAX_TOTAL) break; total += c.length; parts.push(`=== ${f} ===\n${c}`); } catch {}
  }
  const outs = t.outputs.length ? t.outputs : [`08_reports/${t.id}.md`];
  const format = outs.length === 1
    ? `Reply with ONLY the complete content of the file ${outs[0]}. No intro, no closing remarks.`
    : `Reply with the complete content of each file, each one starting with a line exactly like:\n=== FILE: <path> ===\nUse these paths: ${outs.join(', ')}`;
  const system = `You are an engine working on the project "${p.name}" through Milo. You can't run commands or open files yourself: Milo has given you the files you need below, and will save your reply into the project.\n\nProject rules:\n${rules.slice(0, 8000)}`;
  const user = `${cardText}\n\nFiles in the project folder:\n${tree(root).slice(0, 200).join('\n') || '(empty)'}\n\n${parts.join('\n\n') || '(No input files were given.)'}\n\n${t.pilot ? 'PILOT: make only 2 examples, then stop.\n\n' : ''}${format}`;
  return { system, messages: [{ role: 'user', content: user }], outs };
}

// Saves the answer into the output files (older versions are kept) and writes the handoff.
export function saveTask(p, t, outs, text, engineName) {
  const root = path.resolve(p.dir);
  const files = {};
  if (outs.length === 1) files[outs[0]] = text.replace(/^```[a-z]*\n([\s\S]*?)\n```\s*$/i, '$1');
  else {
    const re = /^=== FILE: (.+?) ===\s*$/gm; let m, last = null, lastIdx = 0;
    while ((m = re.exec(text))) { if (last) files[last] = text.slice(lastIdx, m.index).trim() + '\n'; last = m[1].trim(); lastIdx = re.lastIndex; }
    if (last) files[last] = text.slice(lastIdx).trim() + '\n';
    if (!Object.keys(files).length) files[outs[0]] = text;
  }
  const made = [];
  for (const [rel, content] of Object.entries(files)) {
    const abs = inside(root, rel); if (!abs) continue;
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    if (fs.existsSync(abs)) { const ext = path.extname(abs); try { fs.copyFileSync(abs, abs.slice(0, abs.length - ext.length) + `.v${Date.now()}` + ext); } catch {} }
    fs.writeFileSync(abs, content);
    made.push(rel);
  }
  fs.writeFileSync(path.join(root, '02_handoffs', t.id + '.md'), `STATUS: ${made.length ? 'done' : 'needs-check'}\nMADE: ${made.join(', ') || 'nothing'}\nNOTES: Written by ${engineName} through Milo. Check the files before building on them.\nOPEN: none\n`);
  return made;
}
