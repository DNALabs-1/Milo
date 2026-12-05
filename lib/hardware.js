// The Hardware page: how hard this computer is working right now, and what's using it.
// CPU and memory from the system; graphics card from nvidia-smi (NVIDIA) or ioreg (Mac); Milo's own AIs from
// Ollama (which models are loaded, and how much of the graphics memory each holds). Read only, nothing leaves.
import os from 'node:os';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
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

// Slow system questions (nvidia-smi, PowerShell) run in the background and are kept for a few seconds; the page
// always gets the latest answer at once, so Milo never freezes while Windows thinks about it.
const BG = {};
let sg = null; const sysGpu = () => sg || (sg = sys.gpu()); // the graphics card's name doesn't change while Milo runs
function fresh(key, ttl, fn) {
  const c = BG[key] || (BG[key] = { at: 0, v: null, p: null });
  if (Date.now() - c.at > ttl && !c.p) c.p = Promise.resolve().then(fn).then((v) => { c.v = v; }, () => {}).finally(() => { c.at = Date.now(); c.p = null; });
  return c.at ? Promise.resolve(c.v) : c.p; // the very first time, wait for it once
}
async function nvidiaNow() {
  const out = await run('nvidia-smi', ['--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu', '--format=csv,noheader,nounits'], 5000);
  if (!out.trim()) return null;
  const [name, util, used, total, temp] = out.trim().split(/\r?\n/)[0].split(',').map((x) => x.trim());
  const apps = [];
  const po = await run('nvidia-smi', ['--query-compute-apps=pid,process_name,used_memory', '--format=csv,noheader,nounits'], 5000);
  for (const l of po.trim().split(/\r?\n/).filter(Boolean)) { const [pid, pname, mem] = l.split(',').map((x) => x.trim()); const n = Number(mem); apps.push({ pid: Number(pid), name: String(pname).split(/[\\/]/).pop(), gb: Number.isFinite(n) ? Math.round(n / 102.4) / 10 : null }); }
  return { name, util: Number(util), usedGB: Math.round(Number(used) / 102.4) / 10, totalGB: Math.round(Number(total) / 102.4) / 10, tempC: Number(temp) || null, apps };
}
async function appleGpuNow() {
  const out = await run('ioreg', ['-r', '-d', '1', '-w', '0', '-c', 'IOAccelerator'], 5000);
  const m = out.match(/"Device Utilization %"=(\d+)/); const n = out.match(/"model"\s*=\s*"([^"]+)"/);
  return m ? { name: n ? n[1] : 'Apple graphics', util: Number(m[1]), shared: true } : null;
}
async function ollamaLoaded() {
  try {
    const r = await fetch('http://127.0.0.1:11434/api/ps', { signal: AbortSignal.timeout(2500) }); const j = await r.json();
    return (j.models || []).map((m) => ({ model: m.name || m.model, gb: gb(m.size || 0), gpuGB: gb(m.size_vram || 0), until: m.expires_at || '' }));
  } catch { return null; }
}

