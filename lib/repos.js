// GitHub repos page.
//  - "Tools & add-ons": repos Milo recommends plus repos the user adds. Install downloads a copy
//    into Milo's repos folder, Update pulls the latest, Remove deletes Milo's copy. This is how
//    people keep track of which repos they're using.
//  - "My repos": repos the user built, read from their GitHub account.
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as sys from './system.js';

export const DIR = path.join(store.dataDir(), 'repos');

import { CATALOG, CATEGORIES } from './catalog.js';
export { CATALOG, CATEGORIES };

const valid = (f) => /^[\w.-]+\/[\w.-]+$/.test(f);
const dirOf = (full) => path.join(DIR, full.replace('/', '__'));
const list = () => { const db = store.get(); if (!db.repos) db.repos = []; return db.repos; };
const git = (args, cwd) => spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, timeout: 600000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });

async function meta(full) {
  try {
    const r = await fetch('https://api.github.com/repos/' + full, { headers: { 'User-Agent': 'Milo', Accept: 'application/vnd.github+json' } });
    if (r.status === 404) return { missing: true };
    if (!r.ok) return {};
    const j = await r.json();
    return { description: j.description || '', stars: j.stargazers_count || 0, license: (j.license && j.license.spdx_id) || '', updated: j.pushed_at || '' };
  } catch { return {}; }
}

function view(userId) {
  const mine = list().filter((x) => x.userId === userId);
  const rows = CATALOG.map((c) => ({ ...c, source: 'milo', ...(mine.find((x) => x.full.toLowerCase() === c.full.toLowerCase()) || {}) }));
  for (const x of mine) if (!CATALOG.some((c) => c.full.toLowerCase() === x.full.toLowerCase())) rows.push({ ...x, source: 'user' });
  return rows.map((r) => ({ ...r, installed: fs.existsSync(path.join(dirOf(r.full), '.git')), dir: dirOf(r.full), busy: busy.has(r.full) }));
}
export const all = view;

const busy = new Set();

