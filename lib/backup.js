// Daily backups of Milo's data: your projects, chats, settings, keys (still locked the way Milo stores them)
// and everything else in Milo's data file. One copy a day, the last 7 days kept, all on this computer in
// Milo's data folder. Restoring first saves a copy of how things are now, so a restore can be undone too.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';

const DIR = () => path.join(store.dataDir(), 'backups');
const KEEP = 7;
const day = (d = new Date()) => d.toISOString().slice(0, 10);

export function list() {
  let out = [];
  try { out = fs.readdirSync(DIR()).filter((f) => /^milo-[\d-]+(-before-restore-\d+)?\.json$/.test(f)).map((f) => { const st = fs.statSync(path.join(DIR(), f)); return { file: f, at: st.mtime.toISOString(), size: st.size, kind: f.includes('before-restore') ? 'before-restore' : 'daily' }; }); } catch {}
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export function make(kind = 'daily') {
  fs.mkdirSync(DIR(), { recursive: true });
  store.saveNow();
  const name = kind === 'daily' ? `milo-${day()}.json` : `milo-${day()}-before-restore-${Date.now()}.json`;
  const to = path.join(DIR(), name);
  fs.copyFileSync(path.join(store.dataDir(), 'store.json'), to + '.tmp'); fs.renameSync(to + '.tmp', to);
  try { fs.chmodSync(to, 0o600); } catch {}
  // keep the newest 7 daily copies and the newest 3 "before restore" copies
  const all = list(); for (const [k, n] of [['daily', KEEP], ['before-restore', 3]]) for (const b of all.filter((x) => x.kind === k).slice(n)) { try { fs.rmSync(path.join(DIR(), b.file), { force: true }); } catch {} }
  return { file: name };
}

// Put a backup back. The current data is saved first, then Milo restarts with the backup.
export function restore(file) {
  if (!/^milo-[\w-]+\.json$/.test(String(file))) return { error: 'That isn’t one of Milo’s backups.' };
  const f = path.join(DIR(), file); if (!fs.existsSync(f)) return { error: 'That backup isn’t there anymore.' };
  let data; try { data = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return { error: 'That backup can’t be read.' }; }
  if (!data || !Array.isArray(data.users)) return { error: 'That backup doesn’t look like Milo’s data.' };
  make('before-restore');
  store.replace(data);
  return { ok: true };
}

export function start() {
  const tick = () => { try { if (!list().some((b) => b.kind === 'daily' && b.file === `milo-${day()}.json`)) make('daily'); } catch (e) { console.error('Backup:', e.message); } };
  setTimeout(tick, 60000); setInterval(tick, 3 * 3600e3);
}
