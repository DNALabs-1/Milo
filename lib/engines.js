// Every AI Milo can put to work, and the run queue that starts them.
//  - Agents on this computer (Claude Code, Codex, Gemini CLI): they open, edit and run things
//    inside the project folder themselves, on the plans you already pay for.
//  - Any other command-line AI (Aider, OpenCode, Copilot CLI, Goose…): found automatically or
//    added by the admin with a command template.
//  - Text engines (any API key, or local models through Ollama): Milo hands them the files and
//    saves their answer.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as store from './store.js';
import * as sys from './system.js';
import * as events from './events.js';
import * as vault from './vault.js';
import * as writer from './writer.js';
import * as control from './control.js';
import * as repos from './repos.js';
import * as connections from './connections.js';

const WIN = process.platform === 'win32';
let detected = null;

export const AGENTS = {
  claude: { name: 'Claude Code', cmd: 'claude', install: 'https://code.claude.com/docs/en/setup', plan: 'Runs on your Claude plan when you sign in to Claude Code' },
  codex: { name: 'Codex', cmd: 'codex', install: 'https://developers.openai.com/codex/cli', plan: 'Runs on your ChatGPT plan when you sign in to Codex' },
  gemini: { name: 'Gemini CLI', cmd: 'gemini', install: 'https://github.com/google-gemini/gemini-cli', plan: 'Runs on your Google account when you sign in to Gemini CLI' },
  grok: { name: 'Grok Build', cmd: 'grok', install: 'https://x.ai/cli', plan: 'Runs on your SuperGrok or X Premium+ plan when you sign in to Grok Build (xAI’s beta coding agent)' },
  agy: { name: 'Antigravity CLI', cmd: 'agy', install: 'https://antigravity.google', plan: 'Runs on your Google account when you sign in to Antigravity (Google’s replacement for Gemini CLI)' }
};
export const CLI = AGENTS; // older name

// Other command-line AIs Milo looks for. One click adds them; the admin can edit the command.
export const EXTRAS = [
  { id: 'aider', name: 'Aider', cmd: 'aider', template: 'aider --yes-always --no-auto-commits --message {prompt}' },
  { id: 'opencode', name: 'OpenCode', cmd: 'opencode', template: 'opencode run {prompt}' },
  { id: 'copilot', name: 'GitHub Copilot CLI', cmd: 'copilot', template: 'copilot -p {prompt} --allow-all-tools' },
  { id: 'cursor-agent', name: 'Cursor Agent', cmd: 'cursor-agent', template: 'cursor-agent -p --force {prompt}' },
  { id: 'qwen', name: 'Qwen Code', cmd: 'qwen', template: 'qwen -p {prompt} --approval-mode auto_edit' },
  { id: 'goose', name: 'Goose', cmd: 'goose', template: 'goose run -t {prompt}' },
  { id: 'amp', name: 'Amp', cmd: 'amp', template: 'amp -x {prompt}' },
  { id: 'crush', name: 'Crush', cmd: 'crush', template: 'crush run {prompt}' }
];

export function detect(force = false) {
  if (detected && !force) return detected;
  if (force) sys.refreshPath(); // something may have been installed since Milo started
  const out = {};
  for (const [k, v] of Object.entries(AGENTS)) {
    const p = sys.which(v.cmd);
    out[k] = { key: k, name: v.name, installed: !!p, path: p, version: p ? sys.version(v.cmd) : '', install: v.install, plan: v.plan };
  }
  const extras = EXTRAS.filter((x) => sys.which(x.cmd)).map((x) => ({ id: x.id, name: x.name, template: x.template }));
  detected = { ...out, extras, git: !!sys.which('git'), gh: !!sys.which('gh'), checkedAt: new Date().toISOString() };
  return detected;
}

