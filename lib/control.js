// Computer control: lets an engine see the screen and use the mouse, keyboard and apps.
// It uses the open-source "computer-control-mcp" tool (MIT), installed with uv.
// Off by default; the admin turns it on, and each task has to opt in.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import * as store from './store.js';
import * as sys from './system.js';

const WIN = process.platform === 'win32';
const TOOL = 'computer-control-mcp';
export const SERVER = 'milo_desktop';
let busy = false, lastLog = '';

function cfg() {
  const s = store.get().settings;
  if (!s.control) s.control = { enabled: false, bin: '' };
  return s.control;
}

function uvPath() {
  return sys.which('uv') || [path.join(os.homedir(), '.local', 'bin', WIN ? 'uv.exe' : 'uv'), path.join(os.homedir(), '.cargo', 'bin', WIN ? 'uv.exe' : 'uv')].find((p) => fs.existsSync(p)) || '';
}

function toolPath() {
  const c = cfg();
  if (c.bin && fs.existsSync(c.bin)) return c.bin;
  const found = sys.which(TOOL);
  if (found) return found;
  const uv = uvPath();
  if (uv) {
    const r = spawnSync(uv, ['tool', 'dir', '--bin'], { encoding: 'utf8', windowsHide: true });
    const dir = (r.stdout || '').trim();
    const p = dir && path.join(dir, TOOL + (WIN ? '.exe' : ''));
    if (p && fs.existsSync(p)) return p;
  }
  return '';
}

export function status() {
  const c = cfg();
  const bin = toolPath();
  if (bin && c.bin !== bin) { c.bin = bin; store.save(); }
  return { enabled: !!c.enabled, ready: !!bin, uv: !!uvPath(), bin, busy, log: lastLog.slice(-3000), platform: process.platform };
}

export function setEnabled(on) { cfg().enabled = !!on; store.save(); }
export const usable = () => { const c = cfg(); return !!c.enabled && !!toolPath(); };

// One-click setup: installs uv (if needed), then the desktop tool.
export function setup(onDone) {
  if (busy) return { error: 'Setup is already running.' };
  busy = true; lastLog = '';
  const steps = [];
  if (!uvPath()) {
    steps.push(WIN
      ? ['powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'ByPass', '-Command', 'irm https://astral.sh/uv/install.ps1 | iex']]
      : ['sh', ['-c', 'curl -LsSf https://astral.sh/uv/install.sh | sh']]);
  }
  steps.push(['__uv__', ['tool', 'install', '--force', TOOL]]);
  const next = () => {
    const s = steps.shift();
    if (!s) { busy = false; const st = status(); lastLog += st.ready ? '\nReady.' : '\nFinished, but the desktop tool wasn’t found. Open the log above for details.'; if (onDone) onDone(st); return; }
    let [cmd, args] = s;
    if (cmd === '__uv__') { cmd = uvPath(); if (!cmd) { busy = false; lastLog += '\nCouldn’t find uv after installing it. Restart Milo and try again.'; if (onDone) onDone(status()); return; } }
    lastLog += `\n> ${path.basename(cmd)} ${args.join(' ')}\n`;
    const ch = spawn(cmd, args, { windowsHide: true, env: process.env });
    ch.stdout.on('data', (d) => { lastLog += d.toString(); });
    ch.stderr.on('data', (d) => { lastLog += d.toString(); });
    ch.on('error', (e) => { lastLog += '\n' + e.message; busy = false; if (onDone) onDone(status()); });
    ch.on('close', (code) => { if (code !== 0) { lastLog += `\nStep failed (code ${code}).`; busy = false; if (onDone) onDone(status()); return; } next(); });
  };
  next();
  return { started: true };
}

export const PROMPT = `

COMPUTER CONTROL IS ON FOR THIS TASK. You have "${SERVER}" tools that see the screen and move the mouse, click, type and switch windows on the owner's computer.
- Use them only for this task. Take a screenshot before acting and after each important step.
- Before anything that sends a message, posts, buys, pays, deletes, or signs in to an account, STOP. Write the handoff note with STATUS: needs-approval and explain exactly what you were about to do.
- Never type passwords or card numbers. Never change system settings.
- The owner can stop you at any time from Milo.`;

// Per-engine wiring. Returns extra CLI args and/or files to write before the run.
export function wire(engine, runDir, cwd) {
  const bin = toolPath();
  if (!bin) return null;
  if (engine === 'claude') {
    const f = path.join(runDir, 'mcp.json');
    fs.writeFileSync(f, JSON.stringify({ mcpServers: { [SERVER]: { command: bin, args: [] } } }, null, 2));
    return { args: ['--mcp-config', f, '--allowedTools', 'mcp__' + SERVER], env: { MCP_TIMEOUT: '120000' } };
  }
  if (engine === 'codex') {
    return { args: ['-c', `mcp_servers.${SERVER}.command=${JSON.stringify(bin)}`, '-c', `mcp_servers.${SERVER}.startup_timeout_sec=120`, '-c', `mcp_servers.${SERVER}.tool_timeout_sec=120`] };
  }
  if (engine === 'gemini') {
    const dir = path.join(cwd, '.gemini');
    const f = path.join(dir, 'settings.json');
    let s = {}; try { s = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
    s.mcpServers = { ...(s.mcpServers || {}), [SERVER]: { command: bin, args: [], trust: true, timeout: 120000 } };
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, JSON.stringify(s, null, 2));
    return { args: [], cleanup: () => { try { const t = JSON.parse(fs.readFileSync(f, 'utf8')); if (t.mcpServers) delete t.mcpServers[SERVER]; fs.writeFileSync(f, JSON.stringify(t, null, 2)); } catch {} } };
  }
  return null;
}
