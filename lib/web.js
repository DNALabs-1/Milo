// Web access for Milo's own AIs (local models, cloud GPUs, API keys): search the web and read pages.
// The big agents (Claude Code, Codex…) have their own web settings; this is for the AIs Milo drives itself.
// Permission: off, ask each time (default), or always. Milo only reads public web pages: it never signs in,
// fills in forms or reaches addresses inside your home network. Pages it reads can be saved to Milo/Research.
import dns from 'node:dns/promises';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as events from './events.js';
import * as home from './home.js';

export const DEFAULTS = { web: 'ask', saveResearch: true };
export function perms(userId) { return { ...DEFAULTS, ...(((store.get().profiles[userId] || {}).prefs || {}).perms || {}) }; }
export function setPerms(userId, p) {
  const prof = store.get().profiles[userId]; if (!prof) return;
  const cur = perms(userId);
  prof.prefs = { ...(prof.prefs || {}), perms: { web: ['off', 'ask', 'on'].includes(p.web) ? p.web : cur.web, saveResearch: 'saveResearch' in p ? !!p.saveResearch : cur.saveResearch } };
  store.save();
}

// ---- asking the person ----
const pending = new Map(); // id -> { resolve, userId, timer }
export function ask(userId, info) {
  const id = store.id('pm_');
  return new Promise((resolve) => {
    const timer = setTimeout(() => { pending.delete(id); resolve('deny'); events.emit(userId, 'permission', { id, closed: true }); }, 120000);
    pending.set(id, { resolve, userId, timer });
    events.emit(userId, 'permission', { id, ...info });
  });
}
export function answer(userId, id, choice) {
  const p = pending.get(id); if (!p || p.userId !== userId) return { error: 'That question has already closed.' };
  clearTimeout(p.timer); pending.delete(id);
  if (choice === 'always') setPerms(userId, { web: 'on' });
  p.resolve(choice === 'deny' ? 'deny' : 'allow');
  events.emit(userId, 'permission', { id, closed: true });
  return { ok: true };
}

// One decision per run: once allowed, the rest of that job can use the web without asking again.
export async function allowed(userId, ctx, what) {
  const p = perms(userId);
  if (p.web === 'off') { events.emit(userId, 'blocked', { setting: 'web', what: what || 'look something up on the web', why: 'Web access for Milo’s own AIs is off', change: 'Turn web access on (Milo asks each time)' }); return false; }
  if (p.web === 'on' || (ctx && ctx.webOk)) return true;
  const r = await ask(userId, { kind: 'web', who: ctx && ctx.who, what });
  if (r === 'allow' && ctx) ctx.webOk = true;
  return r === 'allow';
}

