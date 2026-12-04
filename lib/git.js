// GitHub for projects: link a project folder to a repo, then save and push with one click.
// Uses git (and the GitHub CLI, gh, if installed) with the sign-in already on this computer.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as sys from './system.js';

const run = (dir, cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: dir, encoding: 'utf8', windowsHide: true, timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  return { ok: r.status === 0, out: ((r.stdout || '') + (r.stderr || '')).trim(), code: r.status };
};

// Which git tools are here, and who you're signed in as on GitHub. Asking GitHub takes a moment (and used to
// hold up every Settings screen), so the answer is kept for 10 minutes unless you press Check again.
let TOOLS = null, TOOLS_AT = 0;
export function tools(force = false) {
  if (!force && TOOLS && Date.now() - TOOLS_AT < 10 * 60e3) return TOOLS;
  TOOLS = toolsNow(); TOOLS_AT = Date.now(); return TOOLS;
}
function toolsNow() {
  const git = !!sys.which('git'), gh = !!sys.which('gh');
  let ghUser = '';
  if (gh) { const r = run(process.cwd(), 'gh', ['api', 'user', '--jq', '.login']); if (r.ok) ghUser = r.out.split('\n')[0]; }
  return { git, gh, ghUser, gitDownload: 'https://git-scm.com/downloads', ghDownload: 'https://cli.github.com' };
}

export function status(dir) {
  if (!sys.which('git')) return { git: false };
  const isRepo = fs.existsSync(path.join(dir, '.git'));
  if (!isRepo) return { git: true, repo: false };
  const remote = run(dir, 'git', ['remote', 'get-url', 'origin']);
  const branch = run(dir, 'git', ['rev-parse', '--abbrev-ref', 'HEAD']);
  const changes = run(dir, 'git', ['status', '--porcelain']);
  const last = run(dir, 'git', ['log', '-1', '--format=%s · %cr']);
  return { git: true, repo: true, remote: remote.ok ? remote.out : '', branch: branch.ok ? branch.out : 'main', changes: changes.ok ? changes.out.split('\n').filter(Boolean).length : 0, last: last.ok ? last.out : '' };
}

const IGNORE = '.claude/settings.local.json\n.gemini/\nnode_modules/\n.DS_Store\n*.env\n.env*\n';

// repo: "owner/name" or a GitHub URL. create: make a new private repo with gh.
export function link(dir, repo, create) {
  if (!sys.which('git')) return { error: 'Install Git first (git-scm.com), then try again.' };
  repo = String(repo || '').trim().replace(/\.git$/, '').replace(/^https?:\/\/github\.com\//, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return { error: 'Use the form owner/name, for example DNALabs-1/my-game.' };
  if (!fs.existsSync(path.join(dir, '.git'))) {
    let r = run(dir, 'git', ['init', '-b', 'main']);
    if (!r.ok) r = run(dir, 'git', ['init']);
    if (!r.ok) return { error: 'git init failed: ' + r.out };
  }
  const gi = path.join(dir, '.gitignore');
  if (!fs.existsSync(gi)) fs.writeFileSync(gi, IGNORE);
  const url = `https://github.com/${repo}.git`;
  if (create) {
    if (!sys.which('gh')) return { error: 'Creating a repo needs the GitHub CLI (cli.github.com). Or create it on github.com and link it here.' };
    const r = run(dir, 'gh', ['repo', 'create', repo, '--private']);
    if (!r.ok && !/already exists/i.test(r.out)) return { error: 'GitHub said: ' + r.out.slice(0, 300) };
  }
  const has = run(dir, 'git', ['remote', 'get-url', 'origin']);
  const r2 = has.ok ? run(dir, 'git', ['remote', 'set-url', 'origin', url]) : run(dir, 'git', ['remote', 'add', 'origin', url]);
  if (!r2.ok) return { error: r2.out };
  return { ok: true, status: status(dir) };
}

export function push(dir, message) {
  if (!sys.which('git')) return { error: 'Install Git first.' };
  if (!fs.existsSync(path.join(dir, '.git'))) return { error: 'Link this project to a GitHub repo first.' };
  if (sys.which('gh')) run(dir, 'gh', ['auth', 'setup-git']);
  run(dir, 'git', ['add', '-A']);
  const msg = String(message || '').trim() || `Update from Milo (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`;
  const c = run(dir, 'git', ['commit', '-m', msg]);
  if (!c.ok && !/nothing to commit/i.test(c.out)) {
    if (/user\.(email|name)|tell me who you are/i.test(c.out)) return { error: 'Git needs your name and email once. Open a terminal and run: git config --global user.name "Your Name" and git config --global user.email you@example.com' };
    return { error: 'Couldn’t save the changes: ' + c.out.slice(0, 300) };
  }
  const p = run(dir, 'git', ['push', '-u', 'origin', 'HEAD']);
  if (!p.ok) {
    if (/repository not found|not found/i.test(p.out)) return { error: 'GitHub can’t find that repo, or this computer isn’t signed in to an account that can see it. Check the name, or run "gh auth login" once.' };
    if (/authentication|could not read username|permission denied|403/i.test(p.out)) return { error: 'GitHub needs you to sign in on this computer. Install the GitHub CLI (cli.github.com) and run "gh auth login" once.' };
    return { error: 'Push failed: ' + p.out.slice(0, 300) };
  }
  return { ok: true, status: status(dir) };
}
