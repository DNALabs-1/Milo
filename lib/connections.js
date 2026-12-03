// Connections: hook outside services (Higgsfield, Tripo, Blender, Notion, a web browser, or any MCP server)
// into the AIs on this computer. Milo adds each connection to Claude Code, Codex, Gemini CLI and Antigravity CLI with their
// own "mcp add" commands, so every AI can use it in any project. Services that need an account are signed
// in with each AI's own sign-in ("claude mcp login", "codex mcp login"), which keeps passwords out of Milo.
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import * as store from './store.js';
import * as sys from './system.js';
import * as vault from './vault.js';
import * as engines from './engines.js';
import { CATALOG, CATS } from './connector-catalog.js';

const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';

// Ready-made connections. Each one is a normal MCP server from the service maker or its community.
export const PRESETS = [
  { key: 'higgsfield', name: 'Higgsfield', what: 'Make AI images and videos with your Higgsfield account.', url: 'https://mcp.higgsfield.ai/mcp', signIn: true, site: 'https://higgsfield.ai/mcp' },
  { key: 'tripo', name: 'Tripo 3D', what: 'Turn words or pictures into 3D models. Needs Blender with the Tripo add-on running.', command: 'uvx', args: ['tripo-mcp'], needs: 'uv', site: 'https://github.com/VAST-AI-Research/tripo-mcp' },
  { key: 'blender', name: 'Blender', what: 'Let the AI build 3D scenes in Blender. Needs the free Blender MCP add-on.', command: 'uvx', args: ['blender-mcp'], needs: 'uv', site: 'https://github.com/ahujasid/blender-mcp' },
  { key: 'browser', name: 'Web browser', what: 'Let the AI open websites, click and fill in forms in its own browser.', command: 'npx', args: ['-y', '@playwright/mcp@latest'], needs: 'npx', site: 'https://github.com/microsoft/playwright-mcp' },
  { key: 'vercel', name: 'Vercel', what: 'Deploy sites, read build logs and set environment settings on your Vercel account.', url: 'https://mcp.vercel.com', signIn: true, site: 'https://vercel.com/docs/mcp' },
  { key: 'supabase', name: 'Supabase', what: 'Make databases, tables and sign-ins on your Supabase account.', url: 'https://mcp.supabase.com/mcp', signIn: true, site: 'https://supabase.com/docs/guides/getting-started/mcp' },
  { key: 'stripe', name: 'Stripe', what: 'Look up payments, customers and products on your Stripe account.', url: 'https://mcp.stripe.com', signIn: true, site: 'https://docs.stripe.com/mcp' },
  { key: 'figma', name: 'Figma', what: 'Read your Figma designs so the AI can build from them.', url: 'https://mcp.figma.com/mcp', signIn: true, site: 'https://help.figma.com/hc/en-us/articles/32132100833559' },
  { key: 'linear', name: 'Linear', what: 'Read and update your Linear issues.', url: 'https://mcp.linear.app/mcp', signIn: true, site: 'https://linear.app/docs/mcp' },
  { key: 'gmail', name: 'Gmail', what: 'Read, search and draft your email. Needs a one-time Google setup (Milo walks you through it).', url: 'https://gmailmcp.googleapis.com/mcp/v1', signIn: true, google: true, site: 'https://developers.google.com/workspace/guides/configure-mcp-servers' },
  { key: 'gcal', name: 'Google Calendar', what: 'See your schedule and add events. Needs the same one-time Google setup.', url: 'https://calendarmcp.googleapis.com/mcp/v1', signIn: true, google: true, site: 'https://developers.google.com/workspace/guides/configure-mcp-servers' },
  { key: 'slack', name: 'Slack', what: 'Read and send Slack messages. Needs a small Slack app with MCP turned on (Milo walks you through it).', url: 'https://mcp.slack.com/mcp', signIn: true, site: 'https://api.slack.com/apps' },
  { key: 'notion', name: 'Notion', what: 'Read and write your Notion pages.', url: 'https://mcp.notion.com/mcp', signIn: true, site: 'https://developers.notion.com/docs/mcp' },
];

PRESETS.push(...CATALOG.filter((x) => !PRESETS.some((p) => p.key === x.key)));
export { CATS };

const list = () => { const db = store.get(); if (!db.connections) db.connections = []; return db.connections; };
const cleanKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32);
const AIS = ['claude', 'codex', 'gemini', 'agy'];
const installedAIs = () => { const d = engines.detect(); return AIS.filter((a) => d[a] && d[a].installed); };

