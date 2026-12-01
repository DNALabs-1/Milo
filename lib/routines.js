// Routines: run a project's whole workflow again on a schedule (every hour, every day, weekdays, or one day a week).
// Each run starts every step fresh, so "You approve" steps ask again, and reports land in the project as usual.
import * as store from './store.js';
import * as projects from './projects.js';
import * as events from './events.js';

export const EVERY = { hour: 'Every hour', day: 'Every day', weekdays: 'Every weekday', week: 'Once a week' };
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Only the computer that holds a project may run its routines (see sync.js). Set by sync.
let gate = () => ({ ok: true });
export function setGate(fn) { gate = fn; }

export function nextRun(r, from = new Date()) {
  const [h, m] = String(r.time || '09:00').split(':').map((x) => Number(x) || 0);
  if (r.every === 'hour') {
    const d = new Date(from); d.setSeconds(0, 0); d.setMinutes(m);
    if (d <= from) d.setHours(d.getHours() + 1);
    return d;
  }
  for (let i = 0; i < 9; i++) {
    const d = new Date(from); d.setDate(d.getDate() + i); d.setHours(h, m, 0, 0);
    if (d <= from) continue;
    const wd = d.getDay();
    if (r.every === 'weekdays' && (wd === 0 || wd === 6)) continue;
    if (r.every === 'week' && wd !== Number(r.day ?? 1)) continue;
    return d;
  }
  return new Date(from.getTime() + 86400000);
}

function clean(body, old = {}) {
  const every = EVERY[body.every] ? body.every : old.every || 'day';
  const time = /^\d{1,2}:\d{2}$/.test(String(body.time || '')) ? String(body.time).padStart(5, '0') : old.time || '09:00';
  const day = Math.max(0, Math.min(6, Number(body.day ?? old.day ?? 1)));
  const name = String(body.name ?? old.name ?? '').trim().slice(0, 80) || `${EVERY[every]}${every === 'hour' ? '' : ' at ' + time}`;
  const enabled = 'enabled' in body ? !!body.enabled : old.enabled ?? true;
  return { every, time, day, name, enabled };
}

export function list(userId, pid) {
  const p = projects.get(userId, pid); if (!p) return null;
  return (p.routines || []).map((r) => ({ ...r, label: describe(r) }));
}
export function describe(r) {
  if (r.every === 'hour') return `Every hour at :${String(r.time || '09:00').split(':')[1] || '00'}`;
  if (r.every === 'week') return `Every ${DAYS[r.day ?? 1]} at ${r.time}`;
  return `${EVERY[r.every]} at ${r.time}`;
}

export function save(userId, pid, body, rid) {
  const p = projects.get(userId, pid); if (!p) return { error: 'Project not found.' };
  if (!p.tasks.length) return { error: 'Add some steps to this project’s workflow first.' };
  p.routines = p.routines || [];
  let r = rid ? p.routines.find((x) => x.id === rid) : null;
  if (rid && !r) return { error: 'Routine not found.' };
  if (!r) { if (p.routines.length >= 10) return { error: 'A project can have up to 10 routines.' }; r = { id: store.id('rt_'), createdAt: new Date().toISOString() }; p.routines.push(r); }
  Object.assign(r, clean(body, r));
  r.next = r.enabled ? nextRun(r).toISOString() : null;
  store.log(userId, 'routine', `${p.name}: ${rid ? 'changed' : 'added'} routine “${r.name}” (${describe(r)})`);
  store.save(); events.emit(userId, 'project', { id: p.id });
  return { routine: r };
}

export function remove(userId, pid, rid) {
  const p = projects.get(userId, pid); if (!p) return { error: 'Project not found.' };
  p.routines = (p.routines || []).filter((r) => r.id !== rid);
  store.save(); events.emit(userId, 'project', { id: p.id });
  return { ok: true };
}

function fire(p, r, manual) {
  const at = new Date().toISOString();
  const g = gate(p);
  if (!g.ok) { r.last = { at, result: 'skipped', note: g.note }; return r.last; }
  if (p.tasks.some((t) => ['running', 'queued'].includes(t.status))) { r.last = { at, result: 'skipped', note: 'The last run was still going, so this one was skipped.' }; return r.last; }
  for (const t of p.tasks) { t.status = 'todo'; delete t.runId; delete t.askedAt; }
  const res = projects.runWorkflow(p.userId, p.id);
  r.last = res.error ? { at, result: 'failed', note: res.error } : { at, result: 'started', note: `${res.started} step${res.started === 1 ? '' : 's'} started${res.errors.length ? ` · ${res.errors.length} couldn’t start` : ''}` };
  store.log(p.userId, 'routine', `${p.name}: ${manual ? 'ran' : 'routine'} “${r.name}” · ${r.last.note}`);
  events.emit(p.userId, 'routine', { projectId: p.id, project: p.name, routine: r.name, ...r.last });
  return r.last;
}

export function runNow(userId, pid, rid) {
  const p = projects.get(userId, pid); if (!p) return { error: 'Project not found.' };
  const r = (p.routines || []).find((x) => x.id === rid); if (!r) return { error: 'Routine not found.' };
  const last = fire(p, r, true);
  store.save(); events.emit(userId, 'project', { id: p.id });
  return last.result === 'started' ? { ok: true, last } : { error: last.note };
}

// Called every 30 seconds by the server.
export function tick(now = new Date()) {
  let changed = false;
  for (const p of store.get().projects) {
    if (p.archived || !p.routines) continue;
    for (const r of p.routines) {
      if (!r.enabled) continue;
      if (!r.next) { r.next = nextRun(r, now).toISOString(); changed = true; continue; }
      if (new Date(r.next) > now) continue;
      // missed by more than 6 hours (computer was off): skip it rather than running stale work
      if (now - new Date(r.next) > 6 * 3600e3) r.last = { at: now.toISOString(), result: 'skipped', note: 'Milo was off at that time.' };
      else fire(p, r, false);
      r.next = nextRun(r, now).toISOString(); changed = true;
      events.emit(p.userId, 'project', { id: p.id });
    }
  }
  if (changed) store.save();
}
