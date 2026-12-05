// AI placement: where each of Milo's own (local) AIs is kept, and which graphics card it runs on.
// Milo's main local AI is Ollama on port 11434, using its usual folder and every graphics card. A "spot" is an extra,
// hidden Ollama that Milo runs itself: its own port, its own model folder (on the LaCie, say) and only the graphics
// card it was given (or the processor only). Each local AI can be put in one spot; everything that talks to that AI
// (chats, project steps, swarms, the orb) is sent to its spot. Moving copies the AI's files; the old copy is only
// removed when the person ticks that box. Milo also watches how the computer is being used and suggests better spots.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import * as store from './store.js';
import * as sys from './system.js';
import * as local from './local.js';

const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';
const MAIN = 'http://127.0.0.1:11434';
const gb = (b) => Math.round((b / 1073741824) * 10) / 10;
const run = (cmd, args, ms = 10000) => new Promise((res) => { try { execFile(cmd, args, { encoding: 'utf8', timeout: ms, windowsHide: true, maxBuffer: 8e6 }, (e, out) => res(e ? '' : String(out || ''))); } catch { res(''); } });
const FILE = () => path.join(store.dataDir(), 'placement.json');

let C = null;
function cfg() {
  if (C) return C;
  try { C = JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { C = {}; }
  C.spots = C.spots || []; C.models = C.models || {}; C.dismissed = C.dismissed || {};
  return C;
}
function save() { try { fs.writeFileSync(FILE(), JSON.stringify(cfg(), null, 2)); } catch {} }

// Where Ollama keeps its AIs unless told otherwise.
export function defaultDir() { return process.env.OLLAMA_MODELS || path.join(os.homedir(), '.ollama', 'models'); }

// ---------- graphics cards ----------
// Every graphics card, with what's using each one. NVIDIA cards give live numbers; others are listed by name.
const FRIENDLY = [[/unreal|ue4editor|ue5/i, 'Unreal Engine'], [/unity/i, 'Unity'], [/blender/i, 'Blender'], [/resolve/i, 'DaVinci Resolve'], [/premiere/i, 'Premiere Pro'], [/aftereffects|afterfx/i, 'After Effects'],
  [/obs/i, 'OBS'], [/chrome/i, 'Chrome'], [/ollama/i, 'Milo’s own AI'], [/comfy|python/i, 'Image AI (Python)'], [/steam|game|\.exe$/i, null]];
export function friendly(n) { for (const [re, name] of FRIENDLY) if (re.test(n) && name) return name; return String(n || '').replace(/\.exe$/i, ''); }
const HEAVY = /unreal|ue4editor|ue5|unity|blender|resolve|premiere|afterfx|houdini|maya|3dsmax|cinema 4d|substance|iray|redshift/i;

// Asked in the background (nvidia-smi and PowerShell can take a second); gpus() always answers at once from the last look.
let gcache = { at: 0, list: [], p: null };
let macGpu = null; // a Mac's graphics never change while Milo runs
export function gpus() { if (Date.now() - gcache.at > 4000 && !gcache.p) gcache.p = gpusNow().then((list) => { gcache = { at: Date.now(), list, p: null }; }, () => { gcache.p = null; }); return gcache.list; }
async function gpusNow() {
  let list = [];
  try {
    const out = await run('nvidia-smi', ['--query-gpu=index,uuid,name,utilization.gpu,memory.used,memory.total,temperature.gpu', '--format=csv,noheader,nounits'], 5000);
    if (out.trim()) {
      list = out.trim().split(/\r?\n/).map((l) => { const [i, uuid, name, util, used, total, temp] = l.split(',').map((x) => x.trim());
        return { id: uuid, index: Number(i), name, maker: 'nvidia', util: Number(util), usedGB: Math.round(Number(used) / 102.4) / 10, totalGB: Math.round(Number(total) / 102.4) / 10, tempC: Number(temp) || null, apps: [], live: true }; });
      const po = await run('nvidia-smi', ['--query-compute-apps=gpu_uuid,pid,process_name,used_memory', '--format=csv,noheader,nounits'], 5000);
      for (const l of po.trim().split(/\r?\n/).filter(Boolean)) {
        const [uuid, pid, pname, mem] = l.split(',').map((x) => x.trim()); const g = list.find((x) => x.id === uuid); if (!g) continue;
        const n = Number(mem); const raw = String(pname).split(/[\\/]/).pop();
        g.apps.push({ pid: Number(pid), name: friendly(raw), raw, heavy: HEAVY.test(raw), milo: /ollama/i.test(raw), gb: Number.isFinite(n) ? Math.round(n / 102.4) / 10 : null });
      }
    }
  } catch {}
  if (!list.length) {
    try {
      if (MAC) { const g = macGpu || (macGpu = sys.gpu()); if (g && g.name) list = [{ id: 'apple', index: 0, name: g.name, maker: 'apple', totalGB: g.vramGB || 0, shared: true, apps: [] }]; }
      else if (WIN) {
        const out = await run('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_VideoController | ForEach-Object { "$($_.Name)|$($_.AdapterRAM)" }'], 10000);
        list = out.trim().split(/\r?\n/).filter(Boolean).map((l, i) => { const [name, ram] = l.split('|'); return { id: 'gpu' + i, index: i, name: name.trim(), maker: /amd|radeon/i.test(name) ? 'amd' : /intel|arc/i.test(name) ? 'intel' : 'other', totalGB: gb(Number(ram) || 0), apps: [] }; })
          .filter((g) => !/basic display|remote|virtual/i.test(g.name));
      } else {
        const out = await run('lspci', [], 5000);
        list = out.split('\n').filter((l) => /VGA|3D controller/.test(l)).map((l, i) => { const name = l.split(': ').slice(1).join(': ').trim(); return { id: 'gpu' + i, index: i, name, maker: /amd|radeon/i.test(name) ? 'amd' : 'other', totalGB: 0, apps: [] }; });
      }
    } catch {}
  }
  return list;
}