export function view() {
  return {
    presets: PRESETS.map((p) => ({ ...p, added: list().some((c) => c.key === p.key) })),
    connections: list().map((c) => ({ id: c.id, key: c.key, name: c.name, what: c.what || '', url: c.url || '', command: c.command ? [c.command, ...(c.args || [])].join(' ') : '', hasSecret: !!c.secret, signIn: !!c.signIn && !c.secret, results: c.results || {}, addedAt: c.addedAt })),
    ais: installedAIs(),
    tools: { uv: !!(sys.which('uvx') || sys.which('uv')), npx: !!sys.which('npx') },
  };
}

function secretOf(c) { try { return c.secret ? vault.decrypt(c.secret) : ''; } catch { return ''; } }

// The command line each AI needs to add or remove this connection.
function addArgs(ai, c) {
  const sec = secretOf(c);
  const header = c.url && sec ? `${c.secretName || 'Authorization'}: ${/^authorization$/i.test(c.secretName || 'Authorization') && !/^bearer /i.test(sec) ? 'Bearer ' + sec : sec}` : '';
  const envs = !c.url && sec ? [`${c.secretName || 'API_KEY'}=${sec}`] : [];
  if (ai === 'claude') {
    if (c.url) return ['mcp', 'add', '--scope', 'user', '--transport', /\/sse$/.test(c.url) ? 'sse' : 'http', c.key, c.url, ...(header ? ['--header', header] : [])];
    return ['mcp', 'add', '--scope', 'user', ...envs.flatMap((e) => ['--env', e]), '--transport', 'stdio', c.key, '--', c.command, ...(c.args || [])];
  }
  if (ai === 'codex') {
    if (c.url) return ['mcp', 'add', c.key, '--url', c.url]; // a key for Codex is passed on each run instead (see runEnv)
    return ['mcp', 'add', c.key, ...envs.flatMap((e) => ['--env', e]), '--', c.command, ...(c.args || [])];
  }
  if (c.url) return ['mcp', 'add', '--scope', 'user', '--transport', /\/sse$/.test(c.url) ? 'sse' : 'http', '--trust', ...(header ? ['-H', header] : []), c.key, c.url];
  const dashed = (c.args || []).some((a) => a.startsWith('-'));
  return ['mcp', 'add', '--scope', 'user', '--trust', ...envs.flatMap((e) => ['-e', e]), c.key, ...(dashed ? ['--'] : []), c.command, ...(c.args || [])];
}
const removeArgs = (ai, c) => (ai === 'codex' ? ['mcp', 'remove', c.key] : ['mcp', 'remove', '--scope', 'user', c.key]);

// Antigravity has no "mcp add" command; it reads ~/.gemini/config/mcp_config.json
const AGY_FILE = path.join(os.homedir(), '.gemini', 'config', 'mcp_config.json');
function agyEdit(c, add) {
  try {
    let j = {}; try { j = JSON.parse(fs.readFileSync(AGY_FILE, 'utf8')); } catch {}
    j.mcpServers = j.mcpServers || {};
    delete j.mcpServers[c.key];
    if (add) {
      const sec = secretOf(c);
      if (c.url) j.mcpServers[c.key] = { serverUrl: c.url, ...(sec ? { headers: { [c.secretName || 'Authorization']: /^authorization$/i.test(c.secretName || 'Authorization') && !/^bearer /i.test(sec) ? 'Bearer ' + sec : sec } } : {}) };
      else j.mcpServers[c.key] = { command: c.command, args: c.args || [], ...(sec ? { env: { [c.secretName || 'API_KEY']: sec } } : {}) };
    }
    fs.mkdirSync(path.dirname(AGY_FILE), { recursive: true }); fs.writeFileSync(AGY_FILE, JSON.stringify(j, null, 2));
    return 'ok';
  } catch (e) { return e.message; }
}

function runAI(ai, args) {
  const bin = sys.which(ai) || ai;
  const r = spawnSync(bin, args, { encoding: 'utf8', windowsHide: true, timeout: 60000, shell: WIN, cwd: os.homedir(), env: process.env });
  if (r.error) return r.error.message;
  if (r.status !== 0) return ((r.stderr || r.stdout || '').trim().split('\n').slice(-2).join(' ') || `stopped with code ${r.status}`).slice(0, 240);
  return 'ok';
}

// Add the connection to every AI on this computer (and again later with sync(), e.g. after installing a new AI).
function register(c) {
  c.results = {};
  for (const ai of installedAIs()) {
    if (ai === 'agy') { c.results[ai] = agyEdit(c, true); continue; }
    runAI(ai, removeArgs(ai, c)); // start clean if it was there before
    c.results[ai] = runAI(ai, addArgs(ai, c));
  }
  store.save();
}

