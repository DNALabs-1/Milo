// One-click installs for the tools Milo works with. Each install runs the tool maker's own
// official installer on this computer and shows its output in Milo. Signing in to an account
// still has to be done by the person, so "Sign in" opens a terminal window with the right command.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as store from './store.js';
import * as sys from './system.js';
import * as problems from './problems.js';

const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';
const PREFIX = path.join(store.dataDir(), 'tools'); // npm tools go here, so no admin rights are needed

// Make tools installed by Milo (or by the official installers) visible to Milo.
export function extendPath() {
  const extra = [WIN ? PREFIX : path.join(PREFIX, 'bin'), path.join(os.homedir(), '.local', 'bin'), MAC ? '/opt/homebrew/bin' : '', MAC ? '/usr/local/bin' : ''].filter(Boolean);
  const key = Object.keys(process.env).find((k) => k.toLowerCase() === 'path') || 'PATH';
  const cur = (process.env[key] || '').split(path.delimiter);
  process.env[key] = [...extra.filter((e) => !cur.includes(e)), ...cur].join(path.delimiter);
}

const ps = (cmd) => ['powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', cmd]];
const sh = (cmd) => ['sh', ['-c', cmd]];
const winget = (id) => ['winget', ['install', '-e', '--id', id, '--silent', '--accept-package-agreements', '--accept-source-agreements']];
const npm = (pkg) => [WIN ? 'npm.cmd' : 'npm', ['install', '-g', '--prefix', WIN ? `"${PREFIX}"` : PREFIX, pkg]];
const brew = () => sys.which('brew');

// What can be installed, and how, on this computer. url = open a download page instead.
export function recipes() {
  return {
    claude: { name: 'Claude Code', steps: [WIN ? ps('irm https://claude.ai/install.ps1 | iex') : sh('curl -fsSL https://claude.ai/install.sh | bash')], login: 'claude', loginNote: 'Sign in with your Claude account in the window that opens.' },
    codex: { name: 'Codex', steps: [npm('@openai/codex@latest')], login: 'codex login', loginNote: 'Sign in with your ChatGPT account in the browser that opens.' },
    grok: { name: 'Grok Build', steps: [WIN ? ps('irm https://x.ai/cli/install.ps1 | iex') : sh('curl -fsSL https://x.ai/cli/install.sh | bash')], login: 'grok', loginNote: 'Sign in with your X / Grok account in the browser that opens. It needs SuperGrok or X Premium+.' },
    agy: { name: 'Antigravity CLI', steps: [WIN ? ps('irm https://antigravity.google/cli/install.ps1 | iex') : sh('curl -fsSL https://antigravity.google/cli/install.sh | bash')], login: 'agy', loginNote: 'Sign in with Google in the window that opens, then close it.' },
    gemini: { name: 'Gemini CLI', steps: [npm('@google/gemini-cli@latest')], login: 'gemini', loginNote: 'Choose “Sign in with Google” in the window that opens.' },
    ollama: { name: 'Ollama (local models)', steps: WIN && sys.which('winget') ? [winget('Ollama.Ollama')] : MAC && brew() ? [[brew(), ['install', '--cask', 'ollama']]] : null, url: 'https://ollama.com/download', after: 'Open the Ollama app once so it starts running.', login: 'ollama signin', loginNote: 'Sign in to your Ollama account in the browser that opens. Needed only for the giant models that run on Ollama’s servers.' },
    git: { name: 'Git', steps: WIN && sys.which('winget') ? [winget('Git.Git')] : MAC ? [['xcode-select', ['--install']]] : null, url: 'https://git-scm.com/downloads', after: MAC ? 'A macOS window asks to install the developer tools. Click Install.' : '' },
    ffmpeg: { name: 'Video tools (FFmpeg)', steps: [npm('ffmpeg-static@5')] },
    gh: { name: 'GitHub CLI', steps: WIN && sys.which('winget') ? [winget('GitHub.cli')] : MAC && brew() ? [[brew(), ['install', 'gh']]] : null, url: 'https://cli.github.com', login: 'gh auth login --web', loginNote: 'Pick GitHub.com, then sign in with the code shown.' }
  };
}

const jobs = {}; // id -> { status: running|done|failed, log }
export const job = (id) => jobs[id] || null;

