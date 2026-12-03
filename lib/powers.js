// AI superpowers: things only one AI company offers, used through that company's official API with your key.
//  - Posts on X ............ Grok (xAI) X search
//  - Google Maps answers ... Gemini grounded on Google Maps (places, hours, what's near a spot)
//  - Google Search answers . Gemini grounded on Google Search
//  - Search with sources ... Perplexity Sonar
//  - Make an image ......... OpenAI image model, or Gemini's image model
// Each power turns on when you add that company's key in Settings › Engines. Milo picks the right one,
// or you choose. Answers come back with their sources.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as vault from './vault.js';
import * as home from './home.js';

const keyOf = (userId, provider) => store.get().vault.find((v) => v.userId === userId && v.provider === provider && !v.cloud);
const secret = (e) => vault.decrypt(e.secret);
const pickModel = (e, prefer, fallback, avoid = /$^/) => { const ms = (e.models || []).filter((m) => !avoid.test(m)); for (const rx of prefer) { const hit = ms.filter((m) => rx.test(m)).sort().reverse()[0]; if (hit) return hit; } return fallback; };

export const POWERS = [
  { id: 'x', name: 'Posts on X', who: 'Grok', provider: 'xai', what: 'What people are saying on X right now, with links to the posts.' },
  { id: 'maps', name: 'Google Maps', who: 'Gemini', provider: 'google', what: 'Places, hours, ratings and what’s near a spot, from Google Maps.' },
  { id: 'gsearch', name: 'Google Search', who: 'Gemini', provider: 'google', what: 'Fresh answers from Google Search, with sources.' },
  { id: 'sources', name: 'Search with sources', who: 'Perplexity', provider: 'perplexity', what: 'Researched answers with every source listed.' },
  { id: 'image', name: 'Make an image', who: 'OpenAI or Gemini', provider: ['openai', 'google'], what: 'Ad images, product shots, logos and pictures from a description.' }
];
export function status(userId) {
  return POWERS.map((p) => ({ ...p, provider: undefined, on: [].concat(p.provider).some((pr) => keyOf(userId, pr)), needs: [].concat(p.provider).map((pr) => vault.PROVIDERS[pr] ? vault.PROVIDERS[pr].name : pr) }));
}

// Pick the power from how the question is worded.
export function guess(q) {
  const s = String(q).toLowerCase();
  if (/\b(image|picture|photo|logo|poster|illustration|draw|render|thumbnail|ad creative)\b/.test(s) && /\b(make|create|generate|draw|design|render)\b/.test(s)) return 'image';
  if (/\b(on x|twitter|tweets?|posts? on|people saying|trending on)\b/.test(s)) return 'x';
  if (/\b(near|nearby|closest|open now|hours|restaurant|cafe|coffee shop|directions|address|in (tampa|st\.? pete|[a-z]+ fl))\b/.test(s)) return 'maps';
  if (/\b(sources|cite|citations|research)\b/.test(s)) return 'sources';
  return 'gsearch';
}

// Pull answer text and sources out of any of these APIs' replies.
function harvest(j) {
  const texts = []; const src = new Map();
  const walk = (o, inOutput) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach((x) => walk(x, inOutput)); return; }
    if ((o.type === 'output_text' || o.type === 'text') && typeof o.text === 'string' && inOutput) texts.push(o.text);
    const url = o.url || o.uri; if (typeof url === 'string' && /^https?:/.test(url)) src.set(url, { url, title: String(o.title || o.name || o.place_name || new URL(url).hostname).slice(0, 160) });
    for (const [k, v] of Object.entries(o)) walk(v, inOutput || k === 'output' || k === 'steps' || k === 'content');
  };
  walk(j, false);
  return { text: texts.join('\n').trim(), sources: [...src.values()].slice(0, 30) };
}
async function post(url, headers, body, ms = 120000) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  if (!r.ok) { const e = new Error((j && (j.error?.message || j.error || j.message)) || `The service answered ${r.status}`); e.status = r.status; throw e; }
  return j;
}

export async function x(userId, q, o = {}) {
  const e = keyOf(userId, 'xai'); if (!e) throw new Error('Add an xAI (Grok) key in Settings › Engines to search X.');
  const tool = { type: 'x_search' };
  if (o.handles && o.handles.length) tool.allowed_x_handles = o.handles.slice(0, 20).map((h) => String(h).replace(/^@/, ''));
  if (o.from) tool.from_date = o.from; if (o.to) tool.to_date = o.to;
  const j = await post('https://api.x.ai/v1/responses', { Authorization: 'Bearer ' + secret(e) }, { model: pickModel(e, [/^grok-4\.\d/, /^grok-4/, /^grok/], 'grok-4', /image|vision|mini/), input: [{ role: 'user', content: q }], tools: [tool], max_turns: 3 });
  return { ...harvest(j), provider: 'Grok' };
}

