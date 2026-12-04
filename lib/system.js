// Computer-level helpers: find programs, read the graphics card, open folders.
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const WIN = process.platform === 'win32';
// Milo opened as an app (from the Start menu, Dock or Finder) gets a short list of places to look for
// programs, so AI tools installed from a terminal can look "not installed". Add the places they live.
// newest version folder inside an app's bundled-tools folder (e.g. Claude/claude-code/2.1.40)
function bundled(dir) {
  try { const v = fs.readdirSync(dir).filter((x) => /^\d/.test(x)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0]; return v ? [path.join(dir, v)] : []; } catch { return []; }
}
// AI agents that live inside desktop apps on Windows: the Claude app's Code tab and the Codex app.
// Only the agent itself counts (claude.exe inside a claude-code folder, codex.exe inside resources/bin),
// never the desktop app's own window program.
let appAgentCache = null;
function appAgents(ad, lad) {
  if (appAgentCache) return appAgentCache;
  const found = new Map(); // name -> {dir, mtime}
  const look = (dir, depth, rule) => {
    let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth > 0 && !/^(node_modules|locales|swiftshader|\.git)$/i.test(e.name)) look(f, depth - 1, rule); continue; }
      const n = e.name.toLowerCase(); if (n !== 'claude.exe' && n !== 'codex.exe') continue;
      if (!rule(f, n)) continue;
      let m = 0; try { m = fs.statSync(f).mtimeMs; } catch {}
      const cur = found.get(n); if (!cur || m > cur.m) found.set(n, { dir: dir, m });
    }
  };
  const isClaude = (f, n) => n === 'claude.exe' && /[\\/]claude-code[\\/]/i.test(f);
  const isCodex = (f, n) => n === 'codex.exe' && /[\\/](resources|bin)[\\/]/i.test(f);
  for (const d of [path.join(ad, 'Claude', 'claude-code'), path.join(lad, 'Claude', 'claude-code'), path.join(lad, 'Claude-3p', 'claude-code'), path.join(ad, 'Claude-3p', 'claude-code')]) look(d, 4, isClaude);
  try { // apps from the Microsoft Store keep their data under Packages
    for (const pk of fs.readdirSync(path.join(lad, 'Packages'))) {
      if (/claude|anthropic/i.test(pk)) for (const sub of ['LocalCache\\Roaming\\Claude\\claude-code', 'LocalCache\\Local\\Claude\\claude-code']) look(path.join(lad, 'Packages', pk, sub), 4, isClaude);
      if (/codex|openai/i.test(pk)) look(path.join(lad, 'Packages', pk), 6, isCodex);
    }
  } catch {}
  for (const d of [path.join(lad, 'Programs', 'Codex'), path.join(lad, 'Programs', 'codex'), path.join(lad, 'OpenAI', 'Codex'), path.join(ad, 'Codex')]) look(d, 5, isCodex);
  try { // installed app folders (Microsoft Store apps can be read but not listed from the top)
    const r = spawnSync('powershell.exe', ['-NoProfile', '-Command', "Get-AppxPackage | Where-Object { $_.Name -match 'Codex|OpenAI|Claude|Anthropic' } | ForEach-Object { $_.InstallLocation }"], { encoding: 'utf8', timeout: 8000, windowsHide: true });
    for (const loc of String(r.stdout || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) look(loc, 5, (f, n) => isCodex(f, n) || isClaude(f, n));
  } catch {}
  appAgentCache = [...found.values()].map((x) => x.dir);
  return appAgentCache;
}
let extraDirs = []; // folders the person said yes to after the computer scan
export function setExtraDirs(list) { extraDirs = (list || []).filter((x) => typeof x === 'string').slice(0, 40); }
function fullPath() {
  const home = os.homedir(); const sep = path.delimiter;
  const parts = String(process.env.PATH || '').split(sep).filter(Boolean);
  const add = (p) => { if (p && !parts.some((x) => x.toLowerCase() === p.toLowerCase()) && fs.existsSync(p)) parts.push(p); };
  extraDirs.forEach(add);
  if (WIN) {
    // the PATH saved in Windows settings (includes anything installed after this computer was signed in to)
    for (const key of ['HKCU\\Environment', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment']) {
      try {
        const r = spawnSync('reg', ['query', key, '/v', 'Path'], { encoding: 'utf8', timeout: 4000, windowsHide: true });
        const m = (r.stdout || '').match(/Path\s+REG_(?:EXPAND_)?SZ\s+(.*)/i);
        if (m) m[1].trim().split(';').map((p) => p.replace(/%([^%]+)%/g, (_, v) => process.env[v] || '')).forEach(add);
      } catch {}
    }
    const ad = process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), lad = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    bundled(path.join(ad, 'Claude', 'claude-code')).forEach(add); // Claude Code that comes with the Claude desktop app
    appAgents(ad, lad).forEach(add);
    [path.join(ad, 'npm'), path.join(home, '.local', 'bin'), path.join(home, '.bun', 'bin'), path.join(lad, 'pnpm'), path.join(home, 'scoop', 'shims'), path.join(lad, 'Microsoft', 'WinGet', 'Links'), path.join(lad, 'Programs', 'Antigravity', 'bin'), path.join(home, '.antigravity', 'bin')].forEach(add);
  } else {
    if (process.platform === 'darwin') { // what your Terminal sees
      try {
        const sh = process.env.SHELL || '/bin/zsh';
        const r = spawnSync(sh, ['-ilc', 'printf "__P__%s__P__" "$PATH"'], { encoding: 'utf8', timeout: 5000 });
        const m = (r.stdout || '').match(/__P__(.*)__P__/); if (m) m[1].split(':').forEach(add);
      } catch {}
    }
    bundled(path.join(home, 'Library', 'Application Support', 'Claude', 'claude-code')).forEach(add);
    [path.join(home, '.local', 'bin'), path.join(home, '.claude', 'local'), '/opt/homebrew/bin', '/usr/local/bin', path.join(home, '.npm-global', 'bin'), path.join(home, '.bun', 'bin'), path.join(home, '.volta', 'bin'), path.join(home, 'Library', 'pnpm'), path.join(home, '.antigravity', 'bin')].forEach(add);
    try { const nv = path.join(home, '.nvm', 'versions', 'node'); const v = fs.readdirSync(nv).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0]; if (v) add(path.join(nv, v, 'bin')); } catch {}
  }
  return parts.join(sep);
}
try { process.env.PATH = fullPath(); } catch {}
export const refreshPath = () => { appAgentCache = null; WHICH.clear(); try { process.env.PATH = fullPath(); } catch {} };


