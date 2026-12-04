// "Set it up for me": make the person's own relay on their own free Supabase account, so their phone and
// Cowork don't go through anyone else's. They paste a Supabase access token once; Milo uses it only for
// these few calls and never saves it.
//   1. find their organization  2. reuse or create a free project called "milo-relay"
//   3. wait until it's running  4. read its publishable key  5. test it  6. switch to it
import crypto from 'node:crypto';
import * as relay from './relay.js';
import * as store from './store.js';
import * as events from './events.js';
import { RELAY } from './config.js';

const API = process.env.MILO_SUPABASE_API || 'https://api.supabase.com/v1'; // the variable is only for Milo's own tests
const NAME = 'milo-relay';
let job = { busy: false, step: '', error: '', done: false };
export const status = () => job;

async function call(token, method, p, body) {
  const r = await fetch(API + p, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  if (!r.ok) { const e = new Error((j && (j.message || j.error)) || t.slice(0, 200) || 'HTTP ' + r.status); e.status = r.status; throw e; }
  return j;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- "Connect Supabase": sign in on supabase.com and press Approve, nothing to copy ----------
const pend = new Map(); // state -> { verifier, userId, at, onSwitched }
export async function oauthInfo() {
  try { const r = await fetch(RELAY.web + '/api/supa-config', { signal: AbortSignal.timeout(10000) }); const j = await r.json(); return { enabled: !!j.enabled, clientId: String(j.clientId || '') }; } catch { return { enabled: false }; }
}
export async function oauthBegin(userId, port, onSwitched) {
  const c = await oauthInfo(); if (!c.enabled) return { error: 'One-click Supabase isn’t switched on yet. Use the access token way for now.' };
  const verifier = crypto.randomBytes(48).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = `${port}.${crypto.randomBytes(18).toString('base64url')}`;
  for (const [k, v] of pend) if (Date.now() - v.at > 15 * 60e3) pend.delete(k);
  pend.set(state, { verifier, userId, at: Date.now(), onSwitched });
  const q = new URLSearchParams({ client_id: c.clientId, redirect_uri: RELAY.web + '/api/supa-callback', response_type: 'code', state, code_challenge: challenge, code_challenge_method: 'S256' });
  return { url: 'https://api.supabase.com/v1/oauth/authorize?' + q };
}
// The browser comes back here (through Milo's website) with a one-time code.
export async function oauthFinish(code, state) {
  const p = pend.get(String(state || '')); if (!p || Date.now() - p.at > 15 * 60e3) return { error: 'That sign-in expired. Go back to Milo and press Connect Supabase again.' };
  pend.delete(state);
  let tok;
  try {
    const r = await fetch(RELAY.web + '/api/supa-token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, code_verifier: p.verifier }), signal: AbortSignal.timeout(20000) });
    const j = await r.json(); if (!r.ok || !j.access_token) return { error: j.error || 'Supabase didn’t accept the sign-in.' }; tok = j.access_token;
  } catch { return { error: 'Couldn’t reach Milo’s website to finish signing in. Check your internet and try again.' }; }
  return begin(p.userId, tok, regionGuess(), p.onSwitched);
}
export const regionGuess = () => { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; return /^Europe|^Africa/.test(tz) ? 'emea' : /^Asia|^Australia|^Pacific/.test(tz) ? 'apac' : 'americas'; };

export function start(userId, body, onSwitched) {
  const token = String(body.token || '').trim();
  if (!/^sbp_[A-Za-z0-9_]{20,}$/.test(token) && !body.oauth) return { error: 'That doesn’t look like a Supabase access token. It starts with “sbp_”.' };
  return begin(userId, token, ['americas', 'emea', 'apac'].includes(body.region) ? body.region : regionGuess(), onSwitched);
}
function begin(userId, token, region, onSwitched) {
  if (job.busy) return { error: 'Already setting it up.' };
  job = { busy: true, step: 'Signing in to Supabase…', error: '', done: false };
  run(userId, token, region, onSwitched).catch((e) => { job = { busy: false, step: '', error: friendly(e), done: false }; events.emit(userId, 'relay-setup', job); });
  return { ok: true };
}
function friendly(e) {
  if (e.status === 401) return 'Supabase didn’t accept that token. Make a new one and paste it again.';
  if (e.status === 402 || /limit|maximum|free project/i.test(e.message)) return 'Your Supabase account already has its 2 free projects. Pause or delete one at supabase.com, or use one you have with “Enter it myself”.';
  if (e.name === 'TimeoutError') return 'Supabase took too long to answer. Try again in a minute.';
  return 'Supabase said: ' + e.message;
}
async function run(userId, token, region, onSwitched) {
  const say = (s) => { job.step = s; events.emit(userId, 'relay-setup', job); };
  const orgs = await call(token, 'GET', '/organizations');
  if (!Array.isArray(orgs) || !orgs.length) throw new Error('Your Supabase account has no organization yet. Open supabase.com, make one (it asks when you first sign in), then try again.');
  const projects = await call(token, 'GET', '/projects');
  let p = (projects || []).find((x) => x.name === NAME);
  if (p && /INACTIVE|PAUSED/i.test(p.status || '')) { say('Waking up your relay…'); await call(token, 'POST', `/projects/${p.ref}/restore`, {}); }
  if (!p) {
    say('Making your relay (a free Supabase project)…');
    const org = orgs[0];
    p = await call(token, 'POST', '/projects', { name: NAME, organization_slug: org.slug || org.id, db_pass: crypto.randomBytes(24).toString('base64url'), region_selection: { type: 'smartGroup', code: region } });
  }
  const ref = p.ref || p.id;
  say('Starting it up. This takes a minute or two…');
  for (let i = 0; ; i++) {
    const x = await call(token, 'GET', '/projects/' + ref).catch(() => ({}));
    if (x.status === 'ACTIVE_HEALTHY') break;
    if (i > 100) throw new Error('Your relay is taking unusually long to start. Try again in a few minutes; Milo will pick up where it left off.');
    await wait(4000);
  }
  say('Getting its key…');
  const keys = await call(token, 'GET', `/projects/${ref}/api-keys?reveal=true`);
  const k = (keys || []).find((x) => x.type === 'publishable') || (keys || []).find((x) => x.name === 'anon');
  if (!k || !k.api_key) throw new Error('Couldn’t find the relay’s publishable key.');
  const url = process.env.MILO_SUPABASE_API && process.env.MILO_SUPABASE_TEST_RELAY ? process.env.MILO_SUPABASE_TEST_RELAY : `https://${ref}.supabase.co`;
  say('Testing it…');
  let t = {}; for (let i = 0; i < 12; i++) { t = await relay.test(url, k.api_key); if (t.ok) break; await wait(5000); }
  if (!t.ok) throw new Error(t.error || 'The relay didn’t answer yet. Try again in a minute.');
  relay.setOwn({ url, key: k.api_key });
  store.log(userId, 'phone', 'Set up your own relay on Supabase');
  job = { busy: false, step: '', error: '', done: true, url };
  events.emit(userId, 'relay-setup', job);
  if (onSwitched) onSwitched();
}
