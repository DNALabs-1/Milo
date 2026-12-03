// Photo finder: "find every picture of coffee and tell me which coffee shops I was at".
// Works on any photo folder Milo is allowed to read, including the Apple Photos library on a Mac.
//  1. Lists the photos (newest first, up to a limit you set) and reads when and where each was taken
//     (on a Mac with Spotlight; elsewhere from the photo's own EXIF data).
//  2. Shows small copies to an AI that can see pictures (a free local model first) and asks which ones match.
//  3. Looks up what was at each spot on OpenStreetMap (cafés, restaurants, shops…) and groups the matches by place.
// Photos never leave your computer unless the AI you pick is an online one; only coordinates go to OpenStreetMap.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as store from './store.js';
import * as events from './events.js';
import * as engines from './engines.js';
import * as writer from './writer.js';
import * as home from './home.js';
import * as ai from './ai.js';
import * as push from './push.js';
import * as powers from './powers.js';

const MAC = process.platform === 'darwin';
const EXT = /\.(jpe?g|heic|heif|png)$/i;
const UA = { 'User-Agent': 'Milo personal assistant (photo places)' };
export const LIBRARY = path.join(os.homedir(), 'Pictures', 'Photos Library.photoslibrary', 'originals');
const jobs = () => { const db = store.get(); if (!db.photoJobs) db.photoJobs = []; return db.photoJobs; };
export const list = (userId) => jobs().filter((j) => j.userId === userId).slice(0, 30);
const emit = (j) => events.emit(j.userId, 'studio', { kind: 'photos', id: j.id, step: j.step, done: j.status !== 'running' });