// ---------- drives ----------
// Every drive an AI could live on, with where it is on disk.
let dcache = { at: 0, list: [], p: null };
export function drives() { if (Date.now() - dcache.at > 15000 && !dcache.p) dcache.p = drivesNow().then((list) => { dcache = { at: Date.now(), list, p: null }; }, () => { dcache.p = null; }); return dcache.list; }
async function drivesNow() {
  let list = [];
  try {
    if (WIN) {
      const out = await run('powershell', ['-NoProfile', '-Command', '$bus=@{}; try { Get-Partition | Where-Object DriveLetter | ForEach-Object { $bus[[string]$_.DriveLetter] = [string](Get-Disk -Number $_.DiskNumber).BusType } } catch {}; Get-CimInstance Win32_LogicalDisk | Where-Object { $_.DriveType -in 2,3 -and $_.Size } | ForEach-Object { "$($_.DeviceID)|$($_.VolumeName)|$($_.Size)|$($_.FreeSpace)|$($_.DriveType)|$($bus[$_.DeviceID.Substring(0,1)])" }'], 15000);
      list = out.trim().split(/\r?\n/).filter(Boolean).map((l) => { const [id, name, size, free, t, bus] = l.split('|'); const ext = t === '2' || /usb|thunderbolt|1394|sd|mmc/i.test(bus || '') || bus === '7';
        return { root: id + '\\', name: `${name || (ext ? 'USB drive' : 'Local disk')} (${id})`, totalGB: gb(Number(size)), freeGB: gb(Number(free)), external: ext }; });
    } else {
      const out = await run('df', ['-kP'], 5000);
      for (const l of out.trim().split('\n').slice(1)) {
        const c = l.trim().split(/\s+/); const mount = c.slice(5).join(' ');
        if (!(mount === '/' || mount.startsWith('/Volumes/') || mount.startsWith('/media/') || mount.startsWith('/mnt/') || mount.startsWith('/run/media/'))) continue;
        const total = Number(c[1]) * 1024, free = Number(c[3]) * 1024; if (!total) continue;
        list.push({ root: mount === '/' ? os.homedir() : mount, name: mount === '/' ? (MAC ? 'Macintosh HD' : 'This computer') : mount.split('/').pop(), totalGB: gb(total), freeGB: gb(free), external: /^\/(Volumes|media|run\/media)\//.test(mount) });
      }
    }
  } catch {}
  list = list.filter((d) => d.totalGB >= 4 && d.totalGB < 200000);
  return list;
}
// The first look (once, when Milo starts or the page first opens) is waited for; after that answers are instant.
export async function ready() { gpus(); drives(); await Promise.all([gcache.at ? null : gcache.p, dcache.at ? null : dcache.p]); }
// Which drive a folder is on (the longest root that starts it).
export function driveOf(dir) {
  const d = String(dir || '').toLowerCase(); let best = null;
  for (const x of drives()) { const r = x.root.toLowerCase(); if (d.startsWith(r) && (!best || r.length > best.root.length)) best = x; }
  return best;
}

// ---------- the AI's files ----------
function split(model) {
  const s = String(model); const slash = s.lastIndexOf('/'); const colon = s.lastIndexOf(':');
  let name = colon > slash ? s.slice(0, colon) : s; const tag = colon > slash ? s.slice(colon + 1) : 'latest';
  const parts = name.split('/'); let host = 'registry.ollama.ai', ns = 'library';
  if (parts.length >= 3) { host = parts[0]; ns = parts[1]; name = parts.slice(2).join('/'); } else if (parts.length === 2) { ns = parts[0]; name = parts[1]; }
  return { host, ns, name, tag };
}
export function manifestPath(dir, model) { const m = split(model); return path.join(dir, 'manifests', m.host, m.ns, m.name, m.tag); }
function blobsOf(dir, model) {
  try { const j = JSON.parse(fs.readFileSync(manifestPath(dir, model), 'utf8')); return [j.config, ...(j.layers || [])].filter((x) => x && x.digest).map((x) => ({ file: path.join(dir, 'blobs', x.digest.replace(':', '-')), size: x.size || 0 })); }
  catch { return null; }
}
export function has(dir, model) { try { return fs.existsSync(manifestPath(dir, model)); } catch { return false; } }

// ---------- spots ----------
const spotKey = (dir, gpu) => path.resolve(dir).toLowerCase() + '|' + gpu;
function spotFor(dir, gpu) {
  const c = cfg();
  if (path.resolve(dir).toLowerCase() === path.resolve(defaultDir()).toLowerCase() && gpu === 'all') return { id: 'main', port: 11434, dir: defaultDir(), gpu: 'all' };
  let s = c.spots.find((x) => spotKey(x.dir, x.gpu) === spotKey(dir, gpu));
  if (!s) { let port = 11501; while (c.spots.some((x) => x.port === port)) port++; s = { id: 's' + Date.now().toString(36), port, dir, gpu }; c.spots.push(s); save(); }
  return s;
}
const spotById = (id) => id === 'main' || !id ? { id: 'main', port: 11434, dir: defaultDir(), gpu: 'all' } : cfg().spots.find((s) => s.id === id) || null;
const urlOf = (s) => `http://127.0.0.1:${s.port}`;
async function up(s) { try { const r = await fetch(urlOf(s) + '/api/version', { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; } }

function bin() {
  const b = sys.which('ollama'); if (b) return b;
  const c = MAC ? ['/Applications/Ollama.app/Contents/Resources/ollama', '/usr/local/bin/ollama'] : WIN ? [path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Ollama', 'ollama.exe')] : ['/usr/local/bin/ollama', '/usr/bin/ollama'];
  return c.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || '';
}
// Start a spot's hidden Ollama if it isn't running. It only sees the graphics card it was given.
export async function wake(s) {
  if (!s || s.id === 'main') return true;
  if (await up(s)) return true;
  if (!fs.existsSync(s.dir)) return false; // its drive isn't plugged in
  const b = bin(); if (!b) return false;
  const env = { ...process.env, OLLAMA_HOST: '127.0.0.1:' + s.port, OLLAMA_MODELS: s.dir, OLLAMA_KEEP_ALIVE: '30m', OLLAMA_NUM_PARALLEL: '2', OLLAMA_MAX_LOADED_MODELS: '2' };
  if (s.gpu === 'cpu') Object.assign(env, { CUDA_VISIBLE_DEVICES: '-1', ROCR_VISIBLE_DEVICES: '-1', HIP_VISIBLE_DEVICES: '-1', GPU_DEVICE_ORDINAL: '-1', OLLAMA_LLM_LIBRARY: 'cpu' });
  else if (s.gpu !== 'all') { const g = gpus().find((x) => x.id === s.gpu); if (g && g.maker === 'amd') Object.assign(env, { ROCR_VISIBLE_DEVICES: String(g.index), HIP_VISIBLE_DEVICES: String(g.index) }); else Object.assign(env, { CUDA_VISIBLE_DEVICES: s.gpu.startsWith('GPU-') ? s.gpu : String(g ? g.index : 0) }); }
  try { spawn(b, ['serve'], { detached: true, stdio: 'ignore', windowsHide: true, env }).unref(); } catch { return false; }
  for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 500)); if (await up(s)) return true; }
  return false;
}
export async function wakeAll() { for (const s of cfg().spots) if (Object.values(cfg().models).includes(s.id)) await wake(s).catch(() => {}); }

// Where to send a local AI's requests. missing = the drive it lives on isn't plugged in.
export function where(model) {
  const s = spotById(cfg().models[model]);
  if (!s || s.id === 'main') return { base: MAIN, spot: 'main' };
  if (!fs.existsSync(s.dir)) { if (has(defaultDir(), model)) return { base: MAIN, spot: 'main' }; const d = driveOf(s.dir); return { base: urlOf(s), spot: s.id, missing: d ? d.name : path.parse(s.dir).root || s.dir }; }
  return { base: urlOf(s), spot: s.id, cpu: s.gpu === 'cpu' };
}
// AIs that live in a spot and not in the main folder, so the AI lists still show them.
export function extraModels() {
  const out = [];
  for (const [model, id] of Object.entries(cfg().models)) { const s = spotById(id); if (!s || s.id === 'main' || !fs.existsSync(s.dir) || !has(s.dir, model) || has(defaultDir(), model)) continue; const b = blobsOf(s.dir, model) || []; out.push({ name: model, sizeGB: gb(b.reduce((a, x) => a + x.size, 0)) }); }
  return out;
}

// ---------- the list on the Hardware page ----------
const gpuLabel = (id) => id === 'all' ? 'Any graphics card' : id === 'cpu' ? 'Processor only' : ((gpus().find((g) => g.id === id) || {}).name || 'A graphics card that isn’t in right now');
export async function list() {
  await ready();
  const st = await local.status().catch(() => ({ models: [] }));
  const names = new Set([...(st.models || []).map((m) => m.name), ...Object.keys(cfg().models)]);
  const loaded = {};
  for (const s of [spotById('main'), ...cfg().spots]) { try { const r = await fetch(urlOf(s) + '/api/ps', { signal: AbortSignal.timeout(1500) }); const j = await r.json(); for (const m of j.models || []) loaded[m.name || m.model] = { gb: gb(m.size || 0), gpuGB: gb(m.size_vram || 0) }; } catch {} }
  const models = [...names].filter((n) => !/:cloud$|-cloud$/.test(n)).map((model) => {
    const s = spotById(cfg().models[model]) || spotById('main'); const here = fs.existsSync(s.dir);
    const b = blobsOf(here ? s.dir : defaultDir(), model) || []; const size = gb(b.reduce((a, x) => a + x.size, 0)) || ((st.models || []).find((m) => m.name === model) || {}).sizeGB || 0;
    const d = driveOf(s.dir); const cat = local.CATALOG.find((c) => c.model === model);
    return { model, name: cat ? cat.name : model, sizeGB: size, need: cat ? cat.need : Math.ceil(size * 1.25), spot: s.id, dir: s.dir, drive: d ? d.name : s.dir, driveRoot: d ? d.root : '', external: !!(d && d.external), missing: !here, gpu: s.gpu, gpuName: gpuLabel(s.gpu), loaded: loaded[model] || null, alsoMain: s.id !== 'main' && has(defaultDir(), model) };
  });
  return { models, gpus: gpus(), drives: drives(), job: JOB, suggestions: suggest(models) };
}

// ---------- moving an AI ----------
let JOB = null;
async function copy(src, dst, onBytes) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  try { if (fs.statSync(dst).size === fs.statSync(src).size) { onBytes(fs.statSync(src).size); return; } } catch {}
  const part = dst + '.part';
  await new Promise((res, rej) => { const r = fs.createReadStream(src, { highWaterMark: 8 << 20 }); const w = fs.createWriteStream(part); r.on('data', (c) => onBytes(c.length)); r.on('error', rej); w.on('error', rej); w.on('finish', res); r.pipe(w); });
  fs.renameSync(part, dst);
}
// to = { driveRoot, gpu: 'all'|'cpu'|<gpu id>, freeOld: bool }
export function move(userId, model, to) {
  if (JOB && !JOB.done) return { error: 'Milo is already moving an AI. Wait for it to finish.' };
  const cur = spotById(cfg().models[model]) || spotById('main');
  const src = fs.existsSync(cur.dir) && has(cur.dir, model) ? cur.dir : has(defaultDir(), model) ? defaultDir() : null;
  if (!src) return { error: cur.id !== 'main' && !fs.existsSync(cur.dir) ? 'The drive this AI is on isn’t plugged in. Plug it in first.' : 'Milo couldn’t find this AI’s files.' };
  const gpu = ['all', 'cpu'].includes(to.gpu) || gpus().some((g) => g.id === to.gpu) ? to.gpu : 'all';
  let dir = src;
  if (to.driveRoot) {
    const d = drives().find((x) => x.root === to.driveRoot); if (!d) return { error: 'That drive isn’t plugged in any more.' };
    const srcDrive = driveOf(src);
    if (!(srcDrive && srcDrive.root === d.root)) dir = d.root === (driveOf(defaultDir()) || {}).root ? defaultDir() : path.join(d.root, 'Milo', 'AI models');
  }
  const blobs = blobsOf(src, model) || []; const total = blobs.reduce((a, x) => a + x.size, 0);
  const destDrive = driveOf(dir);
  if (dir !== src && destDrive && destDrive.freeGB < gb(total) + 1) return { error: `${destDrive.name} needs ${gb(total)} GB free for this AI and has ${destDrive.freeGB} GB.` };
  const spot = spotFor(dir, gpu);
  JOB = { model, pct: 0, msg: dir === src ? 'Switching graphics card…' : `Copying to ${destDrive ? destDrive.name : dir}…`, done: false, error: '' };
  (async () => {
    try {
      if (dir !== src) {
        let doneB = 0; const tick = (n) => { doneB += n; JOB.pct = total ? Math.min(99, Math.round(doneB / total * 100)) : 50; };
        for (const b of blobs) await copy(b.file, path.join(dir, 'blobs', path.basename(b.file)), tick);
        const mp = manifestPath(dir, model); fs.mkdirSync(path.dirname(mp), { recursive: true }); fs.copyFileSync(manifestPath(src, model), mp);
        for (const b of blobs) { const st = fs.statSync(path.join(dir, 'blobs', path.basename(b.file))); if (b.size && st.size !== b.size) throw new Error('A copied file didn’t match. Nothing was changed; try again.'); }
      }
      JOB.msg = 'Starting it in its new spot…';
      if (!(await wake(spot))) throw new Error(spot.id !== 'main' && !bin() ? 'Ollama isn’t installed, so Milo can’t run AIs here.' : 'The new spot didn’t start. Nothing was removed; the AI still works where it was.');
      const was = cfg().models[model] || 'main';
      if (spot.id === 'main') delete cfg().models[model]; else cfg().models[model] = spot.id; save();
      // The old copy goes only when the person asked for it, and never if another spot still uses that folder for this AI.
      if (to.freeOld && dir !== src) {
        const oldSpot = spotById(was) && spotById(was).dir === src ? spotById(was) : spotById('main');
        const stillUsed = Object.entries(cfg().models).some(([m, id]) => m === model && spotById(id) && spotById(id).dir === src);
        if (!stillUsed) { JOB.msg = 'Freeing the old space…'; await wake(oldSpot); try { await fetch(urlOf(oldSpot) + '/api/delete', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model }), signal: AbortSignal.timeout(20000) }); } catch {} }
      }
      try { store.log(userId, 'system', `Moved ${model} to ${destDrive ? destDrive.name : dir} · ${gpuLabel(gpu)}`); } catch {}
      JOB = { ...JOB, pct: 100, msg: `Done. ${(local.CATALOG.find((c) => c.model === model) || {}).name || model} now lives on ${destDrive ? destDrive.name : 'this computer'} and runs on ${gpu === 'all' ? 'any graphics card' : gpu === 'cpu' ? 'the processor only' : 'the ' + gpuLabel(gpu)}.`, done: true };
    } catch (e) { JOB = { ...JOB, error: e.message, done: true }; }
  })();
  return { ok: true };
}
export function job() { return JOB; }

