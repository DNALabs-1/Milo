// Local models through Ollama (free app that runs models on this computer).
import * as sys from './system.js';
import * as events from './events.js';

const API = 'http://127.0.0.1:11434';

// The local AI catalog, best first within each tier. gb = download size, need = memory to run it fast,
// moe = "mixture of experts": only part of the model works at once, so it stays usable even when it spills into system memory.
export const CATALOG = [
  { model: 'gpt-oss:120b', name: 'gpt-oss 120B', maker: 'OpenAI', tier: 'workstation', gb: 65, need: 72, moe: true, rank: 9, good: 'Close to the big paid AIs for reasoning and planning. Needs a workstation graphics card or a Mac with 96 GB or more.' },
  { model: 'qwen3.8:27b', name: 'Qwen3.8 27B', maker: 'Alibaba', tier: 'high', gb: 18, need: 22, moe: false, rank: 8, good: 'The strongest all-rounder you can run at home: coding, research, long multi-step work. Great swarm lead.' },
  { model: 'qwen3.6:35b', name: 'Qwen3.6 35B', maker: 'Alibaba', tier: 'high', gb: 23, need: 26, moe: true, rank: 7, good: 'Coding and agent work. Fast for its size, and still usable on computers with lots of memory but a smaller graphics card.' },
  { model: 'gemma4:26b', name: 'Gemma 4 26B', maker: 'Google', tier: 'high', gb: 18, need: 20, moe: true, rank: 6, good: 'Quick and smart. Good writer, understands images, many languages.' },
  { model: 'gpt-oss:20b', name: 'gpt-oss 20B', maker: 'OpenAI', tier: 'everyday', gb: 14, need: 16, moe: true, rank: 5, good: 'Fast reasoning for everyday work: drafts, research summaries, planning.' },
  { model: 'gemma4:12b', name: 'Gemma 4 12B', maker: 'Google', tier: 'everyday', gb: 8, need: 11, moe: false, rank: 4, good: 'Solid everyday writer that also reads images. Runs on most gaming graphics cards.' },
  { model: 'qwen3.5:9b', name: 'Qwen3.5 9B', maker: 'Alibaba', tier: 'starter', gb: 6.6, need: 9, moe: false, rank: 3, good: 'Plus starter brain. Great swarm helper.' },
  { model: 'qwen3.5:4b', name: 'Qwen3.5 4B', maker: 'Alibaba', tier: 'starter', gb: 3.4, need: 6, moe: false, rank: 2, good: 'Standard starter brain. Fast, light swarm helper.' },
  { model: 'qwen3.5:2b', name: 'Qwen3.5 2B', maker: 'Alibaba', tier: 'starter', gb: 2.7, need: 4, moe: false, rank: 1, good: 'Lite starter brain for older computers.' }
];
export const TIERS = [['starter', 'Starter', 'Small and quick. Any computer.'], ['everyday', 'Everyday', 'Real everyday work. A gaming PC or a newer Mac.'], ['high', 'High end', 'Close to paid AIs on many tasks. A strong graphics card or a big Mac.'], ['workstation', 'Workstation', 'For serious hardware only.']];

// How fast memory this computer has for AI: graphics memory, or most of the memory on Apple chips.
export function budget(hw) {
  const ram = hw.ramGB || 0, apple = !!hw.shared;
  return { ram, fast: apple ? Math.round(ram * 0.75) : (hw.vramGB || 0), apple, spill: apple ? 0 : Math.round(ram * 0.8) };
}
// 'great' runs fast · 'ok' fine · 'slow' works but slowly · 'no' won't fit
export function fitFor(m, hw, extra = 0) {
  const b = budget(hw), need = m.need + extra;
  if (b.fast >= need) return 'great';
  if (b.fast + b.spill >= need) return (m.moe && m.gb <= 30) || m.gb <= 4 ? 'ok' : 'slow';
  return 'no';
}
export function catalog(hw) { return CATALOG.map((m) => ({ ...m, fit: fitFor(m, hw) })); }

// Suggested setups for this computer: the best single brain, and swarm teams (one strong lead, several small helpers).
// A team's lead and helper model are both loaded at once, and each helper working at the same time needs a bit more memory.
export function teams(hw) {
  const leads = CATALOG.filter((m) => m.tier !== 'starter').sort((a, b) => b.rank - a.rank);
  const helpers = CATALOG.filter((m) => m.tier === 'starter').sort((a, b) => b.rank - a.rank);
  const out = [];
  const single = catalog(hw).sort((a, b) => b.rank - a.rank).find((m) => m.fit === 'great') || catalog(hw).sort((a, b) => b.rank - a.rank).find((m) => m.fit === 'ok');
  if (single) out.push({ id: 'single', name: 'Best single brain', lead: single.model, helper: '', helpers: 0, fit: single.fit, gb: single.gb, note: `${single.name} handles your chats, Talk and project steps.` });
  for (const want of ['great', 'ok']) {
    let found = null;
    for (const L of leads) {
      search: for (const H of helpers) for (const n of [6, 4, 3]) {
        const f = fitFor(L, hw, H.gb + 1 + 0.4 * n);
        if (f === want) { found = { L, H, n, f }; break search; }
      }
      if (found) break;
    }
    if (found && !out.some((t) => t.lead === found.L.model && t.helper === found.H.model)) {
      const { L, H, n, f } = found;
      out.push({ id: 'team-' + want, name: want === 'great' ? 'Fast swarm team' : 'Bigger swarm team', lead: L.model, helper: H.model, helpers: n, fit: f, gb: Math.round((L.gb + H.gb) * 10) / 10,
        note: `${L.name} plans and checks the work, ${n} copies of ${H.name} do the pieces at the same time.${f === 'ok' ? ' Uses some system memory, so it’s a little slower.' : ''}` });
    }
  }
  return out;
}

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


