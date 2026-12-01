// The starter brain: one click gives Milo a small AI on this computer, so it can talk and answer
// before any account is connected. Steps: install Ollama (official installer) if it's missing,
// start it if it isn't running, download a small model (~0.8 GB). Only runs when the person presses the button.
import { spawn } from 'node:child_process';
import * as sys from './system.js';
import * as events from './events.js';
import * as local from './local.js';
import * as installer from './installer.js';

export const MODEL = 'gemma3:1b';
export const SIZE_GB = 0.8;
let job = null; // { step, pct, msg, error, done }

export const state = () => job;
const say = (userId, o) => { job = { ...job, ...o }; events.emit(userId, 'starter', job); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitRunning(sec) {
  for (let i = 0; i < sec; i++) { const s = await local.status(); if (s.running) return s; await wait(1000); }
  return null;
}

export async function start(userId, onReady) {
  if (job && !job.done) return { error: 'Already setting up.' };
  job = { step: 'check', pct: 0, msg: 'Checking this computer…', done: false, error: '' };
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
        say(userId, { step: 'download', msg: `Downloading the starter brain (${SIZE_GB} GB)…`, pct: 0 });
        await new Promise((resolve, reject) => {
          const r = local.pull(userId, MODEL, (e) => { if (e.pct != null) say(userId, { pct: e.pct }); if (e.done) (e.error ? reject(new Error(e.error)) : resolve()); });
          if (r.error) reject(new Error(r.error));
        });
      }
      say(userId, { step: 'ready', pct: 100, msg: 'Starter brain ready. Ask me anything.', done: true });
      if (onReady) onReady();
    } catch (e) {
      say(userId, { step: 'error', error: e.message, msg: e.message, done: true });
    }
  })();
  return { ok: true };
}
