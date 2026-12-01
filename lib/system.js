// Computer-level helpers: find programs, read the graphics card, open folders.
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const WIN = process.platform === 'win32';

export function which(cmd) {
  const r = spawnSync(WIN ? 'where' : 'which', [cmd], { encoding: 'utf8' });
  if (r.status !== 0) return '';
  return (r.stdout || '').split(/\r?\n/).find(Boolean) || '';
}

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
  if (BLOCKED.some((re) => re.test(abs))) return { error: 'That’s a system or security folder, so Jarvis won’t use it. Pick a folder of your own.' };
  if (abs === os.homedir()) return { abs, warn: 'This is your whole home folder. Consider a smaller folder, like Documents or a projects folder.' };
  return { abs };
}

export function inside(child, parent) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