// ---------- custom command-line engines ----------
const customs = () => { const s = store.get().settings; if (!s.customEngines) s.customEngines = []; return s.customEngines; };
export function addCustom(name, template) {
  name = String(name || '').trim().slice(0, 40); template = String(template || '').trim().slice(0, 400);
  if (!name || !template) return { error: 'Give it a name and a command.' };
  const e = { id: store.id('x_'), name, template };
  customs().push(e); store.save(); return { engine: e };
}
export function removeCustom(id) { const s = store.get().settings; s.customEngines = customs().filter((e) => e.id !== id); store.save(); }
export const listCustom = () => customs();

// ---------- local models cache (refreshed whenever the engines list is asked for) ----------
let localModels = [];
export function setLocalModels(list) { localModels = list || []; }

// Everything this user can pick, in the order shown.
export function available(userId) {
  const d = detect();
  const out = [];
  for (const k of Object.keys(AGENTS)) if (d[k].installed) out.push({ id: k, name: AGENTS[k].name, kind: 'agent', canEdit: true, canControl: k !== 'agy' && k !== 'grok' });
  for (const c of customs()) out.push({ id: 'cli:' + c.id, name: c.name, kind: 'cli', canEdit: true, canControl: false });
  for (const m of localModels) out.push({ id: 'ollama:' + m.name, name: 'Local · ' + m.name, kind: 'local', canEdit: false, canControl: false });
  for (const e of store.get().vault.filter((v) => v.userId === userId)) {
    const model = e.defaultModel || vault.pickModel(e);
    if (model) out.push({ id: 'key:' + e.id, name: `${e.name} · ${model}`, kind: 'key', canEdit: false, canControl: false });
  }
  return out;
}
export function name(id, userId) {
  if (AGENTS[id]) return AGENTS[id].name;
  const a = available(userId).find((x) => x.id === id);
  return a ? a.name : id;
}
export const isAgent = (id) => !!AGENTS[id];
export const valid = (id, userId) => available(userId).some((x) => x.id === id);

// ---------- project lock: keep each engine inside its folder ----------
export function writeLock(dir) {
  const g = store.get().settings.guard;
  if (!g.projectLock) return;
  const cdir = path.join(dir, '.claude');
  fs.mkdirSync(cdir, { recursive: true });
  const settings = {
    permissions: {
      deny: ['Read(~/.ssh/**)', 'Read(~/.aws/**)', 'Read(~/.gnupg/**)', 'Read(~/.config/gh/**)', 'Edit(~/.ssh/**)', 'Edit(~/.aws/**)', 'Edit(~/.gnupg/**)', 'Edit(~/.zshrc)', 'Edit(~/.bashrc)', 'Edit(~/.profile)'],
      allow: ['Edit(./**)']
    },
    sandbox: { enabled: true, failIfUnavailable: process.platform === 'darwin', filesystem: { denyRead: ['~/'], allowRead: ['.'] } }
  };
  try { fs.writeFileSync(path.join(cdir, 'settings.json'), JSON.stringify(settings, null, 2)); } catch {}
}

