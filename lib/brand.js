// A project's brand: logo, colours, fonts, tagline and voice, plus the marketing pieces Milo makes from it
// (brand guide, marketing plan, pitch deck, social posts, emails, ads, website copy, one-pager).
// Everything is saved in the project's own folder, under "brand/", so it travels with the project.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as ai from './ai.js';
import * as powers from './powers.js';
import * as events from './events.js';

const FONTS = ['Inter', 'Space Grotesk', 'Poppins', 'Montserrat', 'Playfair Display', 'Lora', 'Merriweather', 'Oswald', 'Raleway', 'DM Sans', 'Manrope', 'Bebas Neue', 'Archivo', 'Work Sans', 'Libre Baskerville', 'Nunito', 'Rubik', 'Sora', 'Outfit', 'Fraunces'];
export const fonts = () => FONTS;
const HEX = /^#[0-9a-f]{6}$/i;

export const DOCS = {
  guide: { name: 'Brand guide', file: 'brand-guide.md', what: 'how to use the logo, colours, fonts and voice, with do’s and don’ts' },
  plan: { name: 'Marketing plan', file: 'marketing-plan.md', what: 'a 90-day marketing plan: audience, positioning, channels, a week-by-week calendar, budget ranges and what to measure' },
  deck: { name: 'Pitch deck', file: 'pitch-deck.html', what: 'a 10–12 slide pitch deck' },
  social: { name: 'Social posts', file: 'social-posts.md', what: '30 ready-to-post social media posts across Instagram, Facebook, LinkedIn and X, with hashtags and image ideas' },
  emails: { name: 'Email sequence', file: 'email-sequence.md', what: 'a 5-email welcome / sales sequence with subject lines' },
  ads: { name: 'Ad copy', file: 'ad-copy.md', what: 'ad copy for Google search, Meta and short video: headlines, descriptions and 3 video scripts' },
  website: { name: 'Website copy', file: 'website-copy.md', what: 'homepage copy (hero, benefits, how it works, proof, FAQ, call to action) and an About page' },
  onepager: { name: 'One-pager', file: 'one-pager.md', what: 'a one-page summary to hand a customer or investor' }
};

const proj = (userId, id) => store.get().projects.find((p) => p.id === id && p.userId === userId && !p.archived);
const bdir = (p) => { const d = path.join(p.dir, 'brand'); fs.mkdirSync(d, { recursive: true }); return d; };
const jobs = () => { const db = store.get(); if (!db.brandJobs) db.brandJobs = []; return db.brandJobs; };

export function summary(p) { // what lists, chats and the themed project page need
  const b = p.brand || {}; if (!(b.colors || []).length && !b.logo && !b.heading) return null;
  return { colors: b.colors || [], heading: b.heading || '', body: b.body || '', logo: !!b.logo, at: b.at || '' };
}

export function get(userId, id) {
  const p = proj(userId, id); if (!p) return { error: 'Project not found.' };
  const d = path.join(p.dir, 'brand'); let files = [];
  try { files = fs.readdirSync(d).filter((f) => /\.(md|html)$/i.test(f)).map((f) => ({ file: f, at: fs.statSync(path.join(d, f)).mtime.toISOString() })); } catch {}
  let logos = []; try { logos = fs.readdirSync(path.join(d, 'logos')).filter((f) => /\.(png|jpe?g|svg|webp)$/i.test(f)).sort().reverse().slice(0, 12); } catch {}
  return { brand: p.brand || {}, docs: Object.entries(DOCS).map(([k, x]) => ({ k, name: x.name, file: x.file, made: files.find((f) => f.file === x.file) || null })), logos, jobs: jobs().filter((j) => j.projectId === id).slice(0, 10), fonts: FONTS, folder: d };
}

export function save(userId, id, b) {
  const p = proj(userId, id); if (!p) return { error: 'Project not found.' };
  const cur = p.brand || {};
  const colors = Array.isArray(b.colors) ? b.colors.filter((c) => HEX.test(c)).slice(0, 6) : cur.colors || [];
  const font = (f, d) => FONTS.includes(f) ? f : d;
  p.brand = { ...cur, name: String(b.name ?? cur.name ?? p.name).slice(0, 60), tagline: String(b.tagline ?? cur.tagline ?? '').slice(0, 160), about: String(b.about ?? cur.about ?? '').slice(0, 2000), audience: String(b.audience ?? cur.audience ?? '').slice(0, 600), voice: String(b.voice ?? cur.voice ?? '').slice(0, 600), colors, heading: font(b.heading, cur.heading || ''), body: font(b.body, cur.body || ''), at: new Date().toISOString() };
  if (b.logo !== undefined) { const ok = typeof b.logo === 'string' && /^[\w.-]+\.(png|jpe?g|svg|webp)$/i.test(b.logo) && fs.existsSync(path.join(bdir(p), 'logos', b.logo)); p.brand.logo = ok ? b.logo : b.logo === '' ? '' : cur.logo || ''; }
  store.save(); return { ok: true, brand: p.brand };
}

