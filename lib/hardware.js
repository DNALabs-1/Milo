// The Hardware page: how hard this computer is working right now, and what's using it.
// CPU and memory from the system; graphics card from nvidia-smi (NVIDIA) or ioreg (Mac); Milo's own AIs from
// Ollama (which models are loaded, and how much of the graphics memory each holds). Read only, nothing leaves.
import os from 'node:os';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import * as sys from './system.js';
import * as home from './home.js';

const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';
const gb = (b) => Math.round((b / 1073741824) * 10) / 10;

function cpuTimes() { return os.cpus().map((c) => ({ idle: c.times.idle, total: Object.values(c.times).reduce((a, b) => a + b, 0) })); }
async function cpuLoad() {
  const a = cpuTimes(); await new Promise((r) => setTimeout(r, 400)); const b = cpuTimes();
  let idle = 0, total = 0; b.forEach((x, i) => { idle += x.idle - a[i].idle; total += x.total - a[i].total; });
  return total ? Math.round((1 - idle / total) * 100) : 0;
}

function nvidia() {
  try {
    const r = spawnSync('nvidia-smi', ['--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu', '--format=csv,noheader,nounits'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
    if (r.status !== 0 || !r.stdout.trim()) return null;
    const [name, util, used, total, temp] = r.stdout.trim().split(/\r?\n/)[0].split(',').map((x) => x.trim());
    const apps = [];
    const p = spawnSync('nvidia-smi', ['--query-compute-apps=pid,process_name,used_memory', '--format=csv,noheader,nounits'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
    for (const l of (p.stdout || '').trim().split(/\r?\n/).filter(Boolean)) { const [pid, pname, mem] = l.split(',').map((x) => x.trim()); const n = Number(mem); apps.push({ pid: Number(pid), name: String(pname).split(/[\\/]/).pop(), gb: Number.isFinite(n) ? Math.round(n / 102.4) / 10 : null }); }
    return { name, util: Number(util), usedGB: Math.round(Number(used) / 102.4) / 10, totalGB: Math.round(Number(total) / 102.4) / 10, tempC: Number(temp) || null, apps };
  } catch { return null; }
}
function appleGpu() {
  try {
    const r = spawnSync('ioreg', ['-r', '-d', '1', '-w', '0', '-c', 'IOAccelerator'], { encoding: 'utf8', timeout: 5000 });
    const m = (r.stdout || '').match(/"Device Utilization %"=(\d+)/); const n = (r.stdout || '').match(/"model"\s*=\s*"([^"]+)"/);
    return m ? { name: n ? n[1] : 'Apple graphics', util: Number(m[1]), shared: true } : null;
  } catch { return null; }
}
async function ollamaLoaded() {
  try {
    const r = await fetch('http://127.0.0.1:11434/api/ps', { signal: AbortSignal.timeout(2500) }); const j = await r.json();
    return (j.models || []).map((m) => ({ model: m.name || m.model, gb: gb(m.size || 0), gpuGB: gb(m.size_vram || 0), until: m.expires_at || '' }));
  } catch { return null; }
}

// Every drive: the built-in one and anything plugged in (an external SSD, a USB stick). Checked at most every 20 s.
let drv = { at: 0, list: [] };
function drives() {
  if (Date.now() - drv.at < 20000) return drv.list;
  let list = [];
  try {
    if (WIN) {
      const r = spawnSync('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_LogicalDisk | Where-Object { $_.DriveType -in 2,3 -and $_.Size } | ForEach-Object { "$($_.DeviceID)|$($_.VolumeName)|$($_.Size)|$($_.FreeSpace)|$($_.DriveType)" }'], { encoding: 'utf8', timeout: 8000, windowsHide: true });
      list = (r.stdout || '').trim().split(/\r?\n/).filter(Boolean).map((l) => { const [id, name, size, free, t] = l.split('|'); return { name: `${name || (t === '2' ? 'USB drive' : 'Local disk')} (${id})`, totalGB: gb(Number(size)), freeGB: gb(Number(free)), external: t === '2' }; });
    } else {
      const r = spawnSync('df', ['-kP'], { encoding: 'utf8', timeout: 5000 });
      for (const l of (r.stdout || '').trim().split('\n').slice(1)) {
        const c = l.trim().split(/\s+/); const mount = c.slice(5).join(' ');
        if (!(mount === '/' || mount.startsWith('/Volumes/') || mount.startsWith('/media/') || mount.startsWith('/mnt/') || mount === '/System/Volumes/Data')) continue;
        if (MAC && mount === '/') continue; // the Data volume is the real one on a Mac
        const total = Number(c[1]) * 1024, free = Number(c[3]) * 1024; if (!total) continue;
        list.push({ name: mount === '/System/Volumes/Data' ? 'Macintosh HD' : mount === '/' ? 'This computer' : mount.split('/').pop(), totalGB: gb(total), freeGB: gb(free), external: /^\/(Volumes|media)\//.test(mount) });
      }
    }
  } catch {}
  list = list.filter((d) => d.totalGB >= 1 && d.totalGB < 200000); // skip tiny system bits
  drv = { at: Date.now(), list }; return list;
}

export async function read(userId) {
  const [load, loaded] = await Promise.all([cpuLoad(), ollamaLoaded()]);
  const total = os.totalmem(), free = os.freemem();
  let disk = null; try { const where = home.get(userId) || os.homedir(); const st = fs.statfsSync(where); disk = { freeGB: gb(st.bavail * st.bsize), totalGB: gb(st.blocks * st.bsize), where }; } catch {}
  let gpu = nvidia() || (MAC ? appleGpu() : null);
  if (!gpu) { const g = sys.gpu(); if (g && g.name) gpu = { name: g.name, vramGB: g.vramGB || 0, noLive: true }; }
  return {
    computer: os.hostname(), platform: process.platform, at: new Date().toISOString(),
    cpu: { name: (os.cpus()[0] || {}).model || '', cores: os.cpus().length, load },
    memory: { usedGB: gb(total - free), totalGB: gb(total), miloGB: gb(process.memoryUsage().rss) },
    gpu, disk, drives: drives(), ai: loaded, // null = Milo's own AI isn't running
    tip: WIN && !gpu ? '' : ''
  };
}

// Free a model from memory now (it loads again the next time you use it).
export async function unload(model) {
  try { await fetch('http://127.0.0.1:11434/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, keep_alive: 0 }), signal: AbortSignal.timeout(8000) }); return { ok: true }; }
  catch (e) { return { error: 'Couldn’t reach Milo’s own AI: ' + e.message }; }
}
