// Accounts live only on this computer: email + password. No codes, no server.
// The first account created becomes the admin.
import crypto from 'node:crypto';
import * as store from './store.js';

const CODE_TTL = 10 * 60 * 1000;
const SESSION_TTL = 365 * 24 * 60 * 60 * 1000; // a year, and every use pushes it out again: you stay signed in until you sign out

function hash(pw, salt = crypto.randomBytes(16).toString('hex')) {
  const h = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${h}`;
}
function check(pw, stored) {
  if (!stored) return false;
  const [salt, h] = stored.split(':');
  const test = crypto.scryptSync(pw, salt, 64);
  return crypto.timingSafeEqual(test, Buffer.from(h, 'hex'));
}
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const normEmail = (e) => String(e || '').trim().toLowerCase();
export const validEmail = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

export function publicUser(u) {
  if (!u) return null;
  const p = store.get().profiles[u.id] || {};
  return { id: u.id, email: u.email, role: u.role, name: p.name || '', onboarded: !!p.onboarded, needsPassword: !u.password, prefs: p.prefs || {}, setup: p.setup || null };
}

export function startCode(email, invite) {
  const db = store.get();
  email = normEmail(email);
  if (!validEmail(email)) return { error: 'Enter a valid email address.' };
  const existing = db.users.find((u) => u.email === email);
  if (existing && existing.password) return { error: 'That email already has an account. Sign in instead.' };
  if (db.users.length > 0 && !existing) return { error: 'This Milo already belongs to someone. Each person downloads their own Milo; to work together, use Cowork.' };
  if (false) {
    const mode = db.settings.registration;
    if (mode === 'closed') return { error: 'Sign-ups are closed on this Milo.' };
    if (mode === 'invite') {
      const inv = db.invites.find((i) => i.code === String(invite || '').trim().toUpperCase() && !i.usedBy);
      if (!inv) return { error: 'Sign-ups need an invite code on this Milo.', needInvite: true };
    }
  }
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  db.codes = db.codes.filter((c) => c.email !== email && c.expires > Date.now());
  db.codes.push({ email, hash: sha(email + code), expires: Date.now() + CODE_TTL, tries: 0, invite: invite ? String(invite).trim().toUpperCase() : '' });
  store.save();
  return { code, email };
}

export function register(email, pw, invite) {
  const db = store.get();
  email = normEmail(email);
  if (!validEmail(email)) return { error: 'Enter a valid email address.' };
  if (String(pw || '').length < 8) return { error: 'Use at least 8 characters for your password.' };
  if (db.users.some((u) => u.email === email)) return { error: 'That email already has an account here. Sign in instead.' };
  const first = db.users.length === 0;
  let inv = null;
  if (!first) return { error: 'This Milo already belongs to someone. Each person downloads their own Milo; to work together, use Cowork.' };
  if (false) {
    const mode = db.settings.registration;
    if (mode === 'closed') return { error: 'New accounts are turned off on this Milo.' };
    if (mode === 'invite') {
      inv = db.invites.find((i) => i.code === String(invite || '').trim().toUpperCase() && !i.usedBy);
      if (!inv) return { error: 'New accounts need an invite code from the admin.', needInvite: true };
    }
  }
  const user = { id: store.id('u_'), email, role: first ? 'admin' : 'member', verified: false, password: hash(pw), disabled: false, createdAt: new Date().toISOString(), lastLogin: new Date().toISOString() };
  db.users.push(user);
  if (inv) inv.usedBy = user.id;
  store.log(user.id, 'auth', `Account created${first ? ' (admin)' : ''}: ${email}`);
  store.save();
  return { user };
}

export function verifyCode(email, code) {
  const db = store.get();
  email = normEmail(email);
  const rec = db.codes.find((c) => c.email === email && c.expires > Date.now());
  if (!rec) return { error: 'That code expired. Send a new one.' };
  rec.tries++;
  if (rec.tries > 5) { db.codes = db.codes.filter((c) => c !== rec); store.save(); return { error: 'Too many tries. Send a new code.' }; }
  if (sha(email + String(code).trim()) !== rec.hash) { store.save(); return { error: 'That code doesn’t match.' }; }
  db.codes = db.codes.filter((c) => c !== rec);
  let user = db.users.find((u) => u.email === email);
  if (!user) {
    const first = db.users.length === 0;
    user = { id: store.id('u_'), email, role: first ? 'admin' : 'member', verified: true, password: '', disabled: false, createdAt: new Date().toISOString(), lastLogin: null };
    db.users.push(user);
    if (rec.invite) { const inv = db.invites.find((i) => i.code === rec.invite); if (inv) inv.usedBy = user.id; }
    store.log(user.id, 'auth', `Account created${first ? ' (admin)' : ''}: ${email}`);
  }
  store.save();
  return { user };
}

export function setPassword(user, pw) {
  if (String(pw || '').length < 8) return { error: 'Use at least 8 characters.' };
  user.password = hash(pw);
  store.save();
  return { ok: true };
}

export function login(email, pw) {
  const db = store.get();
  const user = db.users.find((u) => u.email === normEmail(email));
  if (!user || !check(String(pw || ''), user.password)) return { error: 'Email or password is wrong.' };
  if (user.disabled) return { error: 'This account is turned off. Ask your admin.' };
  return { user };
}

export function createSession(user) {
  const db = store.get();
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions = db.sessions.filter((s) => s.expires > Date.now());
  db.sessions.push({ hash: sha(token), userId: user.id, expires: Date.now() + SESSION_TTL });
  user.lastLogin = new Date().toISOString();
  store.save();
  return token;
}

export function userFromToken(token) {
  if (!token) return null;
  const db = store.get();
  const s = db.sessions.find((x) => x.hash === sha(token) && x.expires > Date.now());
  if (!s) return null;
  if (s.expires - Date.now() < SESSION_TTL - 864e5) { s.expires = Date.now() + SESSION_TTL; store.save(); } // keep it fresh while it's used
  const u = db.users.find((x) => x.id === s.userId);
  return u && !u.disabled ? u : null;
}

export function endSession(token) {
  const db = store.get();
  db.sessions = db.sessions.filter((s) => s.hash !== sha(token));
  store.save();
}

export function changePassword(user, oldPw, newPw) {
  if (user.password && !check(String(oldPw || ''), user.password)) return { error: 'Current password is wrong.' };
  return setPassword(user, newPw);
}
