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
export const MODEL = BRAINS[1].model; // fallback when nothing is picked
let job = null; // { step, pct, msg, error, done, model }
let hwCache = null;

// What this computer can run comfortably. 'great' = fast, 'ok' = fine, 'slow' = works but sluggish, 'no' = not enough memory.
export function scan() {
  if (!hwCache) hwCache = sys.gpu();
  const hw = hwCache, ram = hw.ramGB || 0, vram = hw.vramGB || 0, apple = !!hw.shared;
  const fit = (b) => {
    if (b.id === 'lite') return ram >= 4 ? 'great' : 'slow';
    if (b.id === 'standard') return vram >= 6 || (apple && ram >= 8) ? 'great' : ram >= 8 ? 'ok' : 'no';
    return vram >= 8 || (apple && ram >= 16) ? 'great' : ram >= 32 ? 'ok' : ram >= 16 ? 'slow' : 'no';
  };
  const list = BRAINS.map((b) => ({ ...b, fit: fit(b) }));
  const best = [...list].reverse().find((b) => b.fit === 'great' || b.fit === 'ok') || list[0];
  const parts = [hw.name || '', ram ? `${ram} GB memory` : '', vram && !apple ? `${vram} GB graphics memory` : ''].filter(Boolean);
  return { computer: parts.join(' · ') || 'This computer', ramGB: ram, vramGB: vram, apple, list, recommend: best.id };
}

export const state = () => job;
const say = (userId, o) => { job = { ...job, ...o }; events.emit(userId, 'starter', job); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitRunning(sec) {
  for (let i = 0; i < sec; i++) { const s = await local.status(); if (s.running) return s; await wait(1000); }
  return null;
}

export async function start(userId, onReady, pickId) {
  if (job && !job.done) return { error: 'Already setting up.' };
  const sc = scan();
  const brain = sc.list.find((b) => b.id === pickId) || sc.list.find((b) => b.id === sc.recommend);
  if (brain.fit === 'no') return { error: `This computer doesn’t have enough memory for the ${brain.name} brain. Pick a smaller one.` };
  const MODEL = brain.model, SIZE_GB = brain.gb;
  job = { step: 'check', pct: 0, msg: 'Checking this computer…', done: false, error: '', model: MODEL, brain: brain.name };
  (async () => {
    try {
      let s = await local.status();
      if (!s.installed) {
        say(userId, { step: 'install', msg: 'Installing Ollama, the free app that runs AI on this computer…' });
        const r = installer.install('ollama');
        if (r.opened) throw new Error('Ollama needs to be installed by hand on this computer. Its download page just opened. Install it, open it once, then press this button again.');
        if (r.error && !/Already/.test(r.error)) throw new Error(r.error);
        for (;;) { await wait(1500); const j = installer.job('ollama'); if (!j || j.status === 'done') break; if (j.status === 'failed') throw new Error('Ollama didn’t install. You can get it from ollama.com/download, then press this button again.'); }
        installer.extendPath();
        s = await local.status();
      }
      if (!s.running) {
        say(userId, { step: 'start', msg: 'Starting Ollama…' });
        const bin = sys.which('ollama');
        if (bin) { try { spawn(bin, ['serve'], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch {} }
        s = await waitRunning(25);
        if (!s) throw new Error('Ollama is installed but not running. Open the Ollama app once, then press this button again.');
      }
      if (!s.models.some((m) => m.name === MODEL || m.name === MODEL + ':latest')) {
        say(userId, { step: 'download', msg: `Downloading the ${brain.name} brain (${SIZE_GB} GB)…`, pct: 0 });
        await new Promise((resolve, reject) => {
          const r = local.pull(userId, MODEL, (e) => { if (e.pct != null) say(userId, { pct: e.pct }); if (e.done) (e.error ? reject(new Error(e.error)) : resolve()); });
          if (r.error) reject(new Error(r.error));
        });
      }
      say(userId, { step: 'ready', pct: 100, msg: `${brain.name} brain ready. Ask me anything.`, done: true });
      if (onReady) onReady();
    } catch (e) {
      say(userId, { step: 'error', error: e.message, msg: e.message, done: true });
    }
  })();
  return { ok: true };
}