// Where a program lives. Looking it up starts another program each time (slow on Windows), and Milo asks
// often, so answers are remembered for a minute (and forgotten when Milo rechecks what's installed).
const WHICH = new Map();
export function which(cmd) {
  const c = WHICH.get(cmd); if (c && Date.now() - c.at < 60000) return c.path;
  const r = spawnSync(WIN ? 'where' : 'which', [cmd], { encoding: 'utf8' });
  const found = r.status !== 0 ? '' : (r.stdout || '').split(/\r?\n/).find(Boolean) || '';
  WHICH.set(cmd, { path: found, at: Date.now() }); return found;
}
export const forgetWhich = () => WHICH.clear();

export function version(cmd) {
  try {
    const r = spawnSync(cmd, ['--version'], { encoding: 'utf8', timeout: 8000, shell: WIN });
    return ((r.stdout || r.stderr || '').trim().split(/\r?\n/)[0] || '').slice(0, 80);
  } catch { return ''; }
}

// Approximate graphics memory for common cards when the system can't report it.
const VRAM = [['5090', 32], ['5080', 16], ['5070 Ti', 16], ['5070', 12], ['5060 Ti', 8], ['5060', 8], ['4090', 24], ['4080', 16], ['4070 Ti SUPER', 16], ['4070 Ti', 12], ['4070', 12], ['4060 Ti', 8], ['4060', 8], ['3090', 24], ['3080 Ti', 12], ['3080', 10], ['3070', 8], ['3060', 12], ['7900 XTX', 24], ['7900 XT', 20], ['7800 XT', 16], ['7700 XT', 12], ['7600', 8], ['A770', 16]];