// ---------- run queue ----------
const procs = new Map();   // runId -> { kill() }
// Pause / carry on a run (its whole process tree): used when someone starts using this computer for something heavy
// while it's doing work for another of your computers.
// Keep a run's whole process tree at low priority (programs it starts later included).
// Runs a helper command without waiting for it, so Milo itself never freezes on it.
function bg(cmd, args) { try { const c = spawn(cmd, args, { windowsHide: true, stdio: 'ignore' }); c.on('error', () => {}); const t = setTimeout(() => { try { c.kill(); } catch {} }, 20000); c.on('exit', () => clearTimeout(t)); } catch {} }
export function lower(runId) {
  const p = procs.get(runId); if (!p || !p.pid) return;
  if (Date.now() - (p.lowAt || 0) < 60000) return; p.lowAt = Date.now(); // new helper processes get caught within a minute
  try {
    if (WIN) { bg('powershell', ['-NoProfile', '-Command', `$ids=@(${p.pid}); $i=0; while($i -lt $ids.Count){ Get-CimInstance Win32_Process -Filter "ParentProcessId=$($ids[$i])" | % { $ids += $_.ProcessId }; $i++ }; foreach($x in $ids){ try { (Get-Process -Id $x).PriorityClass = 'BelowNormal' } catch {} }`], { timeout: 15000, windowsHide: true }); return; }
    const all = [p.pid]; for (let i = 0; i < all.length && i < 200; i++) { const r = spawnSync('pgrep', ['-P', String(all[i])], { encoding: 'utf8' }); for (const x of (r.stdout || '').split(/\s+/).filter(Boolean)) all.push(Number(x)); }
    for (const x of all) { try { os.setPriority(x, os.constants.priority.PRIORITY_LOW); } catch {} }
  } catch {}
}
export function pause(runId, on) {
  const p = procs.get(runId); if (!p || !p.pid) return false;
  try {
    if (WIN) {
      const ps = `$ids=@(${p.pid}); $i=0; while($i -lt $ids.Count){ Get-CimInstance Win32_Process -Filter "ParentProcessId=$($ids[$i])" | % { $ids += $_.ProcessId }; $i++ }; Add-Type -Name N -Namespace W -MemberDefinition '[DllImport(\"ntdll.dll\")] public static extern int Nt${on ? 'Suspend' : 'Resume'}Process(IntPtr h); [DllImport(\"kernel32.dll\")] public static extern IntPtr OpenProcess(int a, bool b, int c);'; foreach($x in $ids){ $h=[W.N]::OpenProcess(0x0800,$false,$x); if($h -ne [IntPtr]::Zero){ [void][W.N]::Nt${on ? 'Suspend' : 'Resume'}Process($h) } }`;
      bg('powershell', ['-NoProfile', '-Command', ps]); // runs alongside Milo; Milo keeps answering while Windows pauses it
    } else {
      const sig = on ? 'STOP' : 'CONT'; const all = [p.pid]; for (let i = 0; i < all.length && i < 200; i++) { const r = spawnSync('pgrep', ['-P', String(all[i])], { encoding: 'utf8' }); for (const x of (r.stdout || '').split(/\s+/).filter(Boolean)) all.push(Number(x)); }
      for (const x of all) { try { process.kill(x, 'SIG' + sig); } catch {} }
    }
    return true;
  } catch { return false; }
}
const queue = [];

export function start(opts) {
  const db = store.get();
  const run = {
    id: store.id('r_'), userId: opts.userId, engine: opts.engine, engineName: name(opts.engine, opts.userId), cwd: opts.cwd, title: opts.title || 'Task',
    projectId: opts.projectId || null, taskId: opts.taskId || null, chatId: opts.chatId || null, control: !!opts.control,
    status: 'queued', createdAt: new Date().toISOString(), startedAt: null, endedAt: null, durationMs: 0,
    summary: '', sessionId: '', usage: { input: 0, output: 0, costUsd: 0 }, error: ''
  };
  db.runs.unshift(run);
  if (db.runs.length > 2000) db.runs.length = 2000;
  store.save();
  queue.push({ run, opts });
  events.emit(run.userId, 'run', run);
  pump();
  return run;
}

// Runs go in lanes: normal work shares Guardrails › max parallel; each swarm gets its own lane, capped by the
// project's "max helpers". A hard ceiling keeps the computer responsive whatever the settings.
const HARD_MAX = 24;
const laneOf = new Map(); // runId -> lane
function pump() {
  const max = Math.max(1, Number(store.get().settings.guard.maxParallel) || 1);
  for (let i = 0; i < queue.length;) {
    const { run, opts } = queue[i];
    if (run.status !== 'queued') { queue.splice(i, 1); continue; }
    if (procs.size >= HARD_MAX) break;
    const lane = opts.lane || 'main';
    const cap = opts.lane ? Math.max(1, Math.min(20, Number(opts.laneMax) || 4)) : max;
    let used = 0; for (const id of procs.keys()) if ((laneOf.get(id) || 'main') === lane) used++;
    if (used < cap) { queue.splice(i, 1); laneOf.set(run.id, lane); launch(run, opts); continue; }
    i++;
  }
}