const gemModel = (e) => pickModel(e, [/^gemini-[\d.]+-flash$/, /flash(?!.*(lite|image|tts|live|audio))/, /^gemini/], 'gemini-2.5-flash', /image|tts|embed|live|audio|aqa/);
async function gemini(userId, q, tool, legacyTool, latlon) {
  const e = keyOf(userId, 'google'); if (!e) throw new Error('Add a Google AI Studio key in Settings › Engines (it has a free tier).');
  const key = secret(e); const model = gemModel(e);
  try {
    const j = await post('https://generativelanguage.googleapis.com/v1beta/interactions', { 'x-goog-api-key': key }, { model, input: q, tools: [tool] });
    const h = harvest(j); if (h.text) return { ...h, provider: 'Gemini' };
  } catch (err) { if (![400, 404].includes(err.status)) throw err; }
  // older API shape
  const body = { contents: [{ role: 'user', parts: [{ text: q }] }], tools: [legacyTool] };
  if (latlon) body.toolConfig = { retrievalConfig: { latLng: { latitude: latlon[0], longitude: latlon[1] } } };
  const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { 'x-goog-api-key': key }, body);
  const c = (j.candidates || [])[0] || {}; const text = ((c.content || {}).parts || []).map((p) => p.text || '').join('').trim();
  const sources = ((c.groundingMetadata || {}).groundingChunks || []).map((g) => g.web || g.maps || {}).filter((s) => s.uri).map((s) => ({ url: s.uri, title: s.title || '' }));
  return { text, sources, provider: 'Gemini' };
}
export const maps = (userId, q, o = {}) => gemini(userId, q, { type: 'google_maps', ...(o.lat != null ? { latitude: o.lat, longitude: o.lon } : {}) }, { googleMaps: {} }, o.lat != null ? [o.lat, o.lon] : null);
export const gsearch = (userId, q) => gemini(userId, q, { type: 'google_search' }, { google_search: {} });

export async function sources(userId, q) {
  const e = keyOf(userId, 'perplexity'); if (!e) throw new Error('Add a Perplexity key in Settings › Engines.');
  const j = await post('https://api.perplexity.ai/chat/completions', { Authorization: 'Bearer ' + secret(e) }, { model: 'sonar-pro', messages: [{ role: 'user', content: q }] });
  const text = (((j.choices || [])[0] || {}).message || {}).content || '';
  const list = (j.search_results || []).map((s) => ({ url: s.url, title: s.title || s.url })).concat((j.citations || []).map((u) => ({ url: u, title: u })));
  const seen = new Set(); return { text, sources: list.filter((s) => s.url && !seen.has(s.url) && seen.add(s.url)), provider: 'Perplexity' };
}

const IMGDIR = (userId) => { const d = home.dir(userId, 'Research') ? path.join(home.dir(userId, 'Research'), 'Images') : path.join(store.dataDir(), 'images'); fs.mkdirSync(d, { recursive: true }); return d; };
export async function image(userId, prompt, o = {}) {
  const oa = keyOf(userId, 'openai'), g = keyOf(userId, 'google');
  let b64 = '', provider = '';
  if (oa && o.via !== 'google') {
    const j = await post('https://api.openai.com/v1/images/generations', { Authorization: 'Bearer ' + secret(oa) }, { model: pickModel(oa, [/^gpt-image-\d(\.\d)?$/, /^gpt-image/], 'gpt-image-1', /mini/), prompt, size: o.size || '1024x1024', n: 1 }, 240000);
    b64 = ((j.data || [])[0] || {}).b64_json || ''; provider = 'OpenAI';
  } else if (g) {
    const model = pickModel(g, [/gemini.*image(?!.*preview)/, /gemini.*image/, /^imagen/], 'gemini-2.5-flash-image');
    const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { 'x-goog-api-key': secret(g) }, { contents: [{ parts: [{ text: prompt }] }] }, 240000);
    const part = (((j.candidates || [])[0] || {}).content || {}).parts?.find((p) => p.inlineData || p.inline_data);
    b64 = part ? (part.inlineData || part.inline_data).data : ''; provider = 'Gemini';
  } else throw new Error('Add an OpenAI or Google AI Studio key in Settings › Engines to make images.');
  if (!b64) throw new Error('The image didn’t come back. Try describing it differently.');
  const file = path.join(IMGDIR(userId), `${new Date().toISOString().slice(0, 10)}-${String(prompt).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${Date.now() % 100000}.png`);
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  return { text: 'Here’s your image.', sources: [], file, provider };
}