export async function add(userId, input) {
  const full = String(input || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
  if (!valid(full)) return { error: 'Use the form owner/name, or paste the GitHub link.' };
  if (list().some((x) => x.userId === userId && x.full.toLowerCase() === full.toLowerCase())) return { error: 'Already on your list.' };
  const m = await meta(full);
  if (m.missing) return { error: 'GitHub can’t find that repo. Check the name (private repos need the GitHub CLI signed in).' };
  list().push({ userId, full, why: m.description || '', ...m, addedAt: new Date().toISOString() });
  store.save();
  return { ok: true };
}

// On/off: downloaded repos that are on are offered to your AIs as tools in every project step.
export function setOn(userId, full, on) {
  const e = list().find((x) => x.userId === userId && x.full === full); if (!e) return { error: 'Not on your list.' };
  e.off = !on; store.save(); return { ok: true };
}
export function enabled(userId) {
  return list().filter((x) => x.userId === userId && !x.off && fs.existsSync(path.join(dirOf(x.full), '.git'))).map((x) => ({ full: x.full, dir: dirOf(x.full), why: x.why || '' }));
}

export function forget(userId, full) {
  const db = store.get(); db.repos = list().filter((x) => !(x.userId === userId && x.full === full)); store.save();
}

export function install(userId, full, onDone) {
  if (!valid(full)) return { error: 'Bad repo name.' };
  if (!sys.which('git')) return { error: 'Install Git first (Settings › Engines › Tools).' };
  if (busy.has(full)) return { error: 'Already working on it.' };
  fs.mkdirSync(DIR, { recursive: true });
  const dir = dirOf(full);
  const updating = fs.existsSync(path.join(dir, '.git'));
  busy.add(full);
  const args = updating ? ['-C', dir, 'pull', '--ff-only'] : ['clone', '--depth', '1', `https://github.com/${full}.git`, dir];
  const ch = spawn('git', args, { windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  let out = '';
  ch.stderr.on('data', (d) => { out += d; }); ch.stdout.on('data', (d) => { out += d; });
  ch.on('close', (code) => {
    busy.delete(full);
    if (!list().some((x) => x.userId === userId && x.full === full)) { const c = CATALOG.find((x) => x.full === full); list().push({ userId, full, why: c ? c.why : '', addedAt: new Date().toISOString() }); }
    const e = list().find((x) => x.userId === userId && x.full === full);
    if (code === 0) { e.installedAt = e.installedAt || new Date().toISOString(); e.pulledAt = new Date().toISOString(); store.log(userId, 'repos', `${updating ? 'Updated' : 'Installed'} ${full}`); }
    store.save();
    if (onDone) onDone({ full, ok: code === 0, error: code === 0 ? '' : out.trim().split('\n').slice(-2).join(' ').slice(0, 300) });
  });
  ch.on('error', (e) => { busy.delete(full); if (onDone) onDone({ full, ok: false, error: e.message }); });
  return { started: true, updating };
}

export function uninstall(userId, full) {
  if (!valid(full)) return { error: 'Bad repo name.' };
  const dir = dirOf(full);
  if (!dir.startsWith(DIR + path.sep)) return { error: 'Bad path.' };
  fs.rmSync(dir, { recursive: true, force: true });
  const e = list().find((x) => x.userId === userId && x.full === full);
  if (e) { delete e.installedAt; delete e.pulledAt; }
  store.log(userId, 'repos', `Removed ${full}`); store.save();
  return { ok: true };
}

// ---------- My repos (ones they built) ----------
export async function mine(userId) {
  const db = store.get();
  const projectRepos = {};
  for (const p of db.projects.filter((x) => x.userId === userId && !x.archived)) {
    const r = git(['remote', 'get-url', 'origin'], p.dir);
    if (r.status === 0) { const m = /github\.com[/:]([\w.-]+\/[\w.-]+?)(\.git)?$/.exec(r.stdout.trim()); if (m) projectRepos[m[1].toLowerCase()] = { id: p.id, name: p.name }; }
  }
  let repos = [], source = '', account = '';
  if (sys.which('gh')) {
    const r = spawnSync('gh', ['repo', 'list', '--limit', '100', '--json', 'nameWithOwner,description,isPrivate,updatedAt,url,primaryLanguage'], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
    if (r.status === 0) {
      try { repos = JSON.parse(r.stdout).map((x) => ({ full: x.nameWithOwner, description: x.description || '', private: x.isPrivate, updated: x.updatedAt, url: x.url, language: x.primaryLanguage ? x.primaryLanguage.name : '' })); source = 'gh'; } catch {}
      const u = spawnSync('gh', ['api', 'user', '--jq', '.login'], { encoding: 'utf8', windowsHide: true }); account = (u.stdout || '').trim();
      const orgs = spawnSync('gh', ['api', 'user/orgs', '--jq', '.[].login'], { encoding: 'utf8', windowsHide: true });
      for (const org of (orgs.stdout || '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 10)) {
        const o = spawnSync('gh', ['repo', 'list', org, '--limit', '100', '--json', 'nameWithOwner,description,isPrivate,updatedAt,url,primaryLanguage'], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
        try { for (const x of JSON.parse(o.stdout || '[]')) repos.push({ full: x.nameWithOwner, description: x.description || '', private: x.isPrivate, updated: x.updatedAt, url: x.url, language: x.primaryLanguage ? x.primaryLanguage.name : '' }); } catch {}
      }
    }
  }
  const prof = db.profiles && db.profiles[userId];
  const ghUser = prof && prof.githubUser;
  if (!source && ghUser) {
    try {
      const r = await fetch(`https://api.github.com/users/${encodeURIComponent(ghUser)}/repos?per_page=100&sort=pushed`, { headers: { 'User-Agent': 'Milo' } });
      if (r.ok) { repos = (await r.json()).map((x) => ({ full: x.full_name, description: x.description || '', private: x.private, updated: x.pushed_at, url: x.html_url, language: x.language || '' })); source = 'public'; account = ghUser; }
    } catch {}
  }
  repos.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  return { source, account, ghUser: ghUser || '', repos: repos.map((r) => ({ ...r, project: projectRepos[r.full.toLowerCase()] || null })) };
}

// Download one of your repos into a folder and turn it into a Milo project.
export function cloneTo(full, parent) {
  if (!valid(full)) return { error: 'Bad repo name.' };
  const dir = path.join(parent, full.split('/')[1]);
  if (fs.existsSync(dir)) return { error: `A folder named ${full.split('/')[1]} already exists there.` };
  const useGh = sys.which('gh');
  const r = useGh ? spawnSync('gh', ['repo', 'clone', full, dir], { encoding: 'utf8', windowsHide: true, timeout: 600000 }) : git(['clone', `https://github.com/${full}.git`, dir]);
  if (r.status !== 0) return { error: 'Couldn’t download it: ' + ((r.stderr || r.stdout || '').trim().slice(0, 300)) };
  return { dir };
}