function finish(run, opts, ok) {
  procs.delete(run.id); laneOf.delete(run.id);
  run.endedAt = new Date().toISOString();
  run.durationMs = run.startedAt ? Date.now() - new Date(run.startedAt).getTime() : 0;
  if (run.status !== 'stopped') { if (ok && !run.error) run.status = 'done'; else { run.status = 'failed'; if (!run.error) run.error = 'The engine stopped with an error. Open the log for details.'; } }
  store.save();
  events.emit(run.userId, 'run', run);
  if (opts.onDone) { try { opts.onDone(run); } catch (e) { console.error(e); } }
  pump();
}

// ---------- output parsers ----------
function friendlyClaude(o, run) {
  if (o.type === 'system' && o.session_id) { run.sessionId = o.session_id; return 'Started session'; }
  if (o.type === 'assistant' && o.message && Array.isArray(o.message.content)) {
    return o.message.content.map((c) => c.type === 'text' ? c.text : c.type === 'tool_use' ? toolLine(c.name, c.input) : '').filter(Boolean).join('\n');
  }
  if (o.type === 'result') {
    run.summary = String(o.result || '').slice(0, 4000);
    if (o.session_id) run.sessionId = o.session_id;
    const u = o.usage || {};
    run.usage.input += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
    run.usage.output += u.output_tokens || 0;
    run.usage.costUsd += o.total_cost_usd || 0;
    if (o.is_error) run.error = run.summary || 'The engine reported an error.';
  }
  return '';
}
function toolLine(n, input) {
  n = String(n || '');
  if (n.includes(control.SERVER)) {
    const act = n.split('__').pop(); const i = input || {};
    const what = i.text ? `“${String(i.text).slice(0, 40)}”` : i.keys ? String(i.keys) : (i.x != null ? `(${i.x}, ${i.y})` : i.title || i.window_title || '');
    return `🖥 ${act.replace(/_/g, ' ')} ${what}`.trim();
  }
  const i = input || {};
  const arg = i.file_path || i.path || i.command || i.url || i.query || '';
  return `→ ${n}${arg ? ': ' + String(arg).slice(0, 120) : ''}`;
}
function friendlyCodex(o, run) {
  if (o.thread_id && !run.sessionId) run.sessionId = o.thread_id;
  const item = o.item || (o.msg && o.msg.type ? o.msg : null);
  if (o.usage) { run.usage.input += o.usage.input_tokens || 0; run.usage.output += o.usage.output_tokens || 0; }
  if (item) {
    const text = item.text || item.message || '';
    if ((item.type === 'agent_message' || item.type === 'assistant_message') && text) { run.summary = String(text).slice(0, 4000); return text; }
    if (item.type === 'command_execution' && item.command) return '→ ' + String(item.command).slice(0, 160);
    if (item.type === 'file_change' && item.changes) return '→ edited ' + item.changes.map((c) => c.path).join(', ').slice(0, 200);
    if (item.type === 'mcp_tool_call') return toolLine(`${item.server || ''}__${item.tool || ''}`, item.arguments);
  }
  if (o.type === 'error' || (o.msg && o.msg.type === 'error')) { run.error = o.message || (o.msg && o.msg.message) || 'Codex error'; return 'Error: ' + run.error; }
  return '';
}
function sumTokens(obj, keys) { let n = 0; const walk = (x) => { if (!x || typeof x !== 'object') return; for (const [k, v] of Object.entries(x)) { if (typeof v === 'number' && keys.includes(k)) n += v; else walk(v); } }; walk(obj); return n; }
function friendlyGemini(o, run) {
  if (o.type === 'init') { if (o.session_id) run.sessionId = o.session_id; return 'Started session' + (o.model ? ' · ' + o.model : ''); }
  if (o.type === 'message' && o.role === 'assistant') {
    const c = typeof o.content === 'string' ? o.content : Array.isArray(o.content) ? o.content.map((x) => x.text || '').join('') : '';
    run._acc = o.delta ? (run._acc || '') + c : c;
    run.summary = String(run._acc).slice(-4000);
    return o.delta ? '' : c;
  }
  if (o.type === 'tool_use') return toolLine(o.tool_name || o.name, o.parameters || o.args);
  if (o.type === 'error') { const m = o.message || (o.error && o.error.message) || ''; if (o.severity === 'error' || o.fatal) run.error = m; return m ? 'Warning: ' + m : ''; }
  if (o.type === 'result') {
    if (o.response && !run.summary) run.summary = String(o.response).slice(-4000);
    run.usage.input += sumTokens(o.stats, ['input_tokens', 'prompt', 'promptTokenCount', 'input']);
    run.usage.output += sumTokens(o.stats, ['output_tokens', 'candidates', 'candidatesTokenCount', 'output']);
    if (o.status === 'error' || o.error) run.error = (o.error && (o.error.message || o.error)) || 'Gemini reported an error.';
    if (run._acc && run._acc.length) return run._acc.split('\n').slice(-6).join('\n');
  }
  return '';
}
const PARSE = { claude: friendlyClaude, codex: friendlyCodex, gemini: friendlyGemini };

