// Local models through Ollama (free app that runs models on this computer).
import * as sys from './system.js';
import * as events from './events.js';

const API = 'http://127.0.0.1:11434';

export const SIZES = [
  { id: 'small', label: 'Small', model: 'gemma4:e2b-it-qat', name: 'Gemma 4 E2B', gb: 4.3, needs: 8, good: 'Summaries, sorting files, tagging, quick answers' },
  { id: 'medium', label: 'Medium', model: 'gpt-oss:20b', name: 'gpt-oss 20B', gb: 14, needs: 16, good: 'Drafts, research summaries, everyday work' },
  { id: 'large', label: 'Large', model: 'qwen3-coder:30b', name: 'Qwen3 Coder 30B', gb: 19, needs: 24, good: 'Coding and agent work' }
];

export async function status() {
  const installed = !!sys.which('ollama');
  let running = false, models = [];
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 2500);
    const r = await fetch(API + '/api/tags', { signal: ctrl.signal }); clearTimeout(t);
    if (r.ok) { running = true; const j = await r.json(); models = (j.models || []).map((m) => ({ name: m.name, sizeGB: Math.round((m.size || 0) / 1e8) / 10 })); }
  } catch {}
  return { installed: installed || running, running, models, download: 'https://ollama.com/download' };
}

const pulling = new Set();

export function pull(userId, model, onEvent) {
  const emit = (o) => { events.emit(userId, 'pull', o); if (onEvent) onEvent(o); };
  if (pulling.has(model)) return { error: 'Already downloading.' };
  pulling.add(model);
  (async () => {
    try {
      const r = await fetch(API + '/api/pull', { method: 'POST', body: JSON.stringify({ model, stream: true }) });
      if (!r.ok || !r.body) throw new Error('Ollama didn’t accept the download. Is Ollama open?');
      const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n'); buf = lines.pop();
        for (const l of lines) {
          if (!l.trim()) continue;
          let o; try { o = JSON.parse(l); } catch { continue; }
          if (o.error) throw new Error(o.error);
          emit({ model, status: o.status || '', pct: o.total ? Math.round((o.completed || 0) / o.total * 100) : null, error: '' });
        }
      }
      emit({ model, status: 'success', pct: 100, done: true });
    } catch (e) {
      emit({ model, status: 'error', error: e.message, done: true });
    } finally { pulling.delete(model); }
  })();
  return { ok: true };
}

export function recommend(vramGB) {
  if (vramGB >= 24) return 'large';
  if (vramGB >= 16) return 'medium';
  return 'small';
}