// ---------- when and where (EXIF) ----------
function exif(file) {
  let fd; const buf = Buffer.alloc(131072);
  try { fd = fs.openSync(file, 'r'); fs.readSync(fd, buf, 0, buf.length, 0); } catch { return {}; } finally { if (fd) fs.closeSync(fd); }
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return {};
  let i = 2;
  while (i < buf.length - 4) {
    if (buf[i] !== 0xff) return {};
    const mk = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (mk === 0xe1 && buf.toString('ascii', i + 4, i + 8) === 'Exif') return tiff(buf, i + 10);
    i += 2 + len;
  }
  return {};
}
function tiff(b, t) {
  try {
    const le = b.toString('ascii', t, t + 2) === 'II';
    const u16 = (o) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o)), u32 = (o) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
    const ifd = (off) => { const out = {}; const n = u16(t + off); for (let k = 0; k < n; k++) { const e = t + off + 2 + k * 12; out[u16(e)] = { type: u16(e + 2), count: u32(e + 4), at: e + 8 }; } return out; };
    const val = (en) => (en.type === 3 ? u16(en.at) : u32(en.at));
    const str = (en) => { const o = en.count > 4 ? t + u32(en.at) : en.at; return b.toString('ascii', o, o + en.count).replace(/\0.*$/, ''); };
    const rat3 = (en) => { const o = t + u32(en.at); const r = (k) => u32(o + k * 8) / (u32(o + k * 8 + 4) || 1); return r(0) + r(1) / 60 + r(2) / 3600; };
    const i0 = ifd(u32(t + 4)); const out = {};
    if (i0[0x8769]) { const ex = ifd(val(i0[0x8769])); if (ex[0x9003]) { const m = str(ex[0x9003]).match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/); if (m) out.date = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00`; } }
    if (i0[0x8825]) { const g = ifd(val(i0[0x8825])); if (g[2] && g[4]) { out.lat = rat3(g[2]) * (g[1] && str(g[1]) === 'S' ? -1 : 1); out.lon = rat3(g[4]) * (g[3] && str(g[3]) === 'W' ? -1 : 1); } }
    return out;
  } catch { return {}; }
}
// On a Mac, Spotlight already knows when and where every photo was taken (HEIC too).
function mdls(files) {
  const out = new Map();
  for (let i = 0; i < files.length; i += 150) {
    const part = files.slice(i, i + 150);
    const r = spawnSync('mdls', ['-name', 'kMDItemContentCreationDate', '-name', 'kMDItemLatitude', '-name', 'kMDItemLongitude', ...part], { encoding: 'utf8', maxBuffer: 32e6 });
    const lines = String(r.stdout || '').split('\n').filter((l) => /^kMDItem/.test(l));
    for (let k = 0; k < part.length; k++) {
      const block = lines.slice(k * 3, k * 3 + 3); const g = (n) => ((block.find((l) => l.startsWith(n)) || '').split('=')[1] || '').trim();
      const lat = parseFloat(g('kMDItemLatitude')), lon = parseFloat(g('kMDItemLongitude')); const d = g('kMDItemContentCreationDate');
      out.set(part[k], { lat: isFinite(lat) ? lat : undefined, lon: isFinite(lon) ? lon : undefined, date: d && d !== '(null)' ? new Date(d.replace(' +0000', 'Z').replace(' ', 'T')).toISOString() : undefined });
    }
  }
  return out;
}

// ---------- small copies the AI can look at ----------
function thumb(file, tmp) {
  if (MAC) { const to = path.join(tmp, Buffer.from(file).toString('base64url').slice(-60) + '.jpg'); const r = spawnSync('sips', ['-s', 'format', 'jpeg', '-Z', '640', file, '--out', to], { encoding: 'utf8' }); return r.status === 0 && fs.existsSync(to) ? to : ''; }
  if (/\.(jpe?g|png)$/i.test(file) && fs.statSync(file).size < 4e6) return file;
  return '';
}
async function classify(userId, engine, what, imgs) {
  const q = `Look at these ${imgs.length} photos, in order. Which of them show: ${what}? Reply with only a JSON array of true/false, one per photo, in the same order.`;
  if (engines.isAgent(engine)) {
    const r = await ai.run(userId, { engine, kind: 'photos', readOnly: true, web: false, addDirs: [...new Set(imgs.map((f) => path.dirname(f)))], images: engine === 'codex' ? imgs : undefined, title: 'Photo finder', prompt: `${q}\nThe photos: ${imgs.join(', ')}` });
    return ai.json(r.text);
  }
  const t = writer.target(engine, userId); if (!t) return null;
  const data = imgs.map((f) => ({ mime: /\.png$/i.test(f) ? 'image/png' : 'image/jpeg', b64: fs.readFileSync(f).toString('base64') }));
  const content = t.kind === 'anthropic' ? [...data.map((d) => ({ type: 'image', source: { type: 'base64', media_type: d.mime, data: d.b64 } })), { type: 'text', text: q }] : [...data.map((d) => ({ type: 'image_url', image_url: { url: `data:${d.mime};base64,${d.b64}` } })), { type: 'text', text: q }];
  const r = await writer.complete(t, 'You look at photos and answer exactly. Reply with JSON only.', [{ role: 'user', content }], () => {}, AbortSignal.timeout(180000), null);
  return ai.json(r.text);
}

// ---------- what was there (OpenStreetMap) ----------
const cache = new Map(); let lastCall = 0;
const wait = async () => { const d = 1100 - (Date.now() - lastCall); if (d > 0) await new Promise((r) => setTimeout(r, d)); lastCall = Date.now(); };
function filterFor(what) {
  const w = what.toLowerCase();
  if (/coffee|espresso|latte|cappuccino|caf[eé]/.test(w)) return '["amenity"~"^(cafe)$"]';
  if (/beer|wine|cocktail|drink|bar\b/.test(w)) return '["amenity"~"^(bar|pub|biergarten)$"]';
  if (/food|pizza|burger|sushi|taco|dinner|lunch|meal|restaurant/.test(w)) return '["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]';
  return '["name"]';
}
async function place(lat, lon, what, userId) {
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}|${filterFor(what)}`; if (cache.has(key)) return cache.get(key);
  let best = null;
  if (userId && powers.has(userId, 'maps')) {
    try {
      const r = await powers.maps(userId, `A photo of ${what} was taken at latitude ${lat}, longitude ${lon}. Which business or place is at that exact spot (within about 50 meters)? Prefer places that fit "${what}". Reply with only JSON: {"name":"","kind":"","address":""}. Use an empty name if you can't tell.`, { lat, lon });
      const m = String(r.text || '').match(/\{[\s\S]*\}/); const j = m ? JSON.parse(m[0]) : null;
      if (j && j.name) best = { name: String(j.name).slice(0, 120), kind: String(j.kind || ''), address: String(j.address || ''), via: 'Google Maps' };
    } catch {}
  }
  if (!best) try {
    await wait();
    const f = filterFor(what);
    const q = `[out:json][timeout:20];(node(around:70,${lat},${lon})${f};way(around:70,${lat},${lon})${f};node(around:70,${lat},${lon})["shop"~"coffee|tea"];);out center tags 25;`;
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q), signal: AbortSignal.timeout(25000) });
    if (r.ok) {
      const els = ((await r.json()).elements || []).filter((e) => e.tags && e.tags.name);
      const dist = (e) => { const a = e.lat ?? e.center?.lat, o = e.lon ?? e.center?.lon; return Math.hypot((a - lat) * 111e3, (o - lon) * 111e3 * Math.cos(lat * Math.PI / 180)); };
      els.sort((a, b) => dist(a) - dist(b));
      if (els[0]) { const t = els[0].tags; best = { name: t.name, kind: t.amenity || t.shop || t.tourism || '', address: [t['addr:housenumber'], t['addr:street'], t['addr:city']].filter(Boolean).join(' '), meters: Math.round(dist(els[0])) }; }
    }
  } catch {}
  if (!best) {
    try {
      await wait();
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=${lat}&lon=${lon}`, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (r.ok) { const j = await r.json(); const a = j.address || {}; best = { name: j.name || [a.road, a.city || a.town || a.village].filter(Boolean).join(', ') || 'Unknown spot', kind: j.type || '', address: j.display_name ? j.display_name.split(',').slice(0, 3).join(',') : '', guess: true }; }
    } catch {}
  }
  best = best || { name: `Near ${lat.toFixed(4)}, ${lon.toFixed(4)}`, guess: true };
  cache.set(key, best); return best;
}

// ---------- the job ----------
function walk(dir, out, cap) {
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { if (e.code === 'EPERM' || e.code === 'EACCES') throw Object.assign(new Error('perm'), { perm: true }); return; }
  for (const e of ents) { if (out.length >= cap) return; if (e.name.startsWith('.')) continue; const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out, cap); else if (EXT.test(e.name)) out.push(p); }
}
export function start(userId, b) {
  const what = String(b.what || '').trim().slice(0, 200); if (what.length < 2) return { error: 'Say what to look for, like “coffee”.' };
  const folder = b.library ? LIBRARY : path.resolve(String(b.folder || ''));
  const db = store.get();
  const allowed = db.folders.some((f) => f.userId === userId && f.access !== 'off' && (folder === f.path || folder.startsWith(f.path + path.sep)));
  if (!allowed) return { error: b.library ? 'First let Milo read your Pictures folder: Settings › Files & folders › add your Pictures folder as “read only”.' : 'Add that folder in Settings › Files & folders first (read only is enough).' };
  if (!fs.existsSync(folder)) return { error: b.library ? 'The Photos library wasn’t found on this computer. Run this on the Mac that has your photos (like your Mac mini).' : 'That folder doesn’t exist.' };
  const engine = ai.best(userId, 'vision', b.engine);
  if (!engine) return { error: 'None of your AIs can look at pictures yet. Add a local vision model (Settings › Local models, like Qwen or Gemma) for free, or connect Claude Code, Codex or an OpenAI, Anthropic or Google key.' };
  const j = { id: store.id('ph_'), userId, what, folder, library: !!b.library, engine, engineName: engines.name(engine, userId), places: !!(b.places !== false), limit: Math.min(20000, Math.max(20, Number(b.limit) || 2000)), from: b.from || '', to: b.to || '', status: 'running', step: 'Listing photos…', at: new Date().toISOString(), total: 0, scanned: 0, matched: 0 };
  jobs().unshift(j); store.save(); emit(j);
  go(j).catch((e) => { j.status = 'failed'; j.step = e.perm ? 'mac-access' : 'Stopped: ' + e.message; store.save(); emit(j); });
  return { ok: true, id: j.id };
}
const stopped = new Set();
export function stop(userId, id) { stopped.add(id); return { ok: true }; }

async function go(j) {
  const files = []; walk(j.folder, files, 60000);
  const mt = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
  files.sort((a, b) => mt(b) - mt(a));
  let pool = files.slice(0, j.limit * 3);
  j.step = 'Reading when and where each photo was taken…'; emit(j);
  const meta = MAC ? mdls(pool) : new Map(pool.map((f) => [f, exif(f)]));
  const from = j.from ? new Date(j.from).getTime() : 0, to = j.to ? new Date(j.to).getTime() + 864e5 : Infinity;
  pool = pool.filter((f) => { const m = meta.get(f) || {}; const t = m.date ? new Date(m.date).getTime() : mt(f); return t >= from && t < to && (!j.places || (m.lat != null && m.lon != null)); }).slice(0, j.limit);
  j.total = pool.length; j.step = `Looking at ${pool.length} photos with ${j.engineName}…`; store.save(); emit(j);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'milo-photos-'));
  const hits = []; let skipped = 0;
  try {
    for (let i = 0; i < pool.length; i += 6) {
      if (stopped.has(j.id)) { j.step = 'Stopped. Showing what was found so far.'; break; }
      const batch = pool.slice(i, i + 6).map((f) => ({ f, t: thumb(f, tmp) })).filter((x) => x.t || (skipped++, false));
      if (batch.length) {
        let ans = null; try { ans = await classify(j.userId, j.engine, j.what, batch.map((x) => x.t)); } catch {}
        if (Array.isArray(ans)) batch.forEach((x, k) => { if (ans[k] === true) hits.push(x.f); });
      }
      j.scanned = Math.min(pool.length, i + 6); j.matched = hits.length; j.step = `Looked at ${j.scanned} of ${pool.length} · ${hits.length} match`;
      if (i % 30 === 0) { store.save(); emit(j); }
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  j.skipped = skipped;
  const rows = hits.map((f) => ({ file: f, ...(meta.get(f) || {}) }));
  if (j.places) {
    j.step = `Finding the places for ${rows.length} photos…`; emit(j);
    for (const r of rows) if (r.lat != null) r.place = await place(r.lat, r.lon, j.what, j.userId);
  }
  const groups = {};
  for (const r of rows) { const k = r.place ? r.place.name : 'No location'; (groups[k] = groups[k] || { place: r.place || null, photos: [] }).photos.push({ file: r.file, date: r.date || '', lat: r.lat, lon: r.lon }); }
  j.groups = Object.entries(groups).map(([name, g]) => ({ name, kind: g.place?.kind || '', address: g.place?.address || '', guess: !!g.place?.guess, count: g.photos.length, first: g.photos.map((p) => p.date).filter(Boolean).sort()[0] || '', last: g.photos.map((p) => p.date).filter(Boolean).sort().slice(-1)[0] || '', lat: g.photos[0].lat, lon: g.photos[0].lon, photos: g.photos.slice(0, 200) })).sort((a, b) => b.count - a.count);
  const dir = home.dir(j.userId, 'Research') ? path.join(home.dir(j.userId, 'Research'), 'Photos') : path.join(store.dataDir(), 'studio', 'photos'); fs.mkdirSync(dir, { recursive: true });
  const md = `# Photos of ${j.what}\n${j.matched} of ${j.total} photos matched · ${new Date().toLocaleString()}\n\n${j.groups.map((g) => `## ${g.name}${g.guess ? ' (closest match)' : ''}\n${g.address ? g.address + '\n' : ''}${g.count} photo${g.count === 1 ? '' : 's'}${g.first ? ` · ${g.first.slice(0, 10)}${g.last && g.last !== g.first ? ' to ' + g.last.slice(0, 10) : ''}` : ''}${g.lat != null ? ` · https://www.openstreetmap.org/?mlat=${g.lat}&mlon=${g.lon}#map=18/${g.lat}/${g.lon}` : ''}\n`).join('\n')}`;
  j.file = path.join(dir, `${new Date().toISOString().slice(0, 10)}-${j.what.replace(/[^\w]+/g, '-').slice(0, 40)}.md`); fs.writeFileSync(j.file, md);
  fs.writeFileSync(j.file.replace(/\.md$/, '.csv'), 'place,address,photos,first,last,lat,lon\n' + j.groups.map((g) => [g.name, g.address, g.count, g.first, g.last, g.lat ?? '', g.lon ?? ''].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n'));
  j.status = 'done'; if (!stopped.has(j.id)) j.step = `Done: ${j.matched} photos at ${j.groups.length} place${j.groups.length === 1 ? '' : 's'}.`; stopped.delete(j.id);
  store.save(); emit(j);
  push.notify(j.userId, 'Photo finder', `${j.matched} photos of ${j.what} at ${j.groups.length} places.`, 'studio/photos');
}

// A photo (small copy) to show in the results.
export function preview(userId, id, file) {
  const j = jobs().find((x) => x.id === id && x.userId === userId); if (!j) return null;
  if (!(j.groups || []).some((g) => g.photos.some((p) => p.file === file))) return null;
  if (/\.(jpe?g|png)$/i.test(file)) return { file, type: /png$/i.test(file) ? 'image/png' : 'image/jpeg' };
  if (MAC) { const to = path.join(os.tmpdir(), 'milo-prev-' + Buffer.from(file).toString('base64url').slice(-40) + '.jpg'); if (!fs.existsSync(to)) spawnSync('sips', ['-s', 'format', 'jpeg', '-Z', '400', file, '--out', to]); if (fs.existsSync(to)) return { file: to, type: 'image/jpeg' }; }
  return null;
}
