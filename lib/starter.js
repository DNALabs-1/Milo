// The starter brain: one click gives Milo a small AI on this computer, so it can talk and answer
// before any account is connected. Steps: install Ollama (official installer) if it's missing,
// start it if it isn't running, download a small model (~0.8 GB). Only runs when the person presses the button.
import { spawn } from 'node:child_process';
import * as sys from './system.js';
import * as events from './events.js';
import * as local from './local.js';
import * as installer from './installer.js';

// Three starter brains. Milo looks at this computer's memory and graphics card and suggests one.
export const BRAINS = [
  { id: 'lite', name: 'Lite', model: 'qwen3.5:2b', gb: 2.7, good: 'Quick answers, setup help, short rewrites. For older or low-memory computers.' },
  { id: 'standard', name: 'Standard', model: 'qwen3.5:4b', gb: 3.4, good: 'Questions, summaries, sorting, short emails and notes, talk mode.' },
  { id: 'plus', name: 'Plus', model: 'qwen3.5:9b', gb: 6.6, good: 'Noticeably smarter: longer writing, better reasoning, simple planning. Needs a graphics card or a newer Mac.' }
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
  const list = BRAINS.map((x) => ({ ...x, fit: local.fitFor(local.CATALOG.find((c) => c.model === x.model), hw) }));
  const best = [...list].reverse().find((x) => x.fit === 'great' || x.fit === 'ok') || list[0];
  const parts = [hw.name || '', b.ram ? `${b.ram} GB memory` : '', hw.vramGB && !b.apple ? `${hw.vramGB} GB graphics memory` : ''].filter(Boolean);
  return { computer: parts.join(' · ') || 'This computer', ramGB: b.ram, vramGB: hw.vramGB || 0, apple: b.apple, list, recommend: best.id };
}

export function start(userId, onReady, pickId) {
  const sc = scan();
  const brain = sc.list.find((b) => b.id === pickId) || sc.list.find((b) => b.id === sc.recommend);
  if (brain.fit === 'no') return { error: `This computer doesn’t have enough memory for the ${brain.name} brain. Pick a smaller one.` };
  return install(userId, [brain.model], `${brain.name} brain`, onReady, `${brain.name} brain ready. Ask me anything.`);
}

// One click from nothing to working local AI: installs Ollama if needed, starts it, downloads each model in turn.
// Used by the starter brain, the local AI catalog and team setups.
export function install(userId, models, label, onReady, doneMsg) {
  if (job && !job.done) return { error: 'Milo is already downloading something. Wait for it to finish.' };
  job = { step: 'check', pct: 0, msg: 'Checking this computer…', done: false, error: '', models, label };
  (async () => {
    try {
      let s = await local.status();
      if (!s.installed) {
        say(userId, { step: 'install', msg: 'Installing Ollama, the free app that runs AI on this computer… If an Ollama window pops up asking you to create an account, press “No thanks, I’ll use Ollama locally”. You don’t need an account.' });
        const r = installer.install('ollama');
        if (r.opened) throw new Error('Ollama needs to be installed by hand on this computer. Its download page just opened. Install it, open it once, then press this button again.');
        if (r.error && !/Already/.test(r.error)) throw new Error(r.error);
        for (;;) { await wait(1500); const j = installer.job('ollama'); if (!j || j.status === 'done') break; if (j.status === 'failed') throw new Error('Ollama didn’t install. You can get it from ollama.com/download, then press this button again.'); }
        installer.extendPath();
        s = await local.status();
      }
      if (!s.running) {
        say(userId, { step: 'start', msg: 'Starting Ollama… (If its window asks you to sign up, press “No thanks, I’ll use Ollama locally”.)' });
        const bin = sys.which('ollama');
        // Let several helpers work at once, and keep a lead and a helper model loaded together.
        if (bin) { try { spawn(bin, ['serve'], { detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, OLLAMA_NUM_PARALLEL: process.env.OLLAMA_NUM_PARALLEL || '6', OLLAMA_MAX_LOADED_MODELS: process.env.OLLAMA_MAX_LOADED_MODELS || '3' } }).unref(); } catch {} }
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