// A logo you upload.
export function upload(userId, id, dataUrl) {
  const p = proj(userId, id); if (!p) return { error: 'Project not found.' };
  const m = String(dataUrl || '').match(/^data:image\/(png|jpe?g|webp|svg\+xml);base64,(.+)$/); if (!m) return { error: 'Pick a PNG, JPG, WebP or SVG.' };
  const buf = Buffer.from(m[2], 'base64'); if (buf.length > 4e6) return { error: 'That file is too big (4 MB max).' };
  const ext = m[1] === 'svg+xml' ? 'svg' : m[1] === 'jpeg' ? 'jpg' : m[1];
  if (ext === 'svg' && /<script|on\w+\s*=|javascript:/i.test(buf.toString('utf8'))) return { error: 'That SVG has code in it, so Milo won’t use it.' };
  return keepLogo(p, buf, ext);
}
function keepLogo(p, buf, ext) {
  const d = path.join(bdir(p), 'logos'); fs.mkdirSync(d, { recursive: true });
  const f = `logo-${Date.now()}.${ext}`; fs.writeFileSync(path.join(d, f), buf);
  p.brand = { ...(p.brand || {}), logo: f, at: new Date().toISOString() }; store.save();
  return { ok: true, logo: f };
}
export function logoFile(userId, id, name) {
  const p = proj(userId, id); if (!p) return null; const f = name || (p.brand || {}).logo; if (!f || !/^[\w.-]+$/.test(f)) return null;
  const full = path.join(p.dir, 'brand', 'logos', f); return fs.existsSync(full) ? full : null;
}

const ctx = (p) => { const b = p.brand || {}; return `Business / project: ${b.name || p.name}\n${b.tagline ? 'Tagline: ' + b.tagline + '\n' : ''}${b.about ? 'About: ' + b.about + '\n' : ''}${b.audience ? 'Audience: ' + b.audience + '\n' : ''}${b.voice ? 'Voice: ' + b.voice + '\n' : ''}${(b.colors || []).length ? 'Colours: ' + b.colors.join(', ') + '\n' : ''}${b.heading ? `Fonts: ${b.heading} (headings), ${b.body || b.heading} (text)\n` : ''}`; };
function job(userId, p, kind, label, work) {
  const j = { id: store.id('bj_'), userId, projectId: p.id, kind, label, status: 'running', at: new Date().toISOString() };
  jobs().unshift(j); if (jobs().length > 200) jobs().length = 200; store.save(); events.emit(userId, 'brand', j);
  work().then((r) => { j.status = r && r.error ? 'failed' : 'done'; j.error = (r && r.error) || ''; })
    .catch((e) => { j.status = 'failed'; j.error = String(e.message || e); })
    .finally(() => { store.save(); events.emit(userId, 'brand', j); events.emit(userId, 'notice', { text: j.status === 'done' ? `${label} is ready for ${p.name}.` : `${label} didn’t finish: ${j.error}`, go: 'project/' + p.id + '/brand' }); });
  return { ok: true, job: j };
}

// "Make my brand kit": name ideas aside, it picks colours, fonts, tagline and voice from what you tell it.
export function makeKit(userId, id, b) {
  const p = proj(userId, id); if (!p) return { error: 'Project not found.' };
  const about = String(b.about || (p.brand || {}).about || '').trim().slice(0, 2000); if (about.length < 10) return { error: 'Say in a sentence or two what this business or project is.' };
  save(userId, id, { about });
  return job(userId, p, 'kit', 'Brand kit', async () => {
    const r = await ai.run(userId, { need: 'deep', kind: 'brand', title: 'Brand kit · ' + p.name, readOnly: true, web: false,
      system: 'You are a senior brand designer. Answer with JSON only.',
      prompt: `Make a brand kit.\n${ctx(p)}\nReturn JSON: {"tagline":"","voice":"how it sounds, 1-2 sentences","audience":"who it's for, 1 sentence","colors":["#hex primary","#hex secondary","#hex accent","#hex dark","#hex light"],"heading":"font","body":"font"}. Fonts must be from: ${FONTS.join(', ')}. Colours must work on screen and in print, with enough contrast.` });
    if (r.error) return r; const k = ai.json(r.text); if (!k) return { error: 'The AI’s answer couldn’t be read. Try again.' };
    save(userId, id, { tagline: k.tagline, voice: k.voice, audience: k.audience, colors: (k.colors || []).map((c) => String(c).trim()), heading: k.heading, body: k.body });
    return { ok: true };
  });
}

