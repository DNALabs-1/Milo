// The one-time look around this computer for AI tools (Claude Code, Codex, Copilot CLI, Gemini…).
// Read only: it lists folder names and nothing else. It never opens, runs, changes or sends any file,
// and it skips personal folders (Documents, Desktop, Downloads, photos, music, videos, cloud drives).
// It only runs when the person presses the button and says yes.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import * as events from './events.js';

const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';
// program name -> which AI it is
const TOOLS = {
  claude: 'Claude Code', codex: 'Codex', gemini: 'Gemini CLI', agy: 'Antigravity CLI', copilot: 'GitHub Copilot CLI',
  aider: 'Aider', opencode: 'OpenCode', 'cursor-agent': 'Cursor Agent', qwen: 'Qwen Code', goose: 'Goose', amp: 'Amp', crush: 'Crush', ollama: 'Ollama (local AI)'
};
// folders never looked inside: personal files, caches, system folders, browser profiles
const SKIP = new Set(['node_modules', '.git', '.svn', '.hg', '.cache', 'cache', 'caches', 'code cache', 'gpucache', 'cachestorage', 'service worker', 'indexeddb', 'crashpad', 'temp', 'tmp', '$recycle.bin', 'system volume information', 'windows', 'winsxs', 'recovery', 'documents', 'desktop', 'downloads', 'pictures', 'photos', 'music', 'videos', 'movies', 'onedrive', 'dropbox', 'google drive', 'icloud drive', 'icloud', '.trash', 'user data', 'site-packages', '__pycache__', 'containers', 'group containers', 'mail', 'messages', 'photos library.photoslibrary', 'mobile documents', 'library/caches', 'proc', 'sys', 'dev', 'snap', '.npm', '.gradle', '.m2', '.rustup', '.cargo/registry', 'go/pkg']);
const SKIP_RE = /^(onedrive|dropbox|google drive|creative cloud files)/i;

// Rules that keep desktop app windows out (only the command-line agent counts).
function accept(key, file) {
  const f = file.replace(/\\/g, '/');
  if (key === 'claude') return /claude-code|native-binary|\/\.local\/bin\/|\/npm\/|\/\.claude\/local\/|\/homebrew\/|\/usr\/local\/bin\/|\.cmd$/i.test(f);
  if (key === 'codex') return /\/(resources|bin|npm|\.local|homebrew)\/|\.cmd$/i.test(f) && !/\/Codex\.exe$/.test(f);
  return true;
}
function match(name) {
  if (WIN) { const m = name.toLowerCase().match(/^(.+)\.(exe|cmd)$/); return m && TOOLS[m[1]] ? m[1] : null; }
  return TOOLS[name] ? name : null; // Mac and Linux: exact name (app windows are capitalized, like "Claude")
}

let job = null;
export const status = () => job ? { ...job, found: job.found.slice() } : null;

function roots() {
  const home = os.homedir(); const out = [home];
  if (WIN) {
    for (const v of ['ProgramFiles', 'ProgramFiles(x86)', 'ProgramW6432']) if (process.env[v]) out.push(process.env[v]);
    for (const L of 'CDEFGHIJ') { const r = L + ':\\'; if (r.toLowerCase() !== path.parse(home).root.toLowerCase() && fs.existsSync(r)) out.push(r); }
  } else {
    if (MAC) out.push('/Applications'); out.push('/usr/local', '/opt');
    if (!MAC) out.push('/usr/bin', '/snap/bin');
  }
  return [...new Set(out.filter((x) => { try { return fs.statSync(x).isDirectory(); } catch { return false; } }))];
}

