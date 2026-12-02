// Cloud GPUs: use AI running on a rented graphics card (or another computer in your house) like any other AI in Milo.
// Anything that speaks the common "OpenAI-compatible" language works: Ollama or vLLM on a RunPod or Vast.ai server,
// pay-per-use GPU clouds (Together, Fireworks, DeepInfra), or Ollama on your gaming PC.
// Keys are stored encrypted like other API keys. Milo reminds you when a rented server sits idle, so you can stop paying.
import * as vault from './vault.js';
import * as store from './store.js';
import * as events from './events.js';

export const PRESETS = [
  { id: 'runpod', name: 'RunPod GPU server', kind: 'server', hourly: true, url: 'https://YOUR-POD-ID-11434.proxy.runpod.net/v1', keyNote: 'No key needed for an Ollama server. Leave it empty.',
    steps: ['Make a RunPod account and add some credit.', 'Deploy a GPU Pod using an Ollama template. Pick a graphics card with at least 24 GB for high-end models.', 'Expose HTTP port 11434 on the pod.', 'Copy the pod’s address for port 11434 and paste it below, ending in /v1.', 'After connecting, press “Download a model” to put a model on the server.'] },
  { id: 'vast', name: 'Vast.ai GPU server', kind: 'server', hourly: true, url: 'http://SERVER-IP:PORT/v1', keyNote: 'No key needed for an Ollama server.',
    steps: ['Make a Vast.ai account and add some credit.', 'Rent a machine with an Ollama template and open port 11434.', 'Paste its address and port below, ending in /v1.', 'Press “Download a model” after connecting.'] },
  { id: 'home', name: 'Another computer at home', kind: 'server', hourly: false, url: 'http://192.168.1.20:11434/v1', keyNote: 'No key needed.',
    steps: ['On the computer with the big graphics card, install Ollama.', 'Let other computers reach it: set OLLAMA_HOST to 0.0.0.0 and restart Ollama.', 'Find that computer’s local address (like 192.168.1.20) and paste it below with :11434/v1.'] },
  { id: 'together', name: 'Together AI', kind: 'api', hourly: false, url: 'https://api.together.xyz/v1', keyNote: 'Paste your Together API key.', steps: ['Make a Together AI account and copy an API key.', 'Paste it below. You pay per use, no server to stop.'] },
  { id: 'fireworks', name: 'Fireworks AI', kind: 'api', hourly: false, url: 'https://api.fireworks.ai/inference/v1', keyNote: 'Paste your Fireworks API key.', steps: ['Make a Fireworks account and copy an API key.', 'Paste it below. You pay per use.'] },
  { id: 'deepinfra', name: 'DeepInfra', kind: 'api', hourly: false, url: 'https://api.deepinfra.com/v1/openai', keyNote: 'Paste your DeepInfra API key.', steps: ['Make a DeepInfra account and copy an API key.', 'Paste it below. You pay per use.'] }
];

const mine = (userId) => store.get().vault.filter((v) => v.userId === userId && v.cloud);

export function list(userId) {
  return mine(userId).map((e) => ({ ...vault.pub(e), cloud: { ...e.cloud, sessions: undefined }, lastUsed: e.lastUsed || null, spend: spend(e) }));
}

export async function connect(userId, b) {
  const pre = PRESETS.find((p) => p.id === b.preset) || { id: 'custom', name: 'Cloud GPU', hourly: false };
  let url = String(b.url || '').trim().replace(/\/$/, '');
  if (!/^https?:\/\/[^\s]+$/.test(url) || /YOUR-POD-ID|SERVER-IP/.test(url)) return { error: 'Paste the server’s address, starting with https:// (or http:// for a computer at home).' };
  if (!/\/v1$|\/openai$|\/inference\/v1$/.test(url)) url += '/v1';
  const r = await vault.add(userId, String(b.key || '').trim() || 'none', 'custom', url);
  if (r.error) return { error: /fetch failed|ENOTFOUND|ECONNREFUSED/i.test(r.error) ? 'Milo couldn’t reach that address. Check the server is running and the address is right.' : r.error };
  const e = vault.raw(userId, r.entry.id);
  e.name = String(b.name || pre.name).slice(0, 60);
  e.cloud = { preset: pre.id, hourly: pre.hourly ? Math.max(0, Number(b.hourly) || 0) : 0, rented: !!pre.hourly, idleMin: 30, server: pre.kind === 'server' || pre.id === 'custom' };
  store.save();
  return { ok: true, entry: list(userId).find((x) => x.id === e.id) };
}

export function remove(userId, id) {
  const db = store.get(); db.vault = db.vault.filter((v) => !(v.userId === userId && v.id === id && v.cloud)); store.save(); return { ok: true };
}