// ---------- suggestions ----------
// Plain-language ideas for better spots, from what's happening on this computer right now.
export function suggest(models) {
  const out = []; const G = gpus().filter((g) => g.live && g.totalGB); const D = drives(); const dis = cfg().dismissed;
  const mainDrive = driveOf(defaultDir()); const ext = D.filter((d) => d.external).sort((a, b) => b.freeGB - a.freeGB)[0];
  // 1. An AI lives on a drive that's unplugged
  for (const m of models.filter((x) => x.missing)) out.push({ id: 'missing-' + m.model, tone: 'warn', title: `${m.name} is on ${m.drive}, which isn’t plugged in`, why: `Plug ${m.drive} back in to use it.${m.alsoMain ? ' There’s also a copy on this computer, so Milo is using that for now.' : ''}` });
  // 2. A heavy app (Unreal, Blender…) is using one graphics card and another card is free: put Milo's AIs on the free one
  if (G.length > 1) {
    const busy = G.filter((g) => g.apps.some((a) => a.heavy)); const free = G.filter((g) => !g.apps.some((a) => a.heavy)).sort((a, b) => (b.totalGB - b.usedGB) - (a.totalGB - a.usedGB));
    for (const g of busy) {
      const app = g.apps.find((a) => a.heavy); const to = free[0]; if (!to) break;
      for (const m of models.filter((x) => !x.missing && (x.gpu === 'all' || x.gpu === g.id) && x.need <= to.totalGB - to.usedGB + (x.loaded ? x.loaded.gpuGB : 0)))
        out.push({ id: `split-${m.model}-${to.id}`, title: `Run ${m.name} on the ${to.name}`, why: `${app.name} is working on the ${g.name}. Moving ${m.name} to the ${to.name} keeps your AI off it, so ${app.name} stays smooth and the AI still runs at full speed.`, act: { model: m.model, gpu: to.id }, ask: `I'm using ${app.name} on my ${g.name} and Milo suggested running ${m.name} on my ${to.name}. Explain in plain words why that helps and what it changes.` });
    }
    // 3. A big AI is allowed on every card, but only the biggest card can hold it all
    const big = [...G].sort((a, b) => b.totalGB - a.totalGB)[0]; const second = [...G].sort((a, b) => b.totalGB - a.totalGB)[1];
    for (const m of models.filter((x) => !x.missing && x.gpu === 'all' && x.need > second.totalGB && x.need <= big.totalGB))
      out.push({ id: `big-${m.model}-${big.id}`, title: `Keep ${m.name} on the ${big.name}`, why: `${m.name} needs about ${m.need} GB of graphics memory. Only the ${big.name} has room for all of it, so pinning it there keeps it fast.`, act: { model: m.model, gpu: big.id }, ask: `Why should ${m.name} stay on my ${big.name}? Explain graphics memory in plain words.` });
    // 4. Small helper AIs share the main card with a big one: send helpers to the second card
    const smalls = models.filter((x) => !x.missing && x.gpu === 'all' && x.need <= 9);
    if (smalls.length && models.some((x) => x.need > 12) && second && second.totalGB >= 6)
      for (const m of smalls.slice(0, 2)) out.push({ id: `helper-${m.model}-${second.id}`, title: `Give the small ${m.name} the ${second.name}`, why: `Small helper AIs can run on the second card while the big AI and your heavy apps keep the ${big.name}. Swarms finish sooner that way.`, act: { model: m.model, gpu: second.id }, ask: `What does it mean to give a small AI its own graphics card? How does that make my swarms faster?` });
  }
  // 5. The main drive is filling up and a plugged-in drive has room: move AIs you rarely use there
  if (mainDrive && ext && (mainDrive.freeGB < 40 || mainDrive.freeGB / mainDrive.totalGB < 0.1)) {
    const onMain = models.filter((x) => !x.missing && x.spot === 'main' && !x.loaded && x.sizeGB > 1 && x.sizeGB + 2 < ext.freeGB).sort((a, b) => b.sizeGB - a.sizeGB);
    for (const m of onMain.slice(0, 2)) out.push({ id: `space-${m.model}-${ext.root}`, title: `Move ${m.name} to ${ext.name}`, why: `${mainDrive.name} has only ${mainDrive.freeGB} GB free. ${m.name} takes ${m.sizeGB} GB and isn’t in use. On ${ext.name} it works the same, it just takes a few seconds longer to wake up.`, act: { model: m.model, driveRoot: ext.root, freeOld: true }, ask: `Milo suggested moving ${m.name} to my external drive ${ext.name}. What changes if I do that, and what happens if I unplug the drive?` });
  }
  return out.filter((s) => !(dis[s.id] && Date.now() - dis[s.id] < 3 * 864e5)); // "Not now" hides an idea for 3 days; nothing moves without a click
}
export function unsnooze() { cfg().dismissed = {}; save(); return { ok: true }; }
export function dismiss(id) { cfg().dismissed[String(id).slice(0, 200)] = Date.now(); save(); return { ok: true }; }
