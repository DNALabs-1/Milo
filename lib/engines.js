// Finds Claude Code and Codex on this computer and runs tasks with them.
// Each task is a fresh run started inside its folder; the folder is the memory.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as sys from './system.js';
import * as events from './events.js';

const WIN = process.platform === 'win32';
let detected = null;

export const CLI = {
  claude: { name: 'Claude Code', cmd: 'claude', install: 'https://code.claude.com/docs/en/setup', plan: 'Runs on your Claude plan when you sign in to Claude Code' },
  codex: { name: 'Codex', cmd: 'codex', install: 'https://developers.openai.com/codex/cli', plan: 'Runs on your ChatGPT plan when you sign in to Codex' }
};

export function detect(force = false) {
  if (detected && !force) return detected;
  const out = {};
  for (const [k, v] of Object.entries(CLI)) {
    const p = sys.which(v.cmd);
    out[k] = { key: k, name: v.name, installed: !!p, path: p, version: p ? sys.version(v.cmd) : '', install: v.install, plan: v.plan };
  }
  detected = { ...out, checkedAt: new Date().toISOString() };
  return detected;
}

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
    sandbox: {
      enabled: true,
      failIfUnavailable: process.platform === 'darwin',
      filesystem: { denyRead: ['~/'], allowRead: ['.'] }
    }
  };
  const f = path.join(cdir, 'settings.json');
  try { fs.writeFileSync(f, JSON.stringify(settings, null, 2)); } catch {}
}

// ---------- run queue ----------
const procs = new Map();
const queue = [];

function runningCount() { return [...procs.keys()].length; }