// Every drive: the built-in one and anything plugged in (an external SSD, a USB stick). Checked at most every 20 s.
async function drivesNow() {
  let list = [];
  try {
    if (WIN) {
      // external SSDs (like a LaCie over USB or Thunderbolt) report as normal "fixed" disks, so also ask which bus each
      // drive letter sits on: USB, Thunderbolt, SD and 1394 mean it's plugged in
      const out = await run('powershell', ['-NoProfile', '-Command', '$bus=@{}; try { Get-Partition | Where-Object DriveLetter | ForEach-Object { $bus[[string]$_.DriveLetter] = [string](Get-Disk -Number $_.DiskNumber).BusType } } catch {}; Get-CimInstance Win32_LogicalDisk | Where-Object { $_.DriveType -in 2,3 -and $_.Size } | ForEach-Object { "$($_.DeviceID)|$($_.VolumeName)|$($_.Size)|$($_.FreeSpace)|$($_.DriveType)|$($bus[$_.DeviceID.Substring(0,1)])" }'], 15000);
      list = out.trim().split(/\r?\n/).filter(Boolean).map((l) => { const [id, name, size, free, t, bus] = l.split('|'); const ext = t === '2' || /usb|thunderbolt|1394|sd|mmc/i.test(bus || '') || bus === '7'; return { name: `${name || (ext ? 'USB drive' : 'Local disk')} (${id})`, totalGB: gb(Number(size)), freeGB: gb(Number(free)), external: ext }; });
    } else {
      const out = await run('df', ['-kP'], 5000);
      for (const l of out.trim().split('\n').slice(1)) {
        const c = l.trim().split(/\s+/); const mount = c.slice(5).join(' ');
        if (!(mount === '/' || mount.startsWith('/Volumes/') || mount.startsWith('/media/') || mount.startsWith('/mnt/') || mount === '/System/Volumes/Data')) continue;
        if (MAC && mount === '/') continue; // the Data volume is the real one on a Mac
        const total = Number(c[1]) * 1024, free = Number(c[3]) * 1024; if (!total) continue;
        list.push({ name: mount === '/System/Volumes/Data' ? 'Macintosh HD' : mount === '/' ? 'This computer' : mount.split('/').pop(), totalGB: gb(total), freeGB: gb(free), external: /^\/(Volumes|media)\//.test(mount) });
      }
    }
  } catch {}
  return list.filter((d) => d.totalGB >= 1 && d.totalGB < 200000); // skip tiny system bits
}
// What's inside, which doesn't change while Milo runs (checked once every 10 minutes): the chip (Apple M chips with
// their performance/efficiency and graphics cores), each memory stick, and each physical drive (SSD, NVMe, hard drive).
let det = { at: 0, v: null };
const run = (cmd, args, ms = 15000) => new Promise((res) => { try { execFile(cmd, args, { encoding: 'utf8', timeout: ms, windowsHide: true, maxBuffer: 16e6 }, (e, out) => res(e ? '' : out)); } catch { res(''); } });
const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const toGB = (str) => { const m = String(str || '').match(/([\d.]+)\s*(TB|GB|MB)/i); return m ? Math.round(Number(m[1]) * (m[2].toUpperCase() === 'TB' ? 1000 : m[2].toUpperCase() === 'MB' ? 0.001 : 1) * 10) / 10 : 0; };
let detBusy = null;
async function details(wait) {
  if (det.v && Date.now() - det.at < 600000) return det.v;
  if (!detBusy) detBusy = look().finally(() => { detBusy = null; });
  return wait ? detBusy : det.v; // the page shows it once it's ready (a couple of seconds the first time)
}
async function look() {
  const v = { chip: null, ram: null, storage: [] };
  try {
    if (WIN) {
      const ps = `$o=@{}; $o.ram=@(Get-CimInstance Win32_PhysicalMemory | Select-Object Capacity,Speed,ConfiguredClockSpeed,Manufacturer,PartNumber,DeviceLocator,SMBIOSMemoryType); $o.disk=@(Get-PhysicalDisk | Select-Object FriendlyName,MediaType,BusType,Size,HealthStatus); $o.cpu=@(Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed); $o | ConvertTo-Json -Depth 4 -Compress`;
      const j = JSON.parse(await run('powershell', ['-NoProfile', '-Command', ps]) || '{}');
      const c = arr(j.cpu)[0]; if (c) v.chip = { name: String(c.Name || '').replace(/\(R\)|\(TM\)/g, '').replace(/\s+/g, ' ').trim(), cores: c.NumberOfCores, threads: c.NumberOfLogicalProcessors, ghz: c.MaxClockSpeed ? Math.round(c.MaxClockSpeed / 100) / 10 : 0 };
      const MT = { 20: 'DDR', 21: 'DDR2', 24: 'DDR3', 26: 'DDR4', 34: 'DDR5', 35: 'LPDDR5' };
      const mods = arr(j.ram).map((m) => ({ slot: m.DeviceLocator || '', gb: gb(Number(m.Capacity) || 0), speed: m.ConfiguredClockSpeed || m.Speed || 0, maker: String(m.Manufacturer || '').trim(), part: String(m.PartNumber || '').trim(), type: MT[m.SMBIOSMemoryType] || '' }));
      if (mods.length) v.ram = { totalGB: Math.round(mods.reduce((a, m) => a + m.gb, 0)), type: mods[0].type, speed: mods[0].speed, modules: mods };
      const MED = { 3: 'Hard drive', 4: 'SSD', HDD: 'Hard drive', SSD: 'SSD' };
      v.storage = arr(j.disk).map((d) => { const bus = String(d.BusType || ''); const nv = bus === '17' || /nvme/i.test(bus); const t = MED[d.MediaType] || (nv ? 'SSD' : 'Drive'); return { name: String(d.FriendlyName || 'Drive').trim(), type: nv ? 'NVMe SSD' : t, bus: { 7: 'USB', 11: 'SATA', 17: 'NVMe' }[bus] || bus, sizeGB: gb(Number(d.Size) || 0), health: d.HealthStatus === 0 || d.HealthStatus === 'Healthy' ? 'Healthy' : d.HealthStatus === 1 || d.HealthStatus === 'Warning' ? 'Warning' : d.HealthStatus === 2 ? 'Needs attention' : d.HealthStatus ? String(d.HealthStatus) : '', external: bus === '7' || /usb/i.test(bus) }; });
    } else if (MAC) {
      const j = JSON.parse(await run('system_profiler', ['-json', 'SPHardwareDataType', 'SPDisplaysDataType', 'SPMemoryDataType', 'SPNVMeDataType', 'SPSerialATADataType', 'SPUSBDataType'], 25000) || '{}');
      const hw = arr(j.SPHardwareDataType)[0] || {}; const disp = arr(j.SPDisplaysDataType)[0] || {};
      const pc = String(hw.number_processors || '').match(/(\d+):(\d+):(\d+)/);
      v.chip = { name: hw.chip_type || hw.cpu_type || 'Mac', model: hw.machine_name || '', cores: pc ? Number(pc[1]) : Number(hw.number_processors) || os.cpus().length, perf: pc ? Number(pc[2]) : 0, eff: pc ? Number(pc[3]) : 0, gpuCores: Number(disp.sppci_cores) || 0, apple: /apple/i.test(hw.chip_type || '') };
      const mem = arr(j.SPMemoryDataType)[0] || {};
      v.ram = { totalGB: toGB(hw.physical_memory || mem.SPMemoryDataType), type: mem.dimm_type || '', unified: !!v.chip.apple, maker: mem.dimm_manufacturer || '', modules: arr(mem._items).filter((m) => m.dimm_size).map((m) => ({ slot: m._name, gb: toGB(m.dimm_size), speed: parseInt(m.dimm_speed) || 0, maker: m.dimm_manufacturer || '', type: m.dimm_type || '' })) };
      for (const n of arr(j.SPNVMeDataType)) for (const d of arr(n._items)) v.storage.push({ name: d.device_model || d._name, type: 'NVMe SSD', bus: 'Built in', sizeGB: toGB(d.size), health: d.smart_status === 'Verified' ? 'Healthy' : d.smart_status || '', external: false });
      for (const n of arr(j.SPSerialATADataType)) for (const d of arr(n._items)) v.storage.push({ name: d.device_model || d._name, type: d.spsata_medium_type === 'Solid State' ? 'SSD' : 'Hard drive', bus: 'SATA', sizeGB: toGB(d.size), health: d.smart_status === 'Verified' ? 'Healthy' : d.smart_status || '', external: false });
      const usb = (x) => { for (const d of arr(x)) { if (d.Media) for (const m of arr(d.Media)) v.storage.push({ name: m._name || d._name, type: 'External drive', bus: 'USB', sizeGB: toGB(m.size), health: '', external: true }); usb(d._items); } }; usb(j.SPUSBDataType);
    } else {
      const j = JSON.parse(await run('lsblk', ['-J', '-b', '-d', '-o', 'NAME,MODEL,SIZE,ROTA,TRAN,TYPE']) || '{}');
      v.storage = arr(j.blockdevices).filter((d) => d.type === 'disk' && Number(d.size) > 1e9).map((d) => ({ name: (d.model || d.name || '').trim(), type: d.tran === 'nvme' ? 'NVMe SSD' : d.rota === false || d.rota === '0' ? 'SSD' : 'Hard drive', bus: (d.tran || '').toUpperCase(), sizeGB: gb(Number(d.size)), health: '', external: d.tran === 'usb' }));
      const c = os.cpus(); v.chip = { name: (c[0] || {}).model || '', cores: c.length };
      v.ram = { totalGB: Math.round(gb(os.totalmem())), modules: [] };
    }
  } catch {}
  det = { at: Date.now(), v }; return v;
}

export async function read(userId) {
  const [load, loaded, nv, ap, dl] = await Promise.all([cpuLoad(), ollamaLoaded(), fresh('nv', 2500, nvidiaNow), MAC ? fresh('ap', 2500, appleGpuNow) : null, fresh('drives', 20000, drivesNow), details(false)]);
  const total = os.totalmem(), free = os.freemem();
  let disk = null; try { const where = home.get(userId) || os.homedir(); const st = fs.statfsSync(where); disk = { freeGB: gb(st.bavail * st.bsize), totalGB: gb(st.blocks * st.bsize), where }; } catch {}
  let gpu = nv || ap || null;
  if (!gpu) { const g = sysGpu(); if (g && g.name) gpu = { name: g.name, vramGB: g.vramGB || 0, noLive: true }; }
  return {
    computer: os.hostname(), platform: process.platform, at: new Date().toISOString(),
    cpu: { name: (os.cpus()[0] || {}).model || '', cores: os.cpus().length, load },
    memory: { usedGB: gb(total - free), totalGB: gb(total), miloGB: gb(process.memoryUsage().rss) },
    gpu, disk, drives: dl || [], inside: det.v, ai: loaded, // null = Milo's own AI isn't running
    tip: WIN && !gpu ? '' : ''
  };
}

// Free a model from memory now (it loads again the next time you use it).
export async function unload(model) {
  try { await fetch('http://127.0.0.1:11434/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, keep_alive: 0 }), signal: AbortSignal.timeout(8000) }); return { ok: true }; }
  catch (e) { return { error: 'Couldn’t reach Milo’s own AI: ' + e.message }; }
}
