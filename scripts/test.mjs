// Milo's release check. Runs before every build: if anything here fails, the build stops and nothing ships.
//  1. every code file parses
//  2. a fresh Milo starts on a throwaway data folder, and the main things work through its API
//  3. if Playwright is installed, every screen opens on a desktop and a phone size with no errors
// Usage: node scripts/test.mjs [--no-screens]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fails = []; let passes = 0;
const check = (name, okv, info = '') => { if (okv) passes++; else fails.push(name + (info ? ': ' + info : '')); };

// 1. syntax
const files = [];
const walk = (d) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (n === 'node_modules' || n.startsWith('.')) continue; if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(m?js)$/.test(n)) files.push(p); } };
for (const d of ['lib', 'public', 'desktop', 'scripts']) if (fs.existsSync(path.join(ROOT, d))) walk(path.join(ROOT, d));
files.push(path.join(ROOT, 'server.js'));
for (const f of files) { const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' }); check('parses ' + path.relative(ROOT, f), r.status === 0, (r.stderr || '').split('\n').slice(0, 4).join(' ')); }
for (const f of ['release-notes.json', 'package.json']) { try { JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); passes++; } catch (e) { fails.push(f + ' is not valid JSON: ' + e.message); } }

// 2. API flows on a fresh Milo
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'milo-test-'));
// a folder of the person's own (Milo rightly refuses system temp folders like /var/folders on a Mac)
const WORK = fs.mkdtempSync(path.join(os.homedir(), '.milo-test-work-'));
const PORT = 4700 + Math.floor(Math.random() * 80);
const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, MILO_DATA: DATA, MILO_PORT: String(PORT), MILO_NO_OWNER: '1', MILO_NO_OPEN: '1', MILO_TEST: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ck = '';
async function api(u, m = 'GET', b) {
  const r = await fetch(`http://127.0.0.1:${PORT}${u}`, { method: m, headers: { 'content-type': 'application/json', 'x-milo': '1', cookie: ck }, body: b ? JSON.stringify(b) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0];
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) throw new Error(`${m} ${u} → ${r.status} ${typeof j === 'object' ? j.error || '' : String(j).slice(0, 80)}`);
  return j;
}
const step = async (name, fn) => { try { const v = await fn(); check(name, v !== false); return v; } catch (e) { fails.push(name + ': ' + e.message); return null; } };