export function start() {
  if (job && job.status === 'running') return status();
  job = { status: 'running', at: new Date().toISOString(), dirs: 0, found: [], where: '' };
  const me = job; const t0 = Date.now(); const LIMIT_DIRS = 3000000, LIMIT_MS = 15 * 60 * 1000, DEPTH = 10; // big computers: it keeps going in the background
  const seen = new Set(); const home = os.homedir();
  const queue = roots().map((r) => [r, 0]);
  const step = async () => {
    while (queue.length && me.status === 'running') {
      if (me.dirs >= LIMIT_DIRS || Date.now() - t0 > LIMIT_MS) { me.partial = true; break; }
      const [dir, depth] = queue.shift();
      let ents; try { ents = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { continue; }
      me.dirs++; if (me.dirs % 200 === 0) me.where = dir;
      for (const e of ents) {
        const full = path.join(dir, e.name); const low = e.name.toLowerCase();
        if (e.isDirectory()) {
          if (depth >= DEPTH || SKIP.has(low) || SKIP_RE.test(e.name)) continue;
          if (MAC && dir === path.join(home, 'Library') && ['caches', 'containers', 'group containers', 'mail', 'messages', 'photos', 'safari', 'cookies', 'mobile documents', 'cloudstorage'].includes(low)) continue;
          if (low.startsWith('.') && depth > 2 && !['.local', '.claude', '.bun', '.volta', '.npm-global', '.antigravity', '.vscode', '.cursor', '.codex', '.nvm'].includes(low)) continue;
          queue.push([full, depth + 1]); continue;
        }
        if (!(e.isFile() || e.isSymbolicLink())) continue;
        const key = match(e.name); if (!key || !accept(key, full)) continue;
        if (!WIN) { try { fs.accessSync(full, fs.constants.X_OK); } catch { continue; } }
        const id = full.toLowerCase(); if (seen.has(id)) continue; seen.add(id);
        me.found.push({ key, name: TOOLS[key], path: full, dir, from: from(full) }); rank(me.found);
      }
      if (me.dirs % 50 === 0) await new Promise((r) => setImmediate(r)); // keep Milo responsive
    }
    if (me.status === 'running') { me.status = 'done'; me.ms = Date.now() - t0; me.where = ''; }
    events.emit(null, 'scan', { status: me.status, found: me.found.filter((f) => !f.dup).length, copies: me.found.filter((f) => f.dup).length });
  };
  step().catch((e) => { me.status = 'done'; me.error = String(e.message || e); });
  return status();
}
// Where a copy came from, in plain words, and which copy of each AI to use (the one you installed yourself
// beats one that came bundled inside another app). The others are shown as extra copies, unticked.
function from(f) {
  const x = f.replace(/\\/g, '/').toLowerCase();
  if (/microsoft visual studio/.test(x)) return 'Comes with Visual Studio';
  if (/\/\.vscode|\/vs ?code|code\/user/.test(x)) return 'Comes with the VS Code add-on';
  if (/\/\.cursor\//.test(x)) return 'Comes with Cursor';
  if (/copilot-sdk/.test(x)) return 'Copilot SDK (put there by another app)';
  if (/\/npm\/|npm-global|\/\.nvm\//.test(x)) return 'Installed with npm';
  if (/winget/.test(x)) return 'Installed with WinGet';
  if (/homebrew|\/usr\/local\/bin/.test(x)) return 'Installed with Homebrew';
  if (/\/\.local\/bin\/|\/\.claude\/local\//.test(x)) return 'Installed by its own installer';
  if (/claude-code/.test(x)) return 'Comes with the Claude app';
  if (/openai\/codex|\/codex\//.test(x)) return 'Comes with the Codex app';
  if (/windowsapps|program files/.test(x)) return 'Installed app';
  return '';
}
const PREF = ['Installed with npm', 'Installed with WinGet', 'Installed with Homebrew', 'Installed by its own installer', 'Comes with the Claude app', 'Comes with the Codex app', 'Installed app', '', 'Copilot SDK (put there by another app)', 'Comes with the VS Code add-on', 'Comes with Cursor', 'Comes with Visual Studio'];
function rank(list) {
  const best = {};
  for (const f of list) { const r = PREF.indexOf(f.from); if (!(f.key in best) || r < PREF.indexOf(best[f.key].from)) best[f.key] = f; }
  for (const f of list) f.dup = best[f.key] !== f;
}
export function stop() { if (job && job.status === 'running') job.status = 'stopped'; return status(); }
// Only folders that this scan found can be added (so nothing else can slip a folder in).
export function pick(paths) {
  if (!job) return [];
  const ok = new Set((paths || []).map((p) => String(p).toLowerCase()));
  return [...new Set(job.found.filter((f) => ok.has(f.path.toLowerCase())).map((f) => f.dir))];
}