function quote(s) {
  s = String(s).replace(/[\r\n]+/g, ' ');
  return WIN ? `"${s.replace(/"/g, "'").replace(/%/g, ' percent')}"` : `'${s.replace(/'/g, `'\\''`)}'`;
}

// ---------- launch ----------
function launch(run, opts) {
  const logFile = path.join(store.RUNS_DIR, run.id + '.log');
  const log = fs.createWriteStream(logFile, { flags: 'a' });
  const say = (text) => { if (!text) return; log.write(String(text).replace(/\n/g, '\n') + '\n'); events.emit(run.userId, 'runlog', { id: run.id, text }); };
  const fail = (msg) => { run.error = msg; say('Error: ' + msg); log.end(); finish(run, opts, false); };
  run.status = 'running'; run.startedAt = new Date().toISOString(); store.save();
  events.emit(run.userId, 'run', run);

  // Text engines (API keys, local models)
  if (!AGENTS[run.engine] && !run.engine.startsWith('cli:')) {
    const t = writer.target(run.engine, run.userId);
    if (!t) return fail('This engine isn’t connected any more. Check Settings › Engines.');
    if (!opts.write) return fail('This engine can’t do that kind of job.');
    const ctrl = new AbortController();
    procs.set(run.id, { kill: () => ctrl.abort() });
    say(`Asking ${t.name}…`);
    let line = '', last = Date.now();
    writer.complete(t, opts.write.system, opts.write.messages, (piece) => {
      line += piece;
      const parts = line.split('\n'); line = parts.pop();
      for (const p of parts) if (p.trim()) { log.write(p + '\n'); if (Date.now() - last > 120) { events.emit(run.userId, 'runlog', { id: run.id, text: p }); last = Date.now(); } }
    }, ctrl.signal, opts.web === false ? null : { userId: run.userId, ctx: { who: t.name, webOk: false }, say }).then((r) => {
      if (line.trim()) say(line);
      run.usage.input += r.usage.input; run.usage.output += r.usage.output;
      run.summary = r.text.slice(0, 4000);
      if (opts.write.finish) { try { const made = opts.write.finish(r.text); if (made && made.length) say('Saved: ' + made.join(', ')); } catch (e) { run.error = 'Couldn’t save the result: ' + e.message; } }
      if (!r.text.trim()) run.error = 'The engine sent back an empty answer.';
      log.end(); finish(run, opts, true);
    }).catch((e) => { if (run.status === 'stopped') { log.end(); finish(run, opts, false); } else fail(e.name === 'AbortError' ? 'Stopped.' : e.message); });
    return;
  }

  // Command-line engines
  let cmd, args, stdinText = null, shell = WIN, env = { ...process.env }, cleanup = null;
  const tools = opts.projectDir && !opts.readOnly ? repos.enabled(run.userId).slice(0, 12) : [];
  const prompt = opts.prompt + (run.control ? control.PROMPT : '') + (tools.length ? `\n\nTools you may use (GitHub repos the user downloaded; read and run them, don't change them):\n${tools.map((t) => `- ${t.full}: ${t.dir}${t.why ? ' — ' + t.why : ''}`).join('\n')}` : '');
  if (run.engine.startsWith('cli:')) {
    const c = customs().find((x) => 'cli:' + x.id === run.engine);
    if (!c) return fail('This engine was removed. Pick another one.');
    cmd = c.template.includes('{prompt}') ? c.template.replace('{prompt}', quote(prompt)) : c.template;
    if (!c.template.includes('{prompt}')) stdinText = prompt;
    args = []; shell = true;
  } else {
    const det = detect();
    if (!det[run.engine] || !det[run.engine].installed) return fail(`${AGENTS[run.engine].name} isn’t installed on this computer.`);
    if (opts.projectDir) writeLock(opts.projectDir);
    const g = store.get().settings.guard;
    let wired = null;
    if (run.control) {
      if (!control.usable()) { if (!control.status().enabled) events.emit(run.userId, 'blocked', { setting: 'control', what: 'use the screen, mouse and keyboard for “' + String(run.title || 'this task').slice(0, 60) + '”', why: 'Computer control is off', change: 'Turn computer control on' }); return fail('Computer control is off or not set up. Turn it on in Settings › Computer control.'); }
      const rdir = path.join(store.RUNS_DIR, run.id); fs.mkdirSync(rdir, { recursive: true });
      wired = control.wire(run.engine, rdir, run.cwd);
      if (!wired) return fail('Couldn’t connect the desktop tool to this engine.');
      Object.assign(env, wired.env || {}); cleanup = wired.cleanup || null;
      say('🖥 Computer control is ON for this run. Press Stop in Milo to end it.');
      sys.openUrl(`http://localhost:${process.env.MILO_PORT || 4777}/#/run/${run.id}`);
    }
    cmd = AGENTS[run.engine].cmd; stdinText = prompt;
    if (run.engine === 'claude') {
      args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', opts.readOnly ? 'plan' : (g.claudePermissionMode || 'acceptEdits')];
      if (opts.resumeId) args.push('--resume', opts.resumeId);
      else if (opts.continueLast) args.push('--continue'); // pick up the last conversation in that folder
      for (const d of opts.addDirs || []) args.push('--add-dir', d); // extra folders it may write to
      for (const t of tools) args.push('--add-dir', t.dir); // downloaded tools it may read and run
    } else if (run.engine === 'codex') {
      args = ['exec', '--json', '--skip-git-repo-check', '--sandbox', opts.readOnly ? 'read-only' : (g.codexSandbox || 'workspace-write')];
    } else if (run.engine === 'grok') {
      // Grok Build (xAI): the prompt goes in as an argument; it prints its answer
      cmd = sys.which('grok') || 'grok'; shell = false; stdinText = null;
      args = ['-p', prompt];
    } else if (run.engine === 'agy') {
      // Antigravity takes the prompt as an argument and prints plain text
      cmd = sys.which('agy') || 'agy'; shell = false; stdinText = null;
      args = ['-p', prompt, '--output-format', 'text', '--mode', 'accept-edits'];
    } else {
      args = ['-p', 'Follow the instructions given above.', '--output-format', 'stream-json', '--approval-mode', g.geminiApproval || 'auto_edit'];
      // Not signed in with Google? Use the free Gemini key from Milo's key vault instead.
      if (!env.GEMINI_API_KEY && !fs.existsSync(path.join(process.env.USERPROFILE || process.env.HOME || '', '.gemini', 'oauth_creds.json'))) {
        const gk = store.get().vault.find((v) => v.userId === run.userId && v.provider === 'google');
        if (gk) { try { env.GEMINI_API_KEY = vault.decrypt(gk.secret); env.GEMINI_DEFAULT_AUTH_TYPE = 'gemini-api-key'; } catch {} }
      }
      if (opts.resumeId) args.push('--resume', opts.resumeId);
    }
    if (wired) args.push(...wired.args);
    const cx = connections.runArgs(run.engine); // outside services (Settings › Connections)
    if (run.engine === 'claude' && (cx.args.length || (opts.allowTools || []).length)) args.push('--allowedTools', ...cx.args, ...(opts.allowTools || []));
    else if (cx.args.length) args.push(...cx.args);
    Object.assign(env, cx.env);
    if (run.engine === 'codex') { for (const f of opts.images || []) args.push('--image', f); args.push('-'); }
  }
  let child;
  try { child = spawn(cmd, args, { cwd: run.cwd, shell, env, windowsHide: true }); } catch (e) { return fail(e.message); }
  procs.set(run.id, { pid: child.pid, kill: () => { if (WIN) spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']); else { const all = [child.pid]; for (let i = 0; i < all.length && i < 200; i++) { const r = spawnSync('pgrep', ['-P', String(all[i])], { encoding: 'utf8' }); for (const x of (r.stdout || '').split(/\s+/).filter(Boolean)) all.push(Number(x)); } for (const x of all.reverse()) { try { process.kill(x, 'SIGCONT'); process.kill(x, 'SIGTERM'); } catch {} } } } }); // the whole tree: an AI's own helpers stop too
  if (opts.low) { try { os.setPriority(child.pid, os.constants.priority.PRIORITY_LOW); } catch {} } // work for another computer: whoever is using this one comes first
  if (stdinText !== null) child.stdin.write(stdinText);
  child.stdin.end();
  child.stdin.on('error', () => {});
  const parse = PARSE[run.engine];
  let buf = '', tail = [];
  const onData = (chunk, isErr) => {
    buf += chunk.toString();
    const lines = buf.split(/\r?\n/); buf = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      log.write((isErr ? '[stderr] ' : '') + line + '\n');
      let text = '';
      if (parse && !isErr) { try { text = parse(JSON.parse(line), run); } catch { text = line; } }
      else text = isErr ? (/error|fail/i.test(line) ? line : '') : line;
      if (!parse && !isErr) { tail.push(line); if (tail.length > 80) tail.shift(); }
      if (text) events.emit(run.userId, 'runlog', { id: run.id, text });
    }
  };
  child.stdout.on('data', (c) => onData(c, false));
  child.stderr.on('data', (c) => onData(c, true));
  child.on('error', (e) => { run.error = e.message; });
  child.on('close', (code) => {
    if (cleanup) cleanup();
    if (!parse) run.summary = tail.join('\n').slice(-4000);
    if (code !== 0 && !run.error && run.status !== 'stopped') run.error = `Exited with code ${code}. Open the log for details.`;
    log.end(); finish(run, opts, code === 0);
  });
}

export function stop(runId, userId) {
  const db = store.get();
  const run = db.runs.find((r) => r.id === runId && r.userId === userId);
  if (!run) return;
  const q = queue.findIndex((x) => x.run.id === runId);
  if (q >= 0) { const [x] = queue.splice(q, 1); run.status = 'stopped'; run.summary = run.summary || 'Stopped.'; run.endedAt = new Date().toISOString(); store.save(); events.emit(userId, 'run', run); if (x.opts && x.opts.onDone) { try { x.opts.onDone(run); } catch {} } return; }
  run.status = 'stopped';
  const p = procs.get(runId);
  if (p) p.kill(); else { run.endedAt = new Date().toISOString(); }
  store.save();
  events.emit(userId, 'run', run);
}

export function readLog(runId) {
  const f = path.join(store.RUNS_DIR, runId + '.log');
  if (!fs.existsSync(f)) return [];
  const run = store.get().runs.find((r) => r.id === runId) || {};
  const parse = PARSE[run.engine];
  const lines = fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).slice(-2000);
  const fake = { usage: { input: 0, output: 0, costUsd: 0 }, summary: '', sessionId: '' };
  const out = [];
  for (const l of lines) {
    if (l.startsWith('[stderr]')) { if (/error|fail/i.test(l)) out.push(l.slice(9)); continue; }
    if (!parse) { out.push(l); continue; }
    try { const t = parse(JSON.parse(l), fake); if (t) out.push(t); } catch { out.push(l); }
  }
  return out;
}