try {
  let up = false; for (let i = 0; i < 60 && !up; i++) { await wait(250); try { up = (await fetch(`http://127.0.0.1:${PORT}/api/health`)).status < 500; } catch {} }
  check('server starts', up, log.slice(-400));
  if (up) {
    await step('create the first account', () => api('/api/auth/register', 'POST', { email: 'test@example.com', password: 'test-pass-12345' }));
    await step('signed in', async () => { const st = await api('/api/state'); return !!(st.user || st.me); });
    await step('add a folder', () => api('/api/folders', 'POST', { path: WORK, access: 'rw' }));
    const pr = await step('make a project', () => api('/api/projects', 'POST', { name: 'Test project', parent: WORK }));
    if (pr && pr.id) {
      await step('add a task', () => api(`/api/projects/${pr.id}/tasks`, 'POST', { title: 'First step', kind: 'approve' }));
      await step('open the project', async () => (await api('/api/projects/' + pr.id)).project.tasks.length === 1);
      await step('project memory file made', async () => { const x = (await api('/api/projects/' + pr.id)).project; return fs.existsSync(path.join(x.dir, '00_brief', 'MEMORY.md')); });
    }
    const br = await step('make a Brain', () => api('/api/brains', 'POST', { name: 'Test brain' }));
    if (br && br.brain) {
      await step('add a note to the Brain', () => api(`/api/brains/${br.brain.id}/sources`, 'POST', { type: 'note', title: 'Water', text: 'Boil water for one minute to make it safe to drink. At high altitude boil it for three minutes.' }));
      await step('search the Brain', async () => { for (let i = 0; i < 20; i++) { const r = await api('/api/brains/search', 'POST', { q: 'boil water', brainId: br.brain.id }); if ((Array.isArray(r) ? r : r.hits || r.results || []).length) return true; await wait(250); } return false; });
    }
    await step('characters list', async () => Array.isArray((await api('/api/characters')).characters));
    await step('cowork state', async () => /^milo1\./.test((await api('/api/cowork')).code || ''));
    await step('quick diagnostic', () => api('/api/diagnose', 'POST', {}));
    await step('full diagnostic', async () => Array.isArray((await api('/api/diagnose', 'POST', { full: true })).groups));
    await step('back up now', () => api('/api/backups', 'POST', {}));
    await step('backups listed', async () => (await api('/api/backups')).backups.length >= 1);
    await step('engines', () => api('/api/engines'));
    await step('update status', () => api('/api/update'));
    await step('memory tidy status', async () => 'on' in (await api('/api/memory')).tidy);
    await step('memory tidy runs', async () => { await api('/api/memory', 'POST', { text: 'Likes coffee' }); await api('/api/memory', 'POST', { text: 'likes  coffee!' }); const r = await api('/api/memory/tidy', 'POST', {}); return r.ok && (await api('/api/memory')).list.filter((x) => /coffee/i.test(x.text)).length === 1; });
    await step('memory tidy undo', async () => { await api('/api/memory/tidy/undo', 'POST', {}); return (await api('/api/memory')).list.filter((x) => /coffee/i.test(x.text)).length === 2; });
    await step('add a computer: code shown', async () => { const x = await api('/api/pair', 'POST'); const ok = x.state === 'waiting' && /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(x.code); await api('/api/pair', 'DELETE'); return ok; });
    await step('AI placement list', async () => { const x = await api('/api/placement'); return Array.isArray(x.models) && Array.isArray(x.gpus) && Array.isArray(x.suggestions); });
    await step('AI placement: model files found by name', async () => { const pl = await import('../lib/placement.js'); return pl.manifestPath('/m', 'qwen3.5:4b').replace(/\\/g, '/').endsWith('manifests/registry.ollama.ai/library/qwen3.5/4b') && pl.manifestPath('/m', 'me/tool:7b').replace(/\\/g, '/').endsWith('registry.ollama.ai/me/tool/7b'); });
    await step('home page loads', async () => (await (await fetch(`http://127.0.0.1:${PORT}/`)).text()).includes('<'));
  }

  // 3. screens
  let pw = null; if (!process.argv.includes('--no-screens')) { try { pw = (await import('node:module')).createRequire(import.meta.url)('playwright'); } catch { try { pw = await import('playwright'); } catch {} } }
  if (up && pw) {
    const { chromium, devices } = pw.default || pw;
    const routes = ['home', 'chats', 'projects', 'automations', 'pods', 'cowork', 'brains', 'minis', 'studio', 'workers', 'reports', 'usage', 'hardware', 'settings', 'settings/account', 'settings/look', 'settings/orb', 'settings/engines', 'settings/phone', 'settings/admin', 'setup/welcome'];
    const b = await chromium.launch();
    for (const [nm, o] of [['desktop', { viewport: { width: 1360, height: 900 } }], ['phone', devices['iPhone 13']]]) {
      const ctx = await b.newContext(o); const p = await ctx.newPage(); const errs = [];
      p.on('pageerror', (e) => errs.push(`${nm} #/${(p.url().split('#/')[1] || '')}: ${e.message}`));
      p.on('response', (r) => { if (r.status() >= 500) errs.push(`${nm} ${r.status()} ${r.url()}`); });
      await ctx.addCookies([{ name: ck.split('=')[0], value: ck.split('=').slice(1).join('='), url: `http://127.0.0.1:${PORT}` }]);
      await p.goto(`http://127.0.0.1:${PORT}/`); await p.evaluate(() => { try { localStorage.setItem('milo.tourDone', 'true'); } catch {} });
      for (const r of routes) {
        await p.goto(`http://127.0.0.1:${PORT}/#/${r}`); await p.waitForTimeout(500);
        const n = await p.evaluate(() => (document.querySelector('main') || document.body).innerText.trim().length);
        check(`${nm} screen ${r} shows something`, n > 4);
      }
      check(`${nm} screens have no errors`, !errs.length, errs.slice(0, 5).join(' | '));
      await ctx.close();
    }
    await b.close();
  } else if (up) console.log('(Playwright not installed: screens skipped)');
} finally {
  try { srv.kill(); } catch {}
  await wait(300);
  for (const d of [DATA, WORK]) { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} }
}

if (fails.length) { console.log(`\n✗ ${fails.length} problem${fails.length > 1 ? 's' : ''} (${passes} checks passed):\n  - ` + fails.join('\n  - ')); process.exit(1); }
console.log(`✓ All ${passes} checks passed.`);
