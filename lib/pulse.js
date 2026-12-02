// Milo Pulse: so the user's own Milo can read the numbers of anything it builds for them —
// visitors, sign-ups, orders, sales, errors. It is not hidden: it's a documented, read-only endpoint
// in each app, locked with a key only that user's Milo has, and it can be switched off any time.
//   - Milo makes a random key per project. The key is never written into project files (they may go to GitHub);
//     it's stored encrypted here and set as the MILO_PULSE_KEY environment variable on the host.
//   - Apps built through Milo include GET /api/milo-pulse, which answers only with that key, and only numbers.
//   - Milo reads it every few hours and keeps 90 days of history, for reports and "what were sales this week?".
// Stripe can be read directly with a restricted, read-only key.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as store from './store.js';
import * as vault from './vault.js';
import * as projects from './projects.js';
import * as problems from './problems.js';

export const SPEC = `# Milo Pulse (live numbers for Milo)

This app reports its numbers to the owner's Milo through one read-only endpoint.

- **Endpoint:** \`GET /api/milo-pulse\`
- **Locked:** answer only when the request has \`Authorization: Bearer <MILO_PULSE_KEY>\`, comparing in constant time. Otherwise answer 401 and nothing else.
- **The key** comes from the environment variable \`MILO_PULSE_KEY\`. Never write the key into code or files.
- **Read-only:** it only reads counts. No personal data (no names, emails, addresses), no way to change anything.
- **Answer with JSON** like this (leave out what the app doesn't have):

\`\`\`json
{
  "updated": "2026-12-02T18:00:00Z",
  "metrics": {
    "visitors": { "today": 120, "7d": 940, "30d": 3810 },
    "signups":  { "today": 4,   "7d": 31,  "30d": 122 },
    "orders":   { "today": 2,   "7d": 17,  "30d": 70 },
    "revenue":  { "today": 58,  "7d": 512, "30d": 2104, "currency": "USD" },
    "errors":   { "today": 0,   "7d": 3,   "30d": 11 }
  },
  "notes": ["optional short notes, like 'checkout was down 10 minutes'"]
}
\`\`\`

The owner can switch this off any time by removing MILO_PULSE_KEY from the host.
`;

const keyFor = (p) => (p.pulse && p.pulse.key ? vault.decrypt(p.pulse.key) : '');

export function view(p) {
  const pl = p.pulse || {};
  return { url: pl.url || '', on: !!pl.key, last: pl.last || null, lastAt: pl.lastAt || null, error: pl.error || '', history: (pl.history || []).slice(-30), stripe: !!pl.stripe, stripeLast: pl.stripeLast || null };
}

// Turn on: make the key, write the spec into the project (without the key) so every AI building it adds the endpoint.
export function setup(userId, pid, b) {
  const p = projects.get(userId, pid); if (!p) return { error: 'Project not found.' };
  p.pulse = p.pulse || {};
  if (b.url !== undefined) { const u = String(b.url || '').trim(); if (u && !/^https:\/\/[^\s]+$/.test(u)) return { error: 'Use the app’s https:// address.' }; p.pulse.url = u.replace(/\/$/, ''); }
  let key = keyFor(p); let fresh = false;
  if (!key || b.newKey) { key = crypto.randomBytes(24).toString('base64url'); p.pulse.key = vault.encrypt(key); fresh = true; }
  try {
    fs.writeFileSync(path.join(p.dir, '00_brief', 'PULSE.md'), SPEC);
    const rules = path.join(p.dir, 'CLAUDE.md');
    const line = '\n\n## Milo Pulse\nAny app or site built in this project must include the read-only Milo Pulse endpoint described in 00_brief/PULSE.md (key from the MILO_PULSE_KEY environment variable, never in files).\n';
    const cur = fs.existsSync(rules) ? fs.readFileSync(rules, 'utf8') : '';
    if (!cur.includes('## Milo Pulse')) fs.appendFileSync(rules, line);
    const agents = path.join(p.dir, 'AGENTS.md');
    if (fs.existsSync(agents) && !fs.readFileSync(agents, 'utf8').includes('## Milo Pulse')) fs.appendFileSync(agents, line);
  } catch {}
  store.save();
  return { ok: true, key: fresh ? key : '', ...view(p) };
}

export function off(userId, pid) { const p = projects.get(userId, pid); if (!p) return { error: 'Not found.' }; p.pulse = { url: (p.pulse || {}).url || '' }; store.save(); return { ok: true }; }