// A logo: a picture AI if there's an OpenAI or Google key, otherwise any AI draws it as SVG.
export function makeLogo(userId, id, b) {
  const p = proj(userId, id); if (!p) return { error: 'Project not found.' };
  const idea = String(b.idea || '').slice(0, 600); const br = p.brand || {};
  return job(userId, p, 'logo', 'Logo', async () => {
    const brief = `A clean, modern logo for "${br.name || p.name}"${br.tagline ? ` (${br.tagline})` : ''}. ${br.about ? 'The business: ' + br.about + '. ' : ''}${(br.colors || []).length ? 'Use these colours: ' + br.colors.slice(0, 3).join(', ') + '. ' : ''}${idea ? 'Idea: ' + idea + '. ' : ''}Simple mark that works small, flat design, on a plain white background, no mockup, no extra text except the name if it suits.`;
    if (powers.has(userId, 'image')) {
      const r = await powers.image(userId, brief);
      return keepLogo(p, fs.readFileSync(r.file), 'png');
    }
    const r = await ai.run(userId, { need: 'deep', kind: 'brand', title: 'Logo · ' + p.name, readOnly: true, web: false, system: 'You are a logo designer. Reply with one SVG only.', prompt: brief + ' Reply with a single self-contained SVG (viewBox 0 0 512 512, no scripts, no external links, no fonts that need loading: use shapes or a common font).' });
    if (r.error) return r; const svg = (String(r.text).match(/<svg[\s\S]*<\/svg>/i) || [])[0];
    if (!svg || /<script|on\w+\s*=|javascript:/i.test(svg)) return { error: 'The AI didn’t return a usable logo. Try again, or add an OpenAI or Google key for picture logos.' };
    return keepLogo(p, Buffer.from(svg, 'utf8'), 'svg');
  });
}

// Marketing pieces, written in the brand's voice and saved in the project's brand folder.
export function makeDoc(userId, id, b) {
  const p = proj(userId, id); if (!p) return { error: 'Project not found.' };
  const d = DOCS[b.kind]; if (!d) return { error: 'Pick what to make.' };
  const extra = String(b.notes || '').slice(0, 1500); const br = p.brand || {};
  return job(userId, p, b.kind, d.name, async () => {
    const deck = b.kind === 'deck';
    const r = await ai.run(userId, { need: 'deep', kind: 'brand', title: `${d.name} · ${p.name}`, long: !deck, web: true,
      system: 'You are a senior marketer and copywriter. Plain, persuasive, specific. No filler.',
      prompt: `Write ${d.what}.\n${ctx(p)}${extra ? 'Notes from the owner: ' + extra + '\n' : ''}${deck ? `Return ONE self-contained HTML file (no external scripts; Google Fonts link allowed) that shows the slides one per screen, 16:9, arrow keys / click to move, in the brand colours ${(br.colors || []).join(', ') || '(pick tasteful ones)'} and fonts ${br.heading || 'Inter'} / ${br.body || 'Inter'}.${br.logo ? ' Put the logo (file name: logos/' + br.logo + ', relative to the HTML file) on the title slide.' : ''} Slides: problem, solution, product, market, business model, traction, competition, go-to-market, team, the ask. Reply with the HTML only.` : 'Write it in Markdown, ready to use.'}` });
    if (r.error) return r;
    let out = String(r.text || '');
    if (deck) { out = (out.match(/<!doctype html[\s\S]*<\/html>/i) || out.match(/<html[\s\S]*<\/html>/i) || [])[0] || ''; if (!out) return { error: 'The AI didn’t return a deck. Try again.' }; out = out.replace(/<script[^>]*\bsrc\s*=[^>]*>\s*<\/script>/gi, ''); } // no outside code in the deck
    if (out.trim().length < 80) return { error: 'The answer came back empty. Try again.' };
    fs.writeFileSync(path.join(bdir(p), d.file), out);
    return { ok: true };
  });
}
export function readDoc(userId, id, k) {
  const p = proj(userId, id); const d = DOCS[k]; if (!p || !d) return { error: 'Not found.' };
  const f = path.join(p.dir, 'brand', d.file); if (!fs.existsSync(f)) return { error: 'Not made yet.' };
  return { name: d.name, file: f, text: d.file.endsWith('.md') ? fs.readFileSync(f, 'utf8').slice(0, 200000) : '' };
}