export function add(body) {
  const preset = PRESETS.find((p) => p.key === body.preset);
  const name = String(preset ? preset.name : body.name || '').trim();
  if (!name) return { error: 'Give the connection a name.' };
  const key = preset ? preset.key : cleanKey(body.key || name);
  if (!key) return { error: 'Use letters or numbers in the name.' };
  if (list().some((c) => c.key === key)) return { error: `${name} is already connected.` };
  if (preset && preset.via === 'zapier') return { error: `${preset.name} works through Zapier. Connect Zapier first, then turn on ${preset.name} in your Zapier MCP settings.` };
  let url = preset && !preset.pasteUrl ? preset.url : String(body.url || '').trim();
  if (preset && preset.keyed && !String(body.secret || '').trim()) return { error: `Paste your ${preset.name} key.` };
  let command = preset ? preset.command : '', args = preset ? preset.args : [];
  if (!preset && !url) {
    const parts = String(body.command || '').trim().match(/"[^"]*"|\S+/g) || [];
    if (!parts.length) return { error: 'Paste the server’s web address (https://…) or the command that starts it.' };
    command = parts[0].replace(/^"|"$/g, ''); args = parts.slice(1).map((a) => a.replace(/^"|"$/g, ''));
  }
  if (url && !/^https?:\/\//i.test(url)) return { error: 'The web address should start with https://' };
  if (!installedAIs().length) return { error: 'Install Claude Code, Codex or Gemini CLI first (Settings › Engines). Connections plug into those.' };
  const secret = String(body.secret || '').trim();
  const c = { id: store.id('mc_'), key, name, what: preset ? preset.what : String(body.what || '').slice(0, 200), url: url || '', command, args, signIn: preset ? !!preset.signIn && !secret : !!url && !secret,
    secretName: String(body.secretName || (url ? 'Authorization' : 'API_KEY')).trim().slice(0, 60), secret: secret ? vault.encrypt(secret) : '', addedAt: new Date().toISOString() };
  list().push(c); store.save();
  register(c);
  const bad = Object.entries(c.results).filter(([, v]) => v !== 'ok');
  return { ok: true, id: c.id, warn: bad.length ? bad.map(([ai, v]) => `${engines.name(ai)}: ${v}`).join(' · ') : '' };
}

export function remove(id) {
  const c = list().find((x) => x.id === id); if (!c) return;
  for (const ai of installedAIs()) { if (ai === 'agy') agyEdit(c, false); else runAI(ai, removeArgs(ai, c)); }
  const db = store.get(); db.connections = list().filter((x) => x !== c); store.save();
}

export function sync() { for (const c of list()) register(c); return view(); }

// Sign in to a service that uses an account: opens a terminal with the AI's own sign-in command.
export function signIn(id) {
  const c = list().find((x) => x.id === id); if (!c) return { error: 'Not found.' };
  const ai = installedAIs().find((a) => a === 'claude' || a === 'codex');
  if (!ai) return { error: 'Signing in needs Claude Code or Codex. With Gemini CLI, open it and type /mcp auth ' + c.key };
  const bin = sys.which(ai) || ai;
  const cmdline = `${bin.includes(' ') ? `"${bin}"` : bin} mcp login ${c.key}`;
  try {
    if (MAC) spawn('osascript', ['-e', `tell application "Terminal" to do script "${cmdline.replace(/"/g, '\\"')}"`, '-e', 'tell application "Terminal" to activate'], { detached: true, stdio: 'ignore' }).unref();
    else if (WIN) spawn('cmd.exe', ['/c', 'start', '"Sign in"', 'cmd', '/k', cmdline], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
    else spawn('x-terminal-emulator', ['-e', cmdline], { detached: true, stdio: 'ignore' }).unref();
  } catch (e) { return { error: 'Couldn’t open a terminal: ' + e.message }; }
  return { ok: true, note: `A window opened. Sign in to ${c.name} in your browser, then come back.` };
}

// Extra bits each AI run needs: Claude Code in headless mode only uses tools it's told it may use,
// and Codex gets a URL server's key through an environment variable.
export function runArgs(ai) {
  const cs = list();
  if (!cs.length) return { args: [], env: {} };
  if (ai === 'claude') return { args: cs.map((c) => 'mcp__' + c.key), env: {} };
  if (ai === 'codex') {
    const env = {}, args = [];
    for (const c of cs) if (c.url && c.secret) {
      const v = 'MILO_MCP_' + c.key.toUpperCase().replace(/-/g, '_');
      const sec = secretOf(c);
      env[v] = /^authorization$/i.test(c.secretName) && !/^bearer /i.test(sec) ? 'Bearer ' + sec : sec;
      args.push('-c', `mcp_servers.${c.key}.env_http_headers={"${c.secretName}"="${v}"}`);
    }
    return { args, env };
  }
  return { args: [], env: {} };
}

export const keys = () => list().map((c) => c.key);