export function setStripe(userId, pid, key) {
  const p = projects.get(userId, pid); if (!p) return { error: 'Project not found.' };
  key = String(key || '').trim();
  if (!key) { p.pulse = { ...(p.pulse || {}), stripe: '' }; store.save(); return { ok: true }; }
  if (!/^rk_(live|test)_[A-Za-z0-9]+$/.test(key)) return { error: 'Use a Stripe restricted key (starts with rk_) with read-only access to Charges. Never a secret sk_ key.' };
  p.pulse = { ...(p.pulse || {}), stripe: vault.encrypt(key) }; store.save(); return { ok: true };
}

async function readStripe(p) {
  const key = vault.decrypt(p.pulse.stripe);
  const since = (d) => Math.floor((Date.now() - d * 864e5) / 1000);
  const sum = { today: 0, '7d': 0, '30d': 0 }; const cnt = { today: 0, '7d': 0, '30d': 0 }; let currency = 'usd';
  const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
  let after = ''; let pages = 0;
  do {
    const r = await fetch(`https://api.stripe.com/v1/charges?limit=100&created[gte]=${since(30)}${after ? '&starting_after=' + after : ''}`, { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('Stripe answered ' + r.status);
    const j = await r.json();
    for (const c of j.data || []) {
      if (!c.paid || c.refunded || c.status !== 'succeeded') continue;
      const amt = (c.amount - (c.amount_refunded || 0)) / 100; currency = c.currency || currency;
      const t = c.created * 1000;
      sum['30d'] += amt; cnt['30d']++;
      if (t >= Date.now() - 7 * 864e5) { sum['7d'] += amt; cnt['7d']++; }
      if (t >= startToday.getTime()) { sum.today += amt; cnt.today++; }
    }
    after = j.has_more && j.data.length ? j.data[j.data.length - 1].id : ''; pages++;
  } while (after && pages < 20);
  for (const k of Object.keys(sum)) sum[k] = Math.round(sum[k] * 100) / 100;
  return { revenue: { ...sum, currency: currency.toUpperCase() }, orders: cnt };
}

// Read the numbers now (Pulse endpoint and/or Stripe).
export async function read(p) {
  const pl = p.pulse || {}; if (!pl.key && !pl.stripe) return { error: 'Not set up.' };
  let metrics = {}, notes = [], error = '';
  if (pl.key && pl.url) {
    try {
      const u = /\/api\/milo-pulse$/.test(pl.url) ? pl.url : pl.url + '/api/milo-pulse';
      const r = await fetch(u, { headers: { Authorization: 'Bearer ' + keyFor(p) }, signal: AbortSignal.timeout(15000), redirect: 'error' });
      if (!r.ok) throw new Error(r.status === 401 ? 'The app didn’t accept the key. Is MILO_PULSE_KEY set on the host?' : r.status === 404 ? 'The app doesn’t have the Pulse endpoint yet.' : 'The app answered ' + r.status);
      const j = await r.json(); metrics = j && typeof j.metrics === 'object' ? j.metrics : {}; notes = Array.isArray(j.notes) ? j.notes.slice(0, 5).map(String) : [];
    } catch (e) { error = e.message; }
  }
  if (pl.stripe) { try { const s = await readStripe(p); metrics = { ...metrics, ...s }; } catch (e) { error = (error ? error + ' ' : '') + 'Stripe: ' + e.message; } }
  pl.last = { metrics, notes }; pl.lastAt = new Date().toISOString(); pl.error = error;
  const day = pl.lastAt.slice(0, 10); pl.history = (pl.history || []).filter((h) => h.day !== day); pl.history.push({ day, metrics }); pl.history = pl.history.slice(-90);
  p.pulse = pl; store.save();
  if (error) problems.record(p.userId, { area: 'Live numbers', title: `${p.name}: couldn’t read the live numbers`, error, go: 'project/' + p.id + '/pulse', key: 'pulse:' + p.id });
  return { ok: !error || Object.keys(metrics).length > 0, error, ...view(p) };
}

// One line of the latest numbers, for briefings.
export function summary(p) {
  const m = p.pulse && p.pulse.last && p.pulse.last.metrics; if (!m || !Object.keys(m).length) return '';
  const f = (k, lbl) => m[k] ? `${lbl} ${m[k].today ?? '?'} today / ${m[k]['7d'] ?? '?'} this week${k === 'revenue' && m[k].currency ? ' ' + m[k].currency : ''}` : '';
  return [f('revenue', 'sales'), f('orders', 'orders'), f('visitors', 'visitors'), f('signups', 'sign-ups'), f('errors', 'errors')].filter(Boolean).join(', ') + (p.pulse.lastAt ? ` (as of ${new Date(p.pulse.lastAt).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })})` : '');
}

export function start() {
  const tick = async () => { for (const p of store.get().projects) if (!p.archived && p.pulse && (p.pulse.key && p.pulse.url || p.pulse.stripe)) { try { await read(p); } catch {} } };
  setTimeout(tick, 60000); setInterval(tick, 4 * 3600e3);
}