export function install(id, onDone) {
  const r = recipes()[id];
  if (!r) return { error: 'Unknown tool.' };
  if (jobs[id] && jobs[id].status === 'running') return { error: 'Already installing.' };
  if (!r.steps) { sys.openUrl(r.url); return { opened: r.url }; }
  if (r.steps.some(([c]) => c.startsWith('npm')) && !sys.which('npm')) return { error: 'npm wasn’t found. It comes with Node.js; reinstall Node.js from nodejs.org.' };
  fs.mkdirSync(PREFIX, { recursive: true });
  const j = jobs[id] = { status: 'running', log: '', startedAt: Date.now() };
  const done0 = onDone; onDone = (jj) => { if (jj.status === 'failed') problems.record(null, { area: 'Installing ' + r.name, title: `${r.name} didn’t install`, error: jj.log.split('\n').filter(Boolean).slice(-3).join(' '), detail: jj.log.slice(-3000), go: 'settings/engines', key: 'install:' + id }); if (done0) done0(jj); };
  const steps = [...r.steps];
  const next = () => {
    const s = steps.shift();
    if (!s) { j.status = 'done'; j.log += `\n✓ ${r.name} installed.${r.after ? ' ' + r.after : ''}${r.login ? ' Next: press Sign in.' : ''}`; extendPath(); if (onDone) onDone(j); return; }
    const [cmd, args] = s;
    j.log += `> ${path.basename(cmd)} ${args.join(' ')}\n`;
    let ch;
    try { ch = spawn(cmd, args, { windowsHide: true, env: process.env, shell: WIN && cmd.endsWith('.cmd') }); } catch (e) { j.status = 'failed'; j.log += e.message; if (onDone) onDone(j); return; }
    const add = (d) => { j.log += d.toString().replace(/\x1b\[[0-9;]*[A-Za-z]/g, ''); if (j.log.length > 20000) j.log = j.log.slice(-15000); };
    ch.stdout.on('data', add); ch.stderr.on('data', add);
    ch.on('error', (e) => { j.status = 'failed'; j.log += '\n' + e.message; if (onDone) onDone(j); });
    ch.on('close', (code) => { if (j.status !== 'running') return; if (code !== 0) { j.status = 'failed'; j.log += `\nThe installer stopped with an error (code ${code}). ${r.url ? 'You can install it from ' + r.url : ''}`; if (onDone) onDone(j); return; } next(); });
  };
  next();
  return { started: true };
}

// Signing in without a scary terminal window: for the AIs that have a plain sign-in command, Milo runs it
// quietly in the background. It opens your browser on the sign-in page; you sign in there and Milo notices.
// If the browser can't hand the sign-in back by itself, the page shows a code; you paste it into Milo.
const QUIET = { claude: ['auth', 'login'], codex: ['login'], gh: ['auth', 'login', '--web', '--hostname', 'github.com', '--git-protocol', 'https'], ...(WIN ? {} : { agy: [] }) };
// Antigravity's sign-in is a menu that only works in a real text window. On Mac and Linux, Milo gives it one behind
// the scenes (the system's "script" tool), so the person never sees a terminal: Milo picks "Google OAuth" (what they
// asked for), the browser opens, they paste the code into Milo, and any question after that (like Google's terms)
// is shown in Milo with a button, never answered for them.
const PTY = (bin, args) => process.platform === 'darwin' ? ['script', ['-q', '/dev/null', bin, ...args]] : ['script', ['-qfc', [bin, ...args].map((a) => `'${String(a).replace(/'/g, "'\\''")}'`).join(' '), '/dev/null']];
const quiet = {}; // id -> { proc, out, url, userCode, needCode, done, error, at }
export function loginState(id) { const q = quiet[id]; if (!q) return { quiet: !!QUIET[id] }; const { proc, ...rest } = q; return { quiet: true, ...rest }; }
export function loginCode(id, code) { const q = quiet[id]; if (!q || !q.proc || q.done) return { error: 'The sign-in isn’t waiting for a code. Press “Open the sign-in again”.' }; try { q.proc.stdin.write(String(code).trim() + (id === 'agy' ? '\r' : '\n')); q.needCode = false; return { ok: true }; } catch (e) { return { error: e.message }; } }
export function loginKey(id, key) { const q = quiet[id]; if (!q || !q.proc || q.done) return { error: 'The sign-in has finished.' }; const map = { enter: '\r', down: '\x1b[B', up: '\x1b[A', y: 'y\r', n: 'n\r' }; try { q.proc.stdin.write(map[key] || '\r'); q.ask = ''; return { ok: true }; } catch (e) { return { error: e.message }; } }
function quietLogin(id) {
  const old = quiet[id]; if (old && old.proc && !old.done) { try { old.proc.kill(); } catch {} }
  const bin = sys.which(id === 'gh' ? 'gh' : id) || id;
  const q = quiet[id] = { out: '', url: '', userCode: '', needCode: false, ask: '', done: false, error: '', at: Date.now() };
  const [cmd, args] = id === 'agy' ? PTY(bin, QUIET[id]) : [bin, QUIET[id]];
  let ch; try { ch = spawn(cmd, args, { windowsHide: true, shell: WIN && /\.(cmd|bat)$/i.test(bin), env: { ...process.env, BROWSER: process.env.BROWSER || '' }, cwd: os.homedir(), stdio: ['pipe', 'pipe', 'pipe'] }); }
  catch (e) { q.done = true; q.error = e.message; return { error: e.message }; }
  q.proc = ch;
  const read = (d) => {
    const t = d.toString().replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ''); q.out = (q.out + t).slice(-6000);
    const u = q.out.match(/https:\/\/[^\s"'<>]+/g); if (u) q.url = u.filter((x) => /auth|login|oauth|device|claude\.ai|anthropic|openai|chatgpt|github\.com\/login/i.test(x)).pop() || u.pop();
    const c = q.out.match(/one-time code:?\s*([A-Z0-9]{4}-[A-Z0-9]{4})/i); if (c) q.userCode = c[1];
    if (/press enter/i.test(t)) { try { ch.stdin.write('\n'); } catch {} } // gh: "press Enter to open github.com in your browser"
    if (/paste (the |your )?(code|token)|enter (the |your )?code|authorization code/i.test(t)) q.needCode = true;
    if (id === 'agy') {
      if (!q.picked && /select login method/i.test(q.out)) { q.picked = true; setTimeout(() => { try { ch.stdin.write('\r'); } catch {} }, 400); } // "1. Google OAuth" is already highlighted
      else if (q.picked && !q.needCode && q.url && /(theme|terms|trust|accept|agree|continue\?|press enter|\(y\/n\))/i.test(t)) {
        // a question after signing in: show it in Milo and wait for the person's answer
        q.ask = t.split('\n').map((x) => x.trim()).filter((x) => x && !/^[─│┌┐└┘╭╮╰╯\s]+$/.test(x)).slice(-6).join('\n').slice(0, 500);
      }
    }
  };
  ch.stdout.on('data', read); ch.stderr.on('data', read);
  ch.on('error', (e) => { q.done = true; q.error = e.message; });
  ch.on('close', (code) => { q.done = true; if (code && !q.error) q.error = (q.out.trim().split('\n').slice(-3).join(' ') || `stopped (code ${code})`).slice(0, 300); });
  setTimeout(() => { if (!q.done) { try { ch.kill(); } catch {} q.done = true; q.error = q.error || 'The sign-in timed out. Press “Open the sign-in again”.'; } }, 15 * 60e3);
  return { ok: true, quiet: true };
}

// Opens a terminal window running the sign-in command, in the user's home folder (only for the AIs that
// can only sign in inside their own window).
export function openLogin(id) {
  if (QUIET[id] && !process.env.MILO_LOUD_LOGIN) return quietLogin(id);
  const r = recipes()[id];
  if (!r || !r.login) return { error: 'Nothing to sign in to.' };
  const [bin, ...rest] = r.login.split(' ');
  const full = sys.which(bin) || bin;
  const cmdline = [full.includes(' ') ? `"${full}"` : full, ...rest].join(' ');
  try {
    if (MAC) spawn('osascript', ['-e', `tell application "Terminal" to do script "cd ~ && ${cmdline.replace(/"/g, '\\"')}"`, '-e', 'tell application "Terminal" to activate'], { detached: true, stdio: 'ignore' }).unref();
    else if (WIN) spawn('cmd.exe', ['/c', 'start', '"Sign in"', 'cmd', '/k', `cd /d %USERPROFILE% && ${cmdline}`], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
    else spawn('x-terminal-emulator', ['-e', cmdline], { detached: true, stdio: 'ignore' }).unref();
  } catch (e) { return { error: 'Couldn’t open a terminal: ' + e.message }; }
  return { ok: true, note: r.loginNote };
}

// Whether an agent looks signed in (from the sign-in file each one keeps). null = can't tell from here.
export function signedIn(tool) {
  const home = os.homedir(); const has = (...p) => { try { return fs.statSync(path.join(home, ...p)).size > 10; } catch { return false; } };
  if (tool === 'claude') { if (has('.claude', '.credentials.json')) return true; try { const bin = sys.which('claude'); if (bin) { const r = spawnSync(bin, ['auth', 'status'], { timeout: 8000, windowsHide: true, encoding: 'utf8', shell: WIN && /\.(cmd|bat)$/i.test(bin) }); if (r.status === 0) { try { const j = JSON.parse(r.stdout); if (j.authMethod && j.authMethod !== 'none') return true; if (j.authMethod === 'none') return false; } catch {} return true; } if (r.status === 1) return false; } } catch {} return has('.claude.json') ? true : (process.platform === 'darwin' ? null : false); }
  if (tool === 'codex') return has('.codex', 'auth.json');
  if (tool === 'gemini') return has('.gemini', 'oauth_creds.json') || has('.gemini', 'google_accounts.json');
  return null;
}

// Where the video tool lives (installed by Milo, or one already on this computer).
export function ffmpegPath() {
  const exe = WIN ? 'ffmpeg.exe' : 'ffmpeg';
  for (const p of [path.join(PREFIX, 'node_modules', 'ffmpeg-static', exe), path.join(PREFIX, 'lib', 'node_modules', 'ffmpeg-static', exe)]) if (fs.existsSync(p)) return p;
  return sys.which('ffmpeg') || '';
}
