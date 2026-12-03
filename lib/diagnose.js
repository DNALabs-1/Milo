// "Run a diagnostic": checks every AI, connector and the parts Milo depends on, and says what to fix.
// Read-only and cheap: it looks things up and asks each API key's service for its model list. It never
// runs a paid AI job.
import fs from 'node:fs';
import * as store from './store.js';
import * as engines from './engines.js';
import * as installer from './installer.js';
import * as vault from './vault.js';
import * as local from './local.js';
import * as connections from './connections.js';
import * as relay from './relay.js';
import * as updater from './updater.js';
import * as sys from './system.js';

export async function run(userId) {
  const out = []; const add = (area, name, state, detail, fix) => out.push({ area, name, state, detail: detail || '', fix: fix || '' });
  const d = engines.detect(true);
  for (const [k, v] of Object.entries(engines.AGENTS)) {
    const c = d[k]; if (!c || !c.installed) continue;
    let signed = null; try { signed = installer.signedIn(k); } catch {}
    if (signed === false) add('AI', v.name, 'warn', 'Installed, but not signed in.', 'settings/engines');
    else add('AI', v.name, 'ok', c.version ? `Ready · ${c.version}` : 'Ready');
  }
  for (const x of d.extras || []) add('AI', x.name, 'ok', 'Found on this computer');
  for (const c of engines.listCustom()) { const cmd = String(c.template || '').split(' ')[0]; add('AI', c.name, sys.which(cmd) ? 'ok' : 'bad', sys.which(cmd) ? 'Ready' : `Can’t find “${cmd}” on this computer.`, 'settings/engines'); }
  const keys = store.get().vault.filter((v) => v.userId === userId);
  await Promise.all(keys.map(async (e) => {
    let r; try { r = await Promise.race([vault.refresh(userId, e.id), new Promise((z) => setTimeout(() => z({ error: 'No answer in 15 seconds.' }), 15000))]); } catch (er) { r = { error: er.message }; }
    if (r.error) add('AI', e.name, 'bad', /401|403|invalid|unauthor/i.test(r.error) ? 'The key was refused. It may have expired or been removed.' : r.error, 'settings/engines');
    else add('AI', e.name, 'ok', `Key works · ${(r.entry.models || []).length} models`);
  }));
  try { const ls = await local.status(); if (ls.installed) add('AI', 'Local models (Ollama)', ls.running ? 'ok' : 'warn', ls.running ? `${ls.models.length} model${ls.models.length === 1 ? '' : 's'} ready` : 'Installed but not running. Open Ollama.', 'settings/local'); } catch {}
  if (!out.some((x) => x.area === 'AI')) add('AI', 'Your AIs', 'bad', 'No AI is connected yet.', 'settings/engines');

  const cv = connections.view();
  for (const c of cv.connections) {
    const res = Object.entries(c.results || {}); const bad = res.filter(([, v]) => v !== 'ok' && v !== true && !(v && v.ok));
    if (!res.length) add('Connector', c.name, 'warn', 'Not added to any AI yet.', 'settings/connections');
    else if (bad.length) add('Connector', c.name, 'warn', `Didn’t connect to ${bad.map(([a]) => a).join(', ')}: ${String(bad[0][1]).slice(0, 120)}`, 'settings/connections');
    else add('Connector', c.name, 'ok', `Connected to ${res.map(([a]) => a).join(', ')}`);
    if (c.signIn) add('Connector', c.name, 'warn', 'Needs you to sign in.', 'settings/connections');
  }
  if (cv.connections.length && !cv.tools.npx) add('Connector', 'npx', 'warn', 'Some connectors need Node’s npx, which Milo can’t find.', 'settings/connections');

  const folders = store.get().folders.filter((f) => f.userId === userId && f.access !== 'off');
  for (const f of folders) { let ok = true; try { fs.accessSync(f.path, f.access === 'rw' ? fs.constants.W_OK : fs.constants.R_OK); } catch { ok = false; } if (!ok) add('Folder', f.name, 'bad', `Milo can’t ${f.access === 'rw' ? 'write to' : 'read'} ${f.path}. It may have moved.`, 'settings/files'); }
  if (!folders.some((f) => f.access === 'rw')) add('Folder', 'A folder to work in', 'warn', 'Milo has no folder it can save work to.', 'settings/files');

  const r = relay.status(); if (r.enabled) add('Phone', 'Phone access', r.connected ? 'ok' : 'warn', r.connected ? 'Connected to the relay' : (r.error || 'Not connected to the relay right now. It keeps retrying.'), 'settings/phone');
  try { const u = await updater.check(); add('Milo', 'Updates', u.latest ? 'warn' : u.error ? 'warn' : 'ok', u.latest ? `Milo ${u.latest} is ready to install.` : u.error ? `Couldn’t check: ${u.error}` : `Up to date (${u.current})`, u.latest ? 'update' : ''); } catch {}
  const probs = (store.get().problems || []).filter((p) => p.userId === userId && p.status === 'open').length;
  if (probs) add('Milo', 'Problems', 'warn', `${probs} open problem${probs === 1 ? '' : 's'} Milo noticed.`, 'settings/problems');
  const order = { bad: 0, warn: 1, ok: 2 };
  out.sort((a, b) => order[a.state] - order[b.state]);
  return { at: new Date().toISOString(), items: out, bad: out.filter((x) => x.state === 'bad').length, warn: out.filter((x) => x.state === 'warn').length, ok: out.filter((x) => x.state === 'ok').length };
}