// ---- safe fetching ----
const PRIVATE = [/^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^0\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, /^::1$/, /^f[cd]/i, /^fe80/i, /^::ffff:(10|127|192\.168|169\.254)\./i];
async function publicUrl(raw) {
  let u; try { u = new URL(raw); } catch { throw new Error('That isn’t a web address.'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Only http and https pages.');
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(u.hostname)) throw new Error('Milo doesn’t read pages inside your network.');
  const addrs = net.isIP(u.hostname) ? [{ address: u.hostname }] : await dns.lookup(u.hostname, { all: true });
  if (addrs.some((a) => PRIVATE.some((rx) => rx.test(a.address)))) throw new Error('Milo doesn’t read pages inside your network.');
  return u;
}
async function get(raw, opts = {}) {
  let url = raw;
  for (let hop = 0; hop < 4; hop++) {
    const u = await publicUrl(url);
    const r = await fetch(u, { ...opts, redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'Mozilla/5.0 (Milo assistant; reads pages for its user)', Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5', ...(opts.headers || {}) } });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { url = new URL(r.headers.get('location'), u).href; opts = { headers: opts.headers }; continue; }
    return r;
  }
  throw new Error('Too many redirects.');
}
async function body(r, max = 2_000_000) {
  const chunks = []; let n = 0;
  for await (const c of r.body) { n += c.length; if (n > max) break; chunks.push(c); }
  return Buffer.concat(chunks).toString('utf8');
}
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d));
export function toText(html) {
  return decode(String(html)
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*/g, '\n\n').trim();
}

export async function search(q) {
  const r = await get('https://html.duckduckgo.com/html/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'q=' + encodeURIComponent(String(q).slice(0, 300)) });
  const html = await body(r, 800_000);
  return parseResults(html);
}
export function parseResults(html) {
  const out = [];
  const blocks = String(html).split(/class="result__a"/).slice(1);
  for (const b of blocks) {
    if (out.length >= 6) break;
    const hm = b.match(/href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/); if (!hm) continue;
    let href = decode(hm[1]);
    const ud = href.match(/[?&]uddg=([^&]+)/); if (ud) href = decodeURIComponent(ud[1]);
    if (href.startsWith('//')) href = 'https:' + href;
    if (!/^https?:/.test(href) || /duckduckgo\.com\/y\.js/.test(href)) continue;
    const sn = b.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(a|div|td)>/);
    out.push({ title: toText(hm[2]).slice(0, 160), url: href, snippet: sn ? toText(sn[1]).slice(0, 300) : '' });
  }
  return out;
}

export async function read(userId, url) {
  const r = await get(url);
  if (!r.ok) throw new Error(`The page answered ${r.status}.`);
  const type = r.headers.get('content-type') || '';
  if (!/text|html|json|xml/.test(type)) throw new Error('That isn’t a readable page (' + type.split(';')[0] + ').');
  const raw = await body(r);
  const title = toText((raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').slice(0, 160);
  const text = /html/.test(type) ? toText(raw) : raw;
  const out = text.slice(0, 12000);
  if (perms(userId).saveResearch) {
    const dir = home.dir(userId, 'Research');
    if (dir) {
      try {
        const day = path.join(dir, new Date().toISOString().slice(0, 10)); fs.mkdirSync(day, { recursive: true });
        const u = new URL(r.url || url); const slug = (u.hostname + u.pathname).replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').slice(0, 90);
        fs.writeFileSync(path.join(day, slug + '.md'), `# ${title || u.hostname}\n\nSource: ${u.href}\nRead: ${new Date().toISOString()}\n\n${out}\n`);
      } catch {}
    }
  }
  return { title, url: r.url || url, text: out, cut: text.length > out.length };
}

// ---- tools for AIs ----
export const TOOLS = [
  { type: 'function', function: { name: 'web_search', description: 'Search the web. Returns titles, links and short snippets. Use for anything current or that you are unsure about.', parameters: { type: 'object', properties: { query: { type: 'string', description: 'What to search for' } }, required: ['query'] } } },
  { type: 'function', function: { name: 'read_page', description: 'Read the text of a public web page.', parameters: { type: 'object', properties: { url: { type: 'string', description: 'The full https:// address' } }, required: ['url'] } } }
];
export const PROMPT = '\n\nYou can use web_search and read_page to look things up on the web. Use them when the answer depends on current facts, then say which pages you used.';

export async function runTool(userId, ctx, name, args, say) {
  let a = {}; try { a = typeof args === 'string' ? JSON.parse(args || '{}') : (args || {}); } catch {}
  if (name === 'web_search') {
    if (!(await allowed(userId, ctx, `search the web for “${String(a.query || '').slice(0, 120)}”`))) return 'The user did not allow web access. Answer without it and say so.';
    say && say(`🔎 Searching the web: ${a.query}`);
    try { const res = await search(a.query || ''); return res.length ? res.map((x, i) => `${i + 1}. ${x.title}\n${x.url}\n${x.snippet}`).join('\n\n') : 'No results.'; } catch (e) { return 'Search failed: ' + e.message; }
  }
  if (name === 'read_page') {
    if (!(await allowed(userId, ctx, `read ${String(a.url || '').slice(0, 160)}`))) return 'The user did not allow web access. Answer without it and say so.';
    say && say(`📄 Reading ${a.url}`);
    try { const p = await read(userId, a.url || ''); return `${p.title}\n${p.url}\n\n${p.text}${p.cut ? '\n\n[page shortened]' : ''}`; } catch (e) { return 'Could not read it: ' + e.message; }
  }
  return 'Unknown tool.';
}