// Put a model onto an Ollama server (RunPod, Vast.ai, a computer at home). Progress comes as 'cloud-pull' events.
export async function pull(userId, id, model) {
  const e = vault.raw(userId, id); if (!e || !e.cloud) return { error: 'Not found.' };
  if (!/^[\w.:/-]{1,80}$/.test(String(model || ''))) return { error: 'Pick a model.' };
  const base = e.baseUrl.replace(/\/v1$/, '');
  (async () => {
    try {
      const key = vault.decrypt(e.secret);
      const res = await fetch(base + '/api/pull', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key && key !== 'none' ? { Authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify({ model, stream: true }) });
      if (!res.ok) throw new Error('This server doesn’t accept downloads from Milo (' + res.status + '). It may not be an Ollama server.');
      const dec = new TextDecoder(); let buf = '';
      for await (const chunk of res.body) {
        buf += dec.decode(chunk, { stream: true }); let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l) continue;
          let o; try { o = JSON.parse(l); } catch { continue; }
          if (o.error) throw new Error(o.error);
          events.emit(userId, 'cloud-pull', { id, model, pct: o.total ? Math.round((o.completed || 0) / o.total * 100) : null, status: o.status || '' });
        }
      }
      await vault.refresh(userId, id);
      events.emit(userId, 'cloud-pull', { id, model, done: true, pct: 100 });
    } catch (err) { events.emit(userId, 'cloud-pull', { id, model, done: true, error: err.message }); }
  })();
  return { ok: true };
}

// Called when a cloud AI is used, so the idle reminder knows.
// It also keeps a simple record of when the server was in use, for the cost estimate on the Usage page:
// a session runs from the first use to the last use (plus a 15-minute margin), or until you tick "I stopped it".
export function touch(e) {
  if (!e || !e.cloud) return;
  const now = Date.now(); const c = e.cloud; c.sessions = c.sessions || [];
  const last = c.sessions[c.sessions.length - 1];
  if (!last || last.end || c.stopped || (e.lastUsed && now - e.lastUsed > 3 * 3600e3)) c.sessions.push({ start: now, end: 0 });
  c.stopped = false; e.lastUsed = now; e.reminded = false;
  c.sessions = c.sessions.slice(-500); store.save();
}

// "I stopped it": closes the session and shows the server as off (ticked off) with its total.
export function stop(userId, id) {
  const e = store.get().vault.find((v) => v.userId === userId && v.id === id && v.cloud); if (!e) return { error: 'Not found.' };
  const c = e.cloud; const last = (c.sessions || [])[c.sessions?.length - 1];
  if (last && !last.end) last.end = Date.now();
  c.stopped = true; e.reminded = true; store.save(); return { ok: true };
}

const PAD = 15 * 60000;
// Hours and estimated spend for one cloud AI, for this month and all time.
export function spend(e) {
  const c = e.cloud || {}; const now = Date.now();
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  let all = 0, month = 0;
  for (const s of c.sessions || []) {
    const end = s.end || Math.min(now, (e.lastUsed || s.start) + PAD);
    const ms = Math.max(0, end - s.start); all += ms;
    month += Math.max(0, end - Math.max(s.start, monthStart.getTime()));
  }
  const hrs = (ms) => Math.round(ms / 36e4) / 10;
  const open = !c.stopped && (c.sessions || []).some((s) => !s.end) && e.lastUsed && now - e.lastUsed < 3 * 3600e3;
  return { hours: hrs(all), hoursMonth: hrs(month), hourly: c.hourly || 0, spent: Math.round(hrs(all) * (c.hourly || 0) * 100) / 100, spentMonth: Math.round(hrs(month) * (c.hourly || 0) * 100) / 100, rented: !!c.rented, stopped: !!c.stopped || !open, preset: c.preset };
}

// Every few minutes: rented servers that have sat unused for a while get one reminder.
export function startIdleWatch() {
  setInterval(() => {
    for (const e of store.get().vault) {
      if (!e.cloud || !e.cloud.rented || !e.lastUsed || e.reminded) continue;
      const idle = (Date.now() - e.lastUsed) / 60000;
      if (idle >= (e.cloud.idleMin || 30)) {
        e.reminded = true;
        const cost = e.cloud.hourly ? ` It costs about $${e.cloud.hourly.toFixed(2)} an hour while it’s on.` : '';
        events.emit(e.userId, 'notice', { kind: 'cloud-idle', text: `${e.name} hasn’t been used for ${Math.round(idle)} minutes.${cost} Stop it on the provider’s site if you’re done.` });
      }
    }
  }, 5 * 60000);
}
