// The starter brain: one click gives Milo a small AI on this computer, so it can talk and answer
// before any account is connected. Steps: install Ollama (official installer) if it's missing,
// start it if it isn't running, download a small model (~0.8 GB). Only runs when the person presses the button.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as sys from './system.js';
import * as events from './events.js';
import * as local from './local.js';
import * as installer from './installer.js';
import * as store from './store.js';

// Three starter brains. Milo looks at this computer's memory and graphics card and suggests one.
export const BRAINS = [
  { id: 'lite', name: 'Lite', model: 'qwen3.5:2b', gb: 2.7, good: 'Quick answers, setup help, short rewrites. For older or low-memory computers.' },
  { id: 'standard', name: 'Standard', model: 'qwen3.5:4b', gb: 3.4, good: 'Questions, summaries, sorting, short emails and notes, talk mode.' },
  { id: 'plus', name: 'Plus', model: 'qwen3.5:9b', gb: 6.6, good: 'Noticeably smarter: longer writing, better reasoning, simple planning. Needs a graphics card or a newer Mac.' },
  { id: 'max', name: 'Max', model: 'qwen3.6:35b', gb: 23, good: 'The smartest that runs at home: real reasoning, coding, can see pictures. Part of it runs in your computer’s memory, so it’s slower than Plus. Needs 32 GB+ memory.' }
];
let job = null; // { step, pct, msg, error, done, model }
let hwCache = null;
export const busy = () => !!(job && !job.done);
export const state = () => job;
const say = (userId, o) => { job = { ...job, ...o }; events.emit(userId, 'starter', job); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitRunning(sec) {
  for (let i = 0; i < sec; i++) { const s = await local.status(); if (s.running) return s; await wait(1000); }
  return null;
}

// What this computer can run comfortably.
export function hardware() { if (!hwCache) hwCache = sys.gpu(); return hwCache; }
export function scan() {
  const hw = hardware(), b = local.budget(hw);
  let list = BRAINS.map((x) => ({ ...x, fit: local.fitFor(local.CATALOG.find((c) => c.model === x.model), hw) }));
  // The same pick as Settings › Local models: the strongest model that runs fully on this computer, if it beats Plus
  const single = (local.teams(hw) || []).find((t) => t.id === 'single');
  const cm = single && local.CATALOG.find((c) => c.model === single.lead);
  if (cm && !list.some((x) => x.model === cm.model)) list.splice(3, 0, { id: 'best', name: cm.name, model: cm.model, gb: cm.gb, good: cm.good, fit: single.fit });
  list = list.filter((x) => x.id !== 'max' || x.fit !== 'no');
  // free disk space where AIs are kept: a brain needs its size plus a little room to unpack
  let freeGB = null; try { const d = process.env.OLLAMA_MODELS || path.join(os.homedir(), '.ollama'); const st = fs.statfsSync(fs.existsSync(d) ? d : os.homedir()); freeGB = Math.round(st.bavail * st.bsize / 1073741824 * 10) / 10; } catch {}
  list = list.map((x) => ({ ...x, space: freeGB == null || x.gb + 1 <= freeGB }));
  const roomy = list.filter((x) => x.space);
  const best = [...roomy].reverse().find((x) => x.fit === 'great') || [...roomy].reverse().find((x) => x.fit === 'ok') || roomy[0] || [...list].reverse().find((x) => x.fit === 'great') || list[0]; // fast first: the biggest one that fits fully
  const parts = [hw.name || '', b.ram ? `${b.ram} GB memory` : '', hw.vramGB && !b.apple ? `${hw.vramGB} GB graphics memory` : ''].filter(Boolean);
  return { computer: parts.join(' · ') || 'This computer', freeGB, noRoom: !roomy.length, smallestGB: Math.min(...list.map((x) => x.gb)), ramGB: b.ram, vramGB: hw.vramGB || 0, apple: b.apple, list, recommend: best.id };
}

export function start(userId, onReady, pickId) {
  const sc = scan();
  const brain = sc.list.find((b) => b.id === pickId) || sc.list.find((b) => b.id === sc.recommend);
  if (brain.space === false) return { error: `This computer has only ${sc.freeGB} GB free and the ${brain.name} brain needs about ${brain.gb + 1} GB. Free up some space first.` };
  if (brain.fit === 'no') return { error: `This computer doesn’t have enough memory for the ${brain.name} brain. Pick a smaller one.` };
  return install(userId, [brain.model], `${brain.name} brain`, onReady, `${brain.name} brain ready. Ask me anything.`);
}

// One click from nothing to working local AI: installs Ollama if needed, starts it, downloads each model in turn.
// Used by the starter brain, the local AI catalog and team setups.
// Ollama's own app opens windows (sign up, "run this command") that Milo's people don't need: Milo runs
// Ollama quietly in the background itself. So after installing, close Ollama's app window and keep it from
// popping up when the computer starts; Milo starts Ollama's engine by itself, hidden, whenever it's needed.
export function quietOllama() {
  try { fs.writeFileSync(path.join(store.dataDir(), 'ollama-quiet'), new Date().toISOString()); } catch {}
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/IM', 'ollama app.exe', '/F'], { windowsHide: true, timeout: 8000 });
      const lnk = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Ollama.lnk');
      if (fs.existsSync(lnk)) fs.renameSync(lnk, lnk + '.off-by-milo'); // kept, not deleted: rename it back to undo
    } else if (process.platform === 'darwin') {
      spawnSync('osascript', ['-e', 'tell application "Ollama" to quit'], { timeout: 8000 });
    }
  } catch {}
}
function ollamaBin() {
  const b = sys.which('ollama'); if (b) return b;
  const cands = process.platform === 'darwin' ? ['/Applications/Ollama.app/Contents/Resources/ollama', '/usr/local/bin/ollama'] : process.platform === 'win32' ? [path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Ollama', 'ollama.exe')] : [];
  return cands.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || '';
}
// When Milo started: if Milo is the one running Ollama (its own app was quietened), start its engine hidden.
export async function autostartOllama() {
  try { const s = await local.status(); if (s.installed && !s.running) serveHidden(); } catch {} // Ollama is on this computer: have its engine running (hidden) so Milo's own AI is always there
}
export function serveHidden() {
  const bin = ollamaBin(); if (!bin) return false;
  try { spawn(bin, ['serve'], { detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, OLLAMA_NUM_PARALLEL: process.env.OLLAMA_NUM_PARALLEL || '2', OLLAMA_KEEP_ALIVE: process.env.OLLAMA_KEEP_ALIVE || '30m', OLLAMA_MAX_LOADED_MODELS: process.env.OLLAMA_MAX_LOADED_MODELS || '3' } }).unref(); return true; } catch { return false; }
}
export function install(userId, models, label, onReady, doneMsg) {
  if (job && !job.done) return { error: 'Milo is already downloading something. Wait for it to finish.' };
  job = { step: 'check', pct: 0, msg: 'Checking this computer…', done: false, error: '', models, label };
  (async () => {
    try {
      let s = await local.status();
      if (!s.installed) {
        say(userId, { step: 'install', msg: 'Installing Ollama, the free engine that runs AI on this computer… (If one of its windows flashes up, Milo closes it. You don’t need an Ollama account.)' });
        const r = installer.install('ollama');
        if (r.opened) throw new Error('Ollama needs to be installed by hand on this computer. Its download page just opened. Install it, open it once, then press this button again.');
        if (r.error && !/Already/.test(r.error)) throw new Error(r.error);
        for (;;) { await wait(1500); const j = installer.job('ollama'); if (!j || j.status === 'done') break; if (j.status === 'failed') throw new Error('Ollama didn’t install. You can get it from ollama.com/download, then press this button again.'); }
        installer.extendPath();
        await wait(2500); quietOllama(); await wait(800);
        s = await local.status();
      }
      if (!s.running) {
        say(userId, { step: 'start', msg: 'Starting Ollama in the background…' });
        serveHidden();
        s = await waitRunning(25);
        if (!s) throw new Error('Ollama is installed but not running. Open the Ollama app once, then press this button again.');
      }
      const need = models.filter((m) => !s.models.some((x) => x.name === m || x.name === m + ':latest'));
      for (let i = 0; i < need.length; i++) {
        const m = need[i]; const c = local.CATALOG.find((x) => x.model === m) || { name: m, gb: '' };
        say(userId, { step: 'download', current: m, msg: `Downloading ${c.name}${c.gb ? ` (${c.gb} GB)` : ''}${need.length > 1 ? ` · ${i + 1} of ${need.length}` : ''}…`, pct: 0 });
        await new Promise((resolve, reject) => {
          const r = local.pull(userId, m, (e) => { if (e.pct != null) say(userId, { pct: e.pct }); if (e.done) (e.error ? reject(new Error(e.error)) : resolve()); });
          if (r.error) reject(new Error(r.error));
        });
      }
      sys.forgetWhich(); say(userId, { step: 'ready', pct: 100, msg: doneMsg || `${label} ready.`, done: true });
      if (onReady) onReady();
    } catch (e) {
      const msg = /unauthori|sign ?in|401|403/i.test(e.message) ? 'This model runs on Ollama’s servers: sign in to Ollama first (Settings › Local models › Sign in to Ollama), then try again.' : e.message;
      say(userId, { step: 'error', error: msg, msg, done: true });
    }
  })();
  return { ok: true };
}