export function start(opts) {
  const db = store.get();
  const run = {
    id: store.id('r_'), userId: opts.userId, engine: opts.engine, cwd: opts.cwd, title: opts.title || 'Task',
    projectId: opts.projectId || null, taskId: opts.taskId || null, chatId: opts.chatId || null,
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

function pump() {
  const max = Math.max(1, Number(store.get().settings.guard.maxParallel) || 1);
  while (queue.length && runningCount() < max) {
    const { run, opts } = queue.shift();
    if (run.status !== 'queued') continue;
    launch(run, opts);
  }
}

function friendlyClaude(o, run) {
  if (o.type === 'system' && o.session_id) { run.sessionId = o.session_id; return 'Started session'; }
  if (o.type === 'assistant' && o.message && Array.isArray(o.message.content)) {
    return o.message.content.map((c) => c.type === 'text' ? c.text : c.type === 'tool_use' ? `→ ${c.name}${c.input && (c.input.file_path || c.input.path || c.input.command) ? ': ' + String(c.input.file_path || c.input.path || c.input.command).slice(0, 120) : ''}` : '').filter(Boolean).join('\n');
  }
  if (o.type === 'result') {
    run.summary = String(o.result || '').slice(0, 4000);
    if (o.session_id) run.sessionId = o.session_id;
    const u = o.usage || {};
    run.usage.input += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
    run.usage.output += u.output_tokens || 0;
    run.usage.costUsd += o.total_cost_usd || 0;
    if (o.is_error) run.error = run.summary || 'The engine reported an error.';
    return '';
  }
  return '';
}

function friendlyCodex(o, run) {
  if (o.thread_id && !run.sessionId) run.sessionId = o.thread_id;
  const item = o.item || (o.msg && o.msg.type ? o.msg : null);
  if (o.usage) { run.usage.input += o.usage.input_tokens || 0; run.usage.output += o.usage.output_tokens || 0; }
  if (o.msg && o.msg.type === 'token_count' && o.msg.info && o.msg.info.total_token_usage) {
    const t = o.msg.info.total_token_usage; run.usage.input = t.input_tokens || run.usage.input; run.usage.output = t.output_tokens || run.usage.output;
  }
  if (item) {
    const text = item.text || item.message || '';
    if ((item.type === 'agent_message' || item.type === 'assistant_message') && text) { run.summary = String(text).slice(0, 4000); return text; }
    if (item.type === 'command_execution' && item.command) return '→ ' + String(item.command).slice(0, 160);
    if (item.type === 'file_change' && item.changes) return '→ edited ' + item.changes.map((c) => c.path).join(', ').slice(0, 200);
    if (item.type === 'reasoning') return '';
  }
  if (o.type === 'error' || (o.msg && o.msg.type === 'error')) { run.error = o.message || (o.msg && o.msg.message) || 'Codex error'; return 'Error: ' + run.error; }
  return '';
}

function launch(run, opts) {
  const g = store.get().settings.guard;
  const logFile = path.join(store.RUNS_DIR, run.id + '.log');
  const log = fs.createWriteStream(logFile, { flags: 'a' });
  const det = detect();
  if (!det[run.engine] || !det[run.engine].installed) {
    run.status = 'failed'; run.error = `${CLI[run.engine] ? CLI[run.engine].name : run.engine} isn’t installed on this computer.`;
    run.endedAt = new Date().toISOString(); store.save(); events.emit(run.userId, 'run', run); log.end(); pump(); if (opts.onDone) opts.onDone(run); return;
  }
  if (opts.projectDir) writeLock(opts.projectDir);
  let args, stdinText = null;
  if (run.engine === 'claude') {
    args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', g.claudePermissionMode || 'acceptEdits'];
    if (opts.resumeId) args.push('--resume', opts.resumeId);
    stdinText = opts.prompt;
  } else {
    const safe = String(opts.prompt).replace(/["\r\n]+/g, ' ').trim();
    args = ['exec', '--json', '--skip-git-repo-check', '--sandbox', g.codexSandbox || 'workspace-write', WIN ? `"${safe}"` : safe];
  }
  run.status = 'running'; run.startedAt = new Date().toISOString(); store.save();
  events.emit(run.userId, 'run', run);
  const child = spawn(CLI[run.engine].cmd, args, { cwd: run.cwd, shell: WIN, env: process.env, windowsHide: true });
  procs.set(run.id, child);
  if (stdinText !== null) { child.stdin.write(stdinText); }
  child.stdin.end();
  let buf = '';
  const onData = (chunk, isErr) => {
    buf += chunk.toString();
    const lines = buf.split(/\r?\n/); buf = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      log.write(line + '\n');
      let text = '';
      try {
        const o = JSON.parse(line);
        text = run.engine === 'claude' ? friendlyClaude(o, run) : friendlyCodex(o, run);
      } catch { text = isErr ? '' : line; if (isErr && /error/i.test(line)) text = line; }
      if (text) events.emit(run.userId, 'runlog', { id: run.id, text });
    }
  };
  child.stdout.on('data', (c) => onData(c, false));
  child.stderr.on('data', (c) => { log.write('[stderr] ' + c.toString()); onData(c, true); });
  child.on('error', (e) => { run.error = e.message; });
  child.on('close', (code) => {
    procs.delete(run.id);
    log.end();
    run.endedAt = new Date().toISOString();
    run.durationMs = Date.now() - new Date(run.startedAt).getTime();
    if (run.status === 'stopped') {}
    else if (code === 0 && !run.error) run.status = 'done';
    else { run.status = 'failed'; if (!run.error) run.error = `Exited with code ${code}. Open the log for details.`; }
    store.save();
    events.emit(run.userId, 'run', run);
    if (opts.onDone) { try { opts.onDone(run); } catch (e) { console.error(e); } }
    pump();
  });
}

export function stop(runId, userId) {
  const db = store.get();
  const run = db.runs.find((r) => r.id === runId && r.userId === userId);
  if (!run) return;
  const q = queue.findIndex((x) => x.run.id === runId);
  if (q >= 0) queue.splice(q, 1);
  run.status = 'stopped';
  const child = procs.get(runId);
  if (child) {
    if (WIN) spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
    else child.kill('SIGTERM');
  } else { run.endedAt = new Date().toISOString(); }
  store.save();
  events.emit(userId, 'run', run);
}

export function readLog(runId) {
  const f = path.join(store.RUNS_DIR, runId + '.log');
  if (!fs.existsSync(f)) return [];
  const lines = fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).slice(-2000);
  const fake = { usage: { input: 0, output: 0, costUsd: 0 } };
  const out = [];
  for (const l of lines) {
    if (l.startsWith('[stderr]')) { if (/error/i.test(l)) out.push(l); continue; }
    try { const o = JSON.parse(l); const run = store.get().runs.find((r) => r.id === runId) || {}; const t = (run.engine === 'codex' ? friendlyCodex : friendlyClaude)(o, { ...fake, summary: '', sessionId: '' }); if (t) out.push(t); } catch { out.push(l); }
  }
  return out;
}
