// API key vault. Keys are encrypted on this computer with a key that never leaves it.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';

const KEY_FILE = path.join(store.dataDir(), 'vault.key');
let master = null;

function key() {
  if (master) return master;
  if (fs.existsSync(KEY_FILE)) master = Buffer.from(fs.readFileSync(KEY_FILE, 'utf8').trim(), 'hex');
  else {
    master = crypto.randomBytes(32);
    fs.writeFileSync(KEY_FILE, master.toString('hex'), { mode: 0o600 });
  }
  return master;
}

export function reset() { master = null; }

export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv.toString('hex'), c.getAuthTag().toString('hex'), enc.toString('hex')].join(':');
}

export function decrypt(blob) {
  const [iv, tag, enc] = blob.split(':');
  const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'hex'));
  d.setAuthTag(Buffer.from(tag, 'hex'));
  return Buffer.concat([d.update(Buffer.from(enc, 'hex')), d.final()]).toString('utf8');
}

export const PROVIDERS = {
  anthropic: { name: 'Anthropic', models: 'https://api.anthropic.com/v1/models', auth: (k) => ({ 'x-api-key': k, 'anthropic-version': '2023-06-01' }), keyUrl: 'https://platform.claude.com/' },
  openai: { name: 'OpenAI', models: 'https://api.openai.com/v1/models', auth: (k) => ({ Authorization: 'Bearer ' + k }), keyUrl: 'https://platform.openai.com/api-keys' },
  google: { name: 'Google AI', models: 'https://generativelanguage.googleapis.com/v1beta/models', query: (k) => '?key=' + encodeURIComponent(k), keyUrl: 'https://aistudio.google.com/apikey' },
  xai: { name: 'xAI', models: 'https://api.x.ai/v1/models', auth: (k) => ({ Authorization: 'Bearer ' + k }), keyUrl: 'https://console.x.ai/' },
  perplexity: { name: 'Perplexity', models: null, keyUrl: 'https://www.perplexity.ai/settings/api' },
  openrouter: { name: 'OpenRouter', models: 'https://openrouter.ai/api/v1/models', auth: (k) => ({ Authorization: 'Bearer ' + k }), keyUrl: 'https://openrouter.ai/keys' },
  meta: { name: 'Meta (Muse)', models: 'https://api.meta.ai/v1/models', auth: (k) => ({ Authorization: 'Bearer ' + k }), keyUrl: 'https://dev.meta.ai/' },
  moonshot: { name: 'Moonshot (Kimi)', models: 'https://api.moonshot.ai/v1/models', auth: (k) => ({ Authorization: 'Bearer ' + k }), keyUrl: 'https://platform.moonshot.ai/' },
  mistral: { name: 'Mistral', models: 'https://api.mistral.ai/v1/models', auth: (k) => ({ Authorization: 'Bearer ' + k }), keyUrl: 'https://console.mistral.ai/api-keys' },
  deepseek: { name: 'DeepSeek', models: 'https://api.deepseek.com/models', auth: (k) => ({ Authorization: 'Bearer ' + k }), keyUrl: 'https://platform.deepseek.com/api_keys' },
  cerebras: { name: 'Cerebras', models: 'https://api.cerebras.ai/v1/models', auth: (k) => ({ Authorization: 'Bearer ' + k }), keyUrl: 'https://cloud.cerebras.ai/' },
  together: { name: 'Together AI', models: 'https://api.together.xyz/v1/models', auth: (k) => ({ Authorization: 'Bearer ' + k }), keyUrl: 'https://api.together.ai/settings/api-keys' },
  groq: { name: 'Groq', models: 'https://api.groq.com/openai/v1/models', auth: (k) => ({ Authorization: 'Bearer ' + k }), keyUrl: 'https://console.groq.com/keys' },
  custom: { name: 'Custom (OpenAI-compatible)', models: null }
};

export function detect(k) {
  k = String(k || '').trim();
  if (!k) return '';
  if (k.startsWith('sk-ant-')) return 'anthropic';
  if (k.startsWith('sk-or-')) return 'openrouter';
  if (k.startsWith('sk-')) return 'openai';
  if (k.startsWith('AIza')) return 'google';
  if (k.startsWith('xai-')) return 'xai';
  if (k.startsWith('pplx-')) return 'perplexity';
  if (k.startsWith('gsk_')) return 'groq';
  if (k.startsWith('csk-')) return 'cerebras';
  return '';
}

const mask = (k) => (k.length > 10 ? k.slice(0, Math.min(7, k.length - 4)) + '••••' + k.slice(-4) : '••••');

