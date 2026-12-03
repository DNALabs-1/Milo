// Watchers: Milo keeps an eye on something and tells you when it changes in a way you care about.
//  - a web page (a price, a product page, a competitor's site, a job board)
//  - a topic in the news / the web
//  - posts on X about a name or topic (found through web search)
// It checks on a schedule, uses a quick AI to decide whether the change matters, and pushes it to your phone.
import crypto from 'node:crypto';
import * as store from './store.js';
import * as web from './web.js';
import * as push from './push.js';
import * as powers from './powers.js';

const all = () => { const db = store.get(); if (!db.watchers) db.watchers = []; return db.watchers; };
export const list = (userId) => all().filter((w) => w.userId === userId).map((w) => ({ ...w, seen: undefined, lastText: undefined }));
const EVERY = { hour: 3600e3, '6h': 6 * 3600e3, day: 864e5 };

export function save(userId, b, id) {
  const kind = ['page', 'news', 'x'].includes(b.kind) ? b.kind : 'page';
  const target = String(b.target || '').trim().slice(0, 500);
  if (kind === 'page' && !/^https?:\/\/\S+$/.test(target)) return { error: 'Paste the page’s full address (https://…).' };
  if (kind !== 'page' && target.length < 2) return { error: 'Say what to look for.' };
  let w = id ? all().find((x) => x.id === id && x.userId === userId) : null;
  if (!w) { w = { id: store.id('w_'), userId, at: new Date().toISOString(), seen: [], hits: [] }; all().push(w); }
  Object.assign(w, { kind, target, about: String(b.about || '').slice(0, 300), every: EVERY[b.every] ? b.every : 'day', on: b.on !== false, engine: b.engine || 'auto', next: Date.now() + 5000 });
  store.save(); return { ok: true, id: w.id };
}
export function remove(userId, id) { const db = store.get(); db.watchers = all().filter((w) => !(w.id === id && w.userId === userId)); store.save(); return { ok: true }; }

async function check(w, ai) {
  w.lastCheck = new Date().toISOString(); w.next = Date.now() + EVERY[w.every];
  try {
    if (w.kind === 'page') {
      const pg = await web.read(w.userId, w.target);
      const hash = crypto.createHash('sha256').update(pg.text).digest('hex');
      if (!w.hash) { w.hash = hash; w.lastText = pg.text.slice(0, 8000); w.status = 'Watching. First look saved.'; return; }
      if (hash === w.hash) { w.status = 'No change.'; return; }
      const r = await ai.run(w.userId, { need: 'fast', engine: w.engine, kind: 'watchers', web: false, readOnly: true, title: 'Watcher · ' + w.target.slice(0, 40),
        system: 'You compare two versions of a web page for someone. Reply with JSON only.',
        prompt: `They are watching ${w.target}${w.about ? ` for: ${w.about}` : ' for any meaningful change'}.\n\nBEFORE:\n${(w.lastText || '').slice(0, 6000)}\n\nNOW:\n${pg.text.slice(0, 6000)}\n\nReply {"matters": true|false, "summary": "one or two plain sentences on what changed"}` });
      w.hash = hash; w.lastText = pg.text.slice(0, 8000);
      const j = ai.json(r.text) || {};
      if (j.matters) { hit(w, j.summary || 'The page changed.', w.target); } else w.status = 'Changed, but nothing you asked about.';
    } else if (w.kind === 'x' && powers.has(w.userId, 'x')) {
      // real X search through Grok
      const since = w.lastSeenAt ? w.lastSeenAt.slice(0, 10) : new Date(Date.now() - 864e5).toISOString().slice(0, 10);
      const r = await powers.x(w.userId, `Find new posts on X about "${w.target}"${w.about ? ` (I care about: ${w.about})` : ''}. List the important ones with what they say. If nothing important is new, say exactly: NOTHING NEW.`, { from: since });
      w.lastSeenAt = new Date().toISOString();
      const fresh = (r.sources || []).filter((x) => !w.seen.includes(x.url));
      w.seen = [...new Set([...fresh.map((x) => x.url), ...w.seen])].slice(0, 300);
      if (!w.started) { w.started = true; w.status = `Watching X through Grok. ${r.sources.length} recent posts noted.`; return; }
      if (!fresh.length || /NOTHING NEW/i.test(r.text)) { w.status = 'Nothing new on X.'; return; }
      hit(w, r.text.replace(/\s+/g, ' ').slice(0, 400), fresh[0].url);
    } else {
      const q = w.kind === 'x' ? `site:x.com ${w.target}` : `${w.target} news`;
      const res = (await web.search(q)).slice(0, 10);
      const fresh = res.filter((x) => !w.seen.includes(x.url));
      w.seen = [...new Set([...fresh.map((x) => x.url), ...w.seen])].slice(0, 300);
      if (!w.started) { w.started = true; w.status = `Watching. ${res.length} current results noted.`; return; }
      if (!fresh.length) { w.status = 'Nothing new.'; return; }
      const r = await ai.run(w.userId, { need: 'fast', engine: w.engine, kind: 'watchers', web: false, readOnly: true, title: 'Watcher · ' + w.target.slice(0, 40),
        system: 'You filter new search results for someone. Reply with JSON only.',
        prompt: `They watch ${w.kind === 'x' ? 'posts on X' : 'the web'} about "${w.target}"${w.about ? `, and care about: ${w.about}` : ''}.\nNew results:\n${fresh.map((x, i) => `${i + 1}. ${x.title} — ${x.snippet || ''} (${x.url})`).join('\n')}\n\nReply {"matters": true|false, "summary": "the important new items in 1-3 plain sentences", "links": [numbers of the results worth opening]}` });
      const j = ai.json(r.text) || {};
      if (j.matters) { const link = (fresh[((j.links || [])[0] || 1) - 1] || fresh[0]).url; hit(w, j.summary || `${fresh.length} new results.`, link); } else w.status = `${fresh.length} new results, nothing that matters.`;
    }
  } catch (e) { w.status = 'Couldn’t check: ' + e.message; }
}
function hit(w, summary, link) {
  w.hits = [{ at: new Date().toISOString(), summary, link }, ...(w.hits || [])].slice(0, 50);
  w.status = 'Found something: ' + summary.slice(0, 120);
  push.notify(w.userId, 'Watcher: ' + (w.about || w.target).slice(0, 40), summary, 'studio/watchers');
}
export async function runNow(userId, id, ai) { const w = all().find((x) => x.id === id && x.userId === userId); if (!w) return { error: 'Not found.' }; await check(w, ai); store.save(); return { ok: true, status: w.status }; }
export function start(ai) {
  let busy = false;
  setInterval(async () => {
    if (busy) return; busy = true;
    try { for (const w of all()) if (w.on && (w.next || 0) <= Date.now()) { await check(w, ai); store.save(); } } finally { busy = false; }
  }, 60000);
}
