// Suggestions. Every Milo can send a suggestion (an idea, a problem, something they love) to the Milo owner.
// The owner's Milo is the first Milo ever started: it claims ownership once with a random key that never
// leaves that computer (only its fingerprint is stored online). Only the owner's Milo can read suggestions.
// Suggestions go through Milo's relay (Supabase). Senders are anonymous unless they add their name.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as store from './store.js';
import { RELAY } from './config.js';
import * as events from './events.js';

const KEY = () => path.join(store.dataDir(), 'owner.key');
const rpc = async (fn, args) => {
  const r = await fetch(`${RELAY.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: RELAY.key, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(15000) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  if (!r.ok) throw new Error((j && (j.message || j.hint)) || 'The suggestion box answered ' + r.status);
  return j;
};
const set = () => store.get().settings;
export function installId() { const s = set(); if (!s.installId) { s.installId = crypto.randomBytes(12).toString('hex'); store.save(); } return s.installId; }
const ownerKey = () => { try { return fs.readFileSync(KEY(), 'utf8').trim(); } catch { return ''; } };
export const isOwner = () => !!set().owner && !!ownerKey();

// On start: the very first Milo claims ownership; every later Milo learns it isn't the owner and never asks again.
export async function start() {
  if (process.env.MILO_NO_OWNER) return;
  const s = set();
  try {
    let key = ownerKey();
    if (!key) {
      if (s.ownerTried) return;
      key = crypto.randomBytes(36).toString('base64url');
      fs.writeFileSync(KEY(), key, { mode: 0o600 });
    }
    const mine = await rpc('milo_claim_owner', { p_key: key });
    if (mine === true) { if (!s.owner) { s.owner = { at: new Date().toISOString() }; store.save(); } }
    else { try { fs.unlinkSync(KEY()); } catch {} s.owner = null; s.ownerTried = true; store.save(); }
  } catch { /* offline: try again next start */ }
}

const kinds = ['idea', 'problem', 'love', 'other'];
export async function send(userId, b) {
  const body = String(b.text || '').trim();
  if (body.length < 3) return { error: 'Write a little more.' };
  if (body.length > 4000) return { error: 'Keep it under 4,000 characters.' };
  const kind = kinds.includes(b.kind) ? b.kind : 'idea';
  const name = b.anonymous ? '' : String(b.name || '').slice(0, 80);
  try { await rpc('milo_suggest', { p_from_id: installId(), p_from_name: name, p_kind: kind, p_body: body, p_version: String(b.version || '').slice(0, 20) }); }
  catch (e) { return { error: /fetch failed|ENOTFOUND|timeout/i.test(e.message) ? 'Couldn’t reach the suggestion box. Check your internet and try again.' : e.message }; }
  const db = store.get(); db.sentSuggestions = db.sentSuggestions || [];
  db.sentSuggestions.unshift({ userId, kind, text: body, at: new Date().toISOString() }); db.sentSuggestions = db.sentSuggestions.slice(0, 100); store.save();
  return { ok: true };
}
export const sent = (userId) => (store.get().sentSuggestions || []).filter((x) => x.userId === userId);

let seen = 0;
export async function inbox() {
  if (!isOwner()) return { error: 'Only the owner’s Milo can read suggestions.' };
  const list = await rpc('milo_owner_suggestions', { p_key: ownerKey() });
  return { list: (list || []).map((x) => ({ id: x.id, at: x.created_at, from: x.from_name || 'Someone (anonymous)', fromId: String(x.from_id || '').slice(0, 6), kind: x.kind, text: x.body, version: x.version, status: x.status })) };
}
export async function mark(id, status) {
  if (!isOwner()) return { error: 'Not the owner.' };
  if (!['new', 'read', 'planned', 'done', 'dismissed'].includes(status)) return { error: 'Unknown status.' };
  await rpc('milo_owner_mark', { p_key: ownerKey(), p_id: Number(id), p_status: status }); return { ok: true };
}

// Owner only: check for new suggestions every 30 minutes and say so.
export function watch() {
  const tick = async () => {
    if (!isOwner()) return;
    try {
      const r = await inbox(); const fresh = (r.list || []).filter((x) => x.status === 'new');
      if (fresh.length && fresh.length !== seen) {
        const admin = store.get().users.find((u) => u.role === 'admin');
        if (admin) events.emit(admin.id, 'notice', { kind: 'suggestions', text: `${fresh.length} new suggestion${fresh.length === 1 ? '' : 's'} from other Milos.`, go: 'suggestions' });
      }
      seen = fresh.length;
    } catch {}
  };
  setTimeout(tick, 20000); setInterval(tick, 30 * 60000);
}