const FALLBACK = { meta: ['muse-spark-1.3', 'muse-spark-1.3-contributor', 'muse-spark-1.2'] };
async function listModels(provider, k, baseUrl) {
  const p = PROVIDERS[provider];
  let url = p && p.models;
  let headers = p && p.auth ? p.auth(k) : {};
  if (provider === 'custom') { url = baseUrl.replace(/\/$/, '') + '/models'; headers = { Authorization: 'Bearer ' + k }; }
  if (!url) return provider === 'perplexity' ? { models: ['sonar-pro', 'sonar', 'sonar-reasoning-pro', 'sonar-deep-research'] } : { models: [], note: 'This service has no model list. Type the model name in Settings › Engines.' };
  if (p && p.query) url += p.query(k);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(url, { headers, signal: ctrl.signal });
    if (res.status === 401 || res.status === 403) return { error: 'The service rejected this key. Check it and try again.' };
    if (!res.ok && FALLBACK[provider]) return { models: FALLBACK[provider] }; // service has no model list: use the known models
    if (!res.ok) return { error: `The service answered with an error (${res.status}).` };
    const j = await res.json();
    const arr = j.data || j.models || [];
    const models = arr.map((m) => (m.id || m.name || '').replace(/^models\//, '')).filter(Boolean).slice(0, 400);
    return { models };
  } catch (e) {
    return { error: 'Couldn’t reach the service. Check your internet connection.' };
  } finally { clearTimeout(t); }
}

export async function add(userId, rawKey, providerHint, baseUrl) {
  const k = String(rawKey || '').trim();
  if (!k) return { error: 'Paste a key first.' };
  const provider = providerHint || detect(k);
  if (!provider) return { error: 'Couldn’t tell which service this key is for. Pick it from the list.', needProvider: true };
  if (provider === 'custom' && !/^https?:\/\//.test(String(baseUrl || ''))) return { error: 'Add the service’s base URL, starting with https://' };
  const res = await listModels(provider, k, baseUrl);
  if (res.error) return res;
  const db = store.get();
  db.vault = db.vault.filter((v) => !(v.userId === userId && v.provider === provider && provider !== 'custom'));
  const entry = { id: store.id('k_'), userId, provider, name: PROVIDERS[provider].name, baseUrl: baseUrl || '', mask: mask(k), secret: encrypt(k), models: res.models, disabledModels: [], note: res.note || '', addedAt: new Date().toISOString(), checkedAt: new Date().toISOString() };
  db.vault.push(entry);
  store.log(userId, 'vault', `Connected ${entry.name}`);
  store.save();
  return { entry: pub(entry) };
}

export async function refresh(userId, idv) {
  const db = store.get();
  const e = db.vault.find((v) => v.id === idv && v.userId === userId);
  if (!e) return { error: 'Not found.' };
  const res = await listModels(e.provider, decrypt(e.secret), e.baseUrl);
  if (res.error) return res;
  e.models = res.models; e.checkedAt = new Date().toISOString();
  store.save();
  return { entry: pub(e) };
}

export function pub(e) {
  return { id: e.id, provider: e.provider, name: e.name, mask: e.mask, baseUrl: e.baseUrl, models: chatModels(e), model: e.defaultModel || pickModel(e), note: e.note, checkedAt: e.checkedAt };
}

// Chat-capable models only, and a sensible default per service.
const SKIP = /embed|tts|whisper|dall-e|image|audio|moderation|realtime|transcribe|search-preview|vision-preview|guard|veo|imagen|lyria|aqa|computer-use/i;
const PREFER = {
  anthropic: [/^claude-opus/, /^claude-sonnet/], openai: [/^gpt-5(\.\d)?$/, /^gpt-5/, /^gpt-4\.1$/], google: [/^gemini-[\d.]+-pro$/, /^gemini-.*pro/, /^gemini-.*flash/],
  xai: [/^grok-4/, /^grok/], meta: [/^muse-spark-[\d.]+$/, /^muse-spark/], moonshot: [/^kimi-k3/, /^kimi/], groq: [/gpt-oss-120b/, /llama-3\.3-70b/], perplexity: [/^sonar-pro$/], mistral: [/^mistral-large-latest$/, /^mistral-large/, /^mistral-medium/], deepseek: [/^deepseek-chat$/], cerebras: [/gpt-oss-120b/, /llama/], together: [/deepseek-ai\/DeepSeek-V3/, /Llama-3\.3-70B/], openrouter: [/^anthropic\/claude-sonnet/, /^openai\/gpt-5/]
};
export const chatModels = (e) => (e.models || []).filter((m) => !SKIP.test(m));
export function pickModel(e) {
  const ms = chatModels(e);
  for (const rx of PREFER[e.provider] || []) { const hit = ms.filter((m) => rx.test(m)).sort().reverse()[0]; if (hit) return hit; }
  return ms[0] || '';
}
export function raw(userId, idv) { return store.get().vault.find((v) => v.id === idv && v.userId === userId); }
export function setDefault(userId, idv, model) { const e = raw(userId, idv); if (!e) return; e.defaultModel = String(model || '').slice(0, 200); store.save(); }

export function list(userId) { return store.get().vault.filter((v) => v.userId === userId).map(pub); }

export function remove(userId, idv) {
  const db = store.get();
  const e = db.vault.find((v) => v.id === idv && v.userId === userId);
  db.vault = db.vault.filter((v) => v !== e);
  if (e) store.log(userId, 'vault', `Disconnected ${e.name}`);
  store.save();
}

export function toggleModel(userId, idv, model) {
  const e = store.get().vault.find((v) => v.id === idv && v.userId === userId);
  if (!e) return;
  e.disabledModels = e.disabledModels || [];
  const i = e.disabledModels.indexOf(model);
  if (i >= 0) e.disabledModels.splice(i, 1); else e.disabledModels.push(model);
  store.save();
}