export function gpu() {
  const out = { name: '', vramGB: 0, source: '', ramGB: Math.round(os.totalmem() / 1073741824), platform: process.platform };
  try {
    const n = spawnSync('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'], { encoding: 'utf8', timeout: 6000 });
    if (n.status === 0 && n.stdout.trim()) {
      const [name, mem] = n.stdout.trim().split(/\r?\n/)[0].split(',').map((s) => s.trim());
      return { ...out, name, vramGB: Math.round(Number(mem) / 1024), source: 'nvidia-smi' };
    }
  } catch {}
  try {
    if (process.platform === 'darwin') {
      const r = spawnSync('system_profiler', ['SPDisplaysDataType'], { encoding: 'utf8', timeout: 8000 });
      const m = (r.stdout || '').match(/Chipset Model:\s*(.+)/);
      if (m) {
        const name = m[1].trim();
        // Apple chips share system memory with the graphics.
        return { ...out, name, vramGB: /Apple/.test(name) ? Math.round(out.ramGB * 0.7) : 0, source: 'system_profiler', shared: /Apple/.test(name) };
      }
    } else if (WIN) {
      const r = spawnSync('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name) -join "|"'], { encoding: 'utf8', timeout: 10000 });
      const names = (r.stdout || '').trim().split('|').filter(Boolean);
      const name = names.find((x) => /NVIDIA|AMD|Radeon|Arc/i.test(x)) || names[0] || '';
      if (name) {
        const hit = VRAM.find(([k]) => name.includes(k));
        return { ...out, name, vramGB: hit ? hit[1] : 0, source: 'windows' };
      }
    } else {
      const r = spawnSync('sh', ['-c', 'lspci | grep -i -E "vga|3d"'], { encoding: 'utf8', timeout: 6000 });
      const line = (r.stdout || '').trim().split('\n')[0] || '';
      if (line) { const hit = VRAM.find(([k]) => line.includes(k)); return { ...out, name: line.split(': ').pop(), vramGB: hit ? hit[1] : 0, source: 'lspci' }; }
    }
  } catch {}
  return out;
}

export function openPath(p) {
  const cmd = WIN ? 'explorer' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  try { spawn(cmd, [p], { detached: true, stdio: 'ignore' }).unref(); return true; } catch { return false; }
}

export function openUrl(u) { return openPath(u); }

const BLOCKED = WIN
  ? [/^[a-z]:\\?$/i, /^[a-z]:\\windows(\\|$)/i, /^[a-z]:\\program files/i, /\\appdata\\/i]
  : [/^\/$/, /^\/(system|bin|sbin|usr|etc|var|private|library)(\/|$)/i, /\/\.ssh(\/|$)/, /\/\.aws(\/|$)/, /\/\.gnupg(\/|$)/, /\/Library\/Keychains/i];

export function checkFolder(p) {
  const abs = path.resolve(String(p || '').replace(/^~(?=$|[\/\\])/, os.homedir()));
  if (!fs.existsSync(abs)) return { error: 'That folder doesn’t exist on this computer.' };
  if (!fs.statSync(abs).isDirectory()) return { error: 'That’s a file, not a folder.' };
  if (BLOCKED.some((re) => re.test(abs))) return { error: 'That’s a system or security folder, so Milo won’t use it. Pick a folder of your own.' };
  if (abs === os.homedir()) return { abs, warn: 'This is your whole home folder. Consider a smaller folder, like Documents or a projects folder.' };
  return { abs };
}

export function inside(child, parent) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