// Ask with a power and keep the answer.
const all = () => { const db = store.get(); if (!db.powerRuns) db.powerRuns = []; return db.powerRuns; };
export const history = (userId) => all().filter((x) => x.userId === userId).slice(0, 40);
export async function ask(userId, b) {
  const q = String(b.question || '').trim().slice(0, 4000); if (q.length < 3) return { error: 'Ask something.' };
  const power = POWERS.some((p) => p.id === b.power) ? b.power : guess(q);
  let r;
  try {
    r = power === 'x' ? await x(userId, q, b) : power === 'maps' ? await maps(userId, q, b) : power === 'gsearch' ? await gsearch(userId, q) : power === 'sources' ? await sources(userId, q) : await image(userId, q, b);
  } catch (e) { return { error: e.message, power }; }
  const item = { id: store.id('pw_'), userId, power, question: q, text: r.text, sources: r.sources, file: r.file || '', provider: r.provider, at: new Date().toISOString() };
  all().unshift(item); if (all().length > 300) all().length = 300; store.save();
  return { ok: true, ...item };
}
export function imageFile(userId, id) { const x = all().find((y) => y.id === id && y.userId === userId); return x && x.file && fs.existsSync(x.file) ? x.file : null; }
export const has = (userId, power) => { const p = POWERS.find((x) => x.id === power); return !!(p && [].concat(p.provider).some((pr) => keyOf(userId, pr))); };

// Studio › Photo editor: change a photo by describing it ("remove the background", "make it look like a
// magazine cover", "put the truck on a beach"). OpenAI's image model, or Gemini's, with your key.
export async function editImage(userId, b) {
  const mm = String(b.data || '').match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!mm) throw new Error('Pick a photo (PNG, JPG or WEBP).');
  const prompt = String(b.prompt || '').trim().slice(0, 2000); if (prompt.length < 3) throw new Error('Say what to change.');
  const img = Buffer.from(mm[2], 'base64'); if (img.length > 12 * 1024 * 1024) throw new Error('That photo is too big (12 MB most).');
  const oa = keyOf(userId, 'openai'), g = keyOf(userId, 'google');
  let b64 = '', provider = '';
  if (oa && b.via !== 'google') {
    const fd = new FormData();
    fd.append('model', pickModel(oa, [/^gpt-image-\d(\.\d)?$/, /^gpt-image/], 'gpt-image-1', /mini/));
    fd.append('prompt', prompt);
    fd.append('image', new Blob([img], { type: mm[1] === 'image/jpg' ? 'image/jpeg' : mm[1] }), 'photo.' + (mm[1].split('/')[1] === 'jpeg' ? 'jpg' : mm[1].split('/')[1]));
    const r = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: 'Bearer ' + secret(oa) }, body: fd, signal: AbortSignal.timeout(240000) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j.error && j.error.message) || `OpenAI answered ${r.status}`);
    b64 = ((j.data || [])[0] || {}).b64_json || ''; provider = 'OpenAI';
  } else if (g) {
    const model = pickModel(g, [/gemini.*image(?!.*preview)/, /gemini.*image/], 'gemini-2.5-flash-image');
    const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { 'x-goog-api-key': secret(g) }, { contents: [{ parts: [{ inlineData: { mimeType: mm[1], data: mm[2] } }, { text: prompt }] }] }, 240000);
    const part = (((j.candidates || [])[0] || {}).content || {}).parts?.find((p) => p.inlineData || p.inline_data);
    b64 = part ? (part.inlineData || part.inline_data).data : ''; provider = 'Gemini';
  } else throw new Error('Add an OpenAI or Google AI Studio key in Settings › Engines to edit photos.');
  if (!b64) throw new Error('The edited photo didn’t come back. Try describing it differently.');
  const file = path.join(IMGDIR(userId), `${new Date().toISOString().slice(0, 10)}-edit-${prompt.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36)}-${Date.now() % 100000}.png`);
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  const item = { id: store.id('pw_'), userId, power: 'edit', question: prompt, text: 'Here’s your edited photo.', sources: [], file, provider, at: new Date().toISOString() };
  all().unshift(item); if (all().length > 300) all().length = 300; store.save();
  return { ok: true, ...item };
}
