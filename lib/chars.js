// Your own Milo characters: describe one (and add a reference photo if you like) and your AI draws it as a
// small animated character, built from the same named parts as Milo's own characters so every mood works.
// The drawing is cleaned before it's saved: no scripts, no links, nothing that can reach the internet.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as ai from './ai.js';
import * as writer from './writer.js';
import * as events from './events.js';

const all = () => { const d = store.get(); if (!d.characters) d.characters = []; return d.characters; };
export const list = (userId) => all().filter((c) => c.userId === userId).map(({ svg, ...c }) => c);
export function get(userId, id) { return all().find((c) => c.id === id && c.userId === userId) || null; }
export function remove(userId, id) { const d = store.get(); d.characters = all().filter((c) => !(c.id === id && c.userId === userId)); store.save(); return { ok: true }; }

const ALLOWED = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'use', 'title', 'desc', 'filter', 'fegaussianblur', 'feoffset', 'femerge', 'femergenode', 'feflood', 'fecomposite', 'feblend', 'fecolormatrix']);
// Keep only plain drawing: shapes, colours and gradients. Anything else is dropped.
export function clean(svg) {
  let s = String(svg || '');
  const m = /<svg[\s\S]*<\/svg>/i.exec(s); if (!m) return '';
  s = m[0].replace(/<!--[\s\S]*?-->/g, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '').replace(/<(script|style|foreignObject|text|a)\b[\s\S]*?<\/\1>/gi, (x, t) => t.toLowerCase() === 'a' ? x.replace(/^<a\b[^>]*>|<\/a>$/gi, '') : '');
  s = s.replace(/<(\/?)([a-zA-Z][\w:-]*)([^>]*)>/g, (all_, slash, tag, attrs) => {
    const t = tag.toLowerCase(); if (!ALLOWED.has(t)) return '';
    if (slash) return `</${tag}>`;
    const keep = [];
    for (const a of attrs.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
      const name = a[1].toLowerCase(); const val = a[3] !== undefined ? a[3] : a[4];
      if (name.startsWith('on') || name === 'style' && /url\(|expression|import|@/i.test(val)) continue;
      if ((name === 'href' || name === 'xlink:href') && !/^#[\w-]+$/.test(val)) continue;
      if (/url\(\s*(?!#)/i.test(val) || /javascript:|data:/i.test(val)) continue;
      keep.push(`${a[1]}="${val.replace(/"/g, '&quot;')}"`);
    }
    return `<${tag}${keep.length ? ' ' + keep.join(' ') : ''}${/\/\s*$/.test(attrs) ? '/' : ''}>`;
  });
  return s.length > 60000 ? '' : s;
}

const RULES = `Draw one cute, friendly character as a single SVG for a desktop assistant called Milo.
Rules:
- One <svg viewBox="0 0 100 100"> only. No text, no <script>, no <image>, no links, no fonts, no style blocks. Plain shapes, paths and gradients.
- The character fills most of the square, centred, facing the viewer, with a little empty space around it.
- Use these classes on groups so Milo can animate it:
  class="ch-body" on a <g> around the whole character,
  class="ch-eyes" on a <g> holding both eyes (so they can blink),
  class="ch-mouth" on the mouth shape,
  class="ch-acc" on one <g> with a fun part that can wave (ears, wings, tail, antenna, hair, hat...),
  optional: class="ch-shadow" on a soft ellipse under it, class="ch-glow" on a soft circle behind it.
- Bold, simple, clean shapes that read well at 60 pixels. Under 12,000 characters.
Reply with only the SVG.`;

export async function make(userId, body) {
  const name = String(body.name || '').trim().slice(0, 40); const want = String(body.describe || '').trim().slice(0, 1200);
  if (!name || want.length < 4) return { error: 'Give it a name and describe what it should look like.' };
  const img = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(body.image || '')) && String(body.image).length < 6e6 ? String(body.image) : '';
  const engine = img ? ai.best(userId, 'vision') : ai.best(userId, 'deep');
  if (!engine) return { error: img ? 'None of your AIs can see pictures. Describe it in words instead, or connect one that can (Settings › Engines).' : 'Connect an AI first (Settings › Engines).' };
  const cwd = path.join(store.dataDir(), 'jobs', 'characters'); fs.mkdirSync(cwd, { recursive: true });
  let file = '';
  if (img) { const m = img.match(/^data:image\/(\w+);base64,(.*)$/); file = path.join(cwd, `ref-${Date.now()}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`); fs.writeFileSync(file, Buffer.from(m[2], 'base64')); }
  const ask = `${RULES}\n\nThe character: ${name}. ${want}${img ? '\nUse the reference picture for its look: shapes, colours and style. Make it your own cute, simple version.' : ''}`;
  const t = engine.startsWith('key:') || engine.startsWith('ollama:') ? writer.target(engine, userId) : null;
  const content = img && t ? (t.kind === 'anthropic'
    ? [{ type: 'image', source: { type: 'base64', media_type: img.slice(5, img.indexOf(';')), data: img.split(',')[1] } }, { type: 'text', text: ask }]
    : [{ type: 'image_url', image_url: { url: img } }, { type: 'text', text: ask }]) : undefined;
  const r = await ai.run(userId, { engine, kind: 'characters', cwd, readOnly: true, web: false, title: `Draw a Milo character: ${name}`, images: engine === 'codex' && file ? [file] : undefined,
    system: 'You are an illustrator who draws clean, cute vector characters as SVG code.', content,
    prompt: ask + (file && !t && engine !== 'codex' ? `\n\nThe reference picture is this file: ${file}` : '') });
  if (file) { try { fs.rmSync(file, { force: true }); } catch {} }
  const svg = clean(r.text);
  if (!svg) return { error: r.error || 'The AI didn’t send back a drawing. Try again, or describe it a little differently.' };
  const c = { id: store.id('ch_'), userId, name, describe: want, svg, engine: r.engineName, at: new Date().toISOString() };
  all().push(c); store.save(); events.emit(userId, 'notice', { text: `${name} is ready. Pick it in Settings › Orb.`, go: 'settings/orb' });
  const { svg: _, ...out } = c; return { character: out };
}
