// Milo v1 interface. Plain JavaScript, no build step.
// The same screens run in two places: on the computer (talking to localhost) and in the
// phone web app (talking to the computer through the encrypted relay).
import { Relay } from './relay-client.js';
import { flowHtml, mountFlow, flowBusy } from './flow.js';
import { makeOverlay } from './overlay.js';
import { makeI18n } from './i18n.js';
const REMOTE = !!window.MILO_REMOTE;
const $app = document.getElementById('app');
const LS = { get(k) { try { return JSON.parse(localStorage.getItem('milo.' + k)); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem('milo.' + k) : localStorage.setItem('milo.' + k, JSON.stringify(v)); } catch {} } };
// Health bar colour from what's left: green, then yellow, orange, and red when nearly out.
const hpTone = (hl) => { const p = hl && hl.pct; if (p == null) return hl && hl.tone === 'bad' ? 'bad' : hl && hl.tone === 'warn' ? 'warn' : 'ok'; return p < 20 ? 'bad' : p < 40 ? 'orange' : p < 60 ? 'warn' : 'ok'; };
let RL = null;
// Phone web app can be linked to several computers; one is active at a time.
const pairs = () => LS.get('pairs') || [];
const activePair = () => { const ps = pairs(); return ps.find((p) => p.channel === LS.get('active')) || ps[0] || null; };
const tokKey = () => 'token.' + ((activePair() || {}).channel || '');
const S = { meta: null, user: null, cache: {}, signup: { step: 'email', email: '', needInvite: false, delivery: '' }, ob: { step: 0, skipped: [], name: '', uses: [], have: [], prefs: { style: 'short', autonomy: 'ask', defaultEngine: 'claude' }, home: '', makeHome: true, perms: { web: 'ask', saveResearch: true } }, tour: -1, es: null, liveRun: null, mic: null };

const THEMES = { cyan: ['Holo Cyan', '#5CFFE0', '#4CC9F0'], blue: ['Arc Blue', '#6CCBFF', '#8C9EFF'], green: ['Matrix Green', '#5CFF8A', '#B6FF5C'], ember: ['Ember', '#FFB547', '#FF7A59'], violet: ['Violet Pulse', '#C3A6FF', '#6EE7FF'] };
const ENG_BASE = { claude: 'Claude Code', codex: 'Codex', gemini: 'Gemini CLI', agy: 'Antigravity CLI' };
function engLabel(id) {
  id = String(id || '');
  const l = S.cache.eng && S.cache.eng.list && S.cache.eng.list.find((x) => x.id === id);
  if (l) return l.name;
  if (ENG_BASE[id]) return ENG_BASE[id];
  if (id.startsWith('ollama:')) return 'Local \u00b7 ' + id.slice(7);
  if (id.startsWith('key:')) return 'API engine';
  if (id.startsWith('cli:')) return 'Command-line engine';
  return id;
}
const ENG = new Proxy({}, { get: (_, k) => engLabel(k) });
const KIND = { agent: 'On this computer (can edit files and run things)', cli: 'Other command-line AIs', local: 'Local models (free, on this computer)', key: 'By API key (answers right here in Milo)' };
function engOptions(list, sel) {
  if (!list || !list.length) return '<option value="">No AI connected yet</option>';
  const groups = {};
  for (const e of list) (groups[e.kind] = groups[e.kind] || []).push(e);
  return Object.keys(KIND).filter((k) => groups[k]).map((k) => `<optgroup label="${h(KIND[k])}">${groups[k].map((e) => `<option value="${h(e.id)}" ${e.id === sel ? 'selected' : ''}>${h(e.name)}</option>`).join('')}</optgroup>`).join('');
}
// The engine new chats start with: the last one picked in a New chat menu, else the default.
function newEngine(eng) { let v = ''; try { v = localStorage.getItem('milo-new-engine') || ''; } catch {} const l = eng.list || []; return l.some((e) => e.id === v) ? v : prefEngine(eng); }
function setNewEngine(v) { try { localStorage.setItem('milo-new-engine', v); } catch {} }
function prefEngine(eng) { const pref = (S.user.prefs || {}).defaultEngine; const l = eng.list || []; return (l.find((e) => e.id === pref) || l[0] || {}).id || ''; }

// ---------- helpers ----------
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Names people gave things (projects, chats, steps) are never translated.
const NAMES = new Set();
function noteNames(j) { try { for (const k of ['projects', 'chats', 'list', 'tasks', 'routines']) if (Array.isArray(j[k])) for (const x of j[k]) { if (x && x.name) NAMES.add(String(x.name).trim()); if (x && x.title) NAMES.add(String(x.title).trim()); } if (j.project) { NAMES.add(String(j.project.name || '').trim()); for (const t of j.project.tasks || []) NAMES.add(String(t.title || '').trim()); } } catch {} return j; }
// Every click answers at once: if what it asked Milo to do takes more than a blink, the button you pressed shows it's
// working (and a thin line runs along the top) until the answer comes back. A slow computer only makes the work slower.
const BUSY = { n: 0, el: null, t: 0 };
document.addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('button, [data-act], a.btn, a.btn2, .chip'); if (b) BUSY.last = { el: b, at: Date.now() }; }, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && document.activeElement) BUSY.last = { el: document.activeElement, at: Date.now() }; }, true);
function wkStart(method) {
  if (method === 'GET') return () => {};
  const el = BUSY.last && Date.now() - BUSY.last.at < 1500 ? BUSY.last.el : null; BUSY.n++;
  const t = setTimeout(() => { if (el && el.isConnected) { el.classList.add('working'); el.setAttribute('aria-busy', 'true'); } document.documentElement.classList.add('is-working'); }, 140);
  return () => { clearTimeout(t); if (el) { el.classList.remove('working'); el.removeAttribute('aria-busy'); } if (--BUSY.n <= 0) { BUSY.n = 0; document.documentElement.classList.remove('is-working'); } };
}
async function api(path, opts = {}) { const done = wkStart(opts.method || 'GET'); try { return noteNames(await api0(path, opts)); } finally { done(); } }
async function api0(path, opts = {}) {
  if (REMOTE) {
    const r = await RL.call({ t: 'req', method: opts.method || 'GET', path, body: opts.body, token: LS.get(tokKey()) || '' });
    const j = r.body && typeof r.body === 'object' ? r.body : {};
    if ('_token' in j) LS.set(tokKey(), j._token || null);
    if (r.status === 401 && S.user) { S.user = null; LS.set(tokKey(), null); }
    if (r.status >= 400) { const e = new Error(j.error || 'Something went wrong.'); e.data = j; e.status = r.status; throw e; }
    return j;
  }
  const o = { method: opts.method || 'GET', headers: { 'x-milo': '1' } };
  if (opts.body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(opts.body); }
  const r = await fetch(path, o);
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong.'); e.data = j; e.status = r.status; throw e; }
  return j;
}
// Run a project step. A step someone else wrote (shared through Cowork) asks you to OK it first, showing
// what it will tell the AI to do.
async function runStep(pid, tid) {
  try { await api(`/api/projects/${pid}/tasks/${tid}/run`, { method: 'POST' }); return true; }
  catch (e) {
    if (!(e.data && e.data.needsOk)) throw e;
    let goal = ''; try { const pr = await api('/api/projects/' + pid); const t = pr.project.tasks.find((x) => x.id === tid); goal = t ? t.goal || '' : ''; } catch {}
    if (!await confirmBox(`${e.message} What it tells the AI: “${goal.slice(0, 600) || '(nothing written)'}${goal.length > 600 ? '…' : ''}”`, { title: 'Check this step before it runs', yes: 'It’s fine, run it' })) return false;
    await api(`/api/projects/${pid}/tasks/${tid}/run`, { method: 'POST', body: { trust: true } }); return true;
  }
}
// Little notes in the top-right corner. They go away by themselves, or press × to close one straight away.
function toast(text, ms = 5000) {
  const box = document.getElementById('toasts'); if (!box) return;
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
  const m = document.createElement('span'); m.className = 'toast-msg'; m.textContent = text;
  const x = document.createElement('button'); x.type = 'button'; x.className = 'toast-x'; x.setAttribute('aria-label', 'Close'); x.textContent = '×';
  const close = () => { t.classList.add('out'); setTimeout(() => t.remove(), 180); };
  x.onclick = close; t.append(m, x); box.appendChild(t);
  let timer = setTimeout(close, ms);
  t.onmouseenter = () => clearTimeout(timer); t.onmouseleave = () => { timer = setTimeout(close, 2500); };
}
function ago(iso) { if (!iso) return ''; const s = (Date.now() - new Date(iso).getTime()) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago'; }
function dur(ms) { if (!ms) return '—'; const m = ms / 60000; return m < 1 ? Math.round(ms / 1000) + ' s' : m < 60 ? Math.round(m) + ' min' : (m / 60).toFixed(1) + ' h'; }
const fmtN = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n || 0)));
function setTheme(k) { const t = THEMES[k] || THEMES.cyan; const r = document.documentElement.style; r.setProperty('--a', t[1]); r.setProperty('--b', t[2]); r.setProperty('--ta', t[1]); r.setProperty('--tb', t[2]); }
// Look: "milo" (the sci-fi HUD) or "classic" (clean, like ChatGPT and Claude). Classic has day, night or match-my-computer.
function setLook(look, mode) {
  const d = document.documentElement; d.classList.remove('classic', 'day', 'night');
  if (look === 'classic') { d.classList.add('classic'); d.classList.add(mode === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day') : mode === 'night' ? 'night' : 'day'); }
  try { localStorage.setItem('milo-look', JSON.stringify({ look, mode })); } catch {}
}
function applyPrefsLook(pr) { pr = pr || {}; setLook(pr.look || 'milo', pr.mode || 'day'); }
const route = () => (location.hash.replace(/^#\/?/, '') || '').split('/');
const go = (r) => { if (location.hash === '#/' + r) render(); else location.hash = '/' + r; };
const sysName = () => (S.meta && S.meta.sysName) || 'Milo';
const orb = (size, mini, calm) => `<div class="orb${mini ? ' mini' : ''}${calm ? ' calm' : ''}" style="width:${size}px;height:${size}px${calm ? `;--d:-${(Math.random() * 30).toFixed(1)}s` : ''}" aria-hidden="true">${mini ? '' : '<div class="o1"></div>'}<div class="o2"></div>${mini ? '' : '<div class="o3"></div>'}<div class="oglow"></div><div class="oc"><i class="osw"></i><i class="ohl"></i></div><div class="ospark"></div></div>`;
const statusTag = (s) => `<span class="tag st-${h(s)}">${h(String(s || '').replace('-', ' ').toUpperCase())}</span>`;
const sw = (on, attrs) => `<button type="button" role="switch" aria-checked="${on}" class="sw${on ? ' on' : ''}" ${attrs}></button>`;

const ICON = {
  cowork: 'M9 12m-5.5 0a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0M15 12m-5.5 0a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0', brains: 'M9.5 3A3 3 0 0 0 6.6 5.3 3 3 0 0 0 4 8.2a3 3 0 0 0 .7 1.9A3 3 0 0 0 4 12a3 3 0 0 0 2 2.8V16a3 3 0 0 0 5.5 1.7V5.2A2.5 2.5 0 0 0 9.5 3zM14.5 3a3 3 0 0 1 2.9 2.3A3 3 0 0 1 20 8.2a3 3 0 0 1-.7 1.9A3 3 0 0 1 20 12a3 3 0 0 1-2 2.8V16a3 3 0 0 1-5.5 1.7',
  thinktank: 'M8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9.6 9.6l1.4 5.5M14.4 9.6L13 15.1M11 7h2',
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', chats: 'M4 5h16v11H9l-5 4z', projects: 'M3 7h7l2 2h9v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  hardware: 'M5 6h14v10H5zM9 20h6M12 16v4M2 9h3M2 13h3M19 9h3M19 13h3',
  workers: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM22 19v-1a3 3 0 0 0-2.5-3M16 4.2a3 3 0 0 1 0 5.6', reports: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5', usage: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  playbook: 'M12 3a6 6 0 0 0-6 6c0 2.5 1.5 4 2.5 5v3h7v-3c1-1 2.5-2.5 2.5-5a6 6 0 0 0-6-6zM9.5 21h5', settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4',
  suggestions: 'M4 5h16v11h-7l-5 4v-4H4zM9 9h6M9 12h4',
  minis: 'M12 3l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 8.3l5-.7z',
  studio: 'M4 20h16M6 16l3-9 3 6 2-4 4 7M15 5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0',
  workflows: 'M6 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M18 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 7l3 9M16 7l-3 9',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9.2a3 3 0 0 1 5.8 1c0 2-3 2.6-3 4.4M12 17.6v.01'
};
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

// ---------- boot ----------
async function boot() {
  if (REMOTE) { const okk = await remoteBoot(); if (!okk) return; }
  try { S.meta = await api('/api/state'); } catch (e) { if (REMOTE) return offline(e.message); $app.innerHTML = '<div class="authbox pn"><p>Can’t reach Milo. Is the Milo window still open?</p></div>'; return; }
  S.user = S.meta.user;
  setTheme(S.meta.theme);
  if (S.user) applyPrefsLook(S.user.prefs);
  document.title = sysName();
  if (REMOTE && S.user) await lockCheck();
  if (S.user) { connect(); seedCtl(); await loadBoards(); buddyCheck(true); }
  render();
}

// ---------- updates ----------
const UP = { s: null, hide: '', loaded: false };
const I18N = makeI18n({ api: (...a) => api(...a), skip: (t) => NAMES.has(t) || /^(milo|MILO)$/i.test(t) || t === sysName() });
const userLang = () => (S.user && S.user.prefs && S.user.prefs.lang) || 'en';
let LANGS = null;
async function langSelect(id, cur) { if (!LANGS) { try { LANGS = (await api('/api/langs')).langs; } catch { LANGS = [['en', 'English']]; } } return `<select id="${id}" class="inp" data-change="lang" data-no-tr>${LANGS.map(([c, n]) => `<option value="${c}" ${c === cur ? 'selected' : ''}>${n}</option>`).join('')}</select>`; }
// ---------- phone app: install, and "share to Milo" ----------
const PWA = { prompt: null, installed: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true };
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); PWA.prompt = e; });
addEventListener('appinstalled', () => { PWA.installed = true; PWA.prompt = null; toast('Milo is on your home screen.'); });
if (REMOTE && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
const SHARED = (() => { try { const q = new URLSearchParams(location.search); const t = [q.get('share_title'), q.get('share_text'), q.get('share_url')].filter(Boolean).join('\n'); if (t) history.replaceState(null, '', location.pathname + location.hash); return t; } catch { return ''; } })();
async function shareToMilo() {
  if (!SHARED || !S.user) return;
  const eng = await engineChoices(); const engine = newEngine(eng); if (!engine) return;
  const url = (SHARED.match(/https?:\/\/\S+/) || [''])[0];
  const r = await api('/api/chats', { method: 'POST', body: { engine, text: url ? `Read this and tell me the key points, and anything I should do about it:\n${SHARED}` : SHARED } });
  go('chats/' + r.id);
}
function installCard() {
  if (!REMOTE || PWA.installed) return '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return `<section class="pn col" style="gap:8px"><span class="lb okc">PUT MILO ON YOUR HOME SCREEN</span><span class="muted small">Milo opens like an app, full screen, and you can share links from any app straight to Milo.</span>
    ${PWA.prompt ? '<div><button class="btn sm" data-act="pwa-install">Install Milo</button></div>' : ios ? '<span class="small">In Safari, tap <b>Share</b> (the square with the arrow), then <b>Add to Home Screen</b>.</span>' : '<span class="small">In your browser menu, tap <b>Install app</b> or <b>Add to Home screen</b>.</span>'}</section>`;
}
// Phone: behave like an app. No pinch or double-tap zoom, and in Safari (not yet on the Home Screen) a
// full-screen welcome showing how to add Milo, because only from the Home Screen does it open without
// Safari's address bar and toolbars.
if (REMOTE) {
  document.documentElement.classList.add('phoneapp');
  if (PWA.installed) document.documentElement.classList.add('standalone');
  for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  let lastTouch = 0; document.addEventListener('touchend', (e) => { const n = Date.now(); if (n - lastTouch < 300 && !e.target.closest('input,textarea,select,[contenteditable]')) e.preventDefault(); lastTouch = n; }, { passive: false });
}
function a2hsShow() {
  if (document.getElementById('a2hs')) return;
  const share = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4M5 11v9h14v-9"/></svg>';
  const plus = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  const pp = activePair(); const link = pp ? pairLink(pp) : '';
  document.body.insertAdjacentHTML('beforeend', `<div id="a2hs" class="a2hs" role="dialog" aria-label="Add Milo to your Home Screen"><div class="a2in">${orb(96)}<h2>Put Milo on your Home Screen</h2><p>It opens full screen like a real app, with no Safari bars.</p>
    <ol><li><span class="a2n">1</span><span>Tap <i>${share}</i> <b>Share</b> at the bottom of Safari</span></li><li><span class="a2n">2</span><span>Tap <i>${plus}</i> <b>Add to Home Screen</b>, then <b>Add</b></span></li><li><span class="a2n">3</span><span>${pp ? 'Tap <b>Copy pairing link</b> below, open Milo from its new icon, and paste it into the box' : 'Open Milo from its new icon and tap <b>Scan the QR code</b>'}</span></li></ol>
    ${pp ? '<button type="button" class="a2copy" id="a2hsCopy">Copy pairing link</button><span class="a2msg" id="a2hsMsg"></span>' : ''}
    <button type="button" class="a2skip" id="a2hsSkip">Keep using it in Safari</button></div></div>`);
  document.getElementById('a2hsSkip').onclick = () => { LS.set('a2hsSkip', Date.now()); document.getElementById('a2hs').remove(); };
  const cb = document.getElementById('a2hsCopy');
  if (cb) cb.onclick = async () => {
    const msg = document.getElementById('a2hsMsg'); let ok = false;
    try { await navigator.clipboard.writeText(link); ok = true; } catch {}
    if (!ok) { const t = document.createElement('textarea'); t.value = link; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(t); t.select(); t.setSelectionRange(0, link.length); try { ok = document.execCommand('copy'); } catch {} t.remove(); }
    if (ok) { cb.textContent = 'Copied ✓'; cb.classList.add('done'); msg.textContent = 'Now open Milo from your Home Screen, tap the “Or paste the pairing link” box, then Paste and Pair.'; }
    else { msg.innerHTML = 'Press and hold the link below, then Copy:<br><input class="a2link" readonly value="' + h(link) + '">'; const i = msg.querySelector('input'); i.focus(); i.select(); }
  };
}
if (REMOTE && !PWA.installed && /iphone|ipod/i.test(navigator.userAgent) && Date.now() - (LS.get('a2hsSkip') || 0) > 3 * 86400e3) setTimeout(a2hsShow, 400);
// Milo on top (the always-on-top pop-out window)
const EVX = {};
const OVL = makeOverlay({ api: (...a) => api(...a), toast: (...a) => toast(...a), orbHtml: (n) => orb(n), appCss: new URL('./app.css', import.meta.url).href, classicCss: new URL('./classic.css', import.meta.url).href, lang: () => userLang(), onEvent: (t, f) => { (EVX[t] = EVX[t] || []).push(f); }, voice: () => miloVoice(), speak: (t, done) => speakHere(t, done), open: (hash) => { location.hash = hash; } });
function overlayOpen() { OVL.open().catch((e) => toast(e.message)); }
try { UP.hide = localStorage.getItem('milo-upd-hide') || ''; } catch {}
// A new version: the orb buzzes once. After you've looked at the orb it stays quiet, and the update waits
// inside the orb (and in Settings › Updates & system) until you're ready.
function updAlert() { const u = UP.s; if (u && u.latest && !u.busy && !u.waiting && !REMOTE && S.user && S.user.role === 'admin' && LS.get('updNoticed') !== u.latest) orbAlert('update', `Milo ${u.latest} is ready. Open the orb to update when you’re ready.`, 'orb', 'update:' + u.latest); }
// Always ask for the newest version first: if several came out since Milo last looked, it installs the newest.
async function updFresh() {
  if (Date.now() - (UP.checkedAt || 0) < 20000) return UP.s;
  try { const c = await api('/api/update/check', { method: 'POST' }); UP.s = { ...(UP.s || {}), ...c }; UP.checkedAt = Date.now(); updPaint(); } catch {}
  return UP.s;
}
async function updStart(now) {
  toast('Checking for the newest version…'); UP.checkedAt = 0;
  const u = (await updFresh()) || {}; helperDraw();
  if (!u.latest) { toast(u.error ? `Couldn’t check: ${u.error}` : 'You already have the newest version.'); return; }
  if (!now && !await confirmBox(`Update Milo to ${u.latest}? If your AIs are in the middle of something, Milo waits until they finish, then updates and restarts by itself. Your projects, chats, keys and settings aren’t touched.`)) return;
  try { const r = await api('/api/update/apply', { method: 'POST', body: now ? { now: true } : {} }); if (r.waiting) { UP.s.waiting = r.waiting; toast(`Waiting for ${r.waiting} thing${r.waiting === 1 ? '' : 's'} to finish, then Milo updates by itself.`, 7000); } else { UP.s.busy = true; UP.s.step = 'Starting the update…'; } } catch (e) { toast(e.message); }
  updPaint(); helperDraw();
}
// The update button that sits with the other icons (top bar and the orb's header) whenever one is ready.
function updIconHtml(cls) {
  const u = UP.s; if (!u || REMOTE || !S.user || S.user.role !== 'admin' || !(u.latest || u.busy || u.waiting)) return '';
  const tip = u.busy ? (u.step || 'Updating…') : u.waiting ? `Update ${u.latest || ''} waits for your AIs to finish` : `Milo ${u.latest} is ready. Click to update.`;
  return `<button type="button" class="${cls} updico${u.busy || u.waiting ? ' busy' : ''}" data-act="upd-icon" title="${h(tip)}" aria-label="${h(tip)}">${svg('M12 3v12M7 10l5 5 5-5M5 21h14')}<i></i></button>`;
}
function updOrbHtml() {
  const u = UP.s; if (!u || REMOTE || !S.user || S.user.role !== 'admin') return '';
  if (u.busy) return `<div class="mh-upd"><span class="spin"></span><span><b>${h(u.step || 'Updating…')}</b><br>Milo restarts by itself.</span></div>`;
  if (u.waiting) return `<div class="mh-upd"><span class="spin"></span><span><b>Update ${h(u.latest || '')} is waiting</b><br>Your AIs are finishing ${u.waiting} thing${u.waiting === 1 ? '' : 's'}. Milo updates right after, so nothing gets cut off.</span><button class="link small" data-hp="upd-cancel">Cancel</button></div>`;
  if (!u.latest) return '';
  return `<div class="mh-upd">${svg('M12 3v12M7 10l5 5 5-5M5 21h14')}<span><b>Milo ${h(u.latest)} is ready</b>${u.notes && u.notes.length ? `<br><button class="link small" data-act="upd-notes">What’s new</button>` : ''}</span><button class="btn sm" data-hp="upd">Update</button></div>`;
}
// Tells Milo someone is using it (at most every 2 minutes), so an automatic update never lands mid-use.
let lastPing = 0;
for (const ev of ['keydown', 'pointerdown']) document.addEventListener(ev, () => { if (!S.user || Date.now() - lastPing < 120e3) return; lastPing = Date.now(); api('/api/active', { method: 'POST' }).catch(() => {}); }, { passive: true, capture: true });
async function updLoad() {
  UP.loaded = true;
  try { UP.s = await api('/api/update'); } catch { return; }
  if (UP.s.updated && LS.get('updShown') !== UP.s.updated.to) { LS.set('updShown', UP.s.updated.to); orbAlert(UP.s.updated.auto ? 'alert' : 'done', UP.s.updated.auto ? `Milo ${UP.s.updated.from} didn’t start properly, so Milo went back to ${UP.s.updated.to} by itself. Nothing was lost.` : UP.s.updated.rollback ? `Back on Milo ${UP.s.updated.to}.` : `Updated to Milo ${UP.s.updated.to}.`, '', 'updated:' + UP.s.updated.to); }
  updPaint(); updAlert();
}
function updBanner() {
  const u = UP.s; if (!u || REMOTE || S.user.role !== 'admin') return '';
  if (u.busy) return `<div class="updbar" role="status"><span class="spin"></span><span><b>${h(u.step || 'Updating…')}</b> Milo restarts by itself when it’s done.</span></div>`;
  if (u.waiting) return `<div class="updbar" role="status"><span class="spin"></span><span><b>Update waiting:</b> your AIs are finishing ${u.waiting} thing${u.waiting === 1 ? '' : 's'}. Milo updates right after.</span></div>`;
  return ''; // a ready update lives in the orb, not across the top of every page
}
async function updWaitBack() {
  for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 1000)); try { const r = await fetch('/api/state', { cache: 'no-store' }); if (r.ok) { location.reload(); return; } } catch {} }
}
function updPaint() { const el = document.getElementById('updSlot'); if (el) el.innerHTML = updBanner(); const tb = document.querySelector('.topbar .updico'); const want = updIconHtml('ib'); if (tb && !want) tb.remove(); else if (tb) tb.outerHTML = want; else if (want) { const bs = document.getElementById('bellSlot'); if (bs) bs.insertAdjacentHTML('beforebegin', want); } }
function updNotesHtml(u) { return `<ul class="updnotes">${(u.notes || []).map((n) => `<li>${h(n)}</li>`).join('')}</ul>`; }
function connect() {
  if (REMOTE) return;
  if (S.es) S.es.close();
  S.es = new EventSource('/api/events');
  for (const t of ['run', 'runlog', 'project', 'handoff', 'chat', 'pull', 'control', 'install', 'repo', 'board', 'thinktank', 'routine', 'helper', 'talk', 'starter', 'update', 'notice', 'cloud-pull', 'permission', 'migrate', 'look', 'voice', 'buddy', 'problem', 'studio', 'brand', 'scan', 'cowork', 'brain', 'relay-setup', 'guide-ctl']) S.es.addEventListener(t, (e) => onEvent(t, JSON.parse(e.data)));
}
const EV = {};
S.ctl = new Map();
function trackCtl(r) {
  if (!r || !r.control) return;
  const had = S.ctl.size;
  if (['running', 'queued'].includes(r.status)) S.ctl.set(r.id, r); else S.ctl.delete(r.id);
  if (had !== S.ctl.size) { const b = document.getElementById('ctlTop'); if (b) b.outerHTML = ctlBanner(); }
}
function ctlBanner() {
  if (!S.ctl || !S.ctl.size) return '<div id="ctlTop" hidden></div>';
  const r = [...S.ctl.values()][0];
  return `<div id="ctlTop" class="ctlbar" role="alert"><b>\u{1F5A5} ${h(sysName())} is controlling ${REMOTE ? 'your computer' : 'this computer'}</b><span class="small">${h(r.title)}</span><span style="display:flex;gap:8px;margin-left:auto"><a href="#/run/${r.id}" class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none">Watch</a><button class="btn-danger" data-act="run-stop" data-id="${r.id}">Stop</button></span></div>`;
}
function pollInstall() {
  clearInterval(S.instTimer);
  S.instTimer = setInterval(async () => { try { const i = await api('/api/install'); const run = Object.values(i.tools).some((t) => t.job && t.job.status === 'running'); if (['engines', 'local'].includes(route()[1])) render(true); if (!run) { clearInterval(S.instTimer); S.cache.eng = null; } } catch { clearInterval(S.instTimer); } }, 2500);
}
async function seedCtl() { try { const { runs } = await api('/api/runs'); runs.filter((r) => r.control).forEach(trackCtl); } catch {} }
function onEvent(type, data) {
  if (type === 'guide-ctl' && data.do === 'find') { if (!(window.MiloGuide && window.MiloGuide.find(data.q))) api('/api/orb/tip', { method: 'POST', body: { step: '_nofind' } }).catch(() => {}); return; }
  if (type === 'guide-ctl' && data.do === 'start') { if (window.MiloGuide) window.MiloGuide.start(data.name); return; }
  if (type === 'guide-ctl') { if (window.MiloGuide) (data.do === 'stop' ? window.MiloGuide.end : data.do === 'back' ? window.MiloGuide.back : window.MiloGuide.next)(); return; }
  if (type === 'relay-setup') { if (data.error) toast(data.error, 9000); else if (data.done) { toast('Your own relay is ready. Milo is restarting; then pair your phone again.', 9000); setTimeout(updWaitBack, 2500); } else if (data.step) toast(data.step, 4000); return; } const f = EV[type]; if (f) f({ data: JSON.stringify(data) }); }
{
  const S_es = { addEventListener: (t, f) => { EV[t] = f; } };
  S_es.addEventListener('install', (e) => { const d = JSON.parse(e.data); toast(d.status === 'done' ? `${d.tool} installed.` : `${d.tool} didn\u2019t install. Open Settings \u203a Engines for details.`); S.cache.eng = null; softRefresh();
    if (S.suConnect) { const k = S.suConnect; S.suConnect = null; if (d.status === 'done') api(`/api/install/${k}/login`, { method: 'POST' }).then((r) => toast(r.note || 'A sign-in window opened. Sign in to finish connecting.')).catch(() => {}); } });
  S_es.addEventListener('cowork', () => { if (['cowork'].includes(route()[0]) && !document.getElementById('mdl') && !document.activeElement.matches('input,textarea,select')) softRefresh(); });
  S_es.addEventListener('brain', () => { if (route()[0] === 'brains' && !document.activeElement.matches('input,textarea')) { clearTimeout(S.brT); S.brT = setTimeout(softRefresh, 600); } });
  S_es.addEventListener('scan', (e) => { const d = JSON.parse(e.data); if (document.getElementById('mdl') && document.querySelector('#mdl [data-scan], #mdl [data-act=scan-stop]')) { scanModal(); return; } if (d.status === 'done') orbAlert('done', d.found ? `Found ${d.found} AI tool${d.found === 1 ? '' : 's'} on this computer. Open to pick which ones Milo uses.` : 'Finished looking around this computer. No new AI tools found.', 'scan', 'scan:' + Date.now()); });
  S_es.addEventListener('brand', (e) => { const d = JSON.parse(e.data); if (d.status !== 'running') sideRefresh().then(() => { if (route()[0] === 'project' && route()[1] === d.projectId) softRefresh(); }); else if (route()[0] === 'project' && route()[1] === d.projectId) softRefresh(); });
  S_es.addEventListener('repo', (e) => { const d = JSON.parse(e.data); toast(d.ok ? `${d.full} is ready.` : `${d.full}: ${d.error}`); if (route()[1] === 'repos') softRefresh(); });
  S_es.addEventListener('board', (e) => { const d = JSON.parse(e.data); if (d.built !== undefined) toast(d.built ? `Added ${d.built} widget${d.built === 1 ? '' : 's'}.` : d.error); if (route()[0] === 'tab' && route()[1] === d.id) softRefresh(); });
  S_es.addEventListener('control', () => { if (route()[1] === 'control') softRefresh(); });
  S_es.addEventListener('run', (e) => { const r = JSON.parse(e.data); trackCtl(r); const rt = route()[0]; if (['workers', 'home', 'project', 'run', 'reports'].includes(rt)) softRefresh(); if (r.status === 'failed' && r.taskId) orbAlert('problem', `${r.title} failed. ${r.error || ''}`.trim(), 'run/' + r.id, 'run:' + r.id + ':failed');
    else if (r.status === 'done' && (r.taskId || r.projectId) && !(route()[0] === 'run' && route()[1] === r.id)) orbAlert('done', `${r.title || 'A job'} is done.`, 'run/' + r.id, 'run:' + r.id + ':done');
    else if (r.status === 'needs-check') orbAlert('need', `${r.title || 'A job'} is ready for you to check.`, 'run/' + r.id, 'run:' + r.id + ':check'); });
  S_es.addEventListener('runlog', (e) => { const d = JSON.parse(e.data); const el = document.getElementById('log-' + d.id); if (el) { el.textContent += (el.textContent ? '\n' : '') + d.text; el.scrollTop = el.scrollHeight; } const ct = document.getElementById('typing-' + d.id); if (ct) ct.textContent = d.text.split('\n').pop().slice(0, 140); });
  S_es.addEventListener('project', () => { sideRefresh(); if (['project', 'projects', 'home'].includes(route()[0])) softRefresh(); });
  S_es.addEventListener('handoff', (e) => { const d = JSON.parse(e.data); orbAlert(d.ask ? 'need' : 'done', d.ask ? `${d.project}: “${d.title}” is waiting for your OK.` : `${d.project}: “${d.title}” is done.`, d.projectId ? 'project/' + d.projectId : 'projects'); });
  S_es.addEventListener('thinktank', (e) => { const d = JSON.parse(e.data); if (d.done && d.title) toast(`Think Tank finished: ${d.title}`); if (route()[0] === 'thinktank') softRefresh(); });
  S_es.addEventListener('chat', () => { sideRefresh(); if (route()[0] === 'chats') softRefresh(); });
  S_es.addEventListener('helper', () => { helperLoad(); });
  S_es.addEventListener('buddy', (e) => {
    setTimeout(() => buddyCheck(true), 1500); const d = JSON.parse(e.data);
    BD.job = d.job && !(d.job.done && !d.job.error) ? d.job : null;
    const el = document.getElementById('buddyMsg'); if (el && d.job && !d.job.done) el.textContent = d.job.msg;
    if (d.job && d.job.done && !d.job.error && BD.autoOn) { BD.autoOn = false; BD.wait = Date.now(); } // downloaded: the server starts it; wait for it to show up
    if (d.connected && BD.wait) { BD.wait = 0; toast('The Milo orb is on your screen.'); }
    if (route()[1] === 'voice' || route()[1] === 'orb' || route()[0] === 'setup') render(true);
  });
  S_es.addEventListener('voice', (e) => { VO.job = JSON.parse(e.data); const el = document.getElementById('voiceMsg'); if (el) el.textContent = VO.job.msg; if (VO.job.done) { if (!VO.job.error) { VO.job = null; toast('Milo’s voice is ready.'); } if (route()[1] === 'voice') render(true); } });
  S_es.addEventListener('look', (e) => { const d = JSON.parse(e.data); (EVX.look || []).forEach((f) => f(d)); });
  S_es.addEventListener('migrate', () => { if (route()[0] === 'migrate') softRefresh(); });
  S_es.addEventListener('permission', (e) => permAsk(JSON.parse(e.data)));
  S_es.addEventListener('blocked', async (e) => { // a permission or guardrail stopped Milo: say so, and offer to change it
    const d = JSON.parse(e.data); const key = 'blk:' + d.setting; if (S[key] && Date.now() - S[key] < 20000) return; S[key] = Date.now();
    const yes = await confirmBox(`Milo couldn’t ${d.what}. ${d.why}.`, { title: `${d.why}`, yes: 'Accept', no: 'Decline' }).catch(() => false);
    if (!yes) { toast('Okay, nothing changed. You can change it any time in Settings.'); return; }
    try { const r = await api('/api/blocked/allow', { method: 'POST', body: { setting: d.setting } }); toast(r.setup ? 'Turned on. Finish setting it up in Settings › Computer control.' : 'Done. Ask Milo again and it can go ahead.'); if (r.setup) go('settings/control'); } catch (err) { toast(err.message); }
  });
  S_es.addEventListener('memory-ask', (e) => { const d = JSON.parse(e.data); orbAlert('need', `Should I update my memory? I have “${d.was}”, but you said “${d.next}”.`, 'settings/memory', 'memask:' + d.id); if (route()[1] === 'memory') softRefresh(); });
  S_es.addEventListener('notice', (e) => { const d = JSON.parse(e.data); orbAlert('info', d.text, d.go || ''); if (d.go === 'suggestions' && route()[0] === 'suggestions') softRefresh(); });
  S_es.addEventListener('studio', (e) => { const d = JSON.parse(e.data); if (route()[0] === 'studio') softRefresh(); if (d.kind === 'tool' && d.done) { SB.at = 0; sideRefresh(); if (route()[0] === 'tool') render(true); } });
  S_es.addEventListener('problem', (e) => { const d = JSON.parse(e.data); problemCard(d); orbAlert('problem', d.title || 'Something failed.', 'settings/problems', 'problem:' + (d.id || d.title)); sideRefresh(); if (route()[1] === 'problems') softRefresh(); });
  S_es.addEventListener('cloud-pull', (e) => { const d = JSON.parse(e.data); const el = document.getElementById('cpull-' + d.id); if (el) el.textContent = d.error ? d.error : d.done ? `${d.model} is on the server. Pick it in any AI menu.` : `Downloading ${d.model}${d.pct != null ? ' · ' + d.pct + '%' : '…'}`; if (d.done && !d.error) { S.cache.eng = null; setTimeout(() => render(true), 600); } });
  S_es.addEventListener('update', (e) => { UP.s = { ...(UP.s || {}), ...JSON.parse(e.data) }; updPaint(); updAlert(); helperDraw(); if (UP.s.busy && UP.s.step === 'Restarting…') setTimeout(updWaitBack, 1500); });
  S_es.addEventListener('starter', (e) => { ST.job = JSON.parse(e.data); starterPaint(); if (ST.job.done && !ST.job.error) { toast(ST.job.msg || 'Ready.'); S.cache.eng = null; S.cache.engAt = 0; setTimeout(() => softRefresh(), 400); } });
  S_es.addEventListener('talk', (e) => talkEvent(JSON.parse(e.data)));
  S_es.addEventListener('routine', (e) => { const d = JSON.parse(e.data); toast(`${d.project}: routine “${d.routine}” ${d.result === 'started' ? 'started' : d.result === 'skipped' ? 'skipped' : 'couldn\u2019t start'}. ${d.note || ''}`); });
  S_es.addEventListener('pull', (e) => { const d = JSON.parse(e.data); const el = document.getElementById('pull-' + d.model.replace(/[^\w]/g, '_')); if (el) el.textContent = d.error ? 'Error: ' + d.error : d.done ? 'Installed.' : `${d.status}${d.pct != null ? ' · ' + d.pct + '%' : ''}`; if (d.done && !d.error && !ST.job) { toast(d.model + ' installed.'); softRefresh(); } });
}
// ---------- phone web app: pairing and connection ----------
// A pairing link: pair=<channel>.<secret>, plus .r<relay> when that computer uses its own relay.
function parsePair(text) {
  const m = /pair=([0-9a-f]{32})\.([A-Za-z0-9_-]{40,}?)(?:\.r([A-Za-z0-9_-]+))?(?![A-Za-z0-9_-])/.exec(String(text || '')); if (!m) return null;
  let relay = null; if (m[3]) { try { const [u, k] = JSON.parse(atob(m[3].replace(/-/g, '+').replace(/_/g, '/'))); if (/^https:\/\/[\w.-]+(:\d+)?$/.test(u) && typeof k === 'string') relay = { url: u, key: k }; } catch {} }
  return { channel: m[1], secret: m[2], relay, tag: m[3] || '' };
}
const pairLink = (pp) => `${location.origin}/app/#pair=${pp.channel}.${pp.secret}${pp.tag ? '.r' + pp.tag : ''}`;
async function remoteBoot() {
  const m = parsePair(location.hash);
  const old = LS.get('pair'); if (old && !LS.get('pairs')) { LS.set('pairs', [{ ...old, name: 'My computer' }]); LS.set('active', old.channel); const t = LS.get('token'); if (t) LS.set('token.' + old.channel, t); LS.set('pair', null); }
  if (m) { const ps = pairs().filter((p) => p.channel !== m.channel); ps.push({ channel: m.channel, secret: m.secret, relay: m.relay, tag: m.tag, name: 'Computer ' + (ps.length + 1) }); LS.set('pairs', ps); LS.set('active', m.channel); LS.set('token.' + m.channel, null); history.replaceState(null, '', location.pathname + '#/'); }
  const pair = activePair();
  if (!pair) { pairScreen(); return false; }
  let dev = LS.get('device'); if (!dev) { dev = Math.random().toString(36).slice(2) + Date.now().toString(36); LS.set('device', dev); }
  const ua = navigator.userAgent; const devName = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android phone' : /Mac/.test(ua) ? 'Mac browser' : /Windows/.test(ua) ? 'Windows browser' : 'Browser';
  const asApp = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone; const devName2 = /iPhone|iPad|Android/.test(ua) ? devName + (asApp ? ' · home-screen app' : ' · browser') : devName;
  if (RL) RL.close();
  RL = new Relay({ url: (pair.relay || window.MILO_RELAY).url, key: (pair.relay || window.MILO_RELAY).key, channel: pair.channel, secret: pair.secret, device: dev, deviceName: devName2 });
  RL.onEvent((msg) => { if (!S.user || (msg.uid && msg.uid !== S.user.id)) return; onEvent(msg.type, msg.data); });
  RL.onStatus((on) => { const b = document.getElementById('linkdot'); if (b) b.className = on ? 'linkdot on' : 'linkdot'; if (on && S.wasOffline) { S.wasOffline = false; render(true); } if (!on) S.wasOffline = true; });
  $app.innerHTML = `<section class="landing bootscr">${orb(180)}<span class="mono" style="color:var(--a);letter-spacing:.2em">CONNECTING TO YOUR COMPUTER<span class="caret">_</span></span></section>`;
  try { await RL.init(); const hh = await RL.call({ t: 'hello' }, 10000); if (hh.sysName) document.title = hh.sysName;
    if (hh.computer) { LS.set('pairs', pairs().map((p) => p.channel === pair.channel ? { ...p, name: hh.computer, platform: hh.platform } : p)); }
    return true; }
  catch (e) { offline(e.message === 'offline' ? 'Can\u2019t reach the relay. Check your phone\u2019s internet connection.' : e.message); return false; }
}
function pairScreen() {
  $app.innerHTML = `<section class="landing"><div class="gridfx" aria-hidden="true"></div>${orb(170)}
  <h1 class="hd" style="margin:0;font-size:clamp(30px,7vw,48px);font-weight:500;color:#F2FFFC">Pair with your <span class="grad">computer</span></h1>
  <div class="pn col" style="max-width:460px;text-align:left;gap:10px"><ol class="muted" style="margin:0;padding-left:20px;line-height:1.8">
  <li>On your computer, open Milo.</li><li>Go to <b>Settings \u203a Phone</b> and turn on phone access.</li><li>Tap <b>Scan the QR code</b> below and point this phone at the code on your computer.</li></ol>
  <span class="muted small">You only do this once. Milo stays paired, and Face ID (if you turn it on) keeps it locked.</span></div>
  <div class="pairbtns"><button class="btn" data-act="pair-scan">${svg('M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 12h8')}Scan the QR code</button>
  <form class="pairpaste" data-form="pair-paste" autocomplete="off"><input class="inp" name="link" placeholder="Or paste the pairing link" aria-label="Pairing link"><button class="btn2">Pair</button></form></div>
  <span class="muted small">Don\u2019t have Milo yet? <a href="/">Download it free</a>.</span></section>`;
}
// Pair from inside the app. Needed on iPhone: an app added to the Home Screen keeps its own storage, separate
// from Safari, so a pairing made in Safari doesn't come with it. This scans the computer's QR code right here.
function pairFrom(text) {
  const m = parsePair(text);
  if (!m) { toast('That isn’t a Milo pairing code. Use the QR code in Settings › Phone on your computer.'); return false; }
  location.hash = 'pair=' + m.channel + '.' + m.secret + (m.tag ? '.r' + m.tag : ''); if (RL) { RL.close(); RL = null; } S.user = null; boot(); return true;
}
async function pairScan() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('This phone won’t share its camera here. Paste the pairing link instead.'); return; }
  if (!window.jsQR) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = REMOTE ? './jsqr.js' : '/vendor/jsqr.js'; sc.onload = ok; sc.onerror = () => no(new Error('load')); document.head.appendChild(sc); }).catch(() => {});
  if (!window.jsQR) { toast('Couldn’t load the scanner. Check your internet and try again.'); return; }
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); } catch { toast('Milo needs the camera to scan. Allow it, or paste the pairing link instead.'); return; }
  document.body.insertAdjacentHTML('beforeend', `<div class="qrscan" id="qrScan"><video playsinline muted autoplay></video><div class="qrbox2"></div><div class="qrbar"><b>Point at the QR code on your computer</b><span class="small" style="opacity:.75">Settings › Phone in Milo on your computer</span><button class="btn2" id="qrCancel">Cancel</button></div></div>`);
  const wrap = document.getElementById('qrScan'); const v = wrap.querySelector('video'); v.srcObject = stream; v.play().catch(() => {});
  const cv = document.createElement('canvas'); const cx = cv.getContext('2d', { willReadFrequently: true }); let done = false;
  const stop = () => { done = true; stream.getTracks().forEach((t) => t.stop()); wrap.remove(); };
  document.getElementById('qrCancel').onclick = stop;
  const tick = () => { if (done) return; if (v.readyState >= 2 && v.videoWidth) { const W = Math.min(720, v.videoWidth), H = Math.round(v.videoHeight * W / v.videoWidth); cv.width = W; cv.height = H; cx.drawImage(v, 0, 0, W, H); const r = window.jsQR(cx.getImageData(0, 0, W, H).data, W, H, { inversionAttempts: 'attemptBoth' }); if (r && /pair=/.test(r.data)) { if (navigator.vibrate) navigator.vibrate(40); stop(); pairFrom(r.data); return; } } requestAnimationFrame(tick); };
  tick();
}
function offline(msg) {
  clearInterval(S.offTimer); // keep trying by itself: as soon as the computer answers, Milo opens
  S.offTimer = setInterval(async () => { if (!document.getElementById('offScr')) { clearInterval(S.offTimer); return; } try { if (RL) { await RL.call({ t: 'hello' }, 8000, false); clearInterval(S.offTimer); boot(); } } catch {} }, 6000);
  $app.innerHTML = `<section class="landing" id="offScr">${orb(150)}<h1 class="hd" style="margin:0;font-size:30px;font-weight:500;color:#F2FFFC">Your computer isn\u2019t answering</h1>
  <p class="muted" style="max-width:440px;margin:0">${h(msg || '')} Make sure the computer is on, Milo is running, and phone access is on in Settings \u203a Phone. Milo keeps trying by itself and opens as soon as your computer answers. Tip: turn on <b>Keep awake</b> on the computer so it never sleeps on you.</p>
  <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center"><button class="btn" data-act="retry">Try again</button><button class="btn2" data-act="unpair">Pair again</button></div>${pairs().length > 1 ? `<div class="col" style="gap:8px;align-items:center"><span class="lb">OR SWITCH COMPUTER</span><div class="tabs" style="justify-content:center">${pairs().filter((p) => p.channel !== (activePair() || {}).channel).map((p) => `<button class="chip" data-act="switch-pc" data-v="${h(p.channel)}">${h(p.name)}</button>`).join('')}</div></div>` : ''}</section>`;
}

let softTimer = null;
function softRefresh() { clearTimeout(softTimer); softTimer = setTimeout(() => { if (flowBusy()) return softRefresh(); const a = document.activeElement; if (a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) && a.value) return; render(true); }, 250); }
window.addEventListener('hashchange', () => { if (TR.on && TR.name === 'project' && route()[0] !== 'project') tourEnd(); // a project's tour ends when you leave the project
 if (S.drawer) { S.drawer = false; const sh = document.querySelector('.shell'); if (sh) sh.classList.remove('drawer'); } if (REMOTE && /pair=/.test(location.hash)) { if (RL) RL.close(); RL = null; S.user = null; boot(); } else render(); });

// ---------- render ----------
async function render(soft) {
  document.documentElement.classList.remove('booting');
  const r = route();
  if (!S.user) return renderPublic(r);
  if (window.miloDesktop && window.miloDesktop.setupDone && S.deskSetup !== !!S.user.onboarded) { S.deskSetup = !!S.user.onboarded; window.miloDesktop.setupDone(S.deskSetup); } // the window's + (new tab) shows once setup is done
  if (!S.user.onboarded) return renderOnboarding();
  const view = r[0] || 'home';
  if (view === 'setup') return renderSetup(r[1] || 'ai');
  let html = ''; S.ctx = null;
  // Snappy: the page you clicked shows straight away. If what's on it takes a moment, a little orb spins there until it's ready.
  const seq = S.renderSeq = (S.renderSeq || 0) + 1;
  const side = sideLoad(['chats', 'project', 'projects'].includes(view));
  if (!soft) setTimeout(() => { if (S.renderSeq === seq && !S.renderDone) { S.ctx = null; $app.innerHTML = shell(view, `<div class="pgload" role="status">${orb(54)}<span class="muted small">Loading ${h(NAV_NAMES[view] || '')}…</span></div>`); } }, 60);
  S.renderDone = false;
  await side;
  try {
    if (view === 'home') html = await vHome();
    else if (view === 'chats') html = await vChats(r[1], r[2]);
    else if (view === 'projects') html = r[1] === 'new' ? await vNewProject() : await vProjects();
    else if (view === 'project') html = await vProject(r[1], r[2] || 'flow');
    else if (view === 'thinktank') html = await vThinkTank(r[1]);
    else if (view === 'workers') html = await vWorkers();
    else if (view === 'run') html = await vRun(r[1]);
    else if (view === 'reports') html = await vReports(r[1]);
    else if (view === 'usage') html = await vUsage();
    else if (view === 'hardware') html = await vHardware(r[1]);
    else if (view === 'playbook') html = await vPlaybook();
    else if (view === 'suggestions') html = await vSuggestions();
    else if (view === 'studio') html = await vStudio(r[1] || 'flows', r[2]);
    else if (view === 'workflows') html = await vWorkflows(r[1] || '');
    else if (view === 'minis') html = await vMinis(r[1]);
    else if (view === 'automations') html = await vAutomations(r[1]);
    else if (view === 'pods') html = await vPods();
    else if (view === 'cowork') html = r[1] === 'j' && r[2] ? await vCoworkJoined(r[2]) : await vCowork();
    else if (view === 'brains') html = await vBrains(r[1]);
    else if (view === 'tool') html = await vTool(r[1]);
    else if (view === 'settings') html = await vSettings(r[1] || 'account');
    else if (view === 'help') html = vHelp();
    else if (view === 'tab') html = await vTab(r[1]);
    else if (view === 'talk') html = vTalk();
    else if (view === 'migrate') html = await vMigrate();
    else html = await vHome();
  } catch (e) { html = `<div class="pn err">${h(e.message)}</div>`; }
  if (S.renderSeq !== seq) return; // you already clicked somewhere else
  S.renderDone = true;
  const scroll = window.scrollY;
  $app.innerHTML = shell(view, html) + tourHtml();
  if (!UP.loaded && !REMOTE && S.user.role === 'admin') updLoad();
  if (I18N.lang() !== userLang()) I18N.set(userLang());
  if (soft) window.scrollTo(0, scroll);
  if (document.getElementById('repoGrid') && S.repoCat) { document.querySelectorAll('[data-act=repo-cat]').forEach((x) => x.classList.toggle('on', x.dataset.v === S.repoCat)); filterRepos(); }
  if (document.getElementById('wf')) mountFlow();
  if (document.getElementById('ttForm')) ttMeter();
  const lg = document.querySelector('.log'); if (lg) lg.scrollTop = lg.scrollHeight;
  const ms = document.querySelector('.msgs'); if (ms) ms.scrollTop = ms.scrollHeight;
  const af = document.querySelector('[data-autofocus]'); if (af && !soft && !matchMedia('(pointer:coarse)').matches && !document.getElementById('srch')) af.focus();
  deskTheme(); brandTheme(); if (route()[0] === 'project' && !TR.on && !LS.get('tourProject') && document.querySelector('.pteam') && (SB.projects.find((x) => x.id === route()[1]) || {}).kind !== 'workflow') { LS.set('tourProject', 1); setTimeout(() => tourStart('project'), 700); } if (wakeWanted() !== WK.on) wakeSync();
  if (TR.on) setTimeout(() => { const st = tourSteps(TR.name)[TR.i]; if (st && document.getElementById('tourx')) tourPlace(tourEl(st)); }, 50);
  helperMount();
}

// ---------- sidebar: collapse, pinned and recent chats, the ⋯ menu ----------
// sidebar width: drag the edge to resize; drag it small to close it, drag a closed one out to open it
const SBW = () => { const w = Number(LS.get('sbWidth')) || 260; return Math.max(220, Math.min(420, w)); };
document.documentElement.style.setProperty('--sbw', SBW() + 'px');
document.addEventListener('pointerdown', (e) => {
  const g = e.target.closest && e.target.closest('[data-grip]'); if (!g) return;
  e.preventDefault(); const x0 = e.clientX, nav = document.getElementById('sideNav'); const w0 = nav.getBoundingClientRect().width; let moved = false;
  document.body.classList.add('sbdrag');
  const mv = (ev) => {
    const w = w0 + ev.clientX - x0; if (Math.abs(ev.clientX - x0) > 3) moved = true;
    if (SB.collapsed) { if (w > 150) { SB.collapsed = false; LS.set('sbCollapsed', null); document.querySelector('.shell').classList.remove('sbcol'); } else return; }
    if (w < 150) { SB.collapsed = true; LS.set('sbCollapsed', true); document.querySelector('.shell').classList.add('sbcol'); return; }
    const c = Math.max(220, Math.min(420, w)); document.documentElement.style.setProperty('--sbw', c + 'px'); LS.set('sbWidth', c);
  };
  const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.body.classList.remove('sbdrag'); if (moved) render(true); };
  document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
});
document.addEventListener('dblclick', (e) => { if (e.target.closest && e.target.closest('[data-grip]')) { const t = document.querySelector('[data-act=side-toggle]'); if (t) t.click(); } });
const SB = { more: LS.get('sbMore'), collapsed: !!LS.get('sbCollapsed'), chats: [], projects: [], at: 0, problems: 0, menu: null };
async function sideLoad(force) {
  if (!force && Date.now() - SB.at < 8000) return;
  try { const [c, p, pb, stx] = await Promise.all([api('/api/chats'), api('/api/projects'), api('/api/problems').catch(() => ({ problems: [] })), api('/api/studio').catch(() => ({ tools: [] }))]); SB.tools = stx.tools || []; SB.chats = c.chats || []; SB.projects = p.projects || []; SB.problems = (pb.problems || []).filter((x) => x.status === 'open').length; SB.at = Date.now(); } catch {}
}
function sideListHtml() {
  const r = route(); const curChat = r[0] === 'chats' ? r[1] : ''; const curProj = r[0] === 'project' ? r[1] : '';
  const row = (k, x) => { const on = (k === 'chat' && x.id === curChat) || (k === 'project' && x.id === curProj);
    return `<div class="sitem${on ? ' on' : ''}"><a href="#/${k === 'chat' ? 'chats' : 'project'}/${x.id}" title="${h(x.title || x.name)}">${k === 'project' ? (projLogo(x.id, 15) || svg(ICON.projects)) : x.projectId ? projLogo(x.projectId, 14) : ''}<span>${h(x.title || x.name)}</span></a><button type="button" class="sdots" data-act="side-menu" data-k="${k}" data-id="${x.id}" aria-label="More options for ${h(x.title || x.name)}" title="More">⋯</button></div>`; };
  const pins = [...SB.projects.filter((p) => p.pinned).map((p) => row('project', p)), ...SB.chats.filter((c) => c.pinned).map((c) => row('chat', c))];
  const recent = SB.chats.filter((c) => !c.pinned).slice(0, 300).map((c) => row('chat', c));
  return `${pins.length ? `<span class="navsec lb">PINNED</span>${pins.join('')}` : ''}<span class="navsec lb">RECENT CHATS</span>${recent.length ? recent.join('') : '<span class="muted small sempty">Your chats show up here.</span>'}`;
}
function sidePaint() { const el = document.getElementById('sbChats'); if (el) el.innerHTML = sideListHtml(); }
// Which of your computers is close to its limits (processor, memory, graphics, disk), for the warning on Hardware.
function hwLimits(l) {
  const out = []; if (!l) return out;
  if (l.cpu >= 90) out.push(['Processor', l.cpu + '%']); if (l.mem >= 90) out.push(['Memory', l.mem + '%']); if (l.gpu != null && l.gpu >= 90) out.push(['Graphics card', l.gpu + '%']);
  for (const d of l.drives || []) if (d.totalGB && d.freeGB / d.totalGB < 0.08) out.push([`Disk ${d.name}`, Math.round(d.freeGB) + ' GB free']);
  return out;
}
async function hwWarnCheck() { if (REMOTE) return; try { const n = await api('/api/network'); const hot = (n.devices || []).filter((d) => d.online && hwLimits(d.load || (d.me ? n.load : null)).length); const was = SB.hwWarn; SB.hwWarn = hot.length ? hot.map((d) => `${d.name}: ${hwLimits(d.load || n.load).map((x) => x[0]).join(', ')}`).join(' · ') + ' near the limit' : ''; if (was !== SB.hwWarn) sidePaintNav(); } catch {} }
function sidePaintNav() { const a = document.querySelector('.navlist a[href="#/hardware"]'); if (!a) return; const w = a.querySelector('.navwarn'); if (SB.hwWarn && !w) a.insertAdjacentHTML('beforeend', `<span class="navwarn" title="${h(SB.hwWarn)}">${svg('M12 3l10 18H2zM12 10v5M12 18h.01')}</span>`); else if (!SB.hwWarn && w) w.remove(); else if (w) w.title = SB.hwWarn; }
setInterval(() => { if (S.user && S.user.onboarded) hwWarnCheck(); }, 30000); setTimeout(() => hwWarnCheck(), 6000);
async function sideRefresh() { await sideLoad(true); sidePaint(); const b = document.querySelector('.navbadge'); if (b) b.textContent = SB.problems; }
function sideMenu(btn) {
  sideMenuClose();
  const k = btn.dataset.k, id = btn.dataset.id;
  const x = k === 'chat' ? SB.chats.find((c) => c.id === id) : SB.projects.find((p) => p.id === id); if (!x) return;
  const it = (act, icon, label, danger) => `<button type="button" role="menuitem" data-act="${act}" data-k="${k}" data-id="${id}" class="${danger ? 'smdanger' : ''}">${svg(icon)}<span>${label}</span></button>`;
  const m = document.createElement('div'); m.className = 'smenu pn'; m.id = 'sMenu'; m.setAttribute('role', 'menu');
  m.innerHTML = [...(window.miloDesktop && window.miloDesktop.newTab ? [it('sm-newtab', 'M4 6h16v12H4zM4 10h16', 'Open in new tab')] : []), it('sm-usage', ICON.usage, 'Usage report'), it('sm-pin', 'M12 17v5M8 3h8l-1 6 3 4H6l3-4z', x.pinned ? 'Unpin' : 'Pin'),
    k === 'chat' ? it('sm-project', ICON.projects, x.projectId ? 'Move to another project' : 'Add to project') : it('sm-open', ICON.projects, 'Open project'),
    it('sm-rename', 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4', 'Rename'),
    k === 'chat' ? it('sm-save', 'M5 3h11l3 3v15H5zM8 3v6h8', x.saved ? 'Unsave' : 'Save chat') : it('sm-tt', ICON.thinktank, 'Send to Think Tank'),
    k === 'chat' ? it('sm-del', 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3', 'Delete', true) : it('sm-archive', 'M3 5h18v4H3zM5 9v11h14V9M10 13h4', 'Archive', true)].join('');
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(); const w = 220;
  m.style.left = Math.min(innerWidth - w - 8, r.right + 6) + 'px'; m.style.top = Math.min(innerHeight - m.offsetHeight - 8, r.top) + 'px';
  SB.menu = m; const first = m.querySelector('button'); if (first) first.focus();
}
function sideMenuClose() { const m = document.getElementById('sMenu'); if (m) m.remove(); SB.menu = null; }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && HP.resizing) { HP.resizing = false; helperDraw(); } if (e.key === 'Escape' && SB.menu) sideMenuClose(); });
document.addEventListener('click', (e) => { if (SB.menu && !e.target.closest('#sMenu') && !e.target.closest('[data-act=side-menu]')) sideMenuClose(); }, true);
const usd = (n) => '$' + (Number(n) || 0).toFixed(2);
async function usageModal(k, id) {
  const x = k === 'chat' ? SB.chats.find((c) => c.id === id) : SB.projects.find((p) => p.id === id);
  const u = await api(`/api/usage?${k}=${encodeURIComponent(id)}&days=365`);
  const rows = u.engines;
  modal(`<div class="spread"><span><span class="lb">USAGE REPORT · ${k === 'chat' ? 'CHAT' : 'PROJECT'}</span><br><span class="hd" style="font-size:20px">${h(x ? (x.title || x.name) : '')}</span></span><button class="btn2 sm" data-act="modal-close">Close</button></div>
  <div class="ustat">${[['Runs', u.total.runs], ['Time', dur(u.total.minutes * 60000)], ['Tokens', fmtN(u.total.tokens)], ['Spent', u.total.costUsd ? usd(u.total.costUsd) : '$0']].map(([a, b]) => `<div><span class="lb">${a}</span><b>${b}</b></div>`).join('')}</div>
  ${rows.length ? `<span class="lb">BY ENGINE</span>${rows.map((e) => `<div class="urow"><span><b>${h(e.name)}</b><br><span class="mono small" style="color:var(--mut)">${h(e.plan)}</span></span><span class="mono small">${e.runs} run${e.runs === 1 ? '' : 's'} · ${dur(e.minutes * 60000)} · ${fmtN(e.input + e.output)} tokens${e.costUsd ? ' · ' + usd(e.costUsd) : ''}</span><span class="ushare" title="${e.share}% of the work"><i style="width:${e.share}%"></i></span></div>`).join('')}` : '<span class="muted small">No AI work recorded here yet.</span>'}
  <span class="muted small">Money is shown when the AI reports it (API keys and pay-per-use clouds). Claude and ChatGPT plans don’t share what’s left of your limit with other apps.</span>`);
}

// the "Talk to Milo" bar shows where starting a chat makes sense
function bellHtml() {
  const n = alNew().length, all = AL.list.length; const top = alTop();
  return `<button type="button" class="bell${n ? ' has k-' + top.kind : ''}" data-act="bell" aria-label="Notifications${n ? ': ' + n : ''}" aria-expanded="${!!S.bellOpen}" title="Notifications">${svg('M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0')}${n ? `<span class="bellct">${n}</span>` : ''}</button>
    ${S.bellOpen ? `<section class="bellpop" role="dialog" aria-label="Notifications"><div class="spread"><b>Notifications</b>${all ? '<button class="link small" data-hp="al-clear">Clear all</button>' : ''}</div>
      ${all ? AL.list.map((x) => `<div class="mh-al k-${x.kind}${x.seen ? ' seen' : ''}"><span class="mh-ald" aria-hidden="true"></span><span class="mh-alt"><span class="lb">${AL_LABEL[x.kind]}</span>${h(x.text)}</span><span class="mh-ala">${x.go ? `<button class="btn sm" data-hp="al-go" data-id="${x.id}">Open</button>` : ''}<button class="mh-alx" data-hp="al-x" data-id="${x.id}" aria-label="Dismiss">×</button></span></div>`).join('') : '<div class="bellnone">'+orb(46, 'mini')+'<span class="muted">You’re all caught up.</span></div>'}</section>` : ''}`;
}
function bellPaint() { const b = document.getElementById('bellSlot'); if (b) b.innerHTML = bellHtml(); }
document.addEventListener('click', (e) => { if (S.bellOpen && !e.target.closest('#bellSlot')) { S.bellOpen = false; bellPaint(); } }, true);
// A name spelled out as a tile, like the website does for Milo: the first letters light up.
const acroPill = (words) => `<span class="acro-pill" aria-label="${h(words.join(' '))}"><i aria-hidden="true"></i>${words.map((w) => `<span>${h(w).replace(/(^\p{L}|-\p{Lu})/gu, (m) => m.length > 1 ? `-<b>${m[1]}</b>` : `<b>${m}</b>`)}</span>`).join('')}</span>`;
// The orb's look: the orb itself, one of Milo's characters, or one you made (Settings › Orb).
const CHAR = { svg: {}, loading: {} };
const orbScale = () => { const v = Number(LS.get('orbScale')); return v >= 0.5 && v <= 2.5 ? v : 1; };
const charPref = () => ((S.user || {}).prefs || {}).orbChar || { id: 'orb' };
// "It's working": dots, what it's doing, and how long it's been, like Claude's own app. Ticks every second.
// Suggested things to ask, like Claude and ChatGPT show in an empty chat. A new mix each time.
const ASK_SUGG = ['Write a friendly follow-up email to a customer who went quiet', 'Explain how compound interest works with a simple example', 'Plan my week: I have 3 big tasks and 2 meetings', 'Give me 10 name ideas for a small business', 'Turn these notes into a clear to-do list', 'What should I ask a contractor before hiring them?', 'Summarize the pros and cons of leasing vs buying a truck', 'Draft a short social post announcing a new service', 'Help me write a polite reply to a late invoice', 'Brainstorm 5 ways to get more customer reviews', 'Make a packing list for a 3-day work trip', 'Explain what an API key is, simply', 'Rewrite this so it sounds more professional', 'Give me a simple budget template for a small project', 'What are good questions for a first sales call?', 'Help me set up a weekly routine for my business', 'Write a job post for a part-time helper', 'Compare three ways to back up my computer'];
// An answer that walks you through something on another website (GitHub, Google Cloud Console, getting an API key…):
// one press hands it to the desktop orb, which opens the page and points at each thing to click.
// "Reach it from other computers": GitHub (a new private repo, or one you have) or Google Drive.
async function reachGitNew(pid, name) {
  const g = await api(`/api/projects/${pid}/git`); const tl = g.tools || {};
  if (!tl.gh || !tl.ghUser) throw new Error('Sign in to GitHub first (Settings › Connectors).');
  await api(`/api/projects/${pid}/git/link`, { method: 'POST', body: { repo: `${tl.ghUser}/${String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'milo-project'}`, create: true } });
  toast('Made a private GitHub repo for it.');
}
async function reachHtml(p) {
  let g = null, sy = null; try { [g, sy] = await Promise.all([api(`/api/projects/${p.id}/git`).catch(() => null), api('/api/sync').catch(() => null)]); } catch {}
  const st = (g && g.status) || {}; const tl = (g && g.tools) || {};
  const repo = st.repo && st.remote ? st.remote.replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '') : '';
  const drive = !!(p.sync && p.sync.on);
  const where = [repo && `GitHub (${h(repo)})`, drive && 'Google Drive'].filter(Boolean);
  const opt = (k, title, sub, on, act) => `<div class="su-tile${on ? ' on' : ''}"><b>${title}</b><span class="muted small">${sub}</span><span class="su-tact">${on ? '<span class="tag okc">✓ ON</span>' : act}</span></div>`;
  return `<section class="pn col" style="gap:10px"><div class="spread"><span><span class="lb okc">REACH IT FROM OTHER COMPUTERS</span><br><span class="muted small">${where.length ? 'Reachable from: ' + where.join(' and ') + '.' : 'Right now it’s only on this computer. Pick one if you also work on it at the office or at home.'}</span></span></div>
    <div class="su-tiles">
      ${opt('ghn', 'New GitHub repo', 'A new private repo, made for you', !!repo, tl.gh && tl.ghUser ? `<button class="btn2 sm" data-act="reach-gh-new" data-id="${p.id}" data-n="${h(p.name)}">Make it</button>` : '<a class="btn2 sm" href="#/settings/connectors" style="text-decoration:none;display:inline-flex;align-items:center">Sign in to GitHub</a>')}
      ${opt('gh', 'GitHub repo you have', 'Link one you already made', !!repo, `<a class="btn2 sm" href="#/project/${p.id}/github" style="text-decoration:none;display:inline-flex;align-items:center">Link it</a>`)}
      ${opt('dr', 'Google Drive', 'Saved to your Drive after every step', drive, sy && sy.root ? `<button class="btn2 sm" data-act="sync-proj" data-id="${p.id}" data-v="1">Turn on</button>` : '<a class="btn2 sm" href="#/settings/sync" style="text-decoration:none;display:inline-flex;align-items:center">Set up Drive</a>')}
      ${opt('drx', 'A different Drive folder', 'Use another Drive folder for your projects', false, '<a class="btn2 sm" href="#/settings/sync" style="text-decoration:none;display:inline-flex;align-items:center">Pick folder</a>')}
    </div><span class="muted small">GitHub is best for code (apps, sites, games). Drive is best for everything else (documents, images, research). The project memory goes along either way.</span></section>`;
}
function orbHelpBtn(chat, m) {
  if (REMOTE || !window.miloDesktop || m.error || m.role === 'you') return '';
  const ai = chat.messages.filter((x) => x.role !== 'you' && !x.pending); if (ai[ai.length - 1] !== m) return ''; // only the newest answer
  const t = String(m.text || ''); const urls = (t.match(/https?:\/\/[^\s)>\]"'`]+/g) || []).filter((u) => !/localhost|127\.0\.0\.1|milo-sage/i.test(u));
  const steps = (t.match(/^\s*(\d+[.)]|[-*•])\s+\S/gm) || []).length;
  const setupy = /\b(sign in|log in|click|press|go to|open|create|new project|api key|token|settings|console|dashboard|enable|credentials|repository|repo|oauth|billing)\b/i.test(t);
  if (!(steps >= 2 && setupy && (urls.length || /\b(console|dashboard|github|google cloud|vercel|supabase|stripe|aws|azure|firebase|openai|anthropic)\b/i.test(t)))) return '';
  const i = chat.messages.indexOf(m); const q = [...chat.messages.slice(0, i)].reverse().find((x) => x.role === 'you');
  const url = (urls.find((u) => /console|dashboard|settings|keys|new|github\.com|cloud\.google/i.test(u)) || urls[0] || '').replace(/[.,;:]+$/, '');
  S.orbHelp = S.orbHelp || {}; S.orbHelp[chat.id] = { goal: String((q && q.text) || 'Set this up').replace(/\s+/g, ' ').slice(0, 200), url, notes: t.slice(0, 3000) };
  return `<div class="orbhelp"><button class="btn2 sm" data-act="orb-help" data-id="${h(chat.id)}">${svg(ICON.orb || 'M12 12m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0')} Have the orb walk me through it</button><span class="muted small">It opens the page and points at each thing to click.</span></div>`;
}
function suggChips(n = 4) { const pick = [...ASK_SUGG].sort(() => Math.random() - 0.5).slice(0, n); return `<div class="suggs">${pick.map((x) => `<button type="button" class="sugg" data-act="sugg-use" data-v="${h(x)}">${h(x)}</button>`).join('')}</div>`; }
function thinkHtml(label, since, extra) {
  const t0 = since ? new Date(since).getTime() : Date.now();
  return `<div class="think"><span class="tdots" aria-hidden="true"><i></i><i></i><i></i></span><span class="tlab">${h(label)}</span><span class="tsec mono" data-since="${t0}">${thinkSecs(t0)}</span>${extra || ''}</div>`;
}
function thinkSecs(t0) { const s = Math.max(0, Math.round((Date.now() - t0) / 1000)); return s < 60 ? s + 's' : Math.floor(s / 60) + 'm ' + (s % 60) + 's'; }
setInterval(() => { for (const el of document.querySelectorAll('.think [data-since]')) el.textContent = thinkSecs(Number(el.dataset.since)); }, 1000);
function charHtml(size, pref) {
  const c = pref || charPref(); const M = window.MiloChars;
  if (!M || !c.id || c.id === 'orb') return orb(size, 'mini');
  if (c.custom) {
    if (!CHAR.svg[c.id] && !CHAR.loading[c.id]) { CHAR.loading[c.id] = true; api('/api/characters/' + c.id).then((r) => { CHAR.svg[c.id] = r.svg; try { helperDraw(); } catch {} if (['settings', 'setup'].includes(route()[0])) render(true); }).catch(() => {}); }
    return CHAR.svg[c.id] ? `<span class="chwrap" style="width:${Math.round(size * 1.45)}px;height:${Math.round(size * 1.45)}px;margin:${-Math.round(size * 0.22)}px">${M.svg(c.id, CHAR.svg[c.id])}</span>` : orb(size, 'mini');
  }
  return M.has(c.id) ? `<span class="chwrap" style="width:${Math.round(size * 1.45)}px;height:${Math.round(size * 1.45)}px;margin:${-Math.round(size * 0.22)}px">${M.svg(c.id)}</span>` : orb(size, 'mini');
}
const NAV_MAIN = [['home', 'Home'], ['chats', 'Chats'], ['projects', 'Projects'], ['workflows', 'Workflows'], ['automations', 'Automations'], ['pods', 'Pods'], ['cowork', 'Cowork'], ['brains', 'Brains'], ['minis', 'Milo Minis'], ['studio', 'Studio'], ['thinktank', 'Think Tank']];
// Google and Slack need a one-time developer setup to connect directly. The easy way for most people is
// through their own Zapier account: one sign-in, then switch the app on in Zapier.
const zapAlt = (zap) => (zap ? `<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="https://mcp.zapier.com" target="_blank" rel="noopener noreferrer" title="The easy way: switch it on in your Zapier connection">Easy way: turn on in Zapier ↗</a>` : `<button class="btn2 sm" data-act="conn-key" data-v="zapier" title="The easy way: one Zapier sign-in, no Google or Slack developer setup">Easy way: through Zapier</button>`) + `<button class="btn2 sm guidebtn" data-guide="zapier" title="The orb walks you through it"><span class="gdot"></span>Show me</button>`;
// Which walkthrough fits the page you're on ("Walk me through it" in the top bar).
function guideFor() {
  if (!window.MiloGuide) return '';
  const r = route().join('/');
  const map = { 'settings/engines': 'ai', 'settings/phone': 'phone', 'settings/connectors': 'connector', 'projects/new': 'project', projects: 'project', automations: 'automation', pods: 'pods', cowork: 'cowork' };
  const g = map[r] === 'pods' ? 'pod' : map[r]; return g && window.MiloGuide.has(g) ? g : '';
}
const guideBtn = (name, label = 'Let the orb walk you through it') => window.MiloGuide && window.MiloGuide.has(name) ? `<button type="button" class="btn2 sm guidebtn" data-guide="${name}"><span class="gdot"></span>${h(label)}</button>` : '';
// Simple mode: new people see just the four things they need first. Everything else is one press away.
const SIMPLE_NAV = ['home', 'chats', 'projects', 'automations'];
const isSimple = () => !!(S.user && S.user.prefs && S.user.prefs.simple);
const NAV_MORE = () => [['workers', 'Workers'], ['reports', 'Reports'], ['usage', 'Usage'], ['hardware', 'Hardware'], ['playbook', 'Playbook'], ['suggestions', S.meta && S.meta.owner && S.user.role === 'admin' ? 'Suggestions inbox' : 'Suggestions']];
const NAV_NAMES = { home: 'Home', chats: 'Chats', projects: 'Projects', workflows: 'Workflows', automations: 'Automations', pods: 'Pods', cowork: 'Cowork', brains: 'Brains', tool: 'Pods', project: 'Projects', minis: 'Milo Minis', studio: 'Studio', thinktank: 'Think Tank', workers: 'Workers', run: 'Workers', reports: 'Reports', usage: 'Usage', hardware: 'Hardware', playbook: 'Playbook', suggestions: 'Suggestions', settings: 'Settings', help: 'How to use', tab: 'Board', talk: 'Talk mode', migrate: 'Bring your AI stuff' };
ICON.pods = 'M12 2l8 4.5v9L12 20l-8-4.5v-9zM4 6.5l8 4.5 8-4.5M12 11v9';
ICON.automations = 'M13 3L4 14h7l-1 7 9-11h-7z';
ICON.search = 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4';
ICON.newtab = 'M3 6h18v14H3zM3 10h18M12 13v4M10 15h4';
ICON.globe = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z';
ICON.pencil = 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4';
ICON.more = 'M6 12h.01M12 12h.01M18 12h.01';
ICON.talk = 'M12 3v18M8 7v10M4 10v4M16 7v10M20 10v4';
// what the header says you're in: a chat, a project, or a part of Milo (views fill S.ctx)
function ctxHtml(view) {
  const c = S.ctx; const ib = (act, icon, label, extra = '') => `<button type="button" class="ib sm" data-act="${act}" ${extra} title="${label}" aria-label="${label}">${svg(icon)}</button>`;
  if (c && c.k === 'chat') {
    const pj = c.projectId ? SB.projects.find((p) => p.id === c.projectId) : null;
    return `<span class="ctx"><a href="#/chats" class="ctxsec">Chats</a><span class="ctxsl">/</span><b class="ctxname" title="${h(c.title)}">${h(c.title)}</b>${ib('sm-rename', ICON.pencil, 'Rename this chat', `data-k="chat" data-id="${c.id}"`)}
      <button type="button" class="ctxproj" data-act="sm-project" data-k="chat" data-id="${c.id}" title="${pj ? 'Move to another project' : 'Add this chat to a project'}">${pj && projLogo(pj.id, 15) || svg(ICON.projects)}<span>${pj ? h(pj.name) : 'Add to project'}</span></button>
      <button type="button" class="ctxproj" data-act="tt-panel" data-id="${c.id}" title="Send this conversation to Think Tank: several AIs pressure-test it">${svg(ICON.thinktank)}<span>Send to Think Tank</span></button></span>`;
  }
  if (c && c.k === 'project') return `<span class="ctx">${(SB.projects.find((x) => x.id === c.id) || {}).kind === 'automation' ? '<a href="#/automations" class="ctxsec">Automations</a>' : (SB.projects.find((x) => x.id === c.id) || {}).kind === 'workflow' ? '<a href="#/workflows" class="ctxsec">Workflows</a>' : '<a href="#/projects" class="ctxsec">Projects</a>'}<span class="ctxsl">/</span>${projLogo(c.id, 22)}<b class="ctxname" title="${h(c.name)}">${h(c.name)}</b>${ib('sm-rename', ICON.pencil, 'Rename this project', `data-k="project" data-id="${c.id}"`)}
      <button type="button" class="ctxproj" data-act="tt-from-project" data-id="${c.id}" title="Start a Think Tank session about this project">${svg(ICON.thinktank)}<span>Think Tank session</span></button></span>`;
  const PDESC = { workflows: 'Boards of AI steps for anything: research teams, builds, studio work, business. Save your own, reuse them, add them to projects.', home: 'Your base: what needs you, what’s running, and a box to ask anything.', chats: 'Talk to any of your AIs. Every chat is saved here.', projects: 'A folder on your computer with a board of steps, each done by an AI.', automations: 'A small team of AIs that does a job on its own: on a schedule, when a file arrives, or when you press Run.', pods: 'Describe a tool, game or dashboard, and an AI builds it to run right here.', cowork: 'Share projects, automations and Pods with people you work with.', brains: 'Libraries on your computer that your AIs can search: notes, files, sites, manuals.', minis: 'Little Milos for one job each, with their own instructions and files. They can run on a schedule.', studio: 'Bigger jobs: deep research, hand-off tasks, photo and video tools, meeting notes and more.', thinktank: 'Send an idea to several AIs at once; get where they agree, where they differ, and a plan.', workers: 'What every AI is doing right now, and everything it did.', run: 'One AI job, step by step.', reports: 'Finished work from your projects and automations.', usage: 'Which AI did the work, how much of each plan you’ve used, and time per project.', hardware: 'How hard this computer is working, and which of Milo’s own AIs are using it.', playbook: 'Which AI Milo picks for each kind of job, how each one is doing, and your connectors.', suggestions: 'Problems with a plain fix, and a place to send ideas.', settings: 'Everything about how Milo works for you. Changes save as you make them.', talk: 'Talk out loud with Milo, back and forth.', migrate: 'Move projects in from ChatGPT, Claude, Gemini or this computer.', help: 'How to use Milo.' };
  const nm = view === 'settings' ? 'Settings' : view === 'tab' ? ((S.boards || []).find((b) => b.id === route()[1]) || {}).name || 'Board' : NAV_NAMES[view] || h(sysName());
  return `<span class="ctx"><span class="ctxico">${view === 'minis' ? orb(18, 'mini', true) : svg(ICON[view === 'project' ? 'projects' : view === 'run' ? 'workers' : view === 'tool' ? 'pods' : view] || ICON.home)}</span><b class="ctxname">${h(nm)}</b>${PDESC[view] ? `<span class="ctxdesc" title="${h(PDESC[view])}">${h(PDESC[view])}</span>` : ''}${c && c.sub ? `<span class="ctxsl">/</span><span class="ctxsub">${h(c.sub)}</span>` : ''}${c && c.rk ? ib('rn', ICON.pencil, 'Rename', `data-k="${c.rk}" data-id="${h(c.rid)}" data-n="${h(c.sub || '')}"`) : view === 'tab' ? ib('rn', ICON.pencil, 'Rename this board', `data-k="board" data-id="${h(route()[1])}" data-n="${h(nm)}"`) : ''}${view !== 'home' && view !== 'settings' && !REMOTE ? `<button type="button" class="ctxproj ctxorb" data-act="orb-about" data-v="${h(nm)}" title="Ask the orb about ${h(nm)}: how it works, or how to do your idea with it">${svg(ICON.orb || 'M12 12m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0')}<span>Talk to the orb about this</span></button>` : ''}</span>`;
}
function shell(view, inner) {
  const cur = view === 'tool' ? 'pods' : view === 'project' ? ((SB.projects.find((x) => x.id === route()[1]) || {}).kind === 'workflow' ? 'workflows' : (SB.projects.find((x) => x.id === route()[1]) || {}).kind === 'automation' ? 'automations' : 'projects') : view === 'run' ? 'workers' : view;
  const col = SB.collapsed && !REMOTE;
  const simple = isSimple();
  const more = simple ? [] : NAV_MORE(); const moreOpen = SB.more == null ? more.some(([k]) => k === cur) : !!SB.more;
  const probs = SB.problems ? `<span class="navbadge" title="${SB.problems} open problem${SB.problems === 1 ? '' : 's'}">${SB.problems}</span>` : '';
  const nl = ([k, l], cls = '') => `<a href="#/${k}" class="${cur === k ? 'on' : ''}${cls}" ${cur === k ? 'aria-current="page"' : ''} title="${h(l)}">${k === 'minis' ? `<span class="navorb" aria-hidden="true">${orb(18, 'mini', true)}</span>` : svg(ICON[k] || ICON.help)}<span>${l}</span>${k === 'settings' ? probs : ''}${k === 'hardware' && SB.hwWarn ? `<span class="navwarn" title="${h(SB.hwWarn)}">${svg('M12 3l10 18H2zM12 10v5M12 18h.01')}</span>` : ''}</a>`;
  const desk = !!(window.miloDesktop && window.miloDesktop.newTab);
  return `<div class="shell${col ? ' sbcol' : ''}${S.drawer ? ' drawer' : ''}"><div class="drawerbg" data-act="drawer-close" aria-hidden="true"></div>
<nav class="side pn" aria-label="Main" id="sideNav">
  <div class="brand">${brandOrbHtml(col)}<div class="brandtx"><div class="name">${h(sysName())}</div><div class="mono small" style="color:var(--mut);font-size:10px;letter-spacing:.14em">${S.meta && S.meta.owner && S.user.role === 'admin' ? 'OWNER' : 'YOUR AI'}</div></div><button type="button" class="sbtog" data-act="side-toggle" aria-label="${col ? 'Expand the sidebar' : 'Hide the sidebar'}" title="${col ? 'Expand sidebar' : 'Hide sidebar'}">${svg('M4 4h16v16H4zM9 4v16' + (col ? 'M13 9l3 3-3 3' : 'M16 9l-3 3 3 3'))}</button></div>
  <div class="sbnew"><button type="button" data-act="chat-new" class="btn sm sbchat" title="New chat">${svg('M12 5v14M5 12h14')}<span>New chat</span></button><a href="#/projects/new" class="btn2 sm sbproj" title="New project" aria-label="New project">${svg(ICON.projects)}<span class="pl">Project</span></a></div>
  <div class="navlist">${(simple ? NAV_MAIN.filter(([k]) => SIMPLE_NAV.includes(k) || k === cur) : NAV_MAIN).map((x) => nl(x)).join('')}
    ${simple ? `<button type="button" class="nmorebtn" data-act="simple-off" title="Show all of Milo’s features">${svg('M12 5v14M5 12h14')}<span>Show all features</span></button>` : moreOpen ? '' : `<button type="button" class="nmorebtn" data-act="side-more" aria-expanded="false" title="More">${svg('M6 9l6 6 6-6')}<span>More</span></button>`}
    ${more.map((x) => nl(x, ' nmore' + (moreOpen ? ' show' : ''))).join('')}${moreOpen ? `<button type="button" class="nmorebtn open" data-act="side-more" aria-expanded="true" title="Less">${svg('M6 15l6-6 6 6')}<span>Less</span></button>` : ''}${nl(['settings', 'Settings'], ' nset')}</div>
  <div class="sbboards"><span class="navsec lb sbhead">BOARDS<button type="button" class="sbadd" data-act="tab-new" title="New board" aria-label="New board">${svg('M12 5v14M5 12h14')}</button></span>
    ${(S.boards || []).map((b) => `<a href="#/tab/${b.id}" class="mytab${view === 'tab' && route()[1] === b.id ? ' on' : ''}" title="${h(b.name)}"><span class="tabico" aria-hidden="true">${h(b.icon)}</span><span>${h(b.name)}</span></a>`).join('')}${(S.boards || []).length ? '' : '<a href="#" data-act="tab-new" class="mytab add" title="New board"><span class="tabico" aria-hidden="true">+</span><span>New board</span></a>'}</div>
  <div class="sbchats" id="sbChats">${sideListHtml()}</div>
  <div class="sbfoot">${nl(['settings', 'Settings'], ' sbset')}<a href="#/help" class="sbhelp" title="How to use" aria-label="How to use">${svg(ICON.help)}</a>${!REMOTE && S.user.role === 'admin' ? `<button type="button" class="sbhelp sbquit" data-act="quit" title="Quit Milo" aria-label="Quit Milo">${svg('M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0')}</button>` : ''}</div>
  <div class="sbgrip" data-grip title="Drag to resize. Double-click to ${col ? 'open' : 'close'}." aria-hidden="true"></div>
</nav>
<main>
  <div class="topbar"><button type="button" class="ib mhamb" data-act="drawer" aria-label="Menu" title="Menu">${svg('M4 7h16M4 12h16M4 17h10')}</button>${REMOTE ? `<a href="#/settings/computers" class="pcchip" title="Your Milos: switch, sign out, Face ID"><span id="linkdot" class="linkdot${RL && RL.joined ? ' on' : ''}"></span>${h((activePair() || {}).name || 'Computer')}</a>` : ''}${ctxHtml(view)}<span class="grow"></span>
    ${guideFor() ? `<button type="button" class="btn2 sm guidebtn gtop-btn" data-guide="${guideFor()}" title="The orb shows you each step and points at what to press"><span class="gdot"></span><span class="gl">Walk me through it</span></button>` : ''}
    <button type="button" class="ib" data-act="page-refresh" title="Refresh this page" aria-label="Refresh this page">${svg('M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7')}</button>
    <button type="button" class="ib" data-act="search" title="Search (Ctrl+K)" aria-label="Search">${svg(ICON.search)}</button>
    <button type="button" class="ib mnew" data-act="chat-new" title="New chat" aria-label="New chat">${svg('M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z')}</button>
    <button type="button" class="ib" data-act="newtab" title="${desk ? 'New tab (Ctrl+T)' : 'Open in a new browser tab'}" aria-label="New tab">${svg(ICON.newtab)}</button>
    ${desk && window.miloDesktop.browser ? `<button type="button" class="ib" data-act="browser" title="Open a web browser inside ${h(sysName())}" aria-label="Web browser">${svg(ICON.globe)}</button>` : ''}
    ${updIconHtml('ib')}<span id="bellSlot">${bellHtml()}</span></div>
  <div id="updSlot">${updBanner()}</div>
  ${ctlBanner()}
  ${inner}
</main>
<nav class="mtabs" aria-label="Tabs">${[['home', 'Home'], ['chats', 'Chats']].map(([k, l]) => `<a href="#/${k}" class="${cur === k ? 'on' : ''}">${svg(ICON[k])}<span>${l}</span></a>`).join('')}<button type="button" class="mtorb${HP.open ? ' on' : ''}" data-act="mt-orb" aria-label="Talk to ${h(sysName())}">${charHtml(40)}</button><a href="#/projects" class="${cur === 'projects' ? 'on' : ''}">${svg(ICON.projects)}<span>Projects</span></a><a href="#/settings" class="${cur === 'settings' ? 'on' : ''}">${svg(ICON.settings)}<span>Settings</span></a></nav></div>`;
}

// ---------- public pages ----------
function renderPublic(r) {
  const p = r[0];
  if (p === 'signup') return renderSignup();
  if (p === 'signin') return renderSignin();
  if (p === 'bring' && !S.meta.hasUsers && !REMOTE) return renderBring();
  if (p === 'connect' && !S.meta.hasUsers && !REMOTE) return renderConnect();
  $app.innerHTML = `<section class="landing">
  <div class="gridfx" aria-hidden="true"></div><div class="scanline" aria-hidden="true"></div>
  <div class="orb" style="width:min(300px,70vw);height:min(300px,70vw)" aria-hidden="true"><div class="radar"></div><div class="ticks"></div><div class="o1"></div><div class="o2"></div><div class="o3"></div><div class="oc"></div></div>
  <span class="lb boot1" style="color:var(--a);letter-spacing:.3em">[ SYSTEM ONLINE ]</span>
  <h1 class="hd flick" style="margin:0;font-size:clamp(40px,7vw,78px);line-height:1.02;font-weight:500;color:#F2FFFC">Your new<br><span class="grad">AI dashboard.</span></h1>
  <span class="mono boot2" style="font-size:14px;color:#9FD8E8">&gt; ${h(sysName().toLowerCase())} // ${REMOTE ? 'linked to your computer' : S.meta.hasUsers ? 'ready for operator' : 'awaiting first operator'}<span class="caret">_</span></span>
  <div class="boot3" style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center">
    ${REMOTE || (S.meta.hasUsers && S.meta.registration === 'closed') ? '' : '<a href="#/signup" class="btn" style="display:inline-flex;align-items:center;min-height:52px;padding:0 30px;text-decoration:none">Get started</a>'}
    ${S.meta.hasUsers ? '<a href="#/signin" class="btn2" style="display:inline-flex;align-items:center;min-height:52px;padding:0 30px;text-decoration:none">Sign in</a>' : REMOTE ? '' : '<a href="#/connect" class="btn2" style="display:inline-flex;align-items:center;min-height:52px;padding:0 30px;text-decoration:none">I already have Milo: connect this computer</a>'}
  </div>
  <div class="bootlog mono" aria-hidden="true"><span class="boot1">› core.init ............ ok</span><span class="boot2">› link.secure .......... ok</span><span class="boot3">› storage.local ........ ok</span><span class="boot4">› awaiting operator<span class="caret">_</span></span></div>
</section>`;
}

function renderSignup() {
  const first = !S.meta.hasUsers;
  $app.innerHTML = `<div style="padding:20px"><a href="#/" class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none">← Back</a><section class="pn authbox">
  <span class="lb" style="color:var(--a)">${first ? 'FIRST ACCOUNT · BECOMES ADMIN' : 'NEW ACCOUNT'}</span><h1 class="h1">Create your account</h1>
  <p class="muted small" style="margin:0">Your account lives only on this computer. Nothing is sent anywhere.</p>
  <form data-form="register" class="col" style="gap:12px"><div class="field"><label class="lb" for="em">EMAIL</label><input id="em" name="email" type="email" class="inp" value="${h(S.signup.email)}" placeholder="you@example.com" autocomplete="email" required><span class="muted small">Used as your sign-in name.</span></div>
  <div class="field"><label class="lb" for="pw1">PASSWORD</label><input id="pw1" name="password" type="password" class="inp" autocomplete="new-password" minlength="8" required></div>
  <div class="field"><label class="lb" for="pw2">TYPE IT AGAIN</label><input id="pw2" name="password2" type="password" class="inp" autocomplete="new-password" required></div>
  ${S.signup.needInvite ? '<div class="field"><label class="lb" for="inv">INVITE CODE</label><input id="inv" name="invite" class="inp mono" placeholder="ABCD-EFGH"></div>' : ''}
  <div class="err" id="formErr"></div><button class="btn">Create account</button></form>
  ${S.meta.hasUsers ? '<div class="small muted">Already have an account? <a href="#/signin">Sign in</a></div>' : ''}</section></div>`;
  const f = $app.querySelector('input'); if (f) f.focus();
}

// A new computer joining your Milo: type the code your main Milo shows, wait for Allow there, then sign in and set up.
function renderConnect() {
  $app.innerHTML = `<div style="padding:20px"><a href="#/" class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none">← Back</a><section class="pn authbox">
  <span class="lb" style="color:var(--a)">CONNECT TO MY MILO</span><h1 class="h1">Add this computer to your Milo</h1>
  <ol class="small" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px"><li>On your main computer, open Milo › <b>Settings › Sync &amp; devices</b> and press <b>Add a computer</b>. It shows a code.</li><li>Type the code here and press Connect.</li><li>Press <b>Allow</b> on your main computer.</li></ol>
  <form data-form="pair-join" class="col" style="gap:12px" id="pjForm"><div class="field"><label class="lb" for="pjc">THE CODE</label><input id="pjc" name="code" class="inp mono" placeholder="ABCD-EFGH-JKLM" autocomplete="off" required style="letter-spacing:.12em;text-transform:uppercase;font-size:20px"></div>
  <div class="err" id="formErr"></div><button class="btn">Connect</button></form>
  <div id="pjState" class="col" style="gap:8px"></div>
  <span class="muted small">After connecting you sign in with your usual Milo email and password, then this computer runs its own short setup: its Milo folder, its AI brain and a look at its hardware.</span>
  <span class="muted small">Moving everything (chats and projects too) from an old computer with no internet? <a href="#/bring">Use a transfer folder instead</a>.</span></section></div>`;
  const f = document.getElementById('pjc'); if (f) f.focus();
}
async function pairJoinWatch() {
  const st = document.getElementById('pjState'), form = document.getElementById('pjForm'); if (!st) return;
  let x; try { x = await api('/api/pair/join'); } catch { return; }
  if (form) form.style.display = x.state === 'connecting' || x.state === 'waiting' ? 'none' : '';
  if (x.state === 'connecting') st.innerHTML = '<span class="small">Finding your other Milo…</span>' + hwBar(30);
  else if (x.state === 'waiting') st.innerHTML = '<span class="small"><b>Now press Allow on your main computer.</b></span><span class="muted small">Waiting for it…</span>';
  else if (x.state === 'done') { st.innerHTML = `<span class="small okc"><b>Connected${x.from ? ' to ' + h(x.from) : ''}.</b> Sign in with your Milo email and password.</span>`; try { S.meta = await api('/api/state'); } catch {} setTimeout(() => { location.hash = '#/signin'; }, 1500); return; }
  else if (x.state === 'refused') { st.innerHTML = '<span class="small">Your main computer said no. Try again, and press Allow there.</span>'; return; }
  else if (x.state === 'error') { st.innerHTML = `<span class="small" style="color:var(--red)">${h(x.error)}</span>`; return; }
  else return;
  setTimeout(pairJoinWatch, 1500);
}

function renderBring() {
  $app.innerHTML = `<div style="padding:20px"><a href="#/" class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none">← Back</a><section class="pn authbox">
  <span class="lb" style="color:var(--a)">BRING YOUR MILO HERE</span><h1 class="h1">Same Milo, new computer</h1>
  <p class="muted small" style="margin:0">On your other computer, open Settings › Sync & devices and press <b>Add a computer</b> or <b>Move to a new computer</b>. It makes a folder (put it on a USB drive or SSD) and shows a code. Plug the drive in here, then:</p>
  <form data-form="bring" class="col" style="gap:12px"><div class="field"><label class="lb" for="bf">WHERE IS THE MILO FOLDER?</label><input id="bf" name="folder" class="inp mono" placeholder="${S.meta.platform === 'win32' ? 'E:\\Milo move 2026-12-02' : '/Volumes/SSD/Milo move 2026-12-02'}" required><span class="muted small">Tip: drag the folder into this box, or copy its location from ${S.meta.platform === 'win32' ? 'File Explorer (Shift + right-click › Copy as path)' : 'Finder (Option + right-click › Copy as Pathname)'}.</span></div>
  <div class="field"><label class="lb" for="bc">THE CODE FROM YOUR OTHER COMPUTER</label><input id="bc" name="code" class="inp mono" placeholder="ABCD-EFGH-JKLM" autocomplete="off" required style="letter-spacing:.12em;text-transform:uppercase"></div>
  <div class="field"><label class="lb" for="bp">PUT MOVED PROJECTS IN (OPTIONAL)</label><input id="bp" name="projectsTo" class="inp mono" placeholder="Your home folder › Milo › Projects"></div>
  <div class="err" id="formErr"></div><button class="btn">Bring my Milo here</button></form>
  <span class="muted small">Your account, AI keys, settings, chats and history come over. Then sign in with your usual Milo email and password.</span></section></div>`;
  const inp = document.getElementById('bf');
  if (inp) { inp.addEventListener('dragover', (e) => e.preventDefault()); inp.addEventListener('drop', (e) => { e.preventDefault(); const t = e.dataTransfer.getData('text/plain') || e.dataTransfer.getData('text/uri-list'); if (t) inp.value = decodeURIComponent(t.replace(/^file:\/\//, '')).trim(); }); }
}

function renderSignin() {
  $app.innerHTML = `<div style="padding:20px"><a href="#/" class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none">← Back</a><section class="pn authbox">
  <h1 class="h1">Welcome back</h1>${REMOTE ? '<p class="muted small" style="margin:0">Sign in with the email and password you use on your computer.</p>' : ''}
  <form data-form="login" class="col" style="gap:12px"><div class="field"><label class="lb" for="lem">EMAIL</label><input id="lem" name="email" type="email" class="inp" autocomplete="email" required></div>
  <div class="field"><label class="lb" for="lpw">PASSWORD</label><input id="lpw" name="password" type="password" class="inp" autocomplete="current-password" required></div>
  <div class="err" id="formErr"></div><button class="btn">Sign in</button></form>
  ${REMOTE ? '<div class="small muted">Wrong computer? <button class="link" data-act="unpair">Pair again</button></div>' : S.meta.registration !== 'closed' ? '<div class="small muted">New here? <a href="#/signup">Get started</a></div>' : ''}</section></div>`;
  const f = $app.querySelector('input'); if (f) f.focus();
}


// A job wants to use the web: ask, in a card at the bottom corner (also shows on a paired phone).
function permAsk(d) {
  let box = document.getElementById('permbox'); if (!box) { box = document.createElement('div'); box.id = 'permbox'; document.body.appendChild(box); }
  const old = document.getElementById('pm-' + d.id);
  if (d.closed) { if (old) old.remove(); return; }
  if (old) return;
  const c = document.createElement('div'); c.className = 'pn permcard'; c.id = 'pm-' + d.id; c.setAttribute('role', 'alertdialog'); c.setAttribute('aria-label', 'Allow web access?');
  c.innerHTML = `<span class="lb okc">ALLOW WEB ACCESS?</span><span><b>${h(d.who || 'Milo’s AI')}</b> wants to ${h(d.what || 'use the web')}.</span><span class="muted small">It only reads public pages. Allowing lets this job use the web until it’s done.</span>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm" data-pm="allow">Allow</button><button class="btn2 sm" data-pm="always">Always allow</button><button class="btn2 sm" data-pm="deny">Don’t allow</button></div>`;
  c.addEventListener('click', async (ev) => { const b = ev.target.closest('[data-pm]'); if (!b) return; c.remove(); try { await api('/api/permission/' + d.id, { method: 'POST', body: { choice: b.dataset.pm } }); if (b.dataset.pm === 'always') toast('Web access is on. Change it in Settings › Permissions.'); } catch (e) { toast(e.message); } });
  box.appendChild(c);
  try { if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('Milo wants to use the web', { body: d.what || '' }); } catch {}
}
function permsForm(o, onboarding) {
  const p = o.perms; const parts = o.parts || [];
  const chip = (v, l, sub) => `<button type="button" class="pchoice${p.web === v ? ' on' : ''}" aria-pressed="${p.web === v}" data-act="perm-web" data-v="${v}"><b>${l}</b><span class="muted small">${sub}</span></button>`;
  return `<div class="field"><span class="lb">YOUR MILO FOLDER</span>
    ${onboarding ? `<label class="row small" style="gap:8px;align-items:center"><input type="checkbox" ${o.makeHome ? 'checked' : ''} data-act="ob-home"> Make a Milo folder for my work (recommended)</label>` : ''}
    ${onboarding && !o.makeHome ? '' : `${onboarding ? `<input class="inp mono" data-ob="home" value="${h(o.home || '')}" aria-label="Milo folder location">` : o.home ? `<span class="mono small">${h(o.home)}</span>` : `<div class="row" style="gap:8px;flex-wrap:wrap"><input id="homePath" class="inp mono" style="flex:1 1 280px" value="${h(o.suggest || '')}" aria-label="Milo folder location"><button class="btn sm" data-act="home-make">Create it</button></div>`}
    <div class="tree mono small">${['Milo/', ...parts.map(([n, d]) => `  ${n}/  <span class="muted">${h(d)}</span>`)].join('<br>')}</div>`}</div>
  <div class="field"><span class="lb">WEB ACCESS FOR MILO’S OWN AI</span><span class="muted small">For the starter brain, local models, cloud GPUs and API keys. It can search the web and read public pages. It never signs in, fills in forms or looks inside your home network. Claude Code and Codex use their own web settings.</span>
    <div class="pchoices">${chip('ask', 'Ask me each time', 'Milo asks before a job uses the web.')}${chip('on', 'Always allow', 'Look things up without asking.')}${chip('off', 'Off', 'No web access.')}</div>
    <label class="row small" style="gap:8px;align-items:center"><input type="checkbox" ${p.saveResearch ? 'checked' : ''} data-act="perm-save" aria-pressed="${p.saveResearch}"> Keep a copy of every page it reads in Milo/Research, so you can check its sources</label></div>`;
}
let OBL = '';
// ---------- guided setup: one branded walk-through, every step can be skipped ----------
// The order matters: a working Milo first (its own AI brain, then permissions, then your other AIs), then the orb, which
// now has a brain to answer with; after that, making it yours.
const SU = [['welcome', 'Welcome'], ['home', 'Milo folder'], ['brain', 'Milo’s brain'], ['perms', 'Permissions'], ['ai', 'Your other AIs'], ['orb', 'Milo orb'], ['look', 'Make it yours'], ['voice', 'Voice'], ['accounts', 'Accounts'], ['phone', 'Your phone'], ['done', 'All set']];
const SU_OB = ['welcome', 'home']; // these two come before Milo saves your profile
const SU_INFO = {
  ai: ['Connect an AI', 'Pick one you already use. You can add more any time.', 'engines'],
  files: ['Which folders can Milo use?', 'Milo only sees the folders you add here. Choose read only, or let Milo change files in them.', 'files'],
  perms: ['Permissions', 'Turn on what you want. Everything else can wait.', 'web'],
  accounts: ['Connect your accounts', 'The most popular ones. 100+ more are in Settings › Connectors.', 'connectors'],
  phone: ['Milo on your phone', 'Use Milo from your phone, anywhere. Optional.', 'phone'],
  voice: ['Milo’s voice', 'Pick how Milo sounds, how fast it talks and how much it says. Press Hear it to try. Test checks your mic.', 'voice'],
  brain: ['Milo’s brain', 'Milo is checking your computer to pick the AI that runs best on it. Free, private, works offline. You can change it later in Settings › Local models.', ''],
  look: ['Make it yours', 'Pick Milo’s look, colours and character. Change any of it later in Settings.', 'look'],
  how: ['How Milo works', 'Your AIs, working together. Here’s the idea in 30 seconds.', ''],
  orb: ['Meet your Milo orb', 'A small orb that floats over every app. It already has a brain, so you can ask it anything right away.', ''],
  bring: ['Bring your work from other AIs', 'Projects you started in ChatGPT, Claude or Gemini can move into Milo. Optional.', '']
};
const suState = () => { const x = (S.user && S.user.setup) || {}; return { done: x.done || [], skipped: x.skipped || [], finished: !!x.finished }; };
// a computer that joined your Milo with a code already has your name, language, look and voice: it only sets up itself
const CONNECTED = () => !!(S.meta && S.meta.connectedFrom);
const suKeys = () => SU.map((x) => x[0]).filter((k) => !(CONNECTED() && ['look', 'voice', 'phone'].includes(k))).filter((k) => (k !== 'phone' || (S.user.role === 'admin' && !REMOTE)) && (k !== 'orb' || !REMOTE));
function suFrame(key, title, sub, body, foot) {
  const keys = suKeys(); const st = S.user && S.user.onboarded ? suState() : { done: SU_OB.slice(0, S.ob.step).filter((k) => !S.ob.skipped.includes(k)), skipped: S.ob.skipped };
  const i = keys.indexOf(key);
  const rail = SU.filter((x) => keys.includes(x[0])).map(([k, l], n) => {
    const done = st.done.includes(k) && k !== key, skip = st.skipped.includes(k) && !st.done.includes(k) && k !== key, cur = k === key;
    const link = S.user && S.user.onboarded && !SU_OB.includes(k);
    const inner = `<span class="su-dot">${done ? '✓' : skip ? '–' : n + 1}</span><span class="su-lab">${h(l)}${skip ? '<em>Skipped</em>' : ''}</span>`;
    return `<li class="${cur ? 'cur' : ''}${done ? ' done' : ''}${skip ? ' skip' : ''}">${link && !cur ? `<a href="#/setup/${k}">${inner}</a>` : inner}</li>`;
  }).join('');
  return `<div class="setup"><aside class="su-rail"><div class="su-brand">${orb(44, 'mini')}<span><b>${h(sysName())}</b><span class="lb">SETUP</span></span></div>
    <div class="su-prog" aria-hidden="true"><i style="width:${Math.round((i + 1) / keys.length * 100)}%"></i></div>
    <ol class="su-steps">${rail}</ol><span class="muted small su-note">Change anything later in Settings. You can come back to any step any time from Settings.</span></aside>
    <main class="su-main"><div class="su-head"><span class="lb okc">STEP ${i + 1} OF ${keys.length}</span><h1 class="h1">${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}${guideBtn('setup-' + key) ? `<div style="margin-top:12px">${guideBtn('setup-' + key)}</div>` : ''}</div>
    <div class="su-body col">${body}</div><div class="su-foot">${foot}</div></main></div>`;
}
// First time through setup, steps 1-4 have to be done before Continue works (the rest can be skipped by pressing
// Continue). Someone who has finished setup before can move around freely.
function suFirstTime() { return !(S.user && S.user.onboarded && (S.user.setup || {}).finished); }
function suNeed(key) {
  if (!suFirstTime()) return '';
  if (key === 'welcome') { const v = (document.querySelector('[data-ob=name]') || {}).value; return String(v == null ? (S.ob && S.ob.name) || '' : v).trim() ? '' : 'Type your name first.'; }
  if (key === 'home') { const v = (document.querySelector('[data-ob=home]') || {}).value; return S.ob && S.ob.makeHome && String(v == null ? S.ob.home || '' : v).trim() ? '' : 'Milo needs its folder: tick “Make a Milo folder”.'; }
  if (key === 'brain') return ST.ready || ST.job || (ST.scan && ST.scan.noRoom) ? '' : 'Pick a brain and press its button first (it downloads in the background).';
  if (key === 'perms') return S.cache.webPerm && S.cache.webPerm !== 'off' ? '' : 'Pick “Ask me” or “On” for Internet first.';
  return '';
}
function suGate() { const b = document.querySelector('.su-foot [data-act=su-next], .su-foot [data-act=ob-next]'); if (!b) return; const k = (document.querySelector('.su-foot') || {}).dataset ? document.querySelector('.su-foot').dataset.k : ''; const why = suNeed(k); b.disabled = !!why; b.title = why; let n = document.getElementById('suWhy'); if (why) { if (!n) { n = document.createElement('span'); n.id = 'suWhy'; n.className = 'muted small su-why'; b.parentNode.insertBefore(n, b); } n.textContent = why; } else if (n) n.remove(); }
const suFoot = (back, skip, next, nextLabel) => `${back ? `<button class="btn2" data-act="${back}">Back</button>` : '<span></span>'}<span class="grow"></span>${skip ? `<button class="btn2 su-skip" data-act="${skip}">Not now</button>` : ''}<button class="btn" data-act="${next}">${nextLabel || 'Continue'}</button>`;

async function deskPermsHtml() {
  const D = window.miloDesktop; let st = null; try { st = D ? await D.status() : null; } catch {}
  const mac = st ? st.platform === 'darwin' : /Mac/i.test(navigator.platform || navigator.userAgent);
  let mic = st && st.mic; if (!mic && navigator.permissions) { try { mic = (await navigator.permissions.query({ name: 'microphone' })).state; } catch {} }
  const notif = 'Notification' in window ? Notification.permission : 'unsupported';
  const on = (x) => x === 'granted';
  const row = (title, why, granted, btns) => `<div class="su-perm${granted ? ' on' : ''}"><span class="su-pi" aria-hidden="true">${granted ? '✓' : ''}</span><span class="su-pt"><b>${title}</b><span class="muted small">${why}</span></span><span class="su-pb">${granted ? '<span class="tag okc">ON</span>' : btns}</span></div>`;
  const real = S.cache.micReal; if (real === 'ok') mic = 'granted'; else if (real === 'blocked') mic = 'denied';
  let vo = null; if (!REMOTE) { try { vo = await api('/api/voice'); } catch {} }
  let pr = null; try { pr = await api('/api/perms'); } catch {} if (pr) S.cache.webPerm = pr.perms.web;
  const win = st ? st.platform === 'win32' : /Win/i.test(navigator.platform || navigator.userAgent);
  const vj = VO.job;
  const rows = [
    row('Microphone', 'So you can talk to Milo. It only listens when you press the mic or say “Hey Milo”.' + (mic === 'denied' ? `<br><span class="small" style="color:var(--amber)">Your computer is blocking it. ${win ? 'In the window that opens, turn on <b>Microphone access</b> and <b>Let desktop apps access your microphone</b>.' : mac ? 'In the window that opens, switch <b>Milo</b> on.' : 'Allow the microphone for this page (lock icon by the address).'} Then come back and press Allow again.</span>` : ''), on(mic) && real === 'ok', `${mic === 'denied' && D && st.panes.includes('mic') ? '<button class="btn2 sm" data-act="dp-pane" data-v="mic">Open computer settings</button>' : ''}<button class="btn sm" data-act="dp-mic">Allow</button>`),
    ...(vo ? [row('Milo’s voice and ears', 'A natural voice (with different voices and speeds to pick from) and the ears that understand you in this app. Free, about 100 MB, stays on this computer.' + (vj && !vj.done ? `<br><span class="small okc">${h(vj.msg || 'Getting it…')}</span>` : vj && vj.error ? `<br><span class="small" style="color:var(--amber)">${h(vj.msg)}</span>` : ''), vo.installed && !(vj && vj.error), vj && !vj.done ? '<span class="small muted">Downloading…</span>' : `<button class="btn sm" data-act="voice-install">${vj && vj.error ? 'Try again' : 'Get it'}</button>`)] : []),
    ...(pr ? [`<div class="su-perm${pr.perms.web !== 'off' ? ' on' : ''}" style="flex-wrap:wrap"><span class="su-pi" aria-hidden="true">${pr.perms.web !== 'off' ? '✓' : ''}</span><span class="su-pt"><b>Internet for Milo’s own AI</b><span class="muted small">Lets Milo’s own AI (and API-key AIs) search the web and read public pages, so it can answer about today. It never signs in or fills in forms. Claude Code, Codex and Gemini use their own web settings.</span></span><span class="su-pb" style="gap:6px;flex-wrap:wrap">${[['on', 'Always'], ['ask', 'Ask me'], ['off', 'Off']].filter(([v]) => v !== 'off' || !(suFirstTime() && /^#\/setup/.test(location.hash)) || pr.perms.web === 'off').map(([v, l]) => `<button class="${pr.perms.web === v ? 'btn' : 'btn2'} sm" data-act="perm-web" data-v="${v}" aria-pressed="${pr.perms.web === v}">${l}</button>`).join('')}</span></div>`] : []),
    row('Notifications', 'So Milo can tell you when a job finishes or something needs you.', on(notif), notif === 'denied' ? (D && st.panes.includes('notifications') ? '<button class="btn2 sm" data-act="dp-pane" data-v="notifications">Open settings</button>' : '<span class="small muted">Turned off for Milo. Turn it on in your computer’s settings.</span>') : '<button class="btn sm" data-act="dp-notify">Allow</button>'),
  ];
  if (D && mac) {
    rows.push(row('Files and Photos', 'Lets Milo read your Photos library and folders outside your Milo folder, when you ask it to (like finding every coffee photo).', on(st.files), '<button class="btn2 sm" data-act="dp-reveal">Show Milo</button><button class="btn sm" data-act="dp-pane" data-v="files">Open settings</button>'));
    rows.push(row('Screen', 'So Milo can look at your screen when you ask “what’s this?”.', on(st.screen), '<button class="btn sm" data-act="dp-pane" data-v="screen">Open settings</button>'));
    rows.push(row('Control the computer', 'Only if you want Milo to click and type for you in other apps. Off is fine.', on(st.control), '<button class="btn sm" data-act="dp-control">Allow</button>'));
  }
  let al = null; if (S.user.role === 'admin') { try { al = await api('/api/always'); } catch {} }
  const login = al ? `<label class="su-perm" style="cursor:pointer"><span class="su-pi" aria-hidden="true">${al.autostart ? '✓' : ''}</span><span class="su-pt"><b>Start Milo with my computer</b><span class="muted small">Milo starts quietly${D ? ` in the ${mac ? 'menu bar' : 'tray'}` : ' in the background'}, so your phone and scheduled jobs always work.</span></span><span class="su-pb"><input type="checkbox" class="su-switch" data-act="dp-login" ${al.autostart ? 'checked' : ''} aria-label="Start Milo with my computer"></span></label>` : '';
  return `<section class="pn col" style="gap:4px"><div class="spread"><span class="lb okc">ON THIS COMPUTER</span><button class="link small" data-act="dp-check">Check again</button></div>
    ${rows.join('')}${login}
    ${D && mac ? '<span class="muted small" style="margin-top:6px">For Files, Screen and Control, your Mac opens System Settings: switch Milo on in the list. If Milo isn’t listed, press +, or drag Milo in from the window that “Show Milo” opens.</span>' : ''}
    ${D ? '' : '<span class="muted small" style="margin-top:6px">Open Milo from its app (not the browser) to set the rest of these.</span>'}</section>`;
}

// ---------- Connect an AI agent: a guided walk-through ----------
const CG_HOW = {
  claude: { plan: 'your Claude plan (Pro or Max)', steps: ['Your browser opens claude.ai.', 'Sign in with the Claude account you pay for and press <b>Authorize</b>.', 'Come back here. Milo notices by itself.'] },
  codex: { plan: 'your ChatGPT plan', steps: ['Your browser opens ChatGPT.', 'Sign in with the ChatGPT account you pay for and press <b>Continue</b>.', 'Come back here. Milo notices by itself.'] },
  gemini: { plan: 'your Google account (free)', steps: ['A black text window opens: that’s Gemini’s own screen. Nothing to worry about.', 'If it asks “Do you trust the files in this folder?”, press <b>1</b> then Enter.', 'Pick <b>Sign in with Google</b> with the arrow keys and press Enter. Your browser opens: pick your account and press <b>Allow</b>.', 'Come back here and close the black window. Milo notices by itself.'] },
  gh: { plan: 'your GitHub account', steps: ['Your browser opens GitHub.', 'Type in the code shown below (if it asks), sign in and press <b>Authorize</b>.', 'Come back here. Milo notices by itself.'] },
  grok: { plan: 'your SuperGrok or X Premium+ plan', steps: ['A window opens and asks you to sign in.', 'Sign in with the X / Grok account that has SuperGrok or X Premium+ and press <b>Allow</b>.', 'Come back here and close the window. Milo checks it for you.'] },
  agy: { plan: 'your Google account (free)', steps: ['Your browser opens Google’s sign-in. Pick your account and press <b>Allow</b>.', 'Google shows a code: copy it and paste it in the box below.', 'If Antigravity asks anything else (like Google’s terms), it shows up here with a button.'] }
};
const CG = { k: '', phase: '', timer: 0, note: '', q: null };
// While a quiet sign-in runs: the link (if the browser didn't open), a code to type on the website, or a box
// to paste a code from the website.
function cgQuiet() {
  const q = CG.q; if (!q || !q.quiet) return '';
  return `${q.url ? `<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><span class="small muted">Browser didn’t open?</span><a class="btn2 sm" style="text-decoration:none" href="${h(q.url)}" target="_blank" rel="noopener noreferrer">Open the sign-in page ↗</a></div>` : '<div class="cg-work"><span class="spin"></span><span>Opening the sign-in page in your browser…</span></div>'}
    ${q.userCode ? `<div class="small">Type this code on the website: <b class="mono" style="font-size:18px;letter-spacing:2px">${h(q.userCode)}</b> <button class="btn2 sm" data-act="copy-text" data-v="${h(q.userCode)}">Copy</button></div>` : ''}
    ${q.needCode ? `<form class="row" data-form="cg-code" style="gap:8px"><input class="inp mono" name="code" placeholder="Paste the code from the website" autocomplete="off" style="flex:1"><button class="btn sm">Send</button></form>` : ''}
    ${q.ask ? `<div class="cg-ask"><span class="lb">ANTIGRAVITY ASKS</span><pre class="small">${h(q.ask)}</pre><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="cg-key" data-v="enter">Continue</button><button class="btn2 sm" data-act="cg-key" data-v="down">Next option ↓</button></div><span class="muted small">Continue picks the highlighted choice. Read it first: it may be Google’s terms.</span></div>` : ''}
    ${q.error && !q.done ? '' : q.error ? `<span class="small" style="color:#FFC46B">${h(q.error)}</span>` : ''}`;
}
function cgDraw() {
  const k = CG.k, how = CG_HOW[k] || { plan: 'your account', steps: ['Follow the sign-in window that opens.'] };
  const name = (S.cache.eng && S.cache.eng.cli[k] && S.cache.eng.cli[k].name) || k;
  const steps = [['install', 'Set it up on this computer'], ['signin', 'Sign in with ' + how.plan], ['done', 'Ready to use']];
  const at = steps.findIndex((x) => x[0] === CG.phase);
  const body = CG.phase === 'install' ? `<div class="cg-work"><span class="spin"></span><span>Setting up ${h(name)}… this takes a minute or two. You don’t need to do anything.</span></div>`
    : CG.phase === 'signin' ? `${!CG.q ? '<div class="cg-work"><span class="spin"></span><span><b>Starting the sign-in…</b> Hang tight: your browser opens in a few seconds.</span></div>' : CG.q.url && !CG.q.needCode && !CG.q.ask && !CG.q.error ? '<div class="cg-work"><span class="spin"></span><span>Waiting for you to finish in your browser… Milo notices by itself.</span></div>' : ''}<ol class="keysteps">${how.steps.map((x) => `<li><span>${x}</span></li>`).join('')}</ol>${cgQuiet()}<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn2 sm" data-act="cg-login">Open the sign-in again</button><button class="btn sm" data-act="cg-check">I’m signed in</button></div>${CG.note ? `<span class="small" style="color:#FFC46B">${h(CG.note)}</span>` : ''}`
    : CG.phase === 'done' ? `<div class="cg-work okc">✓ ${h(name)} is connected. Pick it in any chat or task, or let Milo choose.</div>` : '';
  modal(`<div class="cf-head">${orb(40, 'mini')}<h2 class="h2" style="margin:0">Connect ${h(name)}</h2></div>
    <div class="cg-steps">${steps.map(([kk, l], i) => `<span class="${i < at ? 'done' : i === at ? 'cur' : ''}"><i>${i < at ? '✓' : i + 1}</i>${h(l)}</span>`).join('')}</div>
    ${body}
    <details class="cg-help"><summary>Stuck? Let Milo walk you through it</summary><span class="small">Turn on the desktop orb, then say “help me connect ${h(name)}”. It looks at your screen and tells you exactly what to click.</span><div><button class="btn2 sm" data-act="cg-orb">Turn on the desktop orb</button></div></details>
    <div class="row" style="justify-content:flex-end"><button class="${CG.phase === 'done' ? 'btn' : 'btn2'}" data-act="modal-close">${CG.phase === 'done' ? 'Done' : 'Close'}</button></div>`);
  const d = document.getElementById('mdl'); if (d) d.addEventListener('close', () => { if (document.getElementById('mdl')) return; clearInterval(CG.timer); CG.timer = 0; if (CG.phase === 'done') { S.cache.eng = null; render(true); } });
}
async function cgCheck(quiet) {
  if (CG.phase === 'signin') { try { const q = await api(`/api/install/${CG.k}/login`); const was = JSON.stringify(CG.q || {}); const now = JSON.stringify({ url: q.url, userCode: q.userCode, needCode: q.needCode, ask: q.ask, error: q.error, quiet: q.quiet });
    if (was !== now && !(document.activeElement && document.activeElement.name === 'code')) { CG.q = { url: q.url, userCode: q.userCode, needCode: q.needCode, ask: q.ask, error: q.error, quiet: q.quiet, done: q.done }; cgDraw(); } } catch {} }
  let r = null; try { r = await api(`/api/install/${CG.k}/signed`); } catch { return; }
  if (CG.phase === 'install' && r.installed) { CG.phase = 'signin'; cgDraw(); cgLogin(); return; }
  if (CG.phase === 'signin' && r.signedIn) { clearInterval(CG.timer); CG.phase = 'done'; cgDraw(); orbAlert('done', `${(S.cache.eng && S.cache.eng.cli[CG.k] || {}).name || CG.k} is connected.`, 'settings/engines'); return; }
  if (!quiet && CG.phase === 'signin') { if (r.signedIn === null) { clearInterval(CG.timer); CG.phase = 'done'; cgDraw(); } else { CG.note = 'Milo can’t see the sign-in yet. Finish it in the window that opened, then press “I’m signed in” again.'; cgDraw(); } }
}
async function cgLogin() { CG.q = null; cgDraw(); try { const r = await api(`/api/install/${CG.k}/login`, { method: 'POST' }); if (r.quiet) { CG.q = { quiet: true }; cgDraw(); setTimeout(() => cgCheck(true), 1500); } else { CG.q = { opened: true }; cgDraw(); } } catch (e) { CG.note = e.message; cgDraw(); } }
// Gemini, the easy way: a free key from Google AI Studio, all in the browser and Milo. (Gemini CLI can only
// sign in inside its own text window, which isn't friendly; it stays as the other option.)
// Press an AI's name to see where its key comes from, whether it's free, and paste it right there.
const BIGKEYS = [['openai', 'ChatGPT (OpenAI)', 'Pay per use'], ['anthropic', 'Claude (Anthropic)', 'Pay per use'], ['google', 'Gemini (Google)', 'Free key from Google'], ['xai', 'Grok (xAI)', 'Pay per use (SuperGrok? use Grok Build above)']];
const KEY_HOW = {
  openai: ['ChatGPT (OpenAI)', 'https://platform.openai.com/api-keys', 'paid', 'A ChatGPT Plus subscription doesn’t include this: the key is billed separately, per use. (Have ChatGPT Plus? Connect <b>Codex</b> above instead: it uses your plan.)', 'sk-'],
  anthropic: ['Claude (Anthropic)', 'https://platform.claude.com/', 'paid', 'A Claude Pro or Max subscription doesn’t include this: the key is billed separately, per use. (Have Claude Pro or Max? Connect <b>Claude Code</b> above instead: it uses your plan.)', 'sk-ant-'],
  xai: ['Grok (xAI)', 'https://console.x.ai', 'paid', 'Have SuperGrok or X Premium+? Connect <b>Grok Build</b> in the list above instead: it uses your plan, no key needed. Otherwise this key is billed separately, per use, so add some credit on that page first. Want free instead? Gemini and Groq keys are free.', 'xai-'],
  perplexity: ['Perplexity', 'https://www.perplexity.ai/settings/api', 'paid', 'Billed per use; add credit on that page first.', 'pplx-'],
  deepseek: ['DeepSeek', 'https://platform.deepseek.com/api_keys', 'paid', 'Very cheap, billed per use; add a little credit first.', 'sk-'],
  mistral: ['Mistral', 'https://console.mistral.ai/api-keys', 'free', 'Has a free plan to start with (pick it when it asks).', ''],
  openrouter: ['OpenRouter', 'https://openrouter.ai/keys', 'free', 'One key for hundreds of AIs, including Grok, Claude and ChatGPT. Some models are free; the rest are billed per use.', 'sk-or-'],
  groq: ['Groq', 'https://console.groq.com/keys', 'free', 'Free, very fast open AIs (not the same as Grok).', 'gsk_'],
  moonshot: ['Kimi (Moonshot)', 'https://platform.moonshot.ai/', 'paid', 'Billed per use; add credit first.', 'sk-'],
  meta: ['Meta (Muse)', 'https://dev.meta.ai/', 'paid', 'Get a key from Meta’s developer site.', '']
};
// Bring a bot from Grok (or a GPT, a Gem, a Claude project) into Milo as a Mini: the bot describes itself, you
// paste its answer here, and the Mini runs on whatever AI you have in Milo, including the free one on this computer.
const MINI_BRING = `I'm moving you into another app. Reply with ONLY this, filled in, nothing else:

NAME: (your name, under 40 characters)
ICON: (one emoji)
INSTRUCTIONS:
(your complete instructions, exactly as you were set up, word for word, including your tone, rules and steps)
KNOWLEDGE:
(everything important from your knowledge files and our past work that you'd need to keep doing your job, as plain text)
STARTERS:
(3 example requests people send you, one per line)`;
function miniBringModal() {
  modal(`<div class="cf-head">${orb(40, 'mini')}<h2 class="h2" style="margin:0">Bring in a bot</h2></div>
    <p class="small" style="margin:0">Move a bot you made in Grok, ChatGPT, Gemini or Claude into Milo as a Mini. It then runs on any AI you have in Milo, including the free one on this computer. No API key needed.</p>
    <ol class="keysteps"><li><span>Press <b>Copy the message</b>.</span></li><li><span>Open your bot (on <a href="https://grok.com" target="_blank" rel="noopener noreferrer">grok.com</a> or wherever it lives), paste the message and send it.</span></li><li><span>Copy the bot’s whole reply, paste it below and press <b>Make my Mini</b>.</span></li></ol>
    <div><button class="btn2" data-act="mini-bring-copy">Copy the message</button></div>
    <form data-form="mini-bring" class="col" style="gap:8px"><textarea name="reply" class="inp" rows="7" placeholder="Paste the bot’s reply here (it starts with NAME:)" aria-label="The bot’s reply"></textarea><span id="mbErr" class="small" style="color:var(--amber)"></span>
    <div class="row" style="justify-content:space-between;gap:8px"><button type="button" class="btn2" data-act="modal-close">Close</button><button class="btn">Make my Mini</button></div></form>`);
}
function miniBringParse(t) {
  t = String(t || '').replace(/\r/g, '').replace(/\*\*/g, '');
  const grab = (k, next) => { const m = t.match(new RegExp('(?:^|\\n)\\s*' + k + '\\s*:\\s*([\\s\\S]*?)(?=\\n\\s*(?:' + next + ')\\s*:|$)', 'i')); return m ? m[1].trim() : ''; };
  const all = 'NAME|ICON|INSTRUCTIONS|KNOWLEDGE|STARTERS';
  return { name: grab('NAME', all).split('\n')[0].slice(0, 40), icon: (grab('ICON', all).match(/\p{Extended_Pictographic}/u) || ['✨'])[0], instructions: grab('INSTRUCTIONS', all), notes: grab('KNOWLEDGE', all), starters: grab('STARTERS', all).split('\n').map((x) => x.replace(/^[-*\d.)\s]+/, '').trim()).filter(Boolean).slice(0, 4).join('\n') };
}
// The globe button: the first time, ask where web pages should open and which search to use; remember it.
function openBrowser() {
  const D = window.miloDesktop; const pr = (S.user && S.user.prefs) || {};
  if (!pr.webMode) {
    const mac = /Mac/i.test(navigator.platform || navigator.userAgent);
    modal(`<div class="cf-head">${orb(40, 'mini')}<h2 class="h2" style="margin:0">How do you like to browse?</h2></div>
      <p class="small" style="margin:0">Milo has its own browser built in (the same engine as Chrome, kept separate from your other browsers), or it can open your usual browser${mac ? ' (Safari, Chrome…)' : ' (Chrome, Edge…)'} with your bookmarks and sign-ins.</p>
      <div class="col" style="gap:8px"><b class="small">Use Milo’s browser, searching with:</b><div class="row" style="gap:8px;flex-wrap:wrap">${[['google', 'Google'], ['bing', 'Bing'], ['duckduckgo', 'DuckDuckGo'], ['brave', 'Brave Search']].map(([k, l]) => `<button class="${k === 'google' ? 'btn' : 'btn2'} sm" data-act="web-pref" data-v="milo:${k}">${l}</button>`).join('')}</div>
      <span class="muted small">Milo’s browser can read a page for you (Ask Milo about this page) or take over a job (Let Milo do it).</span></div>
      <div class="col" style="gap:8px"><b class="small">Or use your own browser:</b><div><button class="btn2 sm" data-act="web-pref" data-v="system:google">Open my usual browser</button></div><span class="muted small">Opens your computer’s default browser. Milo can’t read those pages for you.</span></div>
      <span class="muted small">Change this any time in Settings › Appearance.</span>`);
    return;
  }
  if (pr.webMode === 'system') { window.open('https://www.' + (pr.webSearch === 'bing' ? 'bing.com' : pr.webSearch === 'duckduckgo' ? 'duckduckgo.com' : pr.webSearch === 'brave' ? 'search.brave.com' : 'google.com') + '/', '_blank'); return; }
  if (D && D.webEngine) D.webEngine(pr.webSearch || 'google');
  if (D && D.browser) D.browser('');
}
function keyHowModal(k) {
  if (k === 'google') return geminiKeyModal();
  const x = KEY_HOW[k]; if (!x) return;
  const [name, url, cost, note, pre] = x;
  modal(`<div class="cf-head">${orb(40, 'mini')}<h2 class="h2" style="margin:0">Connect ${h(name)}</h2><span class="tag ${cost === 'free' ? 'okc' : ''}" style="margin-left:auto">${cost === 'free' ? 'FREE' : 'PAID · PER USE'}</span></div>
    <p class="small" style="margin:0">${note}</p>
    <ol class="keysteps"><li><span>Press <b>Get my key</b>. The page opens in your browser.</span></li><li><span>Sign in (or make an account), then create an API key and copy it.</span></li><li><span>Paste it here and press <b>Connect</b>.</span></li></ol>
    <div><a class="btn2" href="${h(url)}" target="_blank" rel="noopener noreferrer">Get my key ↗</a></div>
    <form data-form="add-key" class="row" style="gap:8px" autocomplete="off"><input type="hidden" name="provider" value="${h(k)}"><input name="key" type="password" class="inp mono" placeholder="Paste your key${pre ? ` (starts with ${h(pre)}…)` : ''}" style="flex:1" aria-label="${h(name)} key"><button class="btn2">Connect</button></form>
    <span class="muted small">Milo keeps the key locked on this computer.</span>
    <div class="row" style="justify-content:flex-end"><button class="btn2" data-act="modal-close">Close</button></div>`);
}
function geminiKeyModal() {
  modal(`<div class="cf-head">${orb(40, 'mini')}<h2 class="h2" style="margin:0">Connect Gemini (free)</h2></div>
    <ol class="keysteps"><li><span>Press <b>Get my free key</b>. Google AI Studio opens in your browser.</span></li><li><span>Sign in with your Google account, press <b>Create API key</b>, then copy it.</span></li><li><span>Paste it here and press <b>Connect</b>.</span></li></ol>
    <div><a class="btn2" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Get my free key ↗</a></div>
    <form data-form="add-key" class="row" style="gap:8px" autocomplete="off"><input name="key" type="password" class="inp mono" placeholder="Paste your Gemini key (starts with AIza…)" style="flex:1" aria-label="Gemini key"><button class="btn2">Connect</button></form>
    <span class="muted small">Free, with daily limits that are plenty for most people. Milo keeps the key locked on this computer.</span>
    <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><button class="link small" data-act="cg-open-cli" data-v="gemini">Use Gemini CLI instead (opens its own text window)</button><button class="btn2" data-act="modal-close">Close</button></div>`);
}
async function cgOpen(k, cli) {
  if (k === 'gemini' && !cli) return geminiKeyModal();
  CG.k = k; CG.note = ''; clearInterval(CG.timer);
  try { S.cache.eng = await api('/api/engines/refresh', { method: 'POST' }); } catch {}
  const c = S.cache.eng && S.cache.eng.cli[k];
  if (c && c.installed) { CG.phase = 'signin'; cgDraw(); cgLogin(); }
  else { CG.phase = 'install'; cgDraw(); try { const r = await api('/api/install/' + k, { method: 'POST' }); if (r.opened) { CG.note = 'Its download page opened. Install it, then come back.'; } } catch (e) { CG.phase = 'signin'; CG.note = e.message; cgDraw(); } }
  CG.timer = setInterval(() => cgCheck(true), 3000);
}
// Milo's own free AI, set up right here in setup: Milo checks this computer, recommends a size, and installs it.
// Setup's brain step: a live scan of this computer (shown as a radar while it looks), then the AI that fits it best.
async function suBrainHtml() {
  if (REMOTE) return '<span class="muted">Set this up on the computer.</span>';
  if (!ST.bs) brainScanStart();
  const radar = `<div class="bradarwrap"><div class="bradar big" id="bsRadar" aria-hidden="true"><span class="rgrid"></span><i></i><b></b><b></b><b></b><span class="rcore"></span></div><div class="bfinds" id="bsFinds" aria-label="Found so far"></div></div>`;
  const tiles = `<div class="bstats" id="bsStats">${['gpu', 'mem', 'disk', 'cpu', 'ais'].map((k) => `<div class="bst" id="bs-${k}"><span class="lb">${{ gpu: 'GRAPHICS CARD', mem: 'MEMORY', disk: 'DISK SPACE', cpu: 'PROCESSOR', ais: 'AI APPS FOUND' }[k]}</span><b class="bsv">…</b><span class="muted small bss">Checking</span></div>`).join('')}</div>`;
  const prog = `<div class="bsprog"><div class="bsbar"><i id="bsFill"></i></div><span class="mono small bswhere" id="bsWhere">Starting…</span></div>`;
  setTimeout(brainScanPaint, 0);
  if (!ST.scanShown) return `<section class="pn su-radar">${radar}<div class="col" style="gap:12px;flex:1;min-width:260px"><b id="bsHead">Scanning your computer…</b>${tiles}</div>${prog}<span class="muted small" style="flex-basis:100%">Read only: Milo looks at your hardware and the names of installed programs. Nothing is opened, changed or sent anywhere.</span></section>`;
  const ready = ST.ready || (ST.job && ST.job.done && !ST.job.error);
  return `<section class="pn su-radar small">${radar}<div class="col" style="gap:10px;flex:1;min-width:260px"><b id="bsHead">Your computer</b>${tiles}</div>${prog}</section>
    ${ready ? '' : '<div class="su-good">Here’s what fits your computer best. Press its button to download it: it keeps going in the background while you carry on with setup.</div>'}${await suLocalHtml()}
    <span class="muted small">You can change it any time in Settings › Local models. Using Claude, ChatGPT or Gemini already? You’ll connect them two steps from now.</span>`;
}
// Runs once: hardware first (a few seconds), then a look for AI apps already installed that keeps going in the
// background. Each thing it finds pops up as a ping on the radar and fills a stat tile.
function brainScanStart() {
  const B = ST.bs = { t0: Date.now(), pings: [], hw: null, job: null, stage: 'hw' };
  const ping = (label, kind, tip) => { if (!B.pings.some((x) => x.label === label)) B.pings.push({ label, kind, tip: tip || '' }); };
  (async () => {
    try { const r = await api('/api/starter'); ST.scan = r; ST.pick = ST.pick || r.recommend; if (r.job) ST.job = r.job; if (r.ready) ST.ready = true; } catch {}
    try { B.hw = await api('/api/hardware'); } catch {}
    const hw = B.hw || {};
    if (hw.gpu && hw.gpu.name) ping(hw.gpu.name.replace(/NVIDIA |GeForce |\(R\)|\(TM\)/g, '').trim(), 'gpu'); else ping('Built-in graphics', 'gpu');
    if (hw.memory) ping(Math.round(hw.memory.totalGB) + ' GB memory', 'mem');
    if (hw.disk) ping(Math.round(hw.disk.freeGB) + ' GB free', 'disk');
    if (hw.cpu && hw.cpu.name) ping(hw.cpu.cores + ' cores', 'cpu');
    try { await api('/api/agents/scan', { method: 'POST', body: {} }); } catch {}
    B.stage = 'ais';
    const poll = async () => {
      if (!ST.bs || ST.bs !== B) return;
      try { const r = await api('/api/agents/scan'); B.job = r.job; for (const f of ((r.job && r.job.found) || []).filter((x) => !x.dup)) ping(f.name, 'ai', f.from ? `${f.name}: ${f.from}\n${f.path}` : f.path); } catch {}
      if (!ST.scanShown && Date.now() - B.t0 > 5200 && B.hw) { ST.scanShown = true; if (route()[1] === 'brain') render(true); }
      brainScanPaint();
      if (!B.job || B.job.status === 'running') setTimeout(poll, 700); else { B.stage = 'done'; brainScanPaint(); }
    };
    poll();
  })();
  // once the hardware is in (or 8 s have passed), show the brains to pick from. This used to wait on the AI search's
  // polling, which stops when that search finishes early, so a fast scan left the step stuck with no brains to pick.
  const tick = () => { if (ST.bs !== B || route()[1] !== 'brain') return;
    if (!ST.scanShown && Date.now() - B.t0 > 5200 && (B.hw || Date.now() - B.t0 > 8000)) { ST.scanShown = true; render(true); }
    brainScanPaint(); setTimeout(tick, 500); }; setTimeout(tick, 300);
}
function brainScanPaint() {
  suGate(); const B = ST.bs; if (!B) return; const hw = B.hw || {}; const set = (k, v, sub) => { const el = document.getElementById('bs-' + k); if (!el) return; el.querySelector('.bsv').textContent = v; el.querySelector('.bss').textContent = sub; el.classList.add('done'); };
  const el = (Date.now() - B.t0) / 1000;
  if (B.hw && !hw.gpu && el > 0.8) set('gpu', 'Built-in graphics', 'No separate graphics card');
  if (hw.gpu && el > 0.8) set('gpu', hw.gpu.name || 'Graphics', hw.gpu.totalGB ? `${hw.gpu.totalGB} GB graphics memory` : hw.gpu.vramGB ? `${hw.gpu.vramGB} GB graphics memory` : hw.gpu.shared ? 'Shares the computer’s memory' : 'Found');
  if (hw.memory && el > 1.6) set('mem', `${Math.round(hw.memory.totalGB)} GB`, `${Math.round(hw.memory.totalGB - hw.memory.usedGB)} GB free right now`);
  if (hw.disk && el > 2.4) set('disk', `${Math.round(hw.disk.freeGB)} GB free`, `of ${Math.round(hw.disk.totalGB)} GB`);
  if (hw.cpu && el > 3.2) set('cpu', (hw.cpu.name || 'Processor').replace(/\(R\)|\(TM\)|CPU|Processor/g, '').replace(/\s+/g, ' ').trim(), `${hw.cpu.cores} cores`);
  const j = B.job; const found = ((j && j.found) || []).filter((f) => !f.dup); const copies = (j && j.copies) || 0;
  const dupNote = copies ? ` · also ${copies} extra cop${copies === 1 ? 'y' : 'ies'} of the same AI${copies === 1 ? '' : 's'} (bundled inside other apps), not counted` : '';
  if (el > 4) set('ais', String(found.length), (j && j.status === 'running' ? 'Still looking…' : found.length ? found.slice(0, 3).map((f) => f.name).join(', ') : 'None yet') + dupNote);
  // pings appear as their stat is found
  const r = document.getElementById('bsRadar');
  if (r) { const shown = Math.min(B.pings.length, Math.floor(el / 0.8)); for (let i = 0; i < shown; i++) { const lab = B.pings[i].label, kind = B.pings[i].kind; if (r.querySelector(`[data-p="${CSS.escape(lab)}"]`)) continue; const ang = (i * 137.5 - 60) * Math.PI / 180, rad = 18 + (i % 3) * 11; /* spread out evenly */ const p = document.createElement('span'); p.className = 'rping k-' + kind; p.dataset.p = lab; p.style.left = (50 + Math.cos(ang) * rad) + '%'; p.style.top = (50 + Math.sin(ang) * rad) + '%'; p.innerHTML = '<em></em><small></small>'; p.querySelector('small').textContent = lab; r.appendChild(p); } const all = r.querySelectorAll('.rping'); all.forEach((x, k) => x.classList.toggle('lab', k >= all.length - 3)); } /* the newest few keep their labels */
  const lg = document.getElementById('bsFinds'); if (lg) { const shownN = Math.min(B.pings.length, Math.floor(el / 0.8)); if (lg.childElementCount !== shownN) { lg.innerHTML = ''; for (const x of B.pings.slice(0, shownN)) { const d = document.createElement('span'); d.className = 'bfind k-' + x.kind; d.textContent = x.label; if (x.tip) d.title = 'Found at ' + x.tip; lg.appendChild(d); } } }
  const fill = document.getElementById('bsFill'), wh = document.getElementById('bsWhere'), head = document.getElementById('bsHead');
  // hardware: the first 25%; then the AI search's own progress (it checks the usual places first, then looks deeper)
  const pct = B.stage === 'done' ? 100 : el < 4.5 ? el / 4.5 * 25 : 25 + 0.75 * Math.min(99, (j && j.pct) || 0);
  const bar = document.querySelector('.bsbar'); if (bar) bar.classList.toggle('full', pct >= 100);
  if (fill) { fill.style.width = pct + '%'; const bb = fill.parentElement; if (bb) bb.style.setProperty('--tip', pct + '%'); }
  if (wh) wh.textContent = el < 1 ? 'Checking the graphics card…' : el < 2 ? 'Checking memory…' : el < 3 ? 'Checking disk space…' : el < 4 ? 'Checking the processor…' : j && j.status === 'running' ? `${j.phase === 'quick' ? 'Checking where AI apps usually live' : 'Looking deeper'} · ${Math.round(j.pct || 0)}% · ${(j.dirs || 0).toLocaleString()} folders · ${j.where || '…'}` : j ? `Done · ${(j.dirs || 0).toLocaleString()} folders checked · ${found.length} AI app${found.length === 1 ? '' : 's'} found${copies ? ` (+${copies} duplicate${copies === 1 ? '' : 's'} skipped)` : ''}` : 'Looking for AI apps…';
  if (head && ST.scanShown) head.textContent = j && j.status === 'running' ? 'Your computer (still looking for AI apps in the background)' : 'Your computer';
}
async function suLocalHtml() {
  if (!ST.scan) { try { const r = await api('/api/starter'); ST.scan = r; ST.pick = ST.pick || r.recommend; if (r.job) ST.job = r.job; if (r.ready) ST.ready = true; } catch {} }
  if (ST.ready || (ST.job && ST.job.done && !ST.job.error)) return `<div class="su-tiles"><div class="su-tile on"><b>Milo's own AI</b><span class="muted small">${ST.scan && ST.scan.models && ST.scan.models.length ? 'Found on this computer: ' + h(ST.scan.models.slice(0, 4).map((x) => x.replace(/:latest$/, '')).join(', ')) + (ST.scan.models.length > 4 ? '…' : '') : 'Free and private, on this computer.'}</span><span class="su-tact"><span class="tag okc">✓ CONNECTED</span></span></div></div>`;
  return `${ST.scan && ST.scan.installed ? '<div class="su-good">✓ Ollama is already on this computer, so Milo skips installing it and only downloads the AI (it carries on from where it stopped).</div>' : ''}${starterCard()}<span class="muted small">Milo checked your computer and picked the size that fits. You can change it any time in Settings › Local models.</span>`;
}
async function suAiHtml() {
  const e = await api('/api/engines'); S.cache.eng = e; S.cache.engAt = Date.now();
  let inst = null; try { inst = await api('/api/install'); } catch {}
  const WHO = { claude: 'Uses your Claude plan', codex: 'Uses your ChatGPT plan', grok: 'Uses your SuperGrok or X Premium+ plan (beta)', gemini: 'Uses a Google AI plan or a Gemini key', agy: 'Free with a Google account · best free agent' };
  const tile = (k) => { const c = e.cli[k]; if (!c) return ''; const run = inst && inst.tools[k] && inst.tools[k].job && inst.tools[k].job.status === 'running';
    return `<div class="su-tile${c.installed ? ' on' : ''}"><b>${h(c.name)}</b><span class="muted small">${WHO[k]}</span><span class="su-tact">${c.installed && c.signedIn ? `<span class="tag okc">✓ CONNECTED</span>` : c.installed ? `<span class="tag okc">✓ ON THIS PC</span><button class="btn sm" data-act="cg-open" data-v="${k}">${c.signedIn === null ? 'Check sign-in' : 'Sign in'}</button>` : run ? '<span class="mono small" style="color:var(--b)">SETTING UP… SIGN-IN OPENS NEXT</span>' : (canInstall() ? `<button class="btn sm" data-act="cg-open" data-v="${k}">Connect</button>` : '')}</span></div>`; };
  const found = ['claude', 'codex', 'grok', 'gemini', 'agy'].filter((k) => e.cli[k] && e.cli[k].installed).length + (e.extras || []).length;
  const KEYS = [['openai', 'ChatGPT (OpenAI)'], ['anthropic', 'Claude (Anthropic)'], ['google', 'Gemini (Google)'], ['xai', 'Grok (xAI)'], ['perplexity', 'Perplexity'], ['deepseek', 'DeepSeek'], ['mistral', 'Mistral'], ['openrouter', 'OpenRouter'], ['groq', 'Groq'], ['moonshot', 'Kimi'], ['meta', 'Meta']];
  const have = new Set((e.keys || []).map((x) => x.provider));
  const extra = (e.extras || []).map((x) => `<div class="su-tile on"><b>${h(x.name)}</b><span class="muted small">Found on this computer</span><span class="su-tact"><span class="tag okc" title="Found on this computer and ready to use">✓ CONNECTED</span></span></div>`).join('');
  // an AI that's already here and signed in: offer it as Milo's main AI
  const ready = ['claude', 'codex', 'grok', 'gemini', 'agy'].filter((k) => e.cli[k] && e.cli[k].installed && e.cli[k].signedIn);
  const cur = (S.user.prefs || {}).defaultEngine;
  const main = ready.length ? `<div class="su-good row" style="gap:10px;flex-wrap:wrap;align-items:center"><span style="flex:1 1 260px">${ready.includes(cur) ? `✓ <b>${h(e.cli[cur].name)}</b> is Milo’s main AI: chats and projects use it unless you pick another.` : `<b>${h(e.cli[ready[0]].name)}</b> is already on this computer. Make it Milo’s main AI?`}</span>${ready.filter((k) => k !== cur).map((k) => `<button type="button" class="btn sm" data-act="su-main-ai" data-v="${k}">Use ${h(e.cli[k].name)}</button>`).join('')}</div>` : '';
  return `${main}${found ? `<div class="su-good">✓ Milo found ${found} on this computer. Press <b>Connect</b> on the one you use and sign in, then Continue.</div>` : ''}
    ${REMOTE ? '' : `<div class="su-scan">${svg(ICON.search)}<span><b>Already have AIs installed?</b><br><span class="muted small">Milo can look around this computer once (read only, names only) and find Claude Code, Codex, GitHub Copilot, Gemini and more, wherever they are.</span></span><button class="btn2 sm" data-act="scan-open">Find my AIs</button></div>`}
    ${(() => { const paid = ['claude', 'codex', 'grok'].some((k) => e.cli[k] && e.cli[k].installed && e.cli[k].signedIn) || (e.keys || []).some((x) => ['openai', 'anthropic', 'xai'].includes(x.provider)); if (paid) return '';
      const agyOn = e.cli.agy && e.cli.agy.installed && e.cli.agy.signedIn, gkey = (e.keys || []).some((x) => x.provider === 'google');
      return `<section class="pn col su-free" style="gap:10px"><span class="lb okc">NO PAID AI? START FREE: THE BEST FREE SETUP</span><span class="muted small">No ChatGPT, Claude or other paid plan? These two are free with any Google account, and they’re the strongest free AIs Milo can use. Do both; it takes about two minutes.</span>
        <div class="su-tiles"><div class="su-tile${agyOn ? ' on' : ''}"><b>1. Antigravity (Google)</b><span class="muted small">Google’s agent with its newest Gemini. Does real work in your projects, like Claude Code. Free weekly allowance.</span><span class="su-tact">${agyOn ? '<span class="tag okc">✓ CONNECTED</span>' : canInstall() ? '<button class="btn sm" data-act="cg-open" data-v="agy">Connect free</button>' : ''}</span></div>
        <div class="su-tile${gkey ? ' on' : ''}"><b>2. Gemini free key</b><span class="muted small">Fast Gemini Flash for chats, the orb and looking at your screen. Free daily allowance.</span><span class="su-tact">${gkey ? '<span class="tag okc">✓ CONNECTED</span>' : '<button class="btn sm" data-act="key-go" data-v="google">Get free key</button>'}</span></div></div>
        <span class="muted small">Milo’s own AI (the brain step) is your backup: it never runs out and works offline.</span></section>`; })()}
    <span class="lb su-sec">AI APPS ON YOUR COMPUTER · USE THE PLAN YOU ALREADY PAY FOR</span>
    <span class="muted small su-secsub">These install on your computer and work inside Milo with your own sign-in. No extra cost.</span>
    <div class="su-tiles">${['claude', 'codex', 'grok', 'gemini', 'agy'].map(tile).join('')}${extra}</div>
    <span class="lb su-sec">BIG AIs BY API KEY · PAY AS YOU GO</span>
    <span class="muted small su-secsub">Press Connect: the sign-in page opens, make a key, paste it here. Separate from any subscription you have.</span>
    <div class="su-tiles">${BIGKEYS.map(([k, n, sub]) => `<div class="su-tile${have.has(k) ? ' on' : ''}"><b>${h(n)}</b><span class="muted small">${sub}</span><span class="su-tact">${have.has(k) ? '<span class="tag okc">✓ CONNECTED</span>' : `<button class="btn sm" data-act="key-go" data-v="${k}">Connect</button>`}</span></div>`).join('')}</div>
    <span class="lb su-sec">MORE AIs BY API KEY</span>
    <div class="su-keys">${KEYS.filter(([k]) => !BIGKEYS.some((x) => x[0] === k)).map(([k, n]) => `<button type="button" class="chip${have.has(k) ? ' on' : ''}" data-act="key-how" data-v="${k}" title="How to get a ${h(n)} key">${have.has(k) ? '✓ ' : ''}${h(n)}</button>`).join('')}</div>
    <form data-form="add-key" class="su-keyform"><label for="suk" class="sr">API key</label><input id="suk" name="key" type="password" class="inp mono" placeholder="Paste any API key: Milo works out which AI it's for" autocomplete="off"><button class="btn2">Add</button></form>
    ${REMOTE ? '' : `<span class="lb su-sec">FREE · RUNS ON THIS COMPUTER</span>${ST.ready || (ST.job && ST.job.done && !ST.job.error) ? '<div class="su-good">✓ Milo’s own AI is set up (from the brain step).</div>' : ST.job && !ST.job.done ? `<div class="su-good">Milo’s own AI is still downloading: ${h(ST.job.msg || '')}</div>` : await suLocalHtml()}`}
    ${REMOTE ? '' : await orbAiHtml()}
    <p class="muted small su-alt">Installed something just now? <button class="link small" data-act="eng-refresh">Check again</button>${REMOTE ? '' : ` · Have an AI Milo didn’t spot? <button class="link small" data-act="scan-open">Look around this computer</button>`}</p>`;
}
// What's happening with the desktop orb, in words: downloading, starting, on the screen, or why it didn't start.
function buddyState(bd) {
  const waiting = BD.wait && Date.now() - BD.wait < 30000;
  const late = BD.wait && !bd.connected && Date.now() - BD.wait >= 30000;
  const msg = (t, tone) => `<div class="buddymsg ${tone || ''}" id="buddyMsg">${t}</div>`;
  let top = '';
  if (BD.job && !BD.job.done) top = msg(`<span class="spin"></span> ${h(BD.job.msg)}`, 'okc');
  else if (BD.job && BD.job.error) top = msg(`${h(BD.job.msg)}`, 'warn');
  else if (bd.connected) top = msg('✓ <b>The orb is on your screen</b>, bottom-right (drag it anywhere). It just said hi. Click it to ask anything.', 'okc');
  else if (bd.lastError) top = msg(`<b>The orb didn’t start.</b> ${h(bd.lastError)}<br><span class="muted small">Press Try again. If it keeps happening, send this to support with ✉ Feedback.</span>`, 'warn');
  else if (late) top = msg('<b>The orb hasn’t appeared yet.</b> Look at the bottom-right of your screen. If it isn’t there, press Try again.', 'warn');
  else if (waiting || bd.starting) top = msg('<span class="spin"></span> Starting the orb on your screen…', 'okc');
  const btns = BD.job && !BD.job.done ? '' : bd.connected ? '<button class="btn2 sm" data-act="buddy-on" data-v="0">Turn it off</button>'
    : (bd.lastError || late || (BD.job && BD.job.error)) ? '<button class="btn" data-act="buddy-on" data-v="1">Try again</button>'
    : waiting || bd.starting ? '' : '<button class="btn" data-act="buddy-on" data-v="1">Put the orb on my computer</button>';
  return `${top}<div class="row" style="gap:10px;align-items:center">${btns}<span class="muted small">You can turn it off any time in Settings › Orb.</span></div>`;
}
// Which AI answers in the orb (the desktop orb and the corner orb). Any AI works for questions; looking at the
// screen needs one that can see pictures (marked 👁).
async function orbAiHtml() {
  let lk = null; try { lk = await api('/api/look'); } catch { return ''; }
  const all = lk.all || []; const cur = all.find((e) => e.id === lk.using);
  return `<section class="pn col" style="gap:10px"><span class="lb okc">THE ORB’S AI</span><span class="muted small">Which AI answers when you talk to the orb. 👁 means it can also look at your screen; if you pick one without it, a seeing AI looks at screenshots for it.</span>
    ${all.length ? `<div class="row" style="gap:10px;align-items:center;flex-wrap:wrap"><select class="inp" style="flex:1 1 260px" data-change="vision-engine" aria-label="The orb’s AI"><option value="">Pick for me${cur && !lk.pick ? ' (now: ' + h(cur.name) + ')' : ''}</option>${all.map((e) => `<option value="${h(e.id)}" ${lk.pick === e.id ? 'selected' : ''}>${e.sees ? '👁 ' : ''}${h(e.name)}</option>`).join('')}</select>${cur ? `<span class="small okc">Using ${h(cur.name)}</span>` : ''}</div>` : '<span class="small" style="color:var(--amber)">Connect an AI first (the Connect an AI step, or Settings › Engines).</span>'}</section>`;
}
async function suOrbHtml() {
  let bd = {}; try { bd = await api('/api/buddy'); } catch {}
  return `<section class="pn su-explain"><div class="su-orbdemo">${orb(90)}</div><ul>
    <li><b>Floats over every app</b>, not just Milo. Drag it anywhere.</li>
    <li><b>Ask it anything</b> about Milo, your work, or what’s on your screen (only when you ask it to look).</li>
    <li><b>It taps you</b> when something’s done, needs you, or an update is ready.</li></ul>
    ${buddyState(bd)}
    <label class="spread su-hey" style="cursor:pointer"><span><b>Wake it by saying “Hey Milo”</b><br><span class="muted small">Then say what you need. Only “Hey Milo” does anything; nothing is recorded or kept.</span></span><input type="checkbox" class="su-switch" data-act="hey-toggle" ${(S.user.prefs || {}).heyMilo ? 'checked' : ''} aria-label="Hey Milo"></label></section>`;
}
function suHowHtml() {
  const c = (i, t, x) => `<div class="su-how"><span class="su-howi">${i}</span><b>${t}</b><span class="muted small">${x}</span></div>`;
  return `<div class="su-hows">
    ${c('🗂️', 'Projects', 'A folder for a piece of work, with a board. Each step goes to the AI that’s best at it: Claude for code, ChatGPT for images, a free local model for drafts. Mix them however you like.')}
    ${c('↻', 'Audit loops', 'Add a checker AI to any step. It reads the work and sends it back with fixes until it’s right, before you ever see it.')}
    ${c('◎', 'Swarms', 'One AI leads, several helpers work on pieces at the same time, the lead checks and merges. Big jobs, done fast.')}
    ${c('⚡', 'Automations', 'The same idea on autopilot: every morning, every week, or when files land in a folder.')}
    ${c('🧩', 'Develop', 'Optional extras per project: brand kit, logo, marketing plan, pitch deck, content, Minis and schedules.')}
    ${c('📊', 'Your AI team', 'Every project shows which AIs work on it and how much room each has left.')}
  </div><p class="muted small">You’ll get a short tour of all this after setup. Ask the orb about any of it, any time.</p>`;
}
function suBringHtml() {
  return `<section class="pn su-explain"><ul>
    <li><b>From ChatGPT, Claude or Gemini:</b> Milo asks that AI to pack up the whole project for you, then files everything into a Milo project.</li>
    <li><b>From folders on this computer or GitHub:</b> point at the folder or repo and it becomes a project.</li>
    <li>Nothing is deleted from the other AI. You can do this now or any time from <b>Projects › Bring projects in</b>.</li></ul>
    <div><a class="btn2" href="#/migrate" style="display:inline-flex;align-items:center;text-decoration:none">Bring projects in now</a></div></section>`;
}
async function suAccountsHtml() {
  const [e, sy, cn] = await Promise.all([engineChoices(), api('/api/sync').catch(() => ({})), api('/api/connections').catch(() => null)]);
  const g = e.git || {}; const pre = (k) => cn && cn.presets.find((x) => x.key === k);
  const tile = (name, what, on, btn) => `<div class="su-tile${on ? ' on' : ''}"><b>${name}</b><span class="muted small">${what}</span><span class="su-tact">${on ? '<span class="tag okc">✓ CONNECTED</span>' : btn}</span></div>`;
  const mcp = (k, name, what) => { const x = pre(k); return tile(name, what, !!(x && x.added), cn ? `<button class="btn2 sm" data-act="conn-add" data-v="${k}" ${cn.ais.length ? '' : 'disabled title="Connect an AI first"'}>Connect</button>` : ''); };
  return `<div class="su-tiles">
    ${tile('GitHub', 'Backs up your code', !!g.ghUser, g.gh ? '<button class="btn2 sm" data-act="tool-login" data-v="gh">Sign in</button>' : '<a class="btn2 sm" href="#/settings/connectors" style="text-decoration:none;display:inline-flex;align-items:center">Set up</a>')}
    ${tile('Google Drive', 'Projects on every computer', !!sy.root, '<a class="btn2 sm" href="#/settings/sync" style="text-decoration:none;display:inline-flex;align-items:center">Set up</a>')}
    ${mcp('gmail', 'Gmail', 'Find and draft email')}${mcp('gcal', 'Google Calendar', 'See and add events')}${mcp('slack', 'Slack', 'Read and draft messages')}${mcp('notion', 'Notion', 'Read and write pages')}
  </div>${cn && !cn.ais.length ? '<p class="muted small su-alt">Connect an AI first (step 3): it’s what signs in to these.</p>' : ''}`;
}

async function renderSetup(key) {
  if (REMOTE) { go('home'); return; }
  const hp = document.getElementById('miloHelper'); if (hp) hp.remove(); // the corner orb would sit on the buttons
  const keys = suKeys(); if (!keys.includes(key) || SU_OB.includes(key)) key = keys.find((k) => !SU_OB.includes(k)) || 'ai';
  const i = keys.indexOf(key); const prev = keys[i - 1] && !SU_OB.includes(keys[i - 1]) ? keys[i - 1] : '';
  let body = '', title, sub, foot;
  if (key === 'done') {
    const st = suState(); const later = keys.filter((k) => !SU_OB.includes(k) && k !== 'done' && st.skipped.includes(k) && !st.done.includes(k));
    title = 'You’re all set'; sub = later.length ? 'Milo is ready. You skipped a few things: they’re waiting here whenever you want them.' : 'Milo is ready to work.';
    body = `<section class="pn su-ready"><div style="margin:0 auto">${orb(130)}</div><p class="say" style="text-align:center">Next: a one-minute tour of everything in Milo. After that, ask the orb anything about Milo, any time.</p></section>
      ${later.length ? `<section class="pn col" style="gap:6px"><span class="lb">SKIPPED FOR NOW</span>${later.map((k) => `<div class="spread su-later"><span>${h(SU.find((x) => x[0] === k)[1])}</span><a class="btn2 sm" href="#/setup/${k}" style="text-decoration:none;display:inline-flex;align-items:center">Set it up</a></div>`).join('')}</section>` : ''}`;
    foot = suFoot(prev ? 'su-back' : '', 'su-finish-skip', 'su-finish', 'Start the tour').replace('Skip for now', 'Skip the tour');
  } else {
    [title, sub] = SU_INFO[key];
    try {
      if (key === 'ai' && S.suFound !== 'ai') { S.suFound = 'ai'; try { S.cache.eng = await api('/api/engines/refresh', { method: 'POST' }); S.cache.engAt = Date.now(); } catch {} } // look again for AIs already on this computer
      if (key !== 'ai') S.suFound = '';
      body = key === 'brain' ? await suBrainHtml() : key === 'ai' ? await suAiHtml() : key === 'orb' ? await suOrbHtml() : key === 'how' ? suHowHtml() : key === 'bring' ? suBringHtml() : key === 'perms' ? await deskPermsHtml() : key === 'accounts' ? await suAccountsHtml() : key === 'look' ? (await vSettings('look', true)) + String(await vSettings('orb', true)).split('<section class="pn col" style="gap:14px"><span class="lb">NOTIFICATION SOUND')[0] : await vSettings(SU_INFO[key][2], true);
    } catch (e) { body = `<div class="pn err">${h(e.message)}</div>`; }
    // Setup is required; only the steps that need another account (Accounts, Your phone) can wait
    foot = suFoot(prev ? 'su-back' : '', ['accounts', 'phone'].includes(key) ? 'su-skip' : '', 'su-next');
  }
  const scroll = document.querySelector('.su-main') ? document.querySelector('.su-main').scrollTop : 0;
  $app.innerHTML = suFrame(key, h(title), h(sub), body, foot);
  $app.querySelector('.su-foot').dataset.k = key; suGate();
  const m = document.querySelector('.su-main'); if (m && S.suKey === key) m.scrollTop = scroll;
  // (the orb stays quiet on its own; it only talks you through a step when you press “Let the orb walk you through it”)
  S.suKey = key;
  if (I18N.lang() !== userLang()) I18N.set(userLang());
}
async function suMark(key, how) {
  const st = suState(); const keys = suKeys();
  if (how === 'done') { st.done = [...new Set([...st.done, key])]; st.skipped = st.skipped.filter((k) => k !== key); }
  if (how === 'skip' && !st.done.includes(key)) st.skipped = [...new Set([...st.skipped, key])];
  if (how === 'finish') st.finished = true;
  try { const r = await api('/api/profile', { method: 'POST', body: { setup: st } }); S.user = r.user; } catch {}
  if (how === 'finish') { go('home'); return; }
  const next = keys[keys.indexOf(key) + 1] || 'done'; go('setup/' + next);
}

function renderOnboarding() {
  if (CONNECTED() && S.ob.step === 0) { // skip Welcome: name and language came over from your main Milo
    if (!S.ob.cx) { S.ob.cx = true; S.ob.name = (S.user && S.user.name) || S.ob.name || 'Me'; S.ob.skipped = S.ob.skipped.filter((k) => k !== 'welcome');
      api('/api/perms').then((pr) => { S.ob.homeSuggest = pr.suggest; S.ob.parts = pr.parts; if (!S.ob.home) S.ob.home = pr.home || pr.suggest; }).catch(() => {}).finally(() => { S.ob.step = 1; renderOnboarding(); }); }
    $app.innerHTML = '<div class="pgload">' + orb(80) + '</div>'; return;
  }
  if (!OBL) langSelect('langSel', userLang()).then((x) => { OBL = x; if (S.ob && S.ob.step === 0) renderOnboarding(); });
  const o = S.ob;
  const titles = ['Welcome to ' + sysName(), 'Your Milo folder'];
  const subs = ['Let’s get you set up. It takes a few minutes: the first four steps are needed, the rest you can skip.', CONNECTED() ? `Connected to ${S.meta.connectedFrom}: your name, language, look and voice came over. Now set up this computer, starting with one folder where everything Milo makes here is saved.` : 'One folder where everything Milo makes is saved. Milo can only touch folders you give it.'];
  let body = '';
  if (o.step === 0) body = `<div class="su-simple"><div class="field"><label class="lb" for="obn">WHAT SHOULD I CALL YOU?</label><input id="obn" class="inp su-big" data-ob="name" value="${h(o.name)}" placeholder="Your first name" autofocus></div>
    <div class="field"><label class="lb" for="langSel">LANGUAGE</label>${OBL || ''}</div></div>`;
  if (o.step === 1) body = `<div class="su-simple"><label class="su-choice${o.makeHome ? ' on' : ''}"><input type="checkbox" ${o.makeHome ? 'checked' : ''} data-act="ob-home"><span><b>Make a Milo folder</b> <span class="tag okc">RECOMMENDED</span><br><span class="muted small">Projects, research and anything Milo makes are saved here.</span></span></label>
    ${o.makeHome ? `<div class="field"><label class="lb" for="obh">WHERE</label><input id="obh" class="inp mono" data-ob="home" value="${h(o.home || '')}"></div>` : ''}</div>`;
  const k = SU_OB[o.step];
  $app.innerHTML = suFrame(k, h(titles[o.step]), h(subs[o.step]), body, suFoot(o.step > 0 && !CONNECTED() ? 'ob-back' : '', '', 'ob-next'));
  const ft = $app.querySelector('.su-foot'); if (ft) ft.dataset.k = k; suGate();
}

// ---------- tour ----------
const TOUR = [
  ['home', 'Welcome', 'This is your home base. It shows what needs you and walks you through setup.'],
  ['home', 'Talk any time', 'Type in the bar in the middle of Home, tap the mic to speak, or open Talk mode to talk out loud. The magnifying glass at the top finds any chat, project or setting.'],
  ['projects', 'Projects', 'Each project is a folder on your computer with a set layout. Add tasks, assign an engine to each, and run them.'],
  ['workers', 'Workers', 'Every run, live: what each engine is doing right now, and what finished.'],
  ['settings', 'Settings', 'Connect your AIs, add folders and install free local models. Settings is at the bottom of the sidebar. You can replay this tour from How to use.']
];
function tourHtml() {
  if (S.tour < 0) return '';
  const [, t, x] = TOUR[S.tour];
  return `<div class="overlay" role="dialog" aria-label="Intro tour"><div class="dialog"><span class="lb okc">INTRO · ${S.tour + 1} OF ${TOUR.length}</span><span class="hd" style="font-size:22px">${h(t)}</span><span class="muted">${h(x)}</span>
  <div class="spread"><button class="btn2 sm" data-act="tour-skip">Skip tour</button><div style="display:flex;gap:8px">${S.tour > 0 ? '<button class="btn2 sm" data-act="tour-back">Back</button>' : ''}<button class="btn sm" data-act="tour-next">${S.tour === TOUR.length - 1 ? 'Done' : 'Next'}</button></div></div></div></div>`;
}
function tourGo(i) { if (i >= TOUR.length || i < 0) { S.tour = -1; api('/api/profile', { method: 'POST', body: { tourDone: true } }).catch(() => {}); go('home'); return; } S.tour = i; go(TOUR[i][0]); render(); }

// ---------- home ----------
async function vHome() {
  const d = await api('/api/home');
  if (!d.tourDone && !S.cache.tourShown && !(S.user.setup && !S.user.setup.finished)) { S.cache.tourShown = true; setTimeout(() => { if (!TR.on) tourStart('app'); }, 1200); }
  const doneN = d.checklist.filter((c) => c.done).length;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening';
  const attention = d.projects.reduce((a, p) => a + p.waiting, 0);
  const setupDone = !!((S.user.setup || {}).finished) || (!S.user.setup && d.projects.length > 0);
  const say = !setupDone ? `${greet}${d.name ? ', ' + h(d.name) : ''}. Let’s get ${h(sysName())} set up. It takes a few minutes.`
    : `${greet}${d.name ? ', ' + h(d.name) : ''}. ${d.active ? d.active + (d.active === 1 ? ' task is' : ' tasks are') + ' running.' : 'Nothing is running right now.'} ${attention ? attention + (attention === 1 ? ' task needs' : ' tasks need') + ' a look.' : ''}`;
  const eng = await engineChoices(); const noAI = !(eng.list || []).length;
  if (noAI && !REMOTE && !ST.loaded) { ST.loaded = true; try { const r = await api('/api/starter'); ST.scan = r; ST.pick = ST.pick || r.recommend; const j = r.job; ST.job = j && j.done && !j.error ? null : j; } catch {} }
  const free = noAI ? `<section class="pn col" style="border-color:color-mix(in srgb,var(--a) 45%,transparent);gap:12px"><span class="lb okc">NO AI SUBSCRIPTION? START FREE</span>
    ${REMOTE ? '' : starterCard()}
    <span class="muted small">Until an AI is connected, ${h(sysName())} can still answer setup questions: press the orb in the corner. For real project work, add one of these (all free to start):</span>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">
      <a href="#/settings/engines" class="card" style="text-decoration:none;color:var(--ink)"><b>Antigravity (best free pick)</b><span class="muted small">Google’s agent with its newest Gemini. Sign in with any free Google account. It works inside your project folders like Claude Code.</span></a>
      <a href="#/settings/local" class="card" style="text-decoration:none;color:var(--ink)"><b>Free local AI</b><span class="muted small">Runs on your own computer’s graphics card. Private, no account, no limits. ${h(sysName())} picks a model your computer can handle.</span></a>
      <a href="#/settings/engines" class="card" style="text-decoration:none;color:var(--ink)"><b>A free Gemini key</b><span class="muted small">Google AI Studio’s Gemini Flash is free every day (Groq and OpenRouter have free plans too). Paste the key and ${h(sysName())} sets it up.</span></a></div>
    <span class="muted small">Have ChatGPT Plus, Claude Pro or similar? Those plans work too: sign in to Codex or Claude Code in Settings › Engines.</span></section>` : '';
  if (SHARED && !S.cache.shared) { S.cache.shared = true; setTimeout(shareToMilo, 0); }
  const su = S.user.setup; const suLeft = su && !su.finished && !REMOTE;
  const briefOn = ((S.user.prefs || {}).homeBrief !== false);
  const next = d.checklist.find((c) => !c.done);
  const rest = say.replace(/^[^.]*\.\s*/, '');
  const chip = (href, icon, label, act) => `<a href="${href}" class="hchip"${act ? ` data-act="${act}"` : ''}>${icon}<span>${label}</span></a>`;
  const row = (href, title, meta) => `<a href="${href}" class="hrow"><span class="hrt">${title}</span><span class="hrm">${meta}</span></a>`;
  let ah = []; try { ah = (await api('/api/team/all')).list; } catch {}
  // a real health bar: full and green when there's plenty left, yellow then red as it runs down
  const tone = hpTone;
  const hrow = (m) => { const hl = m.health || {}; const pct = hl.pct; return `<div class="ahr" title="${h(hl.label || '')}"><span class="ahn">${h(m.name)}</span><span class="hpbar hp-${tone(hl)}"><i style="width:${pct == null ? 100 : Math.max(4, pct)}%"></i></span><span class="ahl">${pct == null ? (hl.kind === 'key' && hl.label !== 'Pay as you go' ? h(hl.label) : 'OK') : pct + '%'}</span></div>`; };
  const RANK = { ok: 0, warn: 1, orange: 2, bad: 3 };
  const worst = ah.reduce((w, m) => { const t = tone(m.health || {}); return RANK[t] > RANK[w] ? t : w; }, 'ok');
  const sumTxt = worst === 'ok' ? `${ah.length} AI${ah.length === 1 ? '' : 's'} · all good` : worst === 'warn' ? 'One is getting low' : worst === 'orange' ? 'One is running low' : 'One is nearly out';
  const health = ah.length ? `<details class="ahbox"${S.ahOpen ? ' open' : ''} data-ahbox><summary class="spread"><span class="lb">AI HEALTH</span><span class="ahsum"><span class="ahdot hp-${worst}"></span>${sumTxt}<span class="ahchev" aria-hidden="true">›</span></span></summary>${(S.ahMore ? ah : ah.slice(0, 5)).map(hrow).join('')}${ah.length > 5 ? `<button class="link small ahmore" data-act="ah-more">${S.ahMore ? 'Show less' : `Show all ${ah.length}`}</button>` : ''}</details>` : '';
  const hb = (S.boards || []).filter((b) => b.home);
  const boardsRow = `<div class="hboards"><span class="lb">BOARDS</span>${hb.map((b) => `<a href="#/tab/${b.id}" class="hchip"><span>${h(b.icon)}</span><span>${h(b.name)}</span></a>`).join('')}<button class="hchip hadd" data-act="home-board" title="Show a board here, or make one">${svg('M12 5v14M5 12h14')}<span>${hb.length ? 'Board' : 'Add a board'}</span></button></div>`;
  return `${installCard()}<div class="homec">${health}
  ${suLeft ? `<div class="hsetup">${orb(26, 'mini')}<span><b>Finish setting up ${h(sysName())}</b> <span class="muted small">Pick up where you left off.</span></span><a href="#/setup/${h((su.skipped || [])[0] || 'ai')}" class="btn sm">Continue</a></div>` : ''}
  <div class="hhero">${orb(76, false, true)}<h1 class="hgreet">${greet}${d.name ? ', ' + h(d.name) : ''}</h1>${setupDone && sysName() === 'Milo' ? acroPill(['Multi-engine', 'Intelligence', 'Launchpad', 'Operator']) : ''}${briefOn && rest ? `<p class="hsay">${rest}</p>` : ''}</div>
  ${composerHtml({ form: 'cmd', placeholder: `Talk to ${sysName()}: ask anything, or start a chat`, engines: eng.list || [], engine: newEngine(eng), autofocus: true })}
  <div class="homesugg">${suggChips(3)}</div>
  <div class="hchips">${chip('#/projects/new', svg(ICON.projects), 'New project')}${chip('#/studio', svg(ICON.studio), 'Studio')}${chip('#/thinktank', svg(ICON.thinktank), 'Think Tank')}${chip('#/minis', `<span class="navorb">${orb(16, 'mini', true)}</span>`, 'Milo Minis')}${next ? chip('#/' + next.where, svg('M5 12l4 4L19 6'), `Set up · ${doneN} of ${d.checklist.length}`) : ''}</div>
  ${boardsRow}
  ${free}
  ${d.projects.length || d.recent.length ? `<section class="htabs"><div class="spread" style="gap:10px"><div class="htabbar" role="tablist"><button type="button" role="tab" class="htab${S.homeTab !== 'recent' ? ' on' : ''}" data-act="home-tab" data-v="projects" aria-selected="${S.homeTab !== 'recent'}">Projects</button><button type="button" role="tab" class="htab${S.homeTab === 'recent' ? ' on' : ''}" data-act="home-tab" data-v="recent" aria-selected="${S.homeTab === 'recent'}">Recently finished</button></div><a href="${S.homeTab === 'recent' ? '#/workers' : '#/projects'}" class="small">All</a></div>
    <div class="hcol">${S.homeTab === 'recent' ? `${d.recent.length ? d.recent.slice(0, 5).map((r) => row('#/run/' + r.id, h(r.title || r.task || 'Run'), ago(r.endedAt || r.createdAt))).join('') : '<span class="muted small">Nothing yet.</span>'}` : `${d.projects.length ? d.projects.slice(0, 5).map((p) => row('#/project/' + p.id, h(p.name), p.running ? `<span class="okc">${p.running} running</span>` : p.waiting ? `<span style="color:var(--amber)">${p.waiting} to check</span>` : `${p.done}/${p.tasks} done`)).join('') : '<span class="muted small">No projects yet.</span>'}`}</div></section>` : ''}
  </div>`;
}

// ---------- chats ----------
async function engineChoices() { if (!S.cache.eng || Date.now() - S.cache.engAt > 60000) { S.cache.eng = await api('/api/engines'); S.cache.engAt = Date.now(); S.lastEng = S.cache.eng; } return S.cache.eng; }
async function vChats(id, sub) {
  const [{ chats }, eng, prj] = await Promise.all([api('/api/chats'), engineChoices(), api('/api/projects')]);
  const installed = eng.list || [];
  const noAI = `<div class="empty"><span class="hd" style="font-size:18px">No AI connected yet</span><span class="muted small">Connect any AI: Claude Code, Codex or Gemini on this computer, a free local model, or an API key.</span><a href="#/settings/engines" class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none">Connect an AI</a></div>`;
  // a new chat: a clean page with just the message box, like any AI app
  if (id === 'new') {
    if (sub === 'clip' && window.miloDesktop && window.miloDesktop.webClip) { try { const c = await window.miloDesktop.webClip(); if (c && c.url) S.clip = c; } catch {} }
    const pid = sub && sub !== 'clip' ? sub : '';
    S.ctx = { k: 'new', sub: 'New chat' };
    if (!installed.length) return noAI;
    const pj = pid ? prj.projects.find((p) => p.id === pid) : null;
    return `<div class="newchatv"><div class="hhero">${orb(64, false, true)}<h1 class="hgreet">${pj ? 'New chat in ' + h(pj.name) : 'What can I help with?'}</h1></div>
      ${composerHtml({ form: 'newchat', placeholder: S.clip ? 'Ask about this page…' : `Message ${sysName()}`, engines: installed, engine: newEngine(eng), engChange: 'new-engine', projects: prj.projects.filter((x) => x.kind !== 'automation'), projectId: pid, clip: S.clip, autofocus: true, plus: true, tt: true, mini: S.newMini, files: S.files })}
      ${suggChips()}<span class="muted small" style="text-align:center">Your chats are listed in the sidebar and under <a href="#/chats">Chats</a>.</span></div>`;
  }
  let chat = null;
  if (id) { try { chat = (await api('/api/chats/' + id)).chat; } catch {} }
  // Chats: the list of every chat
  if (!chat) {
    const pname = (pid) => { const p = prj.projects.find((x) => x.id === pid); return p ? p.name : ''; };
    const item = (c) => `<div class="clrow" data-q="${h((c.title + ' ' + pname(c.projectId)).toLowerCase())}"><a href="#/chats/${c.id}"><span class="clt">${c.projectId ? projLogo(c.projectId, 16) : ''}${c.pinned ? '📌 ' : ''}${h(c.title)}</span><span class="clm">${h(ENG[c.engine] || c.engine)}${c.projectId ? ' · ' + h(pname(c.projectId)) : ''}${c.saved ? ' · saved' : ''} · ${ago(c.updatedAt)}</span></a><button type="button" class="sdots" data-act="side-menu" data-k="chat" data-id="${c.id}" aria-label="More options for ${h(c.title)}" title="More">⋯</button></div>`;
    const pins = chats.filter((c) => c.pinned), rest = chats.filter((c) => !c.pinned);
    return `<div class="chatsv"><div class="spread"><h1 class="h1">Chats</h1><button class="btn" data-act="chat-new" ${installed.length ? '' : 'disabled'}>${svg('M12 5v14M5 12h14')} New chat</button></div>
      ${installed.length ? '' : noAI}
      ${chats.length ? `<label class="sr" for="clQ">Search your chats</label><input id="clQ" class="inp clq" placeholder="Search your chats" data-filter="clrow" autocomplete="off">
      <span class="muted small">${chats.length} chat${chats.length === 1 ? '' : 's'}</span>
      <div class="cllist">${pins.length ? `<span class="lb">PINNED</span>${pins.map(item).join('')}<span class="lb" style="margin-top:8px">ALL CHATS</span>` : ''}${rest.map(item).join('')}</div>` : '<div class="empty"><span class="muted">No chats yet. Press New chat to start one.</span></div>'}</div>`;
  }
  // one chat, full width, message box at the bottom
  if (chat.miniId && !(S.miniList || []).some((m) => m.id === chat.miniId)) { try { S.miniList = (await api('/api/minis')).minis; } catch {} }
  S.ctx = { k: 'chat', id: chat.id, title: chat.title, projectId: chat.projectId };
  const pending = chat.messages.find((m) => m.pending);
  return `<div class="chatv"><div class="msgs">${chat.messages.length ? chat.messages.map((m) => m.pending ? `<div class="msg ai">${thinkHtml(`${ENG[m.engine] || 'Your AI'} is thinking`, m.at, `<span class="typing" id="typing-${m.runId}"></span>`)}</div>` : m.role === 'you' ? `<div class="msg you">${h(m.text)}</div>` : `<div class="msg ai mdx" ${m.error ? 'style="border-color:rgba(255,138,122,.5)"' : ''}>${md(m.text)}${m.action && !(S.actDone || {})[m.action.id] ? `<div class="orbhelp"><button class="btn sm" data-act="chat-act" data-id="${h(m.action.id)}">${m.action.confirm ? 'Yes: ' : ''}${h(m.action.label)}</button></div>` : ''}${orbHelpBtn(chat, m)}</div>`).join('') : `<div class="chatempty"><span class="muted small">Say anything. ${h(sysName())} sends it to ${h(ENG[chat.engine] || chat.engine)} and shows the reply here.</span>${suggChips()}</div>`}</div>
  ${composerHtml({ form: 'chat-send', id: chat.id, stopRun: pending ? pending.runId || '' : '', plus: true, tt: true, files: S.files, mini: chat.miniId ? (S.miniList || []).find((m) => m.id === chat.miniId) || { name: 'Mini' } : null, placeholder: `Message ${ENG[chat.engine] || chat.engine}`, engines: installed, engine: chat.engine, engChange: 'chat-engine', extraEng: installed.some((e) => e.id === chat.engine) ? '' : `<option value="${h(chat.engine)}" selected>${h(ENG[chat.engine] || chat.engine)} (not connected)</option>`, disabled: !!pending, autofocus: true })}
  <div class="chatfoot"><button class="link small" data-act="chat-save" data-id="${chat.id}" data-v="${chat.saved ? 0 : 1}">${chat.saved ? '✓ Saved' : 'Save chat'}</button><button class="link small" data-act="chat-del" data-id="${chat.id}">Delete chat</button></div></div>`;
}

const MIC_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
// the message box used on Home, a new chat and inside a chat
function composerHtml(o) {
  return `<form class="cbox" data-form="${o.form}" ${o.id ? `data-id="${o.id}"` : ''} autocomplete="off">
  ${o.clip ? `<div class="cclip">${svg(ICON.globe)}<span>Page attached: <b>${h(o.clip.title || o.clip.url)}</b></span><button type="button" class="link small" data-act="clip-x">Remove</button></div>` : ''}
  <label class="sr" for="cbIn">Message</label><textarea id="cbIn" name="text" class="cbin" rows="1" placeholder="${h(o.placeholder)}" ${o.disabled ? 'disabled' : ''} ${o.autofocus ? 'data-autofocus' : ''}></textarea>
  ${o.mini ? `<div class="cclip"><span>${h(o.mini.icon || '✨')} Using the Mini <b>${h(o.mini.name)}</b></span><button type="button" class="link small" data-act="mini-off" ${o.id ? `data-id="${o.id}"` : ''}>Remove</button></div>` : ''}
  ${o.files && o.files.length ? `<div class="cclip"><span>📎 ${o.files.map((f) => h(f.name)).join(', ')}</span><button type="button" class="link small" data-act="files-x">Remove</button></div>` : ''}
  <div class="cbar"><span class="cleft">${o.plus ? `<button type="button" class="cbtn cplus" data-act="chat-plus" ${o.id ? `data-id="${o.id}"` : ''} title="Add to this chat: a project, a Mini, a file" aria-label="Add to this chat">${svg('M12 5v14M5 12h14')}</button>` : ''}${o.projects ? `<label class="sr" for="cbP">Project</label><select id="cbP" name="projectId" class="cbsel" title="Use a project’s knowledge in this chat"><option value="">No project</option>${o.projects.map((p) => `<option value="${p.id}" ${o.projectId === p.id ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select>` : ''}${o.engines && o.engines.length ? `<label class="sr" for="cbE">Which AI</label><select id="cbE" name="engine" class="cbsel engsel" ${o.engChange ? `data-change="${o.engChange}"` : ''} ${o.id ? `data-id="${o.id}"` : ''} title="Which AI answers">${o.extraEng || ''}${engOptions(o.engines, o.engine)}</select>` : ''}${o.tt ? `<button type="button" class="cbtn ctt" data-act="tt-panel" ${o.id ? `data-id="${o.id}"` : ''} title="Turn this into a Think Tank session: several AIs pressure-test it" aria-label="Send to Think Tank">${svg(ICON.thinktank)}</button>` : ''}</span>
  <span class="cright"><button type="button" class="cbtn mic${S.mic ? ' live' : ''}" data-act="mic" aria-label="${S.mic ? 'Stop listening' : 'Speak'}" title="Speak">${MIC_SVG}</button><a href="#/talk" class="cbtn" title="Talk mode: talk back and forth out loud" aria-label="Talk mode">${svg(ICON.talk)}</a>${o.stopRun ? `<button type="button" class="cbtn csend cstop" data-act="run-stop" data-id="${h(o.stopRun)}" aria-label="Stop" title="Stop">${svg('M7 7h10v10H7z')}</button>` : `<button class="cbtn csend" aria-label="Send" title="Send (Enter)" ${o.disabled ? 'disabled' : ''}>${svg('M12 19V5M6 11l6-6 6 6')}</button>`}</span></div></form>`;
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.matches && e.target.matches('textarea.cbin')) { e.preventDefault(); if (e.target.value.trim()) e.target.form.requestSubmit(); }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'k' || e.key === 'K') && S.user) { e.preventDefault(); searchOpen(); }
});
document.addEventListener('input', (e) => {
  const t = e.target; if (!t.matches) return;
  if (t.matches('[data-ob]')) suGate();
  if (t.matches('textarea.cbin')) { t.style.height = 'auto'; t.style.height = Math.min(260, t.scrollHeight) + 'px'; }
  if (t.id === 'helpQ') { S.helpQ = t.value; clearTimeout(S.hqT); S.hqT = setTimeout(async () => { await render(true); const i = document.getElementById('helpQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); }
  if (t.dataset && t.dataset.filter) { const q = t.value.trim().toLowerCase(); document.querySelectorAll('.' + t.dataset.filter).forEach((r) => { r.hidden = !!q && !r.dataset.q.includes(q); }); }
});

// ---------- search (the magnifying glass, Ctrl+K) ----------
const SRCH = { q: '', hits: [], sel: 0, t: 0 };
function searchItems(q) {
  q = q.toLowerCase(); const out = [];
  const feats = [...NAV_MAIN, ...NAV_MORE(), ['settings', 'Settings'], ['help', 'How to use'], ['talk', 'Talk mode'], ['projects/new', 'New project'], ['minis/new', 'New Mini'], ['chats/new', 'New chat']];
  for (const [k, l] of feats) if (l.toLowerCase().includes(q)) out.push({ k: 'go', href: '#/' + k, title: l, sub: 'Go to' });
  for (const [k, l, w] of [['account', 'Account', 'name password'], ['orb', 'Orb', 'sound notification'], ['engines', 'Engines', 'ai connect claude codex gemini copilot'], ['connectors', 'Connectors', 'apps mcp'], ['repos', 'GitHub repos', 'github'], ['local', 'Local models', 'free ollama'], ['cloud', 'Cloud GPU', ''], ['web', 'Permissions', 'web access browser'], ['files', 'Files & folders', 'folder'], ['sync', 'Sync & devices', 'devices nickname'], ['look', 'Appearance', 'theme classic dark light zoom'], ['voice', 'Milo’s voice', 'speak'], ['guard', 'Guardrails', 'safety'], ['memory', 'Memory', 'remember'], ['alerts', 'Notifications', 'bell morning brief'], ['problems', 'Problems', 'errors'], ['data', 'Your data', 'export backup'], ['phone', 'Phone', 'pair qr'], ['control', 'Computer control', ''], ['admin', 'Updates & system', 'update version']]) if ((l + ' ' + w).toLowerCase().includes(q)) out.push({ k: 'go', href: '#/settings/' + k, title: l, sub: 'Settings' });
  for (const b of (S.boards || [])) if (b.name.toLowerCase().includes(q)) out.push({ k: 'go', href: '#/tab/' + b.id, title: b.name, sub: 'Board' });
  return out.slice(0, 8);
}
function searchOpen() {
  if (document.getElementById('srch')) return;
  const d = document.createElement('div'); d.id = 'srch'; d.className = 'srchwrap';
  d.innerHTML = `<div class="srchbox pn" role="dialog" aria-label="Search"><div class="srchin">${svg(ICON.search)}<input id="srchQ" placeholder="Search chats, projects, Minis, settings…" autocomplete="off" aria-label="Search"><kbd>Esc</kbd></div><div class="srchres" id="srchRes"></div></div>`;
  document.body.appendChild(d); SRCH.q = ''; SRCH.hits = []; SRCH.sel = 0; searchDraw();
  const inp = document.getElementById('srchQ'); inp.focus();
  inp.addEventListener('input', () => { SRCH.q = inp.value; SRCH.sel = 0; clearTimeout(SRCH.t); searchDraw(); if (SRCH.q.trim().length >= 2) SRCH.t = setTimeout(async () => { try { const r = await api('/api/search?q=' + encodeURIComponent(SRCH.q.trim())); SRCH.hits = r.hits; } catch { SRCH.hits = []; } searchDraw(); }, 180); else SRCH.hits = []; });
  inp.addEventListener('keydown', (e) => {
    const rows = [...document.querySelectorAll('#srchRes a')];
    if (e.key === 'Escape') searchClose();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); SRCH.sel = Math.max(0, Math.min(rows.length - 1, SRCH.sel + (e.key === 'ArrowDown' ? 1 : -1))); rows.forEach((r, i) => r.classList.toggle('sel', i === SRCH.sel)); if (rows[SRCH.sel]) rows[SRCH.sel].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); if (rows[SRCH.sel]) { location.hash = rows[SRCH.sel].getAttribute('href'); searchClose(); } }
  });
  d.addEventListener('click', (e) => { if (e.target === d) searchClose(); else if (e.target.closest('#srchRes a')) setTimeout(searchClose, 0); });
}
function searchClose() { const d = document.getElementById('srch'); if (d) d.remove(); }
function searchDraw() {
  const el = document.getElementById('srchRes'); if (!el) return;
  const q = SRCH.q.trim();
  const ic = { chat: ICON.chats, project: ICON.projects, mini: ICON.minis, go: 'M5 12h14M13 6l6 6-6 6' };
  const rows = [];
  if (!q) { rows.push(...SB.chats.slice(0, 6).map((c) => ({ k: 'chat', href: '#/chats/' + c.id, title: c.title, sub: 'Recent chat' }))); }
  else {
    rows.push(...searchItems(q));
    rows.push(...SRCH.hits.map((x) => ({ k: x.k, href: x.k === 'chat' ? '#/chats/' + x.id : x.k === 'project' ? '#/project/' + x.id : '#/minis/' + x.id, title: x.title, sub: x.k === 'chat' ? (x.snip || 'Chat') : x.k === 'project' ? 'Project' : 'Milo Mini' })));
  }
  el.innerHTML = rows.length ? rows.map((r, i) => `<a href="${h(r.href)}" class="${i === SRCH.sel ? 'sel' : ''}">${svg(ic[r.k] || ic.go)}<span><b>${h(r.title)}</b><span class="muted small">${h(r.sub || '')}</span></span></a>`).join('') : `<div class="muted small" style="padding:14px">${q.length < 2 ? 'Type to search.' : 'Nothing found.'}</div>`;
}

// ---------- think tank ----------
function md(src) {
  const inline = (t) => h(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])_(.+?)_(?=[\s).,]|$)/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>');
  const out = []; let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const line of String(src || '').split('\n')) {
    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)/))) { close(); const n = Math.min(4, m[1].length + 1); out.push(`<h${n}>${inline(m[2])}</h${n}>`); }
    else if (/^\s*---+\s*$/.test(line)) { close(); out.push('<hr>'); }
    else if ((m = line.match(/^\s*[-*]\s+(.*)/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); }
    else if (!line.trim()) close();
    else { close(); out.push(`<p>${inline(line)}</p>`); }
  }
  close(); return out.join('');
}

async function vThinkTank(id) {
  if (id && id !== 'new' && id !== 'full') return vTank(id);
  if (id === 'full') return vThinkTankFull();
  const [{ tanks }, eng] = await Promise.all([api('/api/thinktank'), engineChoices()]);
  const installed = eng.list || [];
  const past = tanks.length ? `<section class="pn col"><span class="lb">PAST THINK TANKS</span>${tanks.map((t) => `<a class="card" href="#/thinktank/${t.id}" style="text-decoration:none;color:var(--ink)"><b>${h(t.title || 'Think Tank')}</b><span class="muted small">${ago(t.at || t.createdAt)}</span></a>`).join('')}</section>` : '';
  if (!installed.length) return `<h1 class="h1">Think Tank</h1><div class="empty"><span class="muted">Connect an AI first.</span><a href="#/settings/engines" class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none">Connect an AI</a></div>`;
  return `<h1 class="h1">Think Tank</h1>
  <section class="pn col tt-start" style="gap:12px"><span class="say" style="font-size:19px">What are you thinking about?</span>
    <span class="muted small">Start by thinking it through with one AI, back and forth. When you’re ready (any time), send it to the Think Tank: a panel of AIs you pick pressure-tests it and agrees on a plan.</span>
    <form data-form="tt-think" class="col" style="gap:10px"><textarea name="idea" class="inp" rows="4" required placeholder="An idea, a plan, a decision you’re stuck on… Say it however it comes out."></textarea>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><select name="engine" class="inp" style="width:auto;min-height:40px" aria-label="Which AI to think with">${engOptions(installed, prefEngine(eng))}</select>
        <button class="btn" name="go" value="think">${svg('M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z')} Think it through</button>
        <button type="button" class="btn2" data-act="tt-panel-now">Send straight to the Think Tank</button></div></form>
    <div class="tt-which"><div><b>Think it through</b><span class="muted small">A one-on-one chat with the AI you picked. It asks questions, pushes back and helps you shape the idea. Best when the idea is still rough. You can send it to the Think Tank from that chat any time.</span></div>
      <div><b>Send straight to the Think Tank</b><span class="muted small">Skips the chat. A panel of 2 or more AIs you pick each looks at the idea, they challenge each other, and you get one agreed plan. Best when you already know what you want tested.</span></div></div>
    <span class="muted small">Tip: the AI you think with matters. Pick your strongest one (Claude, GPT, Gemini Pro) for big decisions.</span></section>
  ${past}`;
}
async function vThinkTankFull() {
  const [{ tanks }, eng, prj] = await Promise.all([api('/api/thinktank'), engineChoices(), api('/api/projects')]);
  const installed = eng.list || [];
  const draft = S.tt || { idea: '', projectId: '', title: '' };
  // tick up to three, preferring different makers so the panel doesn't all think alike
  const pick = []; const seen = new Set();
  for (const e of installed) { const fam = e.id.split(':')[0] + (e.id.startsWith('key:') ? e.name.split(' ')[0] : ''); if (!seen.has(fam) && pick.length < 3) { seen.add(fam); pick.push(e.id); } }
  const past = tanks.length ? `<section class="pn col"><span class="lb">PAST THINK TANKS</span>${tanks.map((t) => `<a class="card" href="#/thinktank/${t.id}" style="text-decoration:none;color:var(--ink)"><div class="spread"><span style="font-weight:500">${h(t.title)}</span>${ttStatus(t.status)}</div><span class="mono small" style="color:var(--mut)">${t.engines.map((e) => h(ENG[e])).join(' · ')} · ${ago(t.createdAt)}</span></a>`).join('')}</section>` : '';
  const kind = draft.kind || 'idea';
  const Q = kind === 'idea'
    ? [['q1', 'What sparked it?', 'e.g. I keep seeing people struggle with…'], ['q2', 'Who might want it?', 'e.g. busy parents, gamers, small shops'], ['q3', 'What are you unsure about?', 'e.g. would anyone pay for this?'], ['q4', 'Anything you know you don’t want?', 'e.g. no app, keep it simple']]
    : [['q1', 'What does success look like?', 'e.g. 5 paying customers a week by March'], ['q2', 'Who is it for?', 'e.g. busy parents in Tampa with SUVs'], ['q3', 'What budget and time do you have?', 'e.g. $8k and weekends for 3 months'], ['q4', 'What should they focus on, or what worries you?', 'e.g. is $150 too much? will Instagram be enough?']];
  const ans = draft.answers || {};
  return `<h1 class="h1">Think Tank</h1>
  <section class="pn col" style="gap:8px"><span class="say" style="font-size:19px">Get a second, third and fourth opinion.</span><span class="muted small">Tell Milo your idea, answer a few quick questions, and pick your panel. Each AI reviews it on its own, then they check each other’s work. You get one easy report: what each AI said differently, and what they all agreed on.</span></section>
  ${installed.length ? `<form data-form="tt-deploy" class="col" id="ttForm">
    <section class="pn col"><div class="spread"><span class="lb">1 · WHAT IS IT?</span><div class="tabs ttkind">${[['idea', 'Just an idea'], ['plan', 'A plan with a goal']].map(([k, l]) => `<button type="button" class="chip${kind === k ? ' on' : ''}" data-act="tt-kind" data-v="${k}">${l}</button>`).join('')}</div></div><input type="hidden" name="kind" value="${kind}"><div class="field"><label class="lb" for="ttI">${kind === 'idea' ? 'YOUR IDEA — EVEN ONE SENTENCE IS FINE' : 'YOUR PLAN'}</label><textarea id="ttI" name="idea" class="inp" style="min-height:150px" data-tt-meter placeholder="Describe it like you’d tell a friend. e.g. I want to start a mobile car-detailing business in Tampa…" required>${h(draft.idea)}</textarea></div></section>
    <section class="pn col"><span class="lb">2 · ${kind === 'idea' ? 'ANYTHING ELSE? (ALL OPTIONAL)' : 'A FEW QUICK QUESTIONS (OPTIONAL — BETTER ANSWERS, BETTER ADVICE)'}</span>
      <div class="ttq">${Q.map(([k, q, ph]) => `<div class="field"><label class="small" for="tq-${k}" style="font-weight:600">${q}</label><input id="tq-${k}" name="q_${k}" data-q="${h(q)}" class="inp" data-tt-meter placeholder="${h(ph)}" value="${h(ans[k] || '')}"></div>`).join('')}</div>
      <div class="ttmeter"><div class="bar"><div id="ttBar" style="width:0%"></div></div><span class="small" id="ttMeterTxt"></span></div></section>
    <section class="pn col"><span class="lb">3 · WHO’S ON THE PANEL? (TWO OR MORE IS BEST)</span><div class="ttpick">${installed.map((e) => `<label class="check${pick.includes(e.id) ? ' on' : ''}"><input type="checkbox" name="eng" value="${h(e.id)}" ${pick.includes(e.id) ? 'checked' : ''}>${h(e.name)}</label>`).join('')}</div>
    <div class="row" style="gap:12px"><div class="field" style="flex:2 1 260px"><label class="lb" for="ttT">NAME (OPTIONAL)</label><input id="ttT" name="title" class="inp" value="${h(draft.title)}" placeholder="Short name for this Think Tank"></div>
    <div class="field" style="flex:1 1 200px"><label class="lb" for="ttP">PROJECT (OPTIONAL)</label><select id="ttP" name="projectId" class="inp"><option value="">None</option>${prj.projects.map((p) => `<option value="${p.id}" ${draft.projectId === p.id ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></div></div></section>
    <div class="err" id="formErr"></div>
    <div class="ttgo"><button class="btn" name="go" value="send">Send now</button><button class="btn2" name="go" value="think">Think more first</button><span class="muted small">“Think more first” opens a chat where Milo helps you work it out. Send it from there when you’re ready.</span></div>
  </form>` : `<div class="empty"><span class="muted">Connect at least one AI first.</span><a href="#/settings/engines" class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none">Connect an AI</a></div>`}
  ${past}`;
}
function ttMeter() {
  const f = document.getElementById('ttForm'); if (!f) return;
  const idea = (f.idea.value || '').trim(); const words = idea ? idea.split(/\s+/).length : 0;
  const answered = ['q1', 'q2', 'q3', 'q4'].filter((k) => (f['q_' + k].value || '').trim().length > 2).length;
  const isIdea = f.kind.value === 'idea';
  // an idea needs only a sentence or two; a plan needs more to judge it fairly
  const score = isIdea ? Math.min(100, Math.round(Math.min(words, 12) / 12 * 75 + answered * 8)) : Math.min(100, Math.round(Math.min(words, 60) / 60 * 55 + answered * 11.25));
  const bar = document.getElementById('ttBar'), txt = document.getElementById('ttMeterTxt');
  bar.style.width = score + '%';
  txt.textContent = score >= 75 ? 'Milo has plenty to go on.' : score >= 45 ? (isIdea ? 'That’s enough to explore. More detail is a bonus.' : 'Good start. One or two more answers will sharpen the advice.') : (isIdea ? 'A sentence or two about the idea is all it needs.' : 'Add a bit more so the AIs don’t have to guess.');
  f.dataset.score = score;
}
const ttStatus = (s) => ({ round1: '<span class="tag" style="color:var(--b)">REVIEWING</span>', round2: '<span class="tag" style="color:var(--b)">AUDITING EACH OTHER</span>', round3: '<span class="tag" style="color:var(--b)">WRITING CONSENSUS</span>', done: '<span class="tag" style="color:var(--a)">DONE</span>', partial: '<span class="tag" style="color:var(--amber)">PARTLY DONE</span>', failed: '<span class="tag" style="color:var(--red)">FAILED</span>' }[s] || '');

// Split the consensus into its sections ("## Heading" → text), and the "differently" section into one part per AI.
function ttSections(md0) {
  const out = {}; let cur = null;
  for (const line of String(md0 || '').split('\n')) { const m = line.match(/^##\s+(.*)/); if (m && !line.startsWith('###')) { cur = m[1].trim().toLowerCase(); out[cur] = ''; } else if (cur) out[cur] += line + '\n'; }
  const find = (...keys) => { const k = Object.keys(out).find((x) => keys.some((y) => x.includes(y))); return k ? out[k].trim() : ''; };
  const diff = find('differently', 'different');
  const per = {}; let who = null;
  for (const line of diff.split('\n')) { const m = line.match(/^###\s+(.*)/); if (m) { who = m[1].trim(); per[who] = ''; } else if (who) per[who] += line + '\n'; }
  return { bottom: find('bottom line'), per, agreed: find('agreed', 'agree'), plan: find('game plan', 'plan'), risks: find('risk') };
}
const verdictTone = (v) => /don.?t|do not|avoid|no-go|^\W*skip/i.test(v) ? 'bad' : /risky|risk|caution|^\W*weak/i.test(v) ? 'warn' : /strong|go for it|worth exploring|yes/i.test(v) ? 'good' : 'ok';
const verdictWord = (v) => (v.match(/^\**\s*(strong|promising|risky|don.?t do it|worth exploring|interesting|weak|skip)/i) || [])[1] || '';

async function vTank(id) {
  const { tank: t } = await api('/api/thinktank/' + id);
  const live = /^round/.test(t.status);
  const stepTxt = (n, e) => { const st = t.steps[`${n}:${e}`]; if (!st) return ['idle', n === 3 ? '' : 'Waiting']; return [st.status === 'done' ? 'ok' : st.status === 'failed' ? 'bad' : 'run', { running: 'Working…', done: 'Done', failed: 'Didn’t finish' }[st.status]]; };
  const sec = ttSections(t.consensus);
  const lead = t.engines.find((e) => t.steps[`3:${e}`]);
  const card = (pnl) => {
    const parts = Object.entries(sec.per).find(([k]) => k.toLowerCase().includes(pnl.name.toLowerCase()) || pnl.name.toLowerCase().includes(k.toLowerCase()));
    const tone = verdictTone(pnl.verdict); const word = verdictWord(pnl.verdict);
    return `<div class="ttai t-${tone}"><div class="spread"><b>${h(pnl.name)}</b>${word ? `<span class="ttv">${h(word.toUpperCase())}</span>` : ''}</div>${pnl.verdict ? `<p class="ttvline">${h(pnl.verdict.replace(/^\**\s*(strong|promising|risky|don.?t do it|worth exploring|interesting|weak|skip)\**\s*[—–:-]?\s*/i, ''))}</p>` : ''}${parts ? `<div class="mdoc small">${md(parts[1])}</div>` : ''}</div>`;
  };
  const progress = `<div class="ttrounds">${[[1, 'Own review'], [2, 'Check each other'], [3, 'Final report']].map(([n, l]) => { const who = n === 3 ? (lead ? [lead] : []) : t.engines; const done = who.length && who.every((e) => t.steps[`${n}:${e}`] && t.steps[`${n}:${e}`].status !== 'running'); const on = who.some((e) => t.steps[`${n}:${e}`]); return `<div class="ttround${done ? ' done' : on ? ' on' : ''}"><span class="n">${done ? '✓' : n}</span><div><b>${l}</b><div class="ttdots">${t.engines.map((e) => { const [c, x] = stepTxt(n, e); return n === 3 && e !== lead ? '' : `<span class="ttdot d-${c}" title="${h(ENG[e])}: ${h(x)}">${h(ENG[e])}</span>`; }).join('')}</div></div></div>`; }).join('')}</div>`;
  return `<div><a href="#/thinktank" class="chip" style="display:inline-flex;align-items:center;text-decoration:none">← Think Tank</a></div>
  <section class="pn col" style="gap:14px"><div class="spread"><h1 class="h1" style="font-size:26px;margin:0">${h(t.title)}</h1>${ttStatus(t.status)}</div>
  ${progress}
  ${t.error ? `<div class="err">${h(t.error)}</div>` : ''}
  ${live ? `<span class="muted small">This takes a few minutes. You can leave this page — Milo lets you know when it’s done.</span>` : ''}
  ${t.savedTo ? `<span class="muted small">Saved in your project: <span class="mono">${h(t.savedTo)}</span></span>` : ''}
  <div style="display:flex;gap:8px;flex-wrap:wrap">${t.final ? `<button class="btn sm" data-act="tt-download" data-name="Think Tank - ${h(t.title)}">Download report</button><button class="btn2 sm" data-act="tt-copy">Copy text</button>` : ''}${!REMOTE ? `<button class="btn2 sm" data-act="open-folder" data-path="${h(t.dir)}">Open folder</button>` : ''}<button class="btn-danger" data-act="tt-del" data-id="${t.id}">Remove</button></div></section>
  ${sec.bottom ? `<section class="pn ttbottom"><span class="lb okc">BOTTOM LINE</span><p>${h(sec.bottom.replace(/\n+/g, ' '))}</p></section>` : ''}
  ${t.panel.some((x) => x.verdict) ? `<section class="col" style="gap:10px"><span class="lb">WHAT EACH AI SAID DIFFERENTLY</span><div class="ttgrid">${t.panel.filter((x) => x.review).map(card).join('')}</div></section>` : ''}
  ${sec.agreed ? `<section class="pn ttagree"><span class="lb okc">WHAT THEY ALL AGREED ON</span><div class="mdoc">${md(sec.agreed)}</div></section>` : ''}
  ${sec.plan || sec.risks ? `<div class="row" style="gap:14px;align-items:stretch">${sec.plan ? `<section class="pn" style="flex:3 1 380px"><span class="lb">GAME PLAN</span><div class="mdoc">${md(sec.plan)}</div></section>` : ''}${sec.risks ? `<section class="pn" style="flex:2 1 280px"><span class="lb" style="color:var(--amber)">BIGGEST RISKS</span><div class="mdoc">${md(sec.risks)}</div></section>` : ''}</div>` : ''}
  ${t.panel.some((x) => x.review) ? `<details class="pn"><summary class="small" style="cursor:pointer">Read each AI’s full review and audit</summary>${t.panel.filter((x) => x.review).map((x) => `<div class="mdoc" style="margin-top:16px"><h2>${h(x.name)}</h2>${md(x.review)}${x.audit ? `<h3>How it checked the others</h3>${md(x.audit)}` : ''}</div>`).join('<hr>')}</details>` : ''}
  ${t.final ? `<pre id="ttRaw" hidden>${h(t.final)}</pre>` : ''}`;
}

// ---------- projects ----------
// ---------- bring projects in (migration) ----------
async function mgUpload(id, file) {
  if (!file) return;
  if (!/\.zip$/i.test(file.name)) { toast('That isn’t a zip. Drop the zip the chat made.'); return; }
  const box = document.querySelector(`[data-mg-drop="${id}"]`); if (box) box.classList.add('busy');
  toast(`Filing ${file.name}…`);
  try {
    const r = await fetch('/api/migrate/' + id + '/pack', { method: 'POST', headers: { 'x-milo': '1', 'Content-Type': 'application/zip' }, body: file });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Upload failed.');
    MG.more = id; toast(`Filed ${j.placed} files${j.missing && j.missing.length ? `. ${j.missing.length} to get by hand` : ''}.`);
  } catch (e) { toast(e.message); }
  render(true);
}
document.addEventListener('change', (e) => { if (e.target.id === 'mlc') miniLookPaint(); if (e.target.id === 'netOffer') api('/api/network', { method: 'POST', body: { offer: e.target.value } }).catch(() => {}); const f = e.target.closest && e.target.closest('[data-mg-file]'); if (f) mgUpload(f.dataset.mgFile, f.files[0]); });
document.addEventListener('dragover', (e) => { const z = e.target.closest && e.target.closest('[data-mg-drop]'); if (z) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', (e) => { const z = e.target.closest && e.target.closest('[data-mg-drop]'); if (z) z.classList.remove('over'); });
document.addEventListener('drop', (e) => { const z = e.target.closest && e.target.closest('[data-mg-drop]'); if (!z) return; e.preventDefault(); z.classList.remove('over'); mgUpload(z.dataset.mgDrop, e.dataTransfer.files[0]); });
const MG = { found: null, paste: {}, gh: {} };
async function vMigrate() {
  const d = await api('/api/migrate');
  if (!REMOTE && MG.found === null) { try { MG.found = (await api('/api/migrate/discover')).found; } catch { MG.found = []; } }
  const act = d.list.find((m) => m.status === 'active');
  const queued = d.list.filter((m) => m.status === 'queued'), finished = d.list.filter((m) => m.status === 'done');
  const intro = `<div class="spread" style="flex-wrap:wrap;gap:10px"><h1 class="h1">Bring projects in</h1><a href="#/projects" class="btn2 sm" style="text-decoration:none">All projects</a></div>
    <section class="pn col" style="gap:8px"><span class="muted">Move projects from your other AI chats into ${h(sysName())}, one at a time. For each one, ${h(sysName())} makes a project folder, asks the chat that built it for a full handoff, turns that into a brief and tasks, backs it up to Google Drive and gives it its own GitHub repo. Originals are never changed or deleted.</span>
    ${d.home ? '' : `<span class="small" style="color:var(--amber)">Set up your Milo folder first, so moved projects have a home. <a href="#/settings/web">Settings › Permissions</a></span>`}</section>`;
  const stepper = (m) => `<ol class="mgsteps">${d.steps.map(([k, l], i) => { const st = m.steps[k] && m.steps[k].done ? 'done' : m.step === k ? 'now' : ''; return `<li class="${st}"><span class="mgdot">${st === 'done' ? '✓' : i + 1}</span><span>${h(l)}${m.steps[k] && m.steps[k].skipped ? ' <span class="muted small">(skipped)</span>' : ''}</span></li>`; }).join('')}</ol>`;
  const panel = (m) => {
    const k = m.step; let x = '';
    if (k === 'project') x = m.source.kind === 'local'
      ? `<p>${h(sysName())} copies <span class="mono small">${h(m.source.path)}</span> into your Milo folder and sets up the project layout around it. The original folder stays exactly as it is. Installed packages and <span class="mono">.env</span> files with secrets are left out.</p><div><button class="btn" data-act="mg" data-step="project" data-id="${m.id}">Copy it in and make the project</button></div>`
      : `<p>${h(sysName())} makes a new project folder for <b>${h(m.name)}</b>. Next you’ll ask your ${h(m.source.app)} chat for a handoff.</p><div><button class="btn" data-act="mg" data-step="project" data-id="${m.id}">Make the project</button></div>`;
    else if (k === 'handoff' && m.source.kind === 'local') {
      const auto = !!m.source.tool;
      x = `${auto ? `${m.asking ? '<p class="okc small">Working on it… this can take a few minutes. You can leave this page.</p>' : `<div class="mgopts">
          <div class="card col" style="gap:8px"><b>Gather everything</b><span class="muted small">${h(m.source.app)} copies every file of this project, wherever it is on your computer, into one folder in Milo/Inbox, with an index and a handoff. ${h(sysName())} then files it all into the project. Best when files are spread around. Nothing is moved or deleted.</span><div><button class="btn" data-act="mg" data-step="gather" data-id="${m.id}">Gather everything</button></div></div>
          <div class="card col" style="gap:8px"><b>Just the handoff</b><span class="muted small">${h(m.source.app)} writes the handoff only${m.source.tool === 'claude' ? ', continuing your last conversation there, so it remembers what you did' : ''}. Read-only: it can’t change anything. Best when everything is already in that folder.</span><div><button class="btn2" data-act="mg" data-step="ask" data-id="${m.id}">Get the handoff</button></div></div></div>`}<p class="muted small">Or do it by hand: paste this into that chat yourself, then paste its answer below.</p>` : '<p>Paste this into the AI that worked on it, then paste its answer below.</p>'}
        <div class="mgprompt"><pre class="mono small">${h(m.prompt || '')}</pre><button class="btn2 sm" data-act="mg-copy" data-id="${m.id}">Copy the message</button></div>
        <form class="col" data-form="mg-handoff" data-id="${m.id}" style="gap:8px"><label class="lb" for="mgh-${m.id}">ITS ANSWER</label><textarea id="mgh-${m.id}" name="text" rows="6" class="inp" placeholder="Paste the whole handoff here">${h(MG.paste[m.id] || '')}</textarea><div><button class="btn2">Save the handoff</button></div></form>`;
    }
    else if (k === 'handoff' || (k === 'plan' && m.source.kind === 'web' && MG.more === m.id)) {
      const packs = m.packs || [];
      const missing = packs.flatMap((pk) => pk.missing || []);
      x = `<ol class="steps small"><li>Open the chat where you built <b>${h(m.name)}</b> in ${h(m.source.app)}.</li>
        <li>Copy the message below and send it there. It asks the chat to pack everything (the handoff, every file and an index of what each file is) into one zip called <span class="mono">${h(m.pack)}</span>.</li>
        <li>Download the zip, then drop it in the box below${REMOTE ? ' on your computer' : ''}. ${h(sysName())} reads the index and files everything into the right folders.</li></ol>
        <div class="mgprompt"><pre class="mono small">${h(m.prompt || '')}</pre><button class="btn2 sm" data-act="mg-copy" data-id="${m.id}">Copy the message</button></div>
        ${REMOTE ? '<p class="muted small">Dropping the zip works on your computer.</p>' : `<label class="mgdrop" data-mg-drop="${m.id}"><input type="file" accept=".zip,application/zip" data-mg-file="${m.id}" hidden>${svg('M12 16V4M7 9l5-5 5 5M5 20h14')}<span><b>Drop the zip here</b> or click to pick it</span><span class="muted small">${h(m.pack)}</span></label>
        <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn2 sm" data-act="mg" data-step="find" data-id="${m.id}">Look in my Downloads for it</button></div><span class="muted small">Or move the zip (or the unzipped folder) into your Milo/Inbox folder and ${h(sysName())} files it by itself within a minute.</span>`}
        <details${MG.pasteOpen === m.id ? ' open' : ''}><summary class="small">The chat couldn’t make a zip? Paste its answer instead</summary>
        <form class="col" data-form="mg-handoff" data-id="${m.id}" style="gap:8px;margin-top:10px"><textarea name="text" rows="6" class="inp" aria-label="The chat’s answer" placeholder="Paste everything it sent, including the === FILE: … === parts">${h(MG.paste[m.id] || '')}</textarea><div><button class="btn2">File it</button></div></form></details>
        ${packs.length ? `<div class="card col" style="gap:6px"><span class="lb okc">CAME IN</span>${packs.map((pk, i) => `<span class="small">Pack ${i + 1}: ${pk.files} files filed${pk.indexed ? ' using its index' : ''}${pk.skipped ? ` · ${pk.skipped} left out` : ''}</span>`).join('')}
          ${missing.length ? `<span class="small" style="color:var(--amber)">Still to get by hand (save them into <span class="mono">04_refs/from-chat</span>):</span><ul class="small" style="margin:0;padding-left:18px">${missing.slice(0, 12).map((x) => `<li>${h(x.name)}${x.about ? ` · <span class="muted">${h(x.about)}</span>` : ''}</li>`).join('')}</ul>` : ''}
          <span class="muted small">Project split across several chats? Send the same message in each one and drop each zip here.</span>
          ${m.steps.handoff && m.steps.handoff.done ? `<div><button class="btn sm" data-act="mg-more-done">Done adding packs</button></div>` : ''}</div>` : ''}`;
    }
    else if (k === 'plan') x = `<p>${h(sysName())} reads the handoff (saved in <span class="mono">00_brief/HANDOFF.md</span>) and writes the project brief and the next tasks, so work can carry on from where it stands.</p><div>${m.planning ? '<span class="okc small">Writing the brief and tasks…</span>' : `<button class="btn" data-act="mg" data-step="plan" data-id="${m.id}">Make the brief and tasks</button>`}</div>`;
    else if (k === 'drive') x = d.drive ? `<p>Back the project up to your Google Drive Milo Sync folder, so you can carry on from another computer if this one is off.</p><div class="row" style="gap:8px"><button class="btn" data-act="mg" data-step="drive" data-id="${m.id}">Back it up to Drive</button><button class="btn2" data-act="mg" data-step="drive" data-skip="1" data-id="${m.id}">Skip</button></div>`
      : `<p>Google Drive isn’t set up yet. Set it up once in Settings, then come back. Or skip it for now.</p><div class="row" style="gap:8px"><a class="btn" href="#/settings/sync" style="text-decoration:none">Set up Google Drive</a><button class="btn2" data-act="mg" data-step="drive" data-skip="1" data-id="${m.id}">Skip</button></div>`;
    else if (k === 'github') { const g = MG.gh[m.id] || {}; x = `<p>Give the project its own private GitHub repo, so every change is saved and other AIs can work on it.</p>
      ${g.remote ? `<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" data-act="mg-gh-keep" data-id="${m.id}">Keep its repo: ${h(g.remote.replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, ''))}</button></div><p class="muted small">Or make a new one:</p>` : ''}
      <form class="row" data-form="mg-gh" data-id="${m.id}" style="gap:8px;flex-wrap:wrap"><input name="repo" class="inp mono" style="flex:1 1 260px" value="${h(g.suggest || '')}" placeholder="your-name/project-name" aria-label="New repo name"><button class="${g.remote ? 'btn2' : 'btn'}">Make a private repo</button></form>
      ${g.login ? '' : `<span class="muted small">Needs the GitHub CLI signed in: Settings › Engines › GitHub CLI.</span>`}
      <div><button class="btn2 sm" data-act="mg" data-step="github" data-skip="1" data-id="${m.id}">Skip</button></div>`; if (!MG.gh[m.id]) { MG.gh[m.id] = {}; api('/api/migrate/' + m.id + '/github').then((r) => { MG.gh[m.id] = r; render(true); }).catch(() => {}); } }
    else if (k === 'done') x = `<p><b>${h(m.name)}</b> is in ${h(sysName())}. Open it, check the brief and tasks, and run the first step. The old chat stays as it was, if you ever need it.</p><div class="row" style="gap:8px;flex-wrap:wrap">${m.projectId ? `<a class="btn2" href="#/project/${m.projectId}" style="text-decoration:none">Open the project</a>` : ''}<button class="btn" data-act="mg" data-step="finish" data-id="${m.id}">Finish${queued.length ? ' and start the next one' : ''}</button></div>`;
    return `<section class="pn col mgnow" style="gap:14px"><div class="spread" style="flex-wrap:wrap;gap:8px"><span><span class="lb okc">MOVING NOW</span><br><span class="hd" style="font-size:22px">${h(m.name)}</span> <span class="muted small">from ${h(m.source.app)}</span></span><button class="link small" data-act="mg-del" data-id="${m.id}">Take off the list</button></div>
      <div class="mggrid">${stepper(m)}<div class="col mgbody" style="gap:12px">${x}</div></div>
      ${m.log && m.log.length ? `<details><summary class="small muted">What ${h(sysName())} has done</summary><ul class="small" style="margin:8px 0 0;padding-left:18px;line-height:1.6">${m.log.map((l) => `<li>${h(l.text)}</li>`).join('')}</ul></details>` : ''}</section>`;
  };
  const found = (MG.found || []).filter((f) => !f.queued);
  const addFound = found.length ? `<section class="col" style="gap:10px"><span class="lb">FOUND ON THIS COMPUTER</span><span class="muted small">Folders your AIs have worked in, newest first.</span><div class="lmodels">${found.slice(0, 12).map((f, i) => `<div class="card col" style="gap:6px"><b>${h(f.name)}</b><span class="mono small" style="color:var(--mut);word-break:break-all">${h(f.path)}</span><span class="small">${h(f.tools.join(' · '))} · ${ago(f.lastUsed)}</span><div><button class="btn2 sm" data-act="mg-add-found" data-i="${i}">Add to the list</button></div></div>`).join('')}</div></section>` : '';
  const addForms = `<section class="pn col" style="gap:12px"><span class="lb">ADD ONE</span><div class="row" style="gap:16px;flex-wrap:wrap;align-items:flex-start">
    <form class="col" data-form="mg-add-web" style="gap:8px;flex:1 1 300px"><span class="small"><b>From a web chat</b> (ChatGPT, Claude, Gemini…)</span><input name="name" class="inp" placeholder="Project name" required aria-label="Project name"><select name="app" class="inp" aria-label="Which app">${d.apps.map((a) => `<option>${h(a)}</option>`).join('')}</select><div><button class="btn2 sm">Add</button></div></form>
    ${REMOTE ? '' : `<form class="col" data-form="mg-add-local" style="gap:8px;flex:1 1 300px"><span class="small"><b>From a folder on this computer</b></span><input name="path" class="inp mono" placeholder="/Users/you/code/my-app" required aria-label="Folder path"><input name="name" class="inp" placeholder="Project name (optional)" aria-label="Project name"><div><button class="btn2 sm">Add</button></div></form>`}</div></section>`;
  const row = (m) => `<div class="spread" style="padding:10px 0;border-top:1px solid color-mix(in srgb,var(--a) 8%,transparent);gap:10px;flex-wrap:wrap"><span><b>${h(m.name)}</b> <span class="muted small">from ${h(m.source.app)}</span></span><span class="row" style="gap:8px">${m.status === 'queued' ? `<button class="btn2 sm" data-act="mg" data-step="activate" data-id="${m.id}">Move this one now</button><button class="link small" data-act="mg-del" data-id="${m.id}">Remove</button>` : m.projectId ? `<a href="#/project/${m.projectId}" class="small">Open</a>` : ''}</span></div>`;
  return `${intro}${act ? panel(act) : d.list.length ? '' : `<section class="pn col"><span class="muted">Nothing on the list yet. Add a project below.</span></section>`}
    ${queued.length ? `<section class="pn col" style="gap:0"><span class="lb" style="margin-bottom:6px">UP NEXT · ${queued.length}</span>${queued.map(row).join('')}</section>` : ''}
    ${addFound}${addForms}
    ${finished.length ? `<section class="pn col" style="gap:0"><span class="lb" style="margin-bottom:6px">MOVED IN · ${finished.length}</span>${finished.map(row).join('')}</section>` : ''}`;
}

async function vProjects() {
  const projects = (await api('/api/projects')).projects.filter((p) => p.kind !== 'automation' && p.kind !== 'workflow');
  return `<div class="spread"><h1 class="h1">Projects</h1><span class="row" style="gap:8px"><a href="#/migrate" class="btn2" style="display:inline-flex;align-items:center;text-decoration:none">Bring projects in</a><a href="#/projects/new" class="btn" style="display:inline-flex;align-items:center;text-decoration:none">New project</a></span></div>
  ${projects.length ? `<div class="grid">${projects.map((p) => `<a href="#/project/${p.id}" class="pn" style="text-decoration:none;color:var(--ink);display:flex;flex-direction:column;gap:10px;min-height:150px"><span class="hd" style="font-size:22px">${h(p.name)}</span><span class="mono" style="font-size:11px;color:var(--mut);word-break:break-all">${h(p.dir)}</span><span class="mono small" style="margin-top:auto">${p.done}/${p.tasks} TASKS DONE${p.running ? ' · <span style="color:var(--b)">' + p.running + ' RUNNING</span>' : ''}${p.attention ? ' · <span style="color:var(--amber)">' + p.attention + ' NEED A LOOK</span>' : ''}</span></a>`).join('')}</div>`
    : `<div class="empty"><span class="hd" style="font-size:20px">No projects yet</span><span class="muted small" style="max-width:520px">Create a new one, or turn a folder you already have (like an app’s code) into a project and ask an engine to write its handbook.</span><a href="#/projects/new" class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none">New project</a></div>`}`;
}

async function vNewProject() {
  const { folders, sep } = await api('/api/folders');
  const rw = folders.filter((f) => f.access === 'rw');
  if (!rw.length) return `<h1 class="h1">New project</h1><div class="empty"><span class="hd" style="font-size:18px">First, give ${h(sysName())} a folder</span><span class="muted small">Projects live in a folder on your computer that ${h(sysName())} can read and write. Add one in Files & folders.</span><a href="#/settings/files" class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none">Add a folder</a></div>`;
  return `<h1 class="h1">New project</h1>
  <section class="pn col"><span class="lb okc">START FRESH</span>
  <form data-form="new-project" class="col" style="gap:12px">
  <div class="field"><label class="lb" for="npn">PROJECT NAME</label><input id="npn" name="name" class="inp" placeholder="Leave empty for “Project ${SB.projects.filter((x) => x.kind !== 'workflow' && x.kind !== 'automation').length + 1}” (rename any time)"></div>
  ${(S.user.prefs && S.user.prefs.home ? S.user.prefs.home + (S.meta.platform === 'win32' ? '\\' : '/') + 'Projects' : '') ? `<input type="hidden" name="parent" value="${h((S.user.prefs && S.user.prefs.home ? S.user.prefs.home + (S.meta.platform === 'win32' ? '\\' : '/') + 'Projects' : ''))}">` : `<div class="field"><label class="lb" for="npf">CREATE IT INSIDE</label><select id="npf" name="parent" class="inp">${(S.user.prefs && S.user.prefs.home ? [S.user.prefs.home + (S.meta.platform === 'win32' ? '\\' : '/') + 'Projects'] : []).map((x) => `<option value="${h(x)}">${h(x)} (your Milo folder)</option>`).join('')}${rw.map((f) => `<option value="${h(f.path)}">${h(f.path)}</option>`).join('')}</select></div>`}
  ${(S.user.prefs && S.user.prefs.home) ? `<span class="muted small">It’s saved in your Milo folder, ready for any AI to work on.</span>` : `<span class="muted small">${h(sysName())} makes a folder with this layout: 00_brief · 01_tasks · 02_handoffs · 03_research · 04_refs · 05_assets · 06_builds · 07_exports · 08_reports, plus CLAUDE.md and AGENTS.md so every engine follows the same rules.</span>`}
  <div class="field"><label class="lb" for="npr">REACH IT FROM OTHER COMPUTERS? (OPTIONAL)</label><select id="npr" name="reach" class="inp"><option value="">No, just this computer for now</option><option value="gh-new">Yes: make a new private GitHub repo for it</option><option value="drive">Yes: keep it in my Google Drive</option><option value="gh">Yes: link a GitHub repo I already have (next screen)</option></select><span class="muted small">How you open it on your office or home computer. You can do this later from the project too.</span></div>
  <div class="err" id="formErr"></div><div><button class="btn">Create project</button></div></form></section>
  <details class="pn col"><summary class="lb" style="cursor:pointer">ALREADY HAVE A FOLDER FOR THIS? (AN APP OR GAME YOU’RE BUILDING)</summary><span class="muted small">For an existing app or game folder. ${h(sysName())} adds its layout and rules without touching your files, then you can ask an engine to write the project handbook.</span>
  <form data-form="adopt-project" class="col" style="gap:12px"><div class="field"><label class="lb" for="adp">FOLDER PATH</label><input id="adp" name="path" class="inp mono" placeholder="${h(rw[0].path + sep)}my-app" required></div><div class="err" id="formErr2"></div><div><button class="btn2">Add as project</button></div></form></details>`;
}

const canInstall = () => S.user && S.user.role === 'admin' && !REMOTE;
function toolBtn(inst, k, label) {
  const t = inst && inst.tools[k]; if (!t) return '';
  const j = t.job;
  if (j && j.status === 'running') return `<span class="mono small" style="color:var(--b)">INSTALLING\u2026</span>`;
  if (!canInstall()) return '';
  return t.auto ? `<button class="btn sm" data-act="tool-install" data-v="${k}">${label || 'Install'}</button>` : `<button class="btn2 sm" data-act="tool-install" data-v="${k}">Download \u2197</button>`;
}
function toolLog(inst, k) { const j = inst && inst.tools[k] && inst.tools[k].job; return j ? `<div class="log" style="max-height:160px;font-size:11px">${h(j.log.slice(-2500))}</div>${j.status === 'failed' ? '<span class="err">The install didn\u2019t finish. The last lines above say why.</span>' : ''}` : ''; }
function engNote(e) {
  if (!e) return '';
  if (e.kind === 'agent') return `${e.name} works inside the project folder: reads files, edits them and runs commands.`;
  if (e.kind === 'cli') return `${e.name} runs inside the project folder with the command you set in Settings \u203a Engines.`;
  return `${e.name} can\u2019t open files itself. ${sysName()} sends it the task and the files you list, then saves its answer into "Save results here".`;
}
async function vProject(id, tab) {
  const [{ project: p, handoffs, runs }, eng] = await Promise.all([api('/api/projects/' + id), engineChoices()]);
  const installed = eng.list || [];
  const canCtl = eng.control && eng.control.enabled && eng.control.ready;
  const brandOn = (p.develop || []).includes('brand') || !!(p.brand && (p.brand.logo || (p.brand.colors || []).length));
  const tabs = [['flow', 'Workflow'], ['brand', 'Brand & marketing'], ['tasks', 'Steps list'], ['reports', 'Reports'], ['routines', 'Routines'], ['handoffs', 'Handoffs'], ['runs', 'Runs'], ['live', 'Live numbers'], ['github', 'GitHub'], ['sync', 'Sync']];
  let body = '';
  if (tab === 'flow') {
    if (!S.cache.flowTools) { try { S.cache.flowTools = (await api('/api/studio/flows')).tools; } catch {} }
    let net = [], meName = ''; if (!REMOTE) { try { const nw = await api('/api/network'); meName = (nw.me || {}).name || ''; net = nw.devices.filter((d) => !d.me).map((d) => ({ id: d.id, name: d.name, online: d.online, ok: d.online && d.takesFromMe, load: d.load, ais: d.ais || [] })); } catch {} }
    body = flowHtml(p, { h, ENG, api, toast, render, ago, statusTag, engOptions, installed, tools: S.cache.flowTools || {}, net, meName, pref: prefEngine(eng), runs, team: (() => { const tm = (S.user.prefs || {}).localTeam; return tm && tm.helper && installed.some((x) => x.id === tm.lead) && installed.some((x) => x.id === tm.helper) ? tm : null; })() });
  } else if (tab === 'brand') {
    body = await brandHtml(p);
  } else if (tab === 'develop') {
    body = await developHtml(p, installed);
  } else if (tab === 'together') {
    body = '';
  } else if (tab === 'tasks') {
    body = `<section class="pn col"><div class="spread"><span class="lb">TASK BOARD</span><span style="display:flex;align-items:center;gap:10px"><span class="small">Start the next task automatically when a handoff arrives</span>${sw(p.auto, `data-act="proj-auto" data-id="${p.id}" data-v="${p.auto ? 0 : 1}" aria-label="Auto-start next tasks"`)}</span></div>
    ${p.tasks.length ? `<div class="tablewrap"><table><thead><tr><th>TASK</th><th>ENGINE</th><th>WAITS FOR</th><th>STATUS</th><th></th></tr></thead><tbody>${p.tasks.map((t) => `<tr data-step="${t.id}"><td><span class="mono small" style="color:var(--mut)">${t.id}</span> ${h(t.title)}${t.swarm && t.swarm.on ? ` <span class="tag" style="color:var(--a)">SWARM ×${t.swarm.helpers}</span>` : ''}${t.pilot ? ' <span class="tag" style="color:var(--amber)">PILOT</span>' : ''}${t.control ? ' <span class="tag" style="color:var(--red)">CONTROLS PC</span>' : ''}</td><td>${h(ENG[t.engine])}</td><td class="mono small">${t.dependsOn.join(', ') || '—'}</td><td>${statusTag(t.status)}</td>
      <td style="white-space:nowrap;text-align:right">${['running', 'queued'].includes(t.status) ? `<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/run/${t.runId}">Watch</a>` : `<button class="btn sm" data-act="task-run" data-p="${p.id}" data-t="${t.id}">${t.status === 'todo' ? 'Run' : 'Run again'}</button>`} ${t.status === 'needs-check' ? `<button class="btn2 sm" data-act="task-done" data-p="${p.id}" data-t="${t.id}">Mark done</button>` : ''} ${t.runId && !['running', 'queued'].includes(t.status) ? `<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/run/${t.runId}">Log</a>` : ''} <button class="btn-danger" data-act="task-del" data-p="${p.id}" data-t="${t.id}" aria-label="Delete ${h(t.id)}">×</button></td></tr>`).join('')}</tbody></table></div>`
      : `<span class="muted small">No tasks yet. Add one below, or start with the project handbook.</span>`}
    </section>
    <section class="pn col"><span class="lb okc">ADD A TASK</span>
    ${installed.length ? `<form data-form="add-task" data-id="${p.id}" class="col" style="gap:12px">
      <div class="row" style="gap:12px"><div class="field" style="flex:2 1 260px"><label class="lb" for="tt">TASK</label><input id="tt" name="title" class="inp" placeholder="e.g. List every building type in the game" required></div>
      <div class="field" style="flex:1 1 160px"><label class="lb" for="te">ENGINE</label><select id="te" name="engine" class="inp" data-change="task-engine">${engOptions(installed, prefEngine(eng))}</select></div></div>
      <span class="muted small" id="engNote">${engNote(installed.find((e) => e.id === prefEngine(eng)))}</span>
      <div class="field"><label class="lb" for="tg">GOAL (WHAT AND WHY, IN PLAIN WORDS)</label><textarea id="tg" name="goal" class="inp" placeholder="Describe the result you want."></textarea></div>
      <div class="row" style="gap:12px"><div class="field" style="flex:1 1 220px"><label class="lb" for="ti">READ THESE FILES (ONE PER LINE)</label><textarea id="ti" name="inputs" class="inp mono" placeholder="03_research/building_types.md"></textarea></div>
      <div class="field" style="flex:1 1 220px"><label class="lb" for="to">SAVE RESULTS HERE (ONE PER LINE)</label><textarea id="to" name="outputs" class="inp mono" placeholder="03_research/layouts.md"></textarea></div>
      <div class="field" style="flex:1 1 220px"><label class="lb" for="tc">DONE MEANS (ONE PER LINE)</label><textarea id="tc" name="checks" class="inp" placeholder="Every type has a layout&#10;No two types share a layout"></textarea></div></div>
      ${p.tasks.length ? `<div class="field"><span class="lb">START AFTER THESE TASKS HAND OFF</span><div class="tabs">${p.tasks.map((t) => `<label class="check" style="min-height:38px"><input type="checkbox" name="dep" value="${t.id}">${t.id} ${h(t.title.slice(0, 30))}</label>`).join('')}</div></div>` : ''}
      <label class="check" style="align-self:flex-start"><input type="checkbox" name="pilot">Pilot first: make 2 examples and stop for my approval</label>
      ${canCtl ? `<label class="check ctlcheck" style="align-self:flex-start" id="ctlWrap"><input type="checkbox" name="control">Let this task control the computer (screen, mouse, keyboard, apps). Claude Code, Codex and Gemini CLI only.</label>` : ''}
      <div class="err" id="formErr"></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" name="go" value="run">Add and run</button><button class="btn2" name="go" value="add">Add to board</button><button type="button" class="btn2" data-act="handbook" data-id="${p.id}">Write the project handbook</button></div>
    </form>` : `<span class="muted small">Connect an engine to add tasks. <a href="#/settings/engines">Connect an engine</a></span>`}</section>`;
  } else if (tab === 'github') {
    let g = null; try { g = await api(`/api/projects/${p.id}/git`); } catch {}
    const st = g ? g.status : {}; const tl = g ? g.tools : {};
    body = !st.git ? `<section class="pn col"><span class="lb">GITHUB</span><span class="muted small">Install Git on this computer first: <a href="https://git-scm.com/downloads" target="_blank" rel="noopener noreferrer">git-scm.com</a>. For one-click sign-in, also install the <a href="https://cli.github.com" target="_blank" rel="noopener noreferrer">GitHub CLI</a> and run "gh auth login" once.</span></section>`
      : `<section class="pn col" style="max-width:820px"><span class="lb okc">GITHUB</span>
      ${st.repo && st.remote ? `<div class="spread"><span><b>${h(st.remote.replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, ''))}</b><br><span class="mono small" style="color:var(--mut)">branch ${h(st.branch)} \u00b7 ${st.changes} unsaved change${st.changes === 1 ? '' : 's'}${st.last ? ' \u00b7 last: ' + h(st.last) : ''}</span></span><a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" target="_blank" rel="noopener noreferrer" href="${h(st.remote.replace(/\.git$/, ''))}">Open on GitHub \u2197</a></div>
        <form data-form="git-push" data-id="${p.id}" class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:1 1 300px"><label class="lb" for="gm">WHAT CHANGED (OPTIONAL)</label><input id="gm" name="message" class="inp" placeholder="e.g. Layouts for every building type"></div><button class="btn">Save & push to GitHub</button></form><div class="err" id="formErr"></div>`
      : `<span class="muted small">Link this project folder to a GitHub repo. Engines can then work on it, and you push their work with one click.</span>
        <form data-form="git-link" data-id="${p.id}" class="col" style="gap:10px"><div class="field"><label class="lb" for="gr">REPO (OWNER/NAME)</label><input id="gr" name="repo" class="inp mono" placeholder="${h(tl.ghUser || 'DNALabs-1')}/${h(p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}" required></div>
        ${tl.gh ? '<label class="check" style="align-self:flex-start"><input type="checkbox" name="create">Create it as a new private repo</label>' : '<span class="muted small">Create the empty repo on github.com first, or install the GitHub CLI to create it from here.</span>'}
        <div class="err" id="formErr"></div><div><button class="btn">Link repo</button></div></form>`}
      <span class="muted small">${tl.gh ? (tl.ghUser ? `Signed in to GitHub as ${h(tl.ghUser)}.` : 'GitHub CLI found, but not signed in. Run "gh auth login" once in a terminal.') : 'Tip: install the GitHub CLI (cli.github.com) so pushing just works.'}</span></section>`;
  } else if (tab === 'live') {
    const pv = await api('/api/projects/' + p.id + '/pulse');
    const m = (pv.last && pv.last.metrics) || {};
    const row = (k, label) => m[k] ? `<div class="card col" style="gap:4px"><span class="lb">${label}</span><span class="hd" style="font-size:26px">${m[k]['7d'] ?? '–'}${k === 'revenue' && m[k].currency ? ' <span class="small muted">' + h(m[k].currency) + '</span>' : ''}</span><span class="muted small">this week · ${m[k].today ?? '–'} today · ${m[k]['30d'] ?? '–'} in 30 days</span></div>` : '';
    const cards = [row('revenue', 'SALES'), row('orders', 'ORDERS'), row('visitors', 'VISITORS'), row('signups', 'SIGN-UPS'), row('errors', 'ERRORS')].join('');
    body = `<section class="pn col" style="gap:10px"><div class="spread" style="flex-wrap:wrap;gap:8px"><span class="lb okc">LIVE NUMBERS</span>${pv.on || pv.stripe ? `<span class="row" style="gap:8px"><span class="muted small">${pv.lastAt ? 'Updated ' + ago(pv.lastAt) : 'Not read yet'}</span><button class="btn2 sm" data-act="pulse-read" data-id="${p.id}">Refresh</button></span>` : ''}</div>
      <span class="muted small">So you can ask ${h(sysName())} “how are sales this week?”. Apps ${h(sysName())} builds for you report their numbers to your ${h(sysName())} only, through a locked, read-only link. It’s not hidden: you can see it here and switch it off any time.</span>
      ${cards ? `<div class="lmodels">${cards}</div>` : ''}${pv.error ? `<span class="small" style="color:var(--amber)">${h(pv.error)}</span>` : ''}${pv.last && pv.last.notes && pv.last.notes.length ? `<ul class="small">${pv.last.notes.map((n) => `<li>${h(n)}</li>`).join('')}</ul>` : ''}</section>
    <section class="pn col" style="gap:12px"><span class="lb">FROM THE APP ITSELF (MILO PULSE)</span>
      ${PL.key && PL.pid === p.id ? `<div class="card col" style="gap:8px"><b>Your app’s key</b><span class="muted small">Set this as the <span class="mono">MILO_PULSE_KEY</span> environment variable where the app is hosted (for example Vercel › Settings › Environment Variables). It’s only shown now.</span><div class="row" style="gap:8px;flex-wrap:wrap"><input class="inp mono" readonly value="${h(PL.key)}" style="flex:1 1 280px" aria-label="Pulse key"><button class="btn2 sm" data-act="copy-text" data-v="${h(PL.key)}">Copy</button></div><span class="muted small">Or ask ${h(sysName())}: “set the Pulse key on Vercel for ${h(p.name)}” if Vercel is connected.</span></div>` : ''}
      <form class="row" data-form="pulse-setup" data-id="${p.id}" style="gap:8px;flex-wrap:wrap"><input name="url" class="inp mono" style="flex:1 1 300px" placeholder="https://your-app.com" value="${h(pv.url || '')}" aria-label="The app’s address"><button class="btn sm">${pv.on ? 'Save' : 'Turn on'}</button></form>
      <span class="muted small">${pv.on ? `On. Every AI building this project adds the read-only <span class="mono">/api/milo-pulse</span> endpoint (the rules are in 00_brief/PULSE.md). ${h(sysName())} reads it every 4 hours.` : `Turning it on adds the rules to this project, so every AI that builds it includes the endpoint.`}</span>
      ${pv.on ? `<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn2 sm" data-act="pulse-newkey" data-id="${p.id}">Make a new key</button><button class="link small" data-act="pulse-off" data-id="${p.id}">Switch off</button></div>` : ''}</section>
    <section class="pn col" style="gap:10px"><span class="lb">SALES FROM STRIPE</span><span class="muted small">Paste a Stripe <b>restricted</b> key (starts with <span class="mono">rk_</span>) with read access to Charges only. ${h(sysName())} can read sales, nothing else. Never paste a secret <span class="mono">sk_</span> key.</span>
      ${pv.stripe ? `<div class="row" style="gap:8px"><span class="small okc">● Connected</span><button class="link small" data-act="pulse-stripe-off" data-id="${p.id}">Disconnect</button></div>` : `<form class="row" data-form="pulse-stripe" data-id="${p.id}" style="gap:8px;flex-wrap:wrap"><input name="key" type="password" class="inp mono" style="flex:1 1 280px" placeholder="rk_live_…" autocomplete="off" aria-label="Stripe restricted key"><button class="btn2 sm">Connect</button></form>`}</section>`;
  } else if (tab === 'reports') {
    body = await projReportsHtml(p, route()[3]);
  } else if (tab === 'routines') {
    body = await routinesHtml(p);
  } else if (tab === 'sync') {
    body = await projSyncHtml(p);
  } else if (tab === 'handoffs') {
    body = handoffs.length ? `<div class="col">${handoffs.map((x) => `<section class="pn col" style="gap:8px"><div class="spread"><span class="mono">${h(x.file)}</span><span class="mono small" style="color:var(--mut)">${ago(x.at)}</span></div><pre class="note">${h(x.text)}</pre></section>`).join('')}</div>` : `<div class="empty"><span class="muted">No handoffs yet. Each finished task writes one into 02_handoffs, and ${h(sysName())} starts the next task when it appears.</span></div>`;
  } else {
    body = runs.length ? `<section class="pn tablewrap"><table><thead><tr><th>RUN</th><th>ENGINE</th><th>STATUS</th><th>TIME</th><th></th></tr></thead><tbody>${runs.map((r) => `<tr><td>${h(r.title)}</td><td>${h(ENG[r.engine])}</td><td>${statusTag(r.status)}</td><td class="mono small">${dur(r.durationMs)} · ${ago(r.createdAt)}</td><td><a href="#/run/${r.id}">Open</a></td></tr>`).join('')}</tbody></table></section>` : `<div class="empty"><span class="muted">No runs yet.</span></div>`;
  }
  S.ctx = { k: 'project', id: p.id, name: p.name };
  const auto = p.kind === 'automation';
  const pChats = SB.chats.filter((c) => c.projectId === p.id);
  let pMinis = []; try { pMinis = (await api('/api/minis')).minis.filter((x) => x.projectId === p.id); } catch {}
  let tm = { team: [], tools: [] }; try { tm = await api(`/api/projects/${p.id}/team`); } catch {}
  const together = `<section class="pn col pwith" style="gap:8px"><div class="spread"><span class="lb">CHATS AND MINIS IN THIS ${auto ? 'AUTOMATION' : 'PROJECT'}</span><span style="display:flex;gap:6px;flex-wrap:wrap"><a href="#/chats/new/${p.id}" class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none">New chat here</a><button class="btn2 sm" data-act="mini-for-project" data-id="${p.id}">New Mini for it</button></span></div>
    ${pChats.length || pMinis.length ? `<div class="pwlist">${pMinis.map((x) => `<a href="#/minis/${x.id}" class="hrow"><span class="hrt">${h(x.icon)} ${h(x.name)}</span><span class="hrm">Mini${x.schedule && x.schedule.on ? ' · runs on its own' : ''}</span></a>`).join('')}${pChats.map((c) => `<a href="#/chats/${c.id}" class="hrow"><span class="hrt">${h(c.title)}</span><span class="hrm">${ago(c.updatedAt)}</span></a>`).join('')}</div>` : `<span class="muted small">Chats and Minis you put in here use its brief and files as background. Add one with the buttons, or use <b>Add to project</b> at the top of any chat.</span>`}</section>`;
  if (tab === 'together') body = together;
  const br = p.brand || {};
  const MAIN = [['flow', 'Workflow'], ['develop', 'Develop'], ['together', 'Chats & Minis' + (pChats.length + pMinis.length ? ' · ' + (pChats.length + pMinis.length) : '')], ...(brandOn ? [['brand', 'Brand & marketing']] : [])];
  const MORE = tabs.filter(([k]) => !['flow', 'brand'].includes(k));
  const inMore = MORE.some(([k]) => k === tab);
  const done = p.tasks.filter((t) => t.status === 'done').length, live = p.tasks.filter((t) => ['running', 'queued'].includes(t.status)).length, asks = p.tasks.filter((t) => t.status === 'needs-check' || t.status === 'failed').length;
  const wflow = p.kind === 'workflow';
  return `<div><a href="#/${wflow ? 'workflows' : auto ? 'automations' : 'projects'}" class="chip" style="display:inline-flex;align-items:center;text-decoration:none">← ${wflow ? 'Workflows' : 'All ' + (auto ? 'automations' : 'projects')}</a></div>
  <section class="phero">
    <div class="phero-id">${br.logo && !REMOTE ? `<img class="phero-logo" src="${logoUrl(p.id, br.at)}" alt="">` : `<span class="phero-mark">${svg(auto ? ICON.automations : ICON.projects)}</span>`}
      <div style="min-width:0"><h1 class="h1 phero-name">${h(br.name || p.name)}</h1><span class="phero-sub">${h(br.tagline || p.about || (auto ? 'Automation' : 'Project'))}</span></div></div>
    <div class="phero-stats"><span><b>${done}</b>/${p.tasks.length} steps done</span>${live ? `<span class="okc"><b>${live}</b> working</span>` : ''}${asks ? `<span style="color:var(--amber)"><b>${asks}</b> need${asks === 1 ? 's' : ''} you</span>` : ''}</div>
    <div class="phero-act">${wflow ? `<button class="btn sm" data-act="wf-attach" data-from="${p.id}">Add to a project</button><button class="btn2 sm" data-act="wf-copy" data-id="${p.id}" data-n="${h(p.name)}">Save a copy as…</button>` : auto ? '' : `<button class="btn2 sm" data-act="wf-attach" data-to="${p.id}">+ Add a workflow</button>`}<button class="btn sm" data-act="cw-share" data-id="${p.id}">${svg(ICON.cowork)} Share</button><button class="btn2 sm" data-act="sm-rename" data-k="project" data-id="${p.id}">Rename</button>${REMOTE ? '' : `<button class="btn2 sm" data-act="open-folder" data-path="${h(p.dir)}">Open folder</button>`}<button class="btn2 sm" data-act="tt-from-project" data-id="${p.id}">${svg(ICON.thinktank)} Think Tank</button><button class="btn-danger" data-act="proj-archive" data-id="${p.id}" title="Remove from ${h(sysName())}">Remove</button></div>
  </section>
  ${auto || wflow || tab !== 'flow' ? '' : `<section class="pn col" style="gap:8px"><div class="spread" style="gap:12px;flex-wrap:wrap"><span><span class="lb okc">PROJECT MEMORY</span><br><span class="muted small">00_brief/MEMORY.md: where things stand, how it’s built, decisions, and mistakes with how they were fixed. Every AI reads it before a step and updates it after; Milo adds what finished, what failed and what fixed it. It lives in the project folder, so it goes wherever the project goes (GitHub, Drive).</span></span>${REMOTE ? '' : `<button class="btn2 sm" data-act="open-file" data-path="${h(p.dir + (p.dir.includes('\\') ? '\\00_brief\\MEMORY.md' : '/00_brief/MEMORY.md'))}">Open it</button>`}</div>
    <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><span class="small">Out of usage, or want a different AI? Switch every step that isn’t done yet to</span><select class="inp" id="projEng" style="max-width:260px">${engOptions(installed, '')}</select><button class="btn2 sm" data-act="proj-engine" data-id="${p.id}">Switch</button></div><span class="muted small">The new AI reads the project memory, the handoffs and the files, and carries on from where the last one stopped.</span></section>`}
  ${auto || wflow || REMOTE || tab !== 'flow' ? '' : await reachHtml(p)}
  ${auto ? triggerHtml(p) : ''}
  ${teamHtml(p, tm)}
  ${syncBanner(p)}
  <div class="ptabs" role="tablist" aria-label="${auto ? 'Automation' : 'Project'} view">${MAIN.map(([k, l]) => `<a href="#/project/${p.id}/${k}" role="tab" aria-selected="${tab === k}" class="ptab${tab === k ? ' on' : ''}">${l}</a>`).join('')}
    <span class="ptab-more"><select class="ptabsel${inMore ? ' on' : ''}" data-change="ptab" data-id="${p.id}" aria-label="More views"><option value="">${inMore ? h((MORE.find(([k]) => k === tab) || [])[1]) : 'More…'}</option>${MORE.filter(([k]) => k !== tab).map(([k, l]) => `<option value="${k}">${l}${k === 'handoffs' && handoffs.length ? ' · ' + handoffs.length : ''}</option>`).join('')}</select></span></div>
  ${body}`;
}

// The AI team on a project: who does what, and how much room each one has left.
function teamHtml(p, tm) {
  const KIND = { plan: 'Your plan', key: 'API key', local: 'On this computer', cli: 'Command-line AI' };
  const card = (m) => { const hl = m.health || {}; const pct = hl.pct == null ? null : hl.pct;
    return `<div class="tmc${m.connected ? '' : ' off'}" title="${h(m.roles.join(' · ') || 'Used here before')}"><span class="tmav k-${m.kind}">${h((m.name || '?').replace(/^(Local · |key:)/, '').slice(0, 1).toUpperCase())}</span>
      <span class="tmt"><b>${h(m.name)}</b><span class="tmk">${KIND[m.kind] || ''}${m.connected ? '' : ' · not connected'}${m.runs ? ` · ${m.runs} run${m.runs === 1 ? '' : 's'}` : ''}</span>
      <span class="tmr">${h(m.roles.slice(0, 2).join(', ') || 'Used here before')}${m.roles.length > 2 ? ` +${m.roles.length - 2}` : ''}</span>
      <span class="tmbar t-${hpTone(hl)}${pct == null ? ' unknown' : ''}"><i style="width:${pct == null ? 100 : Math.max(3, pct)}%"></i></span><span class="tmh">${h(hl.label || '')}</span></span>
      ${m.kind === 'key' ? `<button class="tmset" data-act="team-budget" data-v="${h(m.id)}" title="Set a monthly budget for this key">$</button>` : ''}</div>`; };
  const learn = tm.team.some((m) => m.health && m.health.learning && m.kind === 'plan');
  return `<section class="pteam"><div class="spread"><span class="lb">AI TEAM ON THIS ${p.kind === 'automation' ? 'AUTOMATION' : 'PROJECT'}${learn ? ' <span class="tminfo" tabindex="0" title="Plans like Claude and ChatGPT don’t tell other apps what’s left, so Milo watches. The first time one says it hit its limit, Milo learns how much room that plan has.">ⓘ</span>' : ''}</span><a class="small" href="#/settings/engines">Add an AI</a></div>
    ${tm.team.length ? `<div class="tmrow">${tm.team.map(card).join('')}</div>` : `<span class="muted small">No AIs on this yet. Add a step to the workflow and pick which AI does it, or start a chat in here.</span>`}
    ${tm.tools.length ? `<span class="small muted">Tools your AIs can use here: ${tm.tools.map((x) => `<span class="chip sm" style="cursor:default">${h(x)}</span>`).join(' ')}</span>` : ''}
</section>`;
}

// When an automation runs.
function triggerHtml(p) {
  const tr = p.trigger || { type: 'manual' }; const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return `<section class="pn ptrig"><form data-form="trigger" data-id="${p.id}" class="row" data-t="${tr.type}" data-e="${tr.every || 'day'}" style="gap:10px;align-items:flex-end">
    <div class="field" style="flex:0 0 auto"><span class="lb okc">WHEN IT RUNS</span><span class="small">${h(tr.label || 'Only when you press Run')}${p.lastRun ? ` · last ran ${ago(p.lastRun.at)}` : ''}</span></div>
    <div class="field" style="flex:1 1 170px"><label class="lb" for="trT">TRIGGER</label><select id="trT" name="type" class="inp" data-change="trig-ui"><option value="schedule" ${tr.type === 'schedule' ? 'selected' : ''}>On a schedule</option><option value="folder" ${tr.type === 'folder' ? 'selected' : ''}>When files land in a folder</option><option value="manual" ${tr.type === 'manual' ? 'selected' : ''}>Only when I press Run</option></select></div>
    <div class="field tr-s" style="flex:1 1 150px"><label class="lb" for="trE">HOW OFTEN</label><select id="trE" name="every" class="inp" data-change="trig-ui">${[['hour', 'Every hour'], ['day', 'Every day'], ['weekdays', 'Every weekday'], ['week', 'Once a week']].map(([k, l]) => `<option value="${k}" ${tr.every === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="field tr-s tr-w" style="flex:1 1 130px"><label class="lb" for="trD">ON</label><select id="trD" name="day" class="inp">${DAYS.map((d, i) => `<option value="${i}" ${Number(tr.day ?? 1) === i ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
    <div class="field tr-s" style="flex:0 0 120px"><label class="lb" for="trM">AT</label><input id="trM" name="time" type="time" class="inp" value="${h(tr.time || '09:00')}"></div>
    <div class="field tr-f" style="flex:2 1 220px"><label class="lb" for="trF">FOLDER TO WATCH</label><input id="trF" name="folder" class="inp mono" value="${h(tr.folder || '')}" placeholder="A folder you’ve added"></div>
    <button class="btn2">Save</button><button type="button" class="btn" data-act="auto-run" data-id="${p.id}">▶ Run now</button></form></section>`;
}

// Develop: optional power-ups you add to a project when you want them.
async function developHtml(p, installed) {
  const on = new Set(p.develop || []); const add = (k, label) => on.has(k) ? '<span class="tag okc">✓ ADDED</span>' : `<button class="btn sm" data-act="dev-add" data-id="${p.id}" data-k="${k}">${label || 'Add'}</button>`;
  const card = (k, icon, name, what, btn) => `<div class="dvc${on.has(k) ? ' on' : ''}"><span class="dvi">${icon}</span><span class="dvt"><b>${name}</b><span class="muted small">${what}</span></span><span class="dva">${btn || add(k)}</span></div>`;
  const BRAND = [['brand', '🎨', 'Brand kit', 'Logo, colours, fonts, tagline and voice. The project page wears it.'], ['logo', '✳️', 'Logo', 'Upload yours or have AI make options.'], ['plan', '🗺️', 'Marketing plan', 'A 90-day plan: audience, channels, a weekly calendar, budget, what to measure.'], ['deck', '📊', 'Pitch deck', 'A 10–12 slide deck in your brand.'], ['social', '📣', 'Social posts', '30 ready-to-post posts with hashtags and image ideas.'], ['emails', '✉️', 'Email sequence', 'A 5-email welcome or sales sequence.'], ['ads', '🎯', 'Ad copy', 'Google, Meta and short-video ads.'], ['website', '🌐', 'Website copy', 'Homepage and About page words.'], ['onepager', '📄', 'One-pager', 'One page for customers or investors.']];
  const MINIS = [['m-follow', '🤝', 'Follow-up writer', 'Drafts friendly follow-ups for leads and customers.'], ['m-content', '✍️', 'Content creator', 'Posts, captions and blog drafts in your voice.'], ['m-support', '💬', 'Customer replies', 'Drafts answers to customer questions.'], ['m-research', '🔎', 'Researcher', 'Looks things up and brings back sources.']];
  const SCHED = [['s-run', '🔁', 'Run this workflow on a schedule', 'Every day, weekday or week, the whole workflow runs again.'], ['s-report', '📈', 'Weekly progress report', 'Every Friday, a Mini writes what got done and what’s next.'], ['s-post', '🗓️', 'A social post every weekday', 'A Mini writes one post each morning for you to approve.'], ['s-watch', '👀', 'Competitor check every week', 'A Mini checks competitors and tells you what changed.']];
  const BUILD = [['simple', '🧩', 'Research → write → check', 'A three-step team with a checker.'], ['youtube', '🎬', 'YouTube channel', 'Ideas, scripts, thumbnails and uploads.'], ['store', '🛒', 'Online store', 'Products, listings, photos and launch.'], ['business', '📬', 'Business follow-ups', 'Leads in, replies out, you approve.']];
  return `<section class="pn col dev" style="gap:16px"><div><span class="lb okc">DEVELOP</span><p class="muted small" style="margin:4px 0 0">Add only what this ${p.kind === 'automation' ? 'automation' : 'project'} needs. Each one is optional, and you can make it again any time.</p></div>
    <div class="dvg"><span class="lb">BRAND & MARKETING</span>${BRAND.map(([k, i, n, w]) => card(k, i, n, w, k === 'brand' ? (on.has('brand') ? `<a class="btn2 sm" href="#/project/${p.id}/brand" style="text-decoration:none;display:inline-flex;align-items:center">Open</a>` : add('brand')) : `<button class="btn${on.has(k) ? '2' : ''} sm" data-act="dev-make" data-id="${p.id}" data-k="${k}">${on.has(k) ? 'Make again' : 'Make it'}</button>`)).join('')}</div>
    <div class="dvg"><span class="lb">MILO MINIS FOR THIS PROJECT</span>${MINIS.map(([k, i, n, w]) => card(k, i, n, w, `<button class="btn${on.has(k) ? '2' : ''} sm" data-act="dev-mini" data-id="${p.id}" data-k="${k}">${on.has(k) ? 'Add another' : 'Add'}</button>`)).join('')}</div>
    <div class="dvg"><span class="lb">ON A SCHEDULE</span>${SCHED.map(([k, i, n, w]) => card(k, i, n, w, `<button class="btn${on.has(k) ? '2' : ''} sm" data-act="dev-sched" data-id="${p.id}" data-k="${k}">${on.has(k) ? 'Change' : 'Set it up'}</button>`)).join('')}</div>
    <div class="dvg"><span class="lb">BUILD A TEAM OF AIS</span>${BUILD.map(([k, i, n, w]) => card('t-' + k, i, n, w, `<button class="btn2 sm" data-act="dev-tpl" data-id="${p.id}" data-k="${k}" ${installed.length ? '' : 'disabled'}>Add to workflow</button>`)).join('')}</div>
  </section>`;
}

// ---------- a project's brand kit and marketing ----------
const logoUrl = (pid, at, f) => `/api/projects/${pid}/brand/logo?v=${encodeURIComponent(at || '')}${f ? '&f=' + encodeURIComponent(f) : ''}`;
function projLogo(pid, size = 16) {
  const p = SB.projects.find((x) => x.id === pid); const b = p && p.brand; if (!b) return '';
  if (b.logo && !REMOTE) return `<img class="plogo" src="${logoUrl(pid, b.at)}" alt="" width="${size}" height="${size}" style="width:${size}px;height:${size}px">`;
  return b.colors && b.colors[0] ? `<span class="pdot" style="background:${h(b.colors[0])};width:${Math.round(size * .6)}px;height:${Math.round(size * .6)}px"></span>` : '';
}
async function brandHtml(p) {
  const d = await api(`/api/projects/${p.id}/brand`); const b = d.brand || {}; const cols = (b.colors || []).concat(['#1F6FEB', '#10B981', '#F59E0B', '#0F172A', '#F8FAFC']).slice(0, 5);
  const running = d.jobs.filter((j) => j.status === 'running');
  const fsel = (name, v, label) => `<div class="field" style="flex:1 1 180px"><label class="lb" for="bf-${name}">${label}</label><select id="bf-${name}" name="${name}" class="inp"><option value="">Pick a font</option>${d.fonts.map((f) => `<option ${v === f ? 'selected' : ''}>${h(f)}</option>`).join('')}</select></div>`;
  const busy = (k) => running.some((j) => j.kind === k);
  return `<section class="pn col bk" style="gap:14px"><div class="spread"><span class="lb okc">BRAND KIT</span><span style="display:flex;gap:6px">${REMOTE ? '' : `<button class="btn2 sm" data-act="br-open" data-id="${p.id}" data-k="folder">Open brand folder</button>`}</span></div>
    <div class="bk-top">
      <div class="bk-logo"><div class="bk-logobox">${b.logo && !REMOTE ? `<img src="${logoUrl(p.id, b.at)}" alt="${h(p.name)} logo">` : `<span class="muted small">No logo yet</span>`}</div>
        <div class="col" style="gap:6px">${busy('logo') ? '<span class="small"><span class="spin"></span> Making a logo…</span>' : `<button class="btn sm" data-act="br-logo" data-id="${p.id}">${b.logo ? 'Make another logo' : 'Make a logo with AI'}</button>`}
        ${REMOTE ? '' : `<label class="btn2 sm" style="cursor:pointer;text-align:center">Upload a logo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-change="br-upload" data-id="${p.id}" hidden></label>`}</div>
        ${d.logos.length > 1 && !REMOTE ? `<div class="bk-logos">${d.logos.map((f) => `<button class="bk-lthumb${f === b.logo ? ' on' : ''}" data-act="br-uselogo" data-id="${p.id}" data-v="${h(f)}" title="Use this one"><img src="${logoUrl(p.id, '', f)}" alt=""></button>`).join('')}</div>` : ''}</div>
      <div class="bk-preview" style="--c0:${h(cols[0])};--c1:${h(cols[1])};--c2:${h(cols[2])};--c3:${h(cols[3])};--c4:${h(cols[4])};font-family:'${h(b.body || 'Inter')}',sans-serif"><div class="bk-sw">${cols.map((c) => `<span style="background:${h(c)}" title="${h(c)}"></span>`).join('')}</div>
        <b style="font-family:'${h(b.heading || 'Inter')}',sans-serif;font-size:26px">${h(b.name || p.name)}</b><span>${h(b.tagline || 'Your tagline goes here')}</span><span class="bk-btn">Get started</span></div>
    </div>
    <form data-form="brand" data-id="${p.id}" class="col" style="gap:10px">
      <div class="row" style="gap:10px"><div class="field" style="flex:1 1 220px"><label class="lb" for="bn">NAME</label><input id="bn" name="name" class="inp" value="${h(b.name || p.name)}"></div><div class="field" style="flex:2 1 300px"><label class="lb" for="bt">TAGLINE</label><input id="bt" name="tagline" class="inp" value="${h(b.tagline || '')}" placeholder="Flood protection that’s ready before the storm"></div></div>
      <div class="field"><label class="lb" for="ba">WHAT IT IS (A SENTENCE OR TWO)</label><textarea id="ba" name="about" class="inp" rows="2" placeholder="We install custom aluminum flood barriers for homes and businesses in Tampa Bay.">${h(b.about || '')}</textarea></div>
      <div class="row" style="gap:10px"><div class="field" style="flex:1 1 260px"><label class="lb" for="bau">WHO IT’S FOR</label><input id="bau" name="audience" class="inp" value="${h(b.audience || '')}"></div><div class="field" style="flex:1 1 260px"><label class="lb" for="bv">HOW IT SOUNDS</label><input id="bv" name="voice" class="inp" value="${h(b.voice || '')}" placeholder="Calm, expert, no scare tactics"></div></div>
      <div class="field"><span class="lb">COLOURS</span><div class="bk-cols">${cols.map((c, i) => `<label class="bk-col"><input type="color" name="c${i}" value="${h(c)}"><span class="mono small">${['MAIN', 'SECOND', 'ACCENT', 'DARK', 'LIGHT'][i]}</span></label>`).join('')}</div></div>
      <div class="row" style="gap:10px">${fsel('heading', b.heading, 'HEADING FONT')}${fsel('body', b.body, 'TEXT FONT')}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn">Save brand</button>${busy('kit') ? '<span class="small"><span class="spin"></span> Making your brand kit…</span>' : `<button type="button" class="btn2" data-act="br-kit" data-id="${p.id}" title="Milo picks colours, fonts, a tagline and a voice from what you wrote above">✨ Make my brand kit with AI</button>`}</div>
    </form></section>
  <section class="pn col" style="gap:10px"><span class="lb okc">MARKETING · MADE IN YOUR BRAND</span><span class="muted small">Each one uses the brand above and is saved in this project’s <b>brand</b> folder. Make it again any time.</span>
    <div class="bk-docs">${d.docs.map((x) => `<div class="bk-doc"><b>${h(x.name)}</b><span class="mono small" style="color:var(--mut)">${busy(x.k) ? '<span class="spin"></span> WRITING…' : x.made ? 'MADE ' + h(ago(x.made.at)).toUpperCase() : 'NOT MADE YET'}</span><span class="bk-da">${x.made ? (x.file.endsWith('.md') ? `<button class="btn2 sm" data-act="br-view" data-id="${p.id}" data-k="${x.k}">View</button>` : '') + (REMOTE ? '' : `<button class="btn2 sm" data-act="br-open" data-id="${p.id}" data-k="${x.k}">Open</button>`) : ''}${busy(x.k) ? '' : `<button class="btn${x.made ? '2' : ''} sm" data-act="br-make" data-id="${p.id}" data-k="${x.k}">${x.made ? 'Remake' : 'Make it'}</button>`}</span></div>`).join('')}</div>
    ${d.jobs.filter((j) => j.status === 'failed').slice(0, 2).map((j) => `<span class="small" style="color:var(--amber)">${h(j.label)} didn’t finish: ${h(j.error || '')}</span>`).join('')}</section>`;
}
// The project page (and its chats) wear the project's brand: colours, fonts and logo.
const BRAND_FONTS = new Set();
function brandTheme() {
  const m = document.querySelector('main'); if (!m) return;
  const r = route(); let pid = r[0] === 'project' ? r[1] : r[0] === 'chats' && S.ctx && S.ctx.k === 'chat' ? S.ctx.projectId : '';
  const p = pid && SB.projects.find((x) => x.id === pid); const b = p && p.brand;
  if (!b || !(b.colors || []).length && !b.heading) { m.classList.remove('branded'); return; }
  const lum = (c) => { const n = parseInt(String(c).slice(1), 16); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
  let bg = 0.02; try { const c = getComputedStyle(document.body).backgroundColor.match(/\d+/g); if (c) bg = lum('#' + c.slice(0, 3).map((x) => Number(x).toString(16).padStart(2, '0')).join('')); } catch {}
  const contrast = (c) => { const a = lum(c), z = bg; return (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05); };
  const usable = (b.colors || []).filter((c) => /^#[0-9a-f]{6}$/i.test(c) && contrast(c) >= 2.6);
  if (usable[0]) { m.style.setProperty('--a', usable[0]); m.style.setProperty('--b', usable[1] || usable[0]); } else { m.style.removeProperty('--a'); m.style.removeProperty('--b'); }
  const fonts = [b.heading, b.body].filter(Boolean); const need = fonts.filter((f) => !BRAND_FONTS.has(f));
  if (need.length && !REMOTE) { need.forEach((f) => BRAND_FONTS.add(f)); const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?' + need.map((f) => 'family=' + encodeURIComponent(f) + ':wght@400;600').join('&') + '&display=swap'; document.head.appendChild(l); }
  m.style.setProperty('--bhead', b.heading ? `'${b.heading}'` : 'inherit'); m.style.setProperty('--bbody', b.body ? `'${b.body}'` : 'inherit');
  m.classList.add('branded');
}

// ---------- Automations: a small team of AIs that does a job on its own ----------
async function vAutomations(tab) {
  const { automations: list, starters } = await api('/api/automations');
  if (tab !== 'mine' && tab !== 'presets') tab = list.length ? 'mine' : 'presets';
  return myPresetTabs('automations', tab, list.length, await vAutomationsAll(list, starters, tab));
}
async function vAutomationsAll(list, starters, tab) {
  const ICO = { news: '📰', inbox: '📥', social: '📣', leads: '🤝', watch: '👀', trends: '🔥', reviews: '⭐', repurpose: '♻️', invoices: '🧾', leadsfind: '🎯', blog: '📝', sitecheck: '🩺', receipts: '🗂️', blank: '➕' };
  return `<div class="spread"><h1 class="h1">Automations</h1><button class="btn" data-act="auto-new" data-k="blank">${svg('M12 5v14M5 12h14')} New automation</button></div>
  <section class="pn auhow"><div class="auflow"><span class="aust"><b>1</b>When it runs<small>a schedule, new files, or a button</small></span><span class="auarr">→</span><span class="aust"><b>2</b>AIs do the steps<small>each step on the AI you pick</small></span><span class="auarr">→</span><span class="aust"><b>3</b>A checker AI audits<small>sends it back until it’s right</small></span><span class="auarr">→</span><span class="aust"><b>4</b>You get the result<small>the orb taps you</small></span></div></section>
  ${list.length ? `<section class="col" style="gap:10px"><span class="lb">YOUR AUTOMATIONS</span><div class="grid">${list.map((x) => `<div class="pn col aucard" style="gap:8px"><div class="spread"><a href="#/project/${x.id}" class="hd" style="font-size:18px;text-decoration:none;color:var(--ink)">${h(x.name)}</a>${x.running ? '<span class="tag" style="color:var(--b)">RUNNING</span>' : x.waiting ? '<span class="tag" style="color:var(--amber)">NEEDS YOU</span>' : ''}</div>
    <span class="small">⏱ ${h(x.trigger.label || 'Only when you press Run')}</span><span class="muted small">${x.steps} step${x.steps === 1 ? '' : 's'}${x.lastRun ? ' · last ran ' + ago(x.lastRun.at) : ' · hasn’t run yet'}</span>
    <div style="display:flex;gap:6px;margin-top:auto"><a class="btn2 sm" href="#/project/${x.id}" style="text-decoration:none;display:inline-flex;align-items:center">Open the board</a><button class="btn sm" data-act="auto-run" data-id="${x.id}" ${x.running ? 'disabled' : ''}>▶ Run now</button></div></div>`).join('')}</div></section>` : ''}
  <section class="col" style="gap:10px"><span class="lb">START FROM ONE OF THESE</span><div class="grid">${starters.map((x) => `<button class="card austart" data-act="auto-new" data-k="${x.k}"><b>${ICO[x.k] || '⚡'} ${h(x.name)}</b><span class="muted small">${h(x.what)}</span></button>`).join('')}</div></section>`;
}
// "My …" and "Presets" tabs on a page: yours are the default when you have any.
function myPresetTabs(page, tab, n, html) {
  const MINE = page === 'minis' ? '<div class="grid">' : '<span class="lb">YOUR AUTOMATIONS</span>', PRE = '<span class="lb">START FROM ONE OF THESE</span>';
  const cut = (str, a, b) => { const i = str.indexOf(a); if (i < 0) return str; const pre = b ? str.lastIndexOf('<section', str.indexOf(b)) : -1; if (b && i > pre) return str; if (page === 'minis' && b) return str.slice(0, i) + str.slice(pre); const st = str.lastIndexOf('<section', i); const e = b ? str.lastIndexOf('<section', str.indexOf(b)) : -1; return str.slice(0, st) + (e > st ? str.slice(e) : ''); };
  const head = html.indexOf('</div>') + 6; // after the page title row
  const label = page === 'minis' ? ['My Minis', 'Presets'] : ['My automations', 'Presets'];
  const tabs = `<div class="wftabs"><a class="chip${tab === 'mine' ? ' on' : ''}" href="#/${page}/mine">${label[0]}${n ? ' · ' + n : ''}</a><a class="chip${tab === 'presets' ? ' on' : ''}" href="#/${page}/presets">${label[1]}</a></div>`;
  let body = html.slice(head);
  body = tab === 'mine' ? cut(body, PRE, null) : cut(body, MINE, PRE);
  if (tab === 'mine' && !n) body += `<section class="pn"><span class="muted small">None yet. Press New, or open Presets and start from one (you can change everything).</span></section>`;
  return html.slice(0, head) + tabs + body;
}
async function autoNew(k) {
  const { starters } = await api('/api/automations'); const st = starters.find((x) => x.k === k) || starters[starters.length - 1];
  const name = ''; // a default name; the pencil renames it
  const about = k === 'blank' ? '' : await askText('What should it focus on? (topics, competitors, the folder or list to use — optional)', '');
  try { const r = await api('/api/automations', { method: 'POST', body: { starter: k, name, about: about || '' } }); await sideRefresh(); toast('Automation made. Check the steps and when it runs, then press Run now to try it.'); go('project/' + r.id); } catch (e) { toast(e.message); }
}

// ---------- the + menu in the message box, files, Minis, and Think Tank from a chat ----------
function filesText() { const fs_ = S.files || []; return fs_.length ? fs_.map((f) => `--- FILE: ${f.name} ---\n${f.text}\n--- END OF ${f.name} ---`).join('\n\n') : ''; }
function chatPlus(btn) {
  sideMenuClose(); const id = btn.dataset.id || '';
  const it = (act, icon, label) => `<button type="button" role="menuitem" data-act="${act}" data-id="${id}">${svg(icon)}<span>${label}</span></button>`;
  const m = document.createElement('div'); m.className = 'smenu pn'; m.id = 'sMenu'; m.setAttribute('role', 'menu');
  m.innerHTML = [id ? it('sm-project', ICON.projects, 'Add to a project').replace('data-act="sm-project"', 'data-act="sm-project" data-k="chat"') : '', it('cp-mini', ICON.minis, 'Use a Milo Mini'), it('cp-file', 'M6 3h9l4 4v14H6zM14 3v5h5', 'Attach a file'), it('tt-panel', ICON.thinktank, 'Send to Think Tank'), id ? it('sm-pin', 'M12 17v5M8 3h8l-1 6 3 4H6l3-4z', 'Pin this chat').replace('data-act="sm-pin"', 'data-act="sm-pin" data-k="chat"') : ''].join('');
  document.body.appendChild(m); SB.menu = m;
  const r = btn.getBoundingClientRect(); m.style.left = Math.max(8, r.left) + 'px'; m.style.top = Math.max(8, r.top - m.offsetHeight - 6) + 'px';
}
async function pickMini(chatId) {
  let minis = []; try { minis = (await api('/api/minis')).minis; S.miniList = minis; } catch {}
  if (!minis.length) { if (await confirmBox('You don’t have any Milo Minis yet. Make one?', { yes: 'Make a Mini' })) go('minis/new'); return; }
  modal(`<span class="lb okc">USE A MILO MINI IN THIS CHAT</span><span class="muted small">The chat takes on the Mini’s instructions, knowledge and files.</span><div class="col" style="gap:6px">${minis.map((x) => `<button class="btn2" data-act="cp-mini-pick" data-id="${chatId}" data-v="${x.id}" style="justify-content:flex-start">${h(x.icon)} ${h(x.name)}</button>`).join('')}</div><div><button class="btn2 sm" data-act="modal-close">Cancel</button></div>`);
}
function pickFile() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = '.txt,.md,.csv,.json,.html,.htm,.js,.ts,.py,.css,.xml,.yaml,.yml,.log,text/*';
  inp.onchange = async () => {
    const out = S.files || [];
    for (const f of [...inp.files].slice(0, 5)) { if (f.size > 400000) { toast(`${f.name} is too big to attach (400 KB max). Put it in a project folder instead.`); continue; } out.push({ name: f.name, text: (await f.text()).slice(0, 200000) }); }
    S.files = out; render(true);
  };
  inp.click();
}
// Build a Think Tank panel from this chat (or from what you typed), then send it.
// Small local AIs (a few billion parameters) don't add much to a panel of experts.
const ttWeak = (e) => /^ollama:/.test(e.id) && /(^|[:\-_ .])(0\.5|1|1\.5|2|3|4|7|8|9)b\b|e2b|e4b|mini|tiny|small/i.test(e.id);
async function ttPanel(chatId) {
  const eng = await engineChoices(); const installed = eng.list || [];
  if (!installed.length) { toast('Connect an AI first.'); return; }
  let idea = '', projectId = '', title = '';
  if (chatId) { const { chat } = await api('/api/chats/' + chatId); idea = chat.messages.filter((m) => !m.pending && !m.error).map((m) => `${m.role === 'you' ? 'Me' : 'AI'}: ${m.text}`).join('\n\n').slice(-20000); projectId = chat.projectId || ''; title = chat.title; }
  else { const t = document.getElementById('cbIn'); idea = t ? t.value.trim() : (S.ttIdea || ''); S.ttIdea = ''; }
  const pick = []; const seen = new Set();
  for (const e of installed.filter((x) => !ttWeak(x))) { const fam = e.id.split(':')[0] + (e.id.startsWith('key:') ? e.name.split(' ')[0] : ''); if (!seen.has(fam) && pick.length < 3) { seen.add(fam); pick.push(e.id); } }
  modal(`<div class="cf-head">${orb(36, 'mini')}<h2 class="h2" style="margin:0">Send to Think Tank</h2></div>
    <span class="muted small">Each AI on your panel reviews it on its own, then they check each other’s work. You get one report with where they agree and where they don’t.</span>
    <form id="ttpForm" class="col" style="gap:12px">
      ${chatId ? `<span class="small">📎 This chat${idea ? ` (${idea.split(/\s+/).length.toLocaleString()} words)` : ''}</span>` : `<div class="field"><label class="lb" for="ttpI">THE IDEA OR PLAN</label><textarea id="ttpI" name="idea" class="inp" rows="4" placeholder="Say it in a few sentences">${h(idea)}</textarea></div>`}
      <div class="field"><label class="lb" for="ttpF">WHAT SHOULD THE PANEL FOCUS ON? (OPTIONAL)</label><input id="ttpF" name="focus" class="inp" placeholder="e.g. Is the price right? What would make this fail?"></div>
      <div class="field"><span class="lb">YOUR PANEL OF EXPERTS (PICK 2 OR MORE)</span><div class="ttpick">${installed.map((e) => `<label class="check${pick.includes(e.id) ? ' on' : ''}${ttWeak(e) ? ' weak' : ''}" ${ttWeak(e) ? 'title="A small local AI: on a panel it mostly repeats the others or adds noise. Fine for practice, a waste of time for real decisions."' : ''}><input type="checkbox" name="eng" value="${h(e.id)}" ${pick.includes(e.id) ? 'checked' : ''}>${h(e.name)}${ttWeak(e) ? ' <span class="weaktag">⚠ small: likely a waste of time</span>' : ''}</label>`).join('')}</div></div>
      <div class="err" id="ttpErr"></div>
      <div class="row" style="gap:8px;justify-content:flex-end"><button type="button" class="btn2" data-act="modal-close">Cancel</button><button class="btn">Send to the panel</button></div></form>`);
  const f = document.getElementById('ttpForm');
  f.addEventListener('change', (e) => { const l = e.target.closest('label.check'); if (l) l.classList.toggle('on', e.target.checked); });
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); const fd = new FormData(f); const engines = fd.getAll('eng');
    if (engines.length < 2) { document.getElementById('ttpErr').textContent = 'Pick at least 2 AIs: a panel of one is just a chat.'; return; }
    const body = (chatId ? idea : String(fd.get('idea') || '').trim()); const focus = String(fd.get('focus') || '').trim();
    if (!engines.length) { document.getElementById('ttpErr').textContent = 'Tick at least one AI.'; return; }
    try { const r = await api('/api/thinktank', { method: 'POST', body: { idea: body, engines, projectId, title, kind: 'plan', answers: focus ? [['What should the panel focus on?', focus]] : [] } }); closeModal(); toast('Your panel is on it. The orb taps you when the report is ready.'); go('thinktank/' + (r.id || (r.tank && r.tank.id) || '')); }
    catch (er) { document.getElementById('ttpErr').textContent = er.message; }
  });
}

// ---------- Develop: optional power-ups for a project ----------
const DEV_MINIS = {
  'm-follow': { name: 'Follow-up writer', icon: '🤝', instructions: 'You draft short, friendly follow-ups for leads and customers of this project. Never send anything yourself; write drafts for the owner to approve. Match the project’s brand voice.' },
  'm-content': { name: 'Content creator', icon: '✍️', instructions: 'You write social posts, captions and blog drafts for this project in its brand voice. Give 2–3 options when it helps.' },
  'm-support': { name: 'Customer replies', icon: '💬', instructions: 'You draft clear, kind answers to customer questions about this project’s products or services. If you’re not sure of a fact, say what to check.' },
  'm-research': { name: 'Researcher', icon: '🔎', instructions: 'You look things up for this project and always bring back sources with links, then a short plain-words summary.' },
  's-report': { name: 'Weekly progress report', icon: '📈', instructions: 'Every week you write a short progress report for this project: what got done, what’s next, anything blocked. Read the project’s handoffs and reports to find out.', sched: { schedOn: 'on', schedEvery: 'week', schedDay: 5, schedTime: '16:00', schedTask: 'Write this week’s progress report.' } },
  's-post': { name: 'Daily social post', icon: '🗓️', instructions: 'Each weekday you write one social post for this project in its brand voice, with an image idea and hashtags, for the owner to approve.', sched: { schedOn: 'on', schedEvery: 'weekdays', schedTime: '08:00', schedTask: 'Write today’s social post.' } },
  's-watch': { name: 'Competitor check', icon: '👀', instructions: 'Every week you check this project’s competitors (from the project brief) and report what changed: prices, offers, new products, reviews, with links.', sched: { schedOn: 'on', schedEvery: 'week', schedDay: 1, schedTime: '09:00', schedTask: 'Check the competitors and tell me what changed this week.' } }
};
async function devMark(pid, k) {
  const pr = (await api('/api/projects/' + pid)).project; const dv = [...new Set([...(pr.develop || []), k])];
  await api('/api/projects/' + pid, { method: 'PATCH', body: { develop: dv } });
}
async function devMini(pid, k) {
  const m = DEV_MINIS[k]; if (!m) return;
  const r = await api('/api/minis', { method: 'POST', body: { name: m.name, icon: m.icon, instructions: m.instructions, projectId: pid, ...(m.sched || {}) } });
  await devMark(pid, k); toast(`${m.name} added${m.sched ? ' and scheduled' : ''}. Change anything on its page.`); go('minis/' + r.id);
}

// ---------- a project's own reports ----------
async function projReportsHtml(p, sel) {
  const { files, steps } = await api(`/api/projects/${p.id}/reports`);
  const name = sel ? decodeURIComponent(sel) : '';
  let doc = null; if (name) { try { doc = await api(`/api/projects/${p.id}/reports/file?name=${encodeURIComponent(name)}`); } catch {} }
  const item = (href, title, sub, on) => `<a href="${href}" class="card" style="text-decoration:none;color:var(--ink);gap:4px;${on ? 'border-color:var(--a)' : ''}"><b style="font-weight:600">${h(title)}</b><span class="mono small" style="color:var(--mut)">${h(sub)}</span></a>`;
  const list = files.map((f) => item(`#/project/${p.id}/reports/${encodeURIComponent(f.name)}`, f.name.replace(/\.(md|txt)$/i, '').replace(/[-_]/g, ' '), `${ago(f.at)} · ${Math.max(1, Math.round(f.size / 1024))} KB`, f.name === name)).join('');
  return `<div class="row" style="gap:16px;align-items:flex-start">
  <section class="pn col" style="flex:1 1 280px;max-width:420px;gap:8px"><span class="lb okc">REPORTS IN THIS PROJECT</span>${files.length ? list : `<span class="muted small">Reports your AIs save in this project’s 08_reports folder show up here: Think Tank reports, daily reports, summaries.</span>`}
  ${steps.length ? `<span class="lb" style="margin-top:10px">STEP HANDOFFS</span>${steps.map((s) => item(`#/project/${p.id}/reports/step:${s.id}`, `${s.id} · ${s.title}`, `${s.at ? ago(s.at) : ''}${s.swarm ? ` · swarm ${s.swarm.passed}/${s.swarm.pieces} passed${s.swarm.fixed ? `, ${s.swarm.fixed} fixed` : ''}` : ''}`, name === 'step:' + s.id)).join('')}` : ''}</section>
  <section class="pn col" style="flex:3 1 460px;min-width:0">${name.startsWith('step:') ? (() => { const s = steps.find((x) => 'step:' + x.id === name); return s ? `<span class="lb">HANDOFF · ${h(s.id)}</span><h2 class="hd" style="margin:0">${h(s.title)}</h2><pre class="note">${h(s.text)}</pre>` : '<span class="muted">Not found.</span>'; })()
    : doc ? `<div class="spread"><span class="lb">${h(doc.name)}</span><button class="btn2 sm" data-act="open-folder" data-path="${h(p.dir + '/08_reports')}">Open folder</button></div><div class="mdoc">${/\.md$/i.test(doc.name) ? md(doc.text) : `<pre class="note">${h(doc.text)}</pre>`}</div>`
    : `<div class="empty"><span class="muted">${files.length || steps.length ? 'Pick a report on the left to read it.' : 'No reports yet. Run the workflow and they’ll land here.'}</span></div>`}</section></div>`;
}

// ---------- Milo, the helper in the corner of every page ----------
// The orb speaks up: when something finishes, needs you, or an update is ready, it glows and vibrates in
// that thing's colour, peeks a message, and clicking it shows a shortcut straight there.
const AL = { list: [], open: false, peek: 0, seen: new Set() };
const AL_RANK = { problem: 4, need: 3, update: 2, done: 1, info: 0 };
function orbAlert(kind, text, go, key) {
  key = key || kind + ':' + text; if (AL.seen.has(key)) return; AL.seen.add(key);
  if (!AL_RANK.hasOwnProperty(kind)) kind = 'info';
  AL.list = [{ id: String(Date.now()) + Math.random().toString(36).slice(2, 6), kind, text: String(text).slice(0, 220), go: go || '', seen: false, at: Date.now() }, ...AL.list].slice(0, 20);
  AL.peek = Date.now();
  orbSound();
  if (!document.getElementById('miloHelper')) toast(text, 9000);
  helperDraw(); setTimeout(() => { if (Date.now() - AL.peek >= 8500) helperDraw(); }, 8600);
  try { if (window.miloDesktop && document.hidden) window.miloDesktop.notify(sysName(), text); } catch {}
}
window.miloAlert = (k, t, g) => orbAlert(k, t, g);
// the orb's sound (Settings › Orb). If the desktop orb is running, it plays the sound instead, so you hear it once.
const SND = { last: 0, buddyAt: 0, buddy: false };
const sndPrefs = () => ({ on: true, id: 'chime', vol: 0.7, ...(((S.user || {}).prefs || {}).orbSound || {}) });
function sndPlay(p) { if (!window.MiloSounds) return; if (p.id === 'custom') window.MiloSounds.playUrl('/api/orb-sound?t=' + Date.now(), p.vol); else window.MiloSounds.play(p.id, p.vol); }
async function orbSound() {
  const p = sndPrefs(); if (!p.on || p.id === 'none' || Date.now() - SND.last < 1500) return; SND.last = Date.now();
  if (!REMOTE && Date.now() - SND.buddyAt > 60000) { SND.buddyAt = Date.now(); try { SND.buddy = !!(await api('/api/buddy')).running; } catch {} }
  if (SND.buddy && !document.hasFocus()) return;
  sndPlay(p);
}
const alNew = () => AL.list.filter((x) => !x.seen);
const alTop = () => alNew().sort((a, b) => AL_RANK[b.kind] - AL_RANK[a.kind])[0];
const alSeen = () => { let ch = false; for (const x of AL.list) if (!x.seen) { x.seen = true; ch = true; if (x.kind === 'update' && UP.s && UP.s.latest) LS.set('updNoticed', UP.s.latest); } return ch; }; // looking at them is enough
const AL_LABEL = { problem: 'Needs fixing', need: 'Needs you', update: 'Update ready', done: 'Done', info: 'From Milo' };
function orbAlertsHtml() {
  const show = (AL.open ? AL.list.length : alNew().length) && (AL.open || Date.now() - AL.peek < 8500) && !HP.open; if (!show) return '';
  const items = AL.open ? AL.list.slice(0, 8) : alNew().slice(0, 1);
  return `<section class="mh-bub${AL.open ? ' full' : ''}" role="status" aria-live="polite">${items.map((x) => `<div class="mh-al k-${x.kind}${x.seen ? ' seen' : ''}"><span class="mh-ald" aria-hidden="true"></span><span class="mh-alt"><span class="lb">${AL_LABEL[x.kind]}</span>${h(x.text)}</span><span class="mh-ala">${x.go ? `<button class="btn sm" data-hp="al-go" data-id="${x.id}">Open</button>` : ''}<button class="mh-alx" data-hp="al-x" data-id="${x.id}" aria-label="Dismiss">×</button></span></div>`).join('')}
    ${AL.open ? `<div class="spread mh-alf"><button class="link small" data-hp="al-clear">Clear all</button><button class="link small" data-hp="al-ask">Ask Milo something</button></div>` : alNew().length > 1 ? `<button class="link small mh-more" data-hp="al-open">${alNew().length - 1} more</button>` : ''}</section>`;
}
const HP = { open: false, msgs: [], change: true, sending: false, picking: false, target: null, hidden: false, pos: null, dragged: false };
try { HP.hidden = localStorage.getItem('milo-orb-hidden') === '1'; HP.pos = JSON.parse(localStorage.getItem('milo-orb-pos') || 'null'); } catch {}
// Where the orb sits. It can be dragged anywhere; the panel opens on whichever side has room.
function orbPlace(el) {
  const p = HP.pos; if (!p) { el.style.right = el.style.bottom = el.style.left = el.style.top = ''; el.classList.remove('flip', 'lefty'); return; }
  const W = innerWidth, H = innerHeight;
  const x = Math.min(Math.max(p.x, 8), W - 72), y = Math.min(Math.max(p.y, 8), H - 72);
  el.style.left = el.style.top = '';
  el.style.right = (W - x - 64) + 'px'; el.style.bottom = (H - y - 64) + 'px';
  el.classList.toggle('flip', y < H * 0.45); el.classList.toggle('lefty', x < W / 2);
  if (el.classList.contains('lefty')) { el.style.right = 'auto'; el.style.left = x + 'px'; }
  if (el.classList.contains('flip')) { el.style.bottom = 'auto'; el.style.top = y + 'px'; }
}
addEventListener('resize', () => { const el = document.getElementById('miloHelper'); if (el) orbPlace(el); });
document.addEventListener('pointerdown', (e) => {
  const hd = e.target.closest && e.target.closest('[data-sizeh]');
  if (hd && !e.button) {
    e.preventDefault(); const sx = e.clientX, sy = e.clientY, s0 = orbScale(); const ob = document.querySelector('#miloHelper .mh-orb');
    const mv = (ev) => { const d = ((sx - ev.clientX) + (sy - ev.clientY)) / 2; const v = Math.min(2.5, Math.max(0.5, s0 + d / 70)); LS.set('orbScale', +v.toFixed(2)); if (ob) ob.style.zoom = v; };
    const upp = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', upp); };
    addEventListener('pointermove', mv); addEventListener('pointerup', upp); return;
  }
  const o = e.target.closest && e.target.closest('.mh-orb'); if (!o || e.button) return;
  const r = o.getBoundingClientRect(); const sx = e.clientX, sy = e.clientY, ox = sx - r.left, oy = sy - r.top; let moving = false;
  const move = (ev) => {
    if (!moving && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
    moving = true; HP.open = false; const el = document.getElementById('miloHelper');
    HP.pos = { x: ev.clientX - ox, y: ev.clientY - oy }; const pan = el.querySelector('.mh-panel'); if (pan) pan.remove(); orbPlace(el); o.classList.add('dragging');
  };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); o.classList.remove('dragging'); if (moving) { HP.dragged = true; setTimeout(() => { HP.dragged = false; }, 300); try { localStorage.setItem('milo-orb-pos', JSON.stringify(HP.pos)); } catch {} } };
  addEventListener('pointermove', move); addEventListener('pointerup', up);
});
function pageLabel() {
  const r = route(); const h1 = document.querySelector('main .h1'); const t = h1 ? h1.textContent.trim() : '';
  const names = { home: 'Home', chats: 'Chats', projects: 'Projects', project: 'Project', thinktank: 'Think Tank', workers: 'Workers', run: 'A run’s log', reports: 'Reports', usage: 'Usage', playbook: 'Playbook', settings: 'Settings', help: 'How to use', tab: 'Your board', talk: 'Talk mode' };
  const base = names[r[0] || 'home'] || 'Home';
  return r[0] === 'project' ? `${t || 'Project'} · ${({ flow: 'Workflow', tasks: 'Steps list', reports: 'Reports', routines: 'Routines', handoffs: 'Handoffs', runs: 'Runs', github: 'GitHub', sync: 'Sync' })[r[2] || 'flow'] || ''}` : r[0] === 'settings' ? `Settings · ${r[1] || 'account'}` : t && t !== base ? `${base} · ${t}` : base;
}
function helperMount() {
  let el = document.getElementById('miloHelper');
  if (!S.user || !S.user.onboarded) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'miloHelper'; document.body.appendChild(el); helperLoad(); }
  helperDraw();
}
async function helperLoad() {
  try { HP.msgs = (await api('/api/helper')).messages || []; } catch {}
  helperDraw();
  const last = HP.msgs[HP.msgs.length - 1]; // an answer to something said out loud ("Hey Milo, …") is said out loud too
  if (WK.speak && last && last.role !== 'you' && !last.pending && last.text) { WK.speak = false; try { speakHere(String(last.text).slice(0, 600)); } catch {} }
}
function helperDraw() {
  bellPaint();
  const el = document.getElementById('miloHelper'); if (!el) return;
  const r = route(); const pid = r[0] === 'project' ? r[1] : '';
  const busy = HP.msgs.some((m) => m.pending);
  const sugg = pid ? ['Add a step that checks everything before I approve', 'What does this project do?'] : r[0] === 'settings' ? ['What should I set up first?'] : ['Start a project for me'];
  const msg = (m) => m.role === 'you' ? `<div class="mh-you">${m.target ? `<span class="mh-tgt sm">◎ ${h(tgtName(m.target))}</span>` : ''}${h(m.text)}</div>`
    : `<div class="mh-milo${m.error ? ' err' : ''}${m.pre ? ' pre' : ''}">${m.pending ? thinkHtml('Thinking', m.at) : h(m.text)}${m.actions && m.actions.length ? `<div class="mh-acts">${m.actions.map((x) => `<button class="btn2 sm" data-hp="go" data-v="${h(x.to)}">${h(x.label)}</button>`).join('')}</div>${m.actions.some((x) => x.to === 'starter') && ST.job && !ST.job.done ? `<span class="small okc" data-hp-starter>${h(ST.job.msg)}</span>` : ''}` : ''}${m.guide ? '<span class="mh-note">Built-in guide · works with no AI connected</span>' : ''}${m.proposal ? `<div class="mh-prop">${m.proposal.changes.length ? m.proposal.changes.map((c, i) => `<label class="mh-ch"><input type="checkbox" data-hp-skip="${i}" ${m.proposal.applied ? 'disabled' : 'checked'}><span>${h(c.label)}</span></label>`).join('') : '<span class="muted small">No changes needed.</span>'}
      ${m.proposal.applied ? `<span class="okc small">✓ Applied${m.proposal.result && m.proposal.result.errs.length ? ` · ${m.proposal.result.errs.length} couldn’t be done` : ''}</span>` : m.proposal.changes.length ? `<div style="display:flex;gap:8px"><button class="btn sm" data-hp="apply" data-id="${m.proposal.id}">Apply</button>${m.proposal.projectId !== pid ? `<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/project/${m.proposal.projectId}">Open project</a>` : ''}</div>` : ''}</div>` : ''}</div>`;
  orbPlace(el);
  brandOrbPaint();
  if (!cornerOrb() && !HP.open && !AL.open) { el.innerHTML = ''; return; } // the orb by the Milo name stands in for it
  const top = alTop();
  el.classList.toggle('noorb', !cornerOrb());
  el.innerHTML = `${orbAlertsHtml()}${cornerOrb() ? '' : '<span hidden>'}${HP.resizing ? `<div class="mh-sizebox"><button type="button" class="mh-sizedone" data-hp="resize-done">Done</button><span class="mh-sizeh" data-sizeh title="Drag to make it bigger or smaller" aria-label="Resize handle"></span>` : ''}<button style="zoom:${orbScale()}" class="mh-orb${charPref().id && charPref().id !== 'orb' ? ' has-char' : ''}${WK.on ? ' ears' : ''}${HP.open ? ' open' : ''}${busy ? ' busy' : ''}${top ? ' alert k-' + top.kind : ''}" data-hp="toggle" aria-label="${HP.open ? 'Close Milo' : top ? AL_LABEL[top.kind] + ': ' + h(top.text) + '. Click to see.' : 'Ask Milo about this page. Drag to move it.'}" title="Drag to move" aria-expanded="${HP.open}">${charHtml(54)}</button>${HP.resizing ? '</div>' : ''}${cornerOrb() ? '' : '</span>'}
  ${HP.open ? `<section class="mh-panel" role="dialog" aria-label="Milo">
    <div class="mh-head">${orb(26, 'mini')}<span class="mh-ttl"><b>Milo</b><span>${h(pageLabel())}</span></span>
      ${updIconHtml('mh-ib')}<button class="mh-ib" data-hp="resize" title="Resize" aria-label="Resize the orb">${svg('M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7')}</button><button class="mh-ib" data-hp="orbset" title="Orb settings" aria-label="Orb settings">${svg(ICON.settings)}</button>${HP.msgs.length ? `<button class="mh-ib" data-hp="clear" title="Clear this chat" aria-label="Clear this chat">${svg('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13')}</button>` : ''}${'documentPictureInPicture' in window && !REMOTE ? `<button class="mh-ib" data-hp="popout" title="Pop out: keep Milo on top of every app" aria-label="Pop out">${svg('M14 4h6v6M20 4l-8 8M18 14v6H4V6h6')}</button>` : ''}<button class="mh-ib" data-hp="hide" title="Hide the orb (bring it back from the edge of the screen)" aria-label="Hide the orb">${svg('M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6.6 6.6C4 8.4 2.5 12 2.5 12s3.5 6 9.5 6c1.6 0 3-.4 4.3-1')}</button><button class="mh-ib" data-hp="toggle" aria-label="Close" title="Close">${svg('M6 6l12 12M18 6L6 18')}</button></div>
    <div class="mh-msgs" id="mhMsgs">${updOrbHtml()}${HP.msgs.length ? HP.msgs.map(msg).join('') : `<div class="mh-milo">What can I help you with?</div><div class="mh-sugg"><button class="mh-sg" data-hp="pageq">I have a question about the page I’m on<span aria-hidden="true">→</span></button>${sugg.map((x) => `<button class="mh-sg" data-hp="sugg" data-v="${h(x)}">${h(x)}<span aria-hidden="true">→</span></button>`).join('')}<button class="mh-sg" data-hp="tour">Show me around Milo<span aria-hidden="true">→</span></button></div>`}</div>
    <form class="mh-form" data-hp-form="1">${pid && !(HP.target && HP.target.step) ? `<label class="mh-mode"><input type="checkbox" name="change" ${HP.change ? 'checked' : ''}> Change this project’s workflow</label>` : ''}
      ${HP.target ? `<div class="mh-tgt"><span>◎ Editing: <b>${h(tgtName(HP.target))}</b></span><button type="button" class="link" data-hp="untarget" aria-label="Stop pointing">×</button></div>` : ''}
      <div class="mh-in"><button type="button" class="btn2 mh-pick" data-hp="pick" title="Point at something: click this, then click anything in the app" aria-label="Point at something to edit">${svg('M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5M12 1v3M12 20v3M1 12h3M20 12h3')}</button><textarea name="text" rows="1" class="inp" placeholder="${HP.target ? 'What should change here?' : pid ? 'e.g. add a step after the script that makes 3 thumbnails' : 'Ask Milo…'}" ${HP.sending ? 'disabled' : ''}></textarea><button class="btn mh-send" aria-label="Send" ${HP.sending ? 'disabled' : ''}>${svg('M12 19V5M6 11l6-6 6 6')}</button></div></form>
  </section>` : ''}`;
  const box = document.getElementById('mhMsgs'); if (box) box.scrollTop = box.scrollHeight;
}
async function helperSend(text, change) {
  if (/^\s*(quit|quit milo|exit milo|close milo|shut ?down milo|turn off milo)\s*(anyway)?\s*[.!]?\s*$/i.test(String(text || ''))) { HP.open = false; helperDraw(); return quitMilo(!/anyway/i.test(text)); }
  if (await orbCommand(String(text || ''))) return;
  // "walk me through connecting an AI", "show me how to make a project", "guide me through the phone"...
  const wt = String(text || '').toLowerCase();
  // "where's the …", "find the …", "show me where …": point at it on this page
  if (window.MiloGuide && /^(where('?s| is| are| do i find)|find (the|my)|show me where|point (at|to)|help me find)/.test(wt.trim()) && window.MiloGuide.find(wt)) { HP.open = false; helperDraw(); return; }
  if (window.MiloGuide && /walk me|show me how|guide me|help me (set up|connect|make)|how do i (set up|connect|make|add|put)/.test(wt)) {
    const g = /relay|supabase/.test(wt) ? 'relay' : /phone|iphone|android|pair/.test(wt) ? 'phone' : /\bai\b|engine|claude|chatgpt|gemini|codex/.test(wt) ? 'ai' : /automation|schedule/.test(wt) ? 'automation' : /\bpods?\b|app|game|tool|calculator/.test(wt) && !/connect/.test(wt) ? 'pod' : /cowork|crew|share|friend/.test(wt) ? 'cowork' : /connect|gmail|notion|slack|stripe|calendar|account/.test(wt) ? 'connector' : /project/.test(wt) ? 'project' : route()[0] === 'setup' ? 'setup-' + (route()[1] || '') : '';
    if (g && window.MiloGuide.has(g)) { HP.open = false; helperDraw(); window.MiloGuide.start(g); return; }
  }
  const r = route(); const pid = r[0] === 'project' ? r[1] : '';
  const main = document.querySelector('main'); const pageText = main ? main.innerText.slice(0, 3500) : '';
  HP.sending = true; HP.msgs = [...HP.msgs, { role: 'you', text, local: true }, { role: 'milo', text: '', pending: true, local: true, at: new Date().toISOString() }]; helperDraw();
  const target = HP.target; HP.target = null;
  try { await api('/api/helper', { method: 'POST', body: { text, page: pageLabel(), pageText, projectId: pid, change: !!(pid && change), target } }); await helperLoad(); }
  catch (e) { toast(e.message); }
  HP.sending = false; helperDraw();
  const ta = document.querySelector('.mh-form textarea'); if (ta) ta.focus();
}
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-hp]'); if (!b) return;
  const a = b.dataset.hp;
  if (a === 'hide') { HP.hidden = true; HP.open = false; try { localStorage.setItem('milo-orb-hidden', '1'); } catch {} helperDraw(); toast('The orb is tucked away. The orb next to the Milo name takes over: click it to bring the orb back.'); return; }
  if (a === 'upd') { updStart(); return; }
  if (a === 'upd-cancel') { try { UP.s = { ...UP.s, ...(await api('/api/update/apply', { method: 'POST', body: { cancel: true } })) }; } catch {} helperDraw(); updPaint(); return; }
  if (a === 'pageq') { HP.pageq = true; helperDraw(); setTimeout(() => { const ta = document.querySelector('.mh-form textarea'); if (ta) { ta.placeholder = `Your question about ${pageLabel()}…`; ta.focus(); } }, 30); return; }
  if (a === 'tour') { HP.open = false; helperDraw(); tourStart('app'); return; }
  if (a === 'show') { HP.hidden = false; try { localStorage.removeItem('milo-orb-hidden'); } catch {} helperDraw(); return; }
  if (a === 'popout') { HP.open = false; helperDraw(); overlayOpen(); return; }
  if (a === 'toggle' && !HP.open && UP.s && UP.s.latest) updFresh().then(() => helperDraw());
  if (a === 'resize') { HP.open = false; HP.resizing = true; helperDraw(); toast('Drag the corner to make it bigger or smaller. Press Done when it’s right.'); return; }
  if (a === 'resize-done') { HP.resizing = false; helperDraw(); return; }
  if (a === 'orbset') { HP.open = false; helperDraw(); go('settings/orb'); return; }
  if (a === 'toggle' && HP.dragged) { HP.dragged = false; return; }
  if (a === 'toggle' && alNew().length && !HP.open && !AL.open) { AL.open = true; alSeen(); helperDraw(); return; }
  if (a === 'toggle' && AL.open) { AL.open = false; helperDraw(); return; }
  if (a === 'al-go') { const x = AL.list.find((y) => y.id === b.dataset.id); AL.list = AL.list.filter((y) => y !== x); AL.open = false; S.bellOpen = false; helperDraw(); if (x && x.go === 'orb') { HP.open = true; helperDraw(); } else if (x && x.go === 'relaunch') { if (window.miloDesktop && window.miloDesktop.relaunch) window.miloDesktop.relaunch(); } else if (x && x.go === 'scan') scanModal(); else if (x && x.go) go(x.go); return; }
  if (a === 'al-x') { AL.list = AL.list.filter((y) => y.id !== b.dataset.id); if (!AL.list.length) AL.open = false; helperDraw(); return; }
  if (a === 'al-clear') { AL.list = []; AL.open = false; helperDraw(); return; }
  if (a === 'al-open') { AL.open = true; alSeen(); helperDraw(); return; }
  if (a === 'al-ask') { AL.open = false; HP.open = true; helperDraw(); setTimeout(() => { const ta = document.querySelector('.mh-form textarea'); if (ta) ta.focus(); }, 30); return; }
  if (a === 'toggle') { HP.open = !HP.open; helperDraw(); if (HP.open) setTimeout(() => { const ta = document.querySelector('.mh-form textarea'); if (ta) ta.focus(); }, 30); }
  else if (a === 'sugg') { const r = route(); helperSend(b.dataset.v, r[0] === 'project' && /step|rename|swarm|add/i.test(b.dataset.v)); }
  else if (a === 'clear') { await api('/api/helper', { method: 'DELETE' }); HP.msgs = []; helperDraw(); }
  else if (a === 'pick') pickStart();
  else if (a === 'untarget') { HP.target = null; helperDraw(); }
  else if (a === 'go') { const to = b.dataset.v; if (to === 'update') { updStart(); return; } if (to === 'starter') { if (REMOTE) toast('Do this on your computer.'); else starterGo(); } else { HP.open = window.innerWidth > 700; go(to); helperDraw(); } }
  else if (a === 'apply') {
    const skip = [...b.closest('.mh-prop').querySelectorAll('[data-hp-skip]')].filter((x) => !x.checked).map((x) => +x.dataset.hpSkip);
    b.disabled = true;
    try { const r = await api('/api/helper/apply', { method: 'POST', body: { id: b.dataset.id, skip } }); toast(`Done: ${r.done} change${r.done === 1 ? '' : 's'} made.${r.errs.length ? ' ' + r.errs[0] : ''}`); await helperLoad(); render(true); } catch (e) { toast(e.message); b.disabled = false; }
  }
});
document.addEventListener('submit', (ev) => {
  const f = ev.target.closest('[data-hp-form]'); if (!f) return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  const text = f.text.value.trim(); if (!text) return;
  HP.change = f.change ? f.change.checked : HP.change;
  helperSend(text, HP.change);
}, true);
document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && ev.target.closest && ev.target.closest('.mh-form textarea')) { ev.preventDefault(); ev.target.closest('form').requestSubmit(); } });

// "Point at something": press the target button, then click anything in the app. Milo gets what you clicked
// (its text, its label, and the step if it's a workflow box), and your next message is about that.
const tgtName = (t) => t.step ? `step ${t.step}${t.label ? ' · ' + t.label : ''}` : (t.label || t.text || t.kind || 'that').slice(0, 60);
function pickTarget(el) {
  const clean = (x) => String(x || '').replace(/\s+/g, ' ').trim();
  const node = el.closest('[data-wf-node],[data-step]');
  const step = node ? (node.dataset.wfNode || node.dataset.step) : '';
  const box = node || el.closest('button,a,label,tr,li,.card,.pn,section,[data-act]') || el;
  let label = step ? clean((node.querySelector('.wf-name') || {}).textContent || (node.querySelector('td') || {}).textContent || '').replace(/^T\d+\s*/, '').replace(/SWARM ×\d+|PILOT|CONTROLS PC/g, '').trim() : '';
  if (!label) label = clean(box.getAttribute('aria-label') || (box.querySelector && (box.querySelector('b,strong,.hd,.lb') || {}).textContent) || '');
  const sec = el.closest('section,.pn'); const head = sec && sec.querySelector('.lb,.hd,h2,h3');
  const kind = step ? 'workflow step' : ({ BUTTON: 'button', A: 'link', TR: 'row', LABEL: 'setting', INPUT: 'field', SELECT: 'setting', TEXTAREA: 'field' })[box.tagName] || (box.classList.contains('card') ? 'card' : 'part of the page');
  return { text: clean(box.innerText || box.value || '').slice(0, 300), label: label.slice(0, 80), kind, step, section: head ? clean(head.textContent).slice(0, 80) : '' };
}
function pickStart() {
  if (HP.picking) return;
  HP.picking = true; HP.open = false; helperDraw();
  const hl = document.createElement('div'); hl.className = 'pick-hl';
  const bar = document.createElement('div'); bar.className = 'pick-bar'; bar.innerHTML = '◎ Click anything to edit it <button class="btn2 sm" type="button">Cancel</button>';
  document.body.append(hl, bar); document.body.classList.add('picking');
  const valid = (t) => t && t.closest && !t.closest('#miloHelper,.pick-bar') && t.closest('main,.side,nav,#app');
  const unit = (t) => t.closest('[data-wf-node],[data-step],button,a,label,tr,li,.card,input,select,textarea') || t;
  const move = (e) => { const t = document.elementFromPoint(e.clientX, e.clientY); if (!valid(t)) { hl.style.opacity = 0; return; } const r = unit(t).getBoundingClientRect(); Object.assign(hl.style, { opacity: 1, left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' }); };
  const stop = () => { HP.picking = false; hl.remove(); bar.remove(); document.body.classList.remove('picking'); document.removeEventListener('pointermove', move, true); document.removeEventListener('click', click, true); document.removeEventListener('keydown', key, true); ['pointerdown', 'mousedown'].forEach((x) => document.removeEventListener(x, block, true)); };
  const block = (e) => { if (valid(e.target)) { e.preventDefault(); e.stopPropagation(); } };
  const click = (e) => {
    if (e.target.closest('.pick-bar')) { e.preventDefault(); e.stopPropagation(); stop(); HP.open = true; helperDraw(); return; }
    if (!valid(e.target)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    HP.target = pickTarget(unit(e.target)); stop(); HP.open = true; helperDraw();
    setTimeout(() => { const ta = document.querySelector('.mh-form textarea'); if (ta) ta.focus(); }, 30);
  };
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); stop(); HP.open = true; helperDraw(); } };
  document.addEventListener('pointermove', move, true); document.addEventListener('click', click, true); document.addEventListener('keydown', key, true);
  ['pointerdown', 'mousedown'].forEach((x) => document.addEventListener(x, block, true));
}

// ---------- talk mode: phone = microphone (a giant orb), computer = screen + voice ----------
const TK = { state: 'idle', you: '', reply: '', from: '', rec: null, hands: true, where: 'auto', voiceOk: false, lastPartial: 0, speakers: null, beat: 0, note: '' };
try { const sv = JSON.parse(localStorage.getItem('milo-talk') || '{}'); if (['auto', 'phone', 'both'].includes(sv.where)) TK.where = sv.where; if (sv.hands === false) TK.hands = false; } catch {}
// The computer's talk screen tells Milo every few seconds whether it can speak (voice on + speakers found).
// If it can't, the phone says the answers instead.
async function talkSpeakers() {
  try {
    const list = await navigator.mediaDevices.enumerateDevices();
    const outs = list.filter((d) => d.kind === 'audiooutput').length;
    return outs > 0 || !('setSinkId' in HTMLMediaElement.prototype); // browsers that don't list outputs: assume yes
  } catch { return true; }
}
async function talkBeat() {
  if (REMOTE || route()[0] !== 'talk') { clearInterval(TK.beat); TK.beat = 0; return; }
  if (TK.speakers === null) TK.speakers = await talkSpeakers();
  try { await api('/api/talk', { method: 'POST', body: { type: 'screen', voice: TK.voiceOk && 'speechSynthesis' in window, speakers: TK.speakers } }); } catch {}
}
function talkBeatStart() { if (REMOTE || TK.beat) return; talkBeat(); TK.beat = setInterval(talkBeat, 8000); try { navigator.mediaDevices.addEventListener('devicechange', async () => { TK.speakers = await talkSpeakers(); talkBeat(); }); } catch {} }
const talkSave = () => { try { localStorage.setItem('milo-talk', JSON.stringify({ where: TK.where, hands: TK.hands })); } catch {} };
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
// ---------- starter brain: a small free AI on this computer ----------
const ST = { job: null, scan: null, pick: '' };
const CL = { preset: 'runpod' };
const FIT = { great: ['Runs great', 'okc'], ok: ['Runs fine', 'okc'], slow: ['Works, but slow', ''], no: ['Not enough memory', ''] };
function starterCard() {
  const j = ST.job; const busy = j && !j.done; const sc = ST.scan;
  const pick = sc ? sc.list.find((b) => b.id === ST.pick) || sc.list[0] : null;
  const opt = (b) => `<button type="button" class="brain${b.id === ST.pick ? ' on' : ''}" data-act="starter-pick" data-v="${b.id}" ${b.fit === 'no' || b.space === false || busy ? 'disabled' : ''}><span class="spread"><b>${h(b.name)}</b>${b.id === sc.recommend ? '<span class="tag" style="color:var(--a)">BEST FOR YOU</span>' : ''}</span><span class="muted small">${h(b.good)}</span><span class="mono small"><span class="${FIT[b.fit][1]}" style="${FIT[b.fit][1] ? '' : 'color:var(--amber)'}">${FIT[b.fit][0]}</span> · ${b.gb} GB${b.space === false ? ' · <span style="color:var(--amber)">not enough free space</span>' : ''}</span></button>`;
  const room = sc && sc.noRoom ? `<div class="su-warn small"><b>Only ${sc.freeGB} GB free on this computer.</b> Milo’s own AI needs at least ${sc.smallestGB + 1} GB. Free up some space (empty the Trash, delete big downloads), then press Check again. Or keep going: your other AIs work without it, and you can add Milo’s own AI any time in Settings › Local models.<div style="margin-top:8px"><button type="button" class="btn2 sm" data-act="starter-recheck">Check again</button></div></div>` : '';
  return room + `<div class="card starter" id="starterBox" style="gap:12px"><div><b>Milo’s own AI</b> <span class="tag" style="color:var(--a)">FREE</span><br><span class="muted small">A small AI that runs on this computer. Private, no account, works offline. Good for questions, chats and talk mode. Big project work goes better with a bigger AI like Claude or ChatGPT.</span></div>
    ${sc ? `<span class="small"><span class="scan-ico">${svg('M4 5h16v11H4zM8 20h8M12 16v4')}</span> <b>Scanned:</b> ${h(sc.computer)}</span><div class="brains">${sc.list.map(opt).join('')}</div>` : ''}
    ${busy ? '' : `<div><button class="btn sm" data-act="starter-go">${j && j.error ? 'Try again' : `${ST.scan && ST.scan.installed ? 'Finish setting up' : 'Set up'} ${pick ? h(pick.name) + ' brain (' + pick.gb + ' GB)' : 'the starter brain'}`}</button></div>`}
    ${j ? `<div class="col" style="gap:6px"><span class="small ${j.error ? '' : 'okc'}" style="${j.error ? 'color:var(--amber)' : ''}" id="starterMsg">${h(j.msg || '')}</span>${busy && j.step === 'download' ? `<div class="pbar"><i id="starterBar" style="width:${j.pct || 0}%"></i></div>` : ''}</div>` : ''}</div>`;
}
function localJobHtml() {
  const j = ST.job; if (!j) return '';
  return `<div class="col" style="gap:6px"><span class="small ${j.error ? '' : 'okc'}" style="${j.error ? 'color:var(--amber)' : ''}">${h(j.msg || '')}</span>${!j.done && j.step === 'download' ? `<div class="pbar"><i style="width:${j.pct || 0}%"></i></div>` : ''}</div>`;
}
async function starterGo() {
  try { await api('/api/starter', { method: 'POST', body: { brain: ST.pick } }); ST.job = { step: 'check', msg: 'Checking this computer…' }; starterPaint(); } catch (e) { toast(e.message); }
}
function starterPaint() {
  const box = document.getElementById('starterBox'); if (box) box.outerHTML = starterCard();
  const lj = document.getElementById('localJob'); if (lj) { lj.innerHTML = localJobHtml(); if (ST.job && ST.job.done && route()[1] === 'local') softRefresh(); }
  const m = document.querySelector('[data-hp-starter]'); if (m) m.textContent = ST.job ? ST.job.msg : '';
}

function talkStatus() { return { idle: REMOTE ? 'TAP THE ORB TO TALK' : 'WAITING FOR YOUR VOICE', listening: 'LISTENING', thinking: 'THINKING', speaking: 'SPEAKING' }[TK.state] || ''; }
function vTalk() {
  setTimeout(talkBeatStart, 0);
  const where = (k, l) => `<button class="chip${TK.where === k ? ' on' : ''}" data-act="talk-where" data-v="${k}">${l}</button>`;
  return `<section class="talkview t-${TK.state}" id="talkView">
    <div class="talk-top"><span class="mono small" style="color:var(--a);letter-spacing:.18em" id="talkSt">${talkStatus()}</span>${REMOTE ? `<span class="mono small" style="color:var(--mut)">LINKED TO ${h(((activePair() || {}).name || 'YOUR COMPUTER').toUpperCase())}</span>` : ''}</div>
    <button class="talk-orb" data-act="talk-tap" aria-label="${TK.state === 'listening' ? 'Stop listening' : 'Talk'}">${orb(REMOTE ? 260 : 300)}</button>
    ${REMOTE && navigator.mediaDevices ? '<button class="btn2 sm" data-act="cam-open">📷 Show Milo with the camera</button>' : ''}
    <div class="talk-lines"><p class="talk-you" id="talkYou">${h(TK.you)}</p><p class="talk-reply" id="talkReply">${h(TK.reply)}</p><p class="mono small" id="talkNote" style="color:var(--mut);margin:0">${h(TK.note)}</p></div>
    ${SR ? '' : `<form data-form="talk-type" class="row" style="gap:8px;width:min(520px,100%)"><input name="text" class="inp" placeholder="Voice isn’t available in this browser. Type to ${h(sysName())}…" style="flex:1"><button class="btn">Send</button></form>`}
    <div class="talk-opts"><span class="lb">${h(sysName().toUpperCase())} ANSWERS ON</span>${REMOTE ? `<div class="tabs">${where('auto', 'My computer') + where('phone', 'This phone') + where('both', 'Both')}</div>${TK.where === 'auto' ? '<span class="muted small">If your computer has no speakers or its voice is off, this phone answers instead.</span>' : ''}` : `<span class="small ${TK.voiceOk && TK.speakers !== false ? 'okc' : 'muted'}">${TK.speakers === false ? 'No speakers found on this computer. Your phone will say the answers.' : TK.voiceOk ? 'This computer says the answers out loud.' : 'Voice is off here, so your phone says the answers. Turn it on below to hear them here.'}</span>`}
    <label class="check" style="min-height:36px"><input type="checkbox" data-act="talk-hands" ${TK.hands ? 'checked' : ''}>Hands-free: keep listening after each answer</label></div>
    ${REMOTE || TK.voiceOk ? '' : '<button class="btn sm" data-act="talk-voice">Turn on Milo’s voice on this computer</button>'}
    ${REMOTE ? '' : `<span class="muted small" style="text-align:center;max-width:520px">On your phone, open ${h(sysName())} and press <b>Talk to ${h(sysName())}</b>. What you say shows up here and ${h(sysName())} answers out loud on this computer, or on your phone if this computer can’t speak.</span>`}
  </section>`;
}
function talkPaint() {
  const v = document.getElementById('talkView'); if (!v) return;
  v.className = 'talkview t-' + TK.state;
  const st = document.getElementById('talkSt'); if (st) st.textContent = talkStatus() + (TK.from && !REMOTE && TK.state !== 'idle' ? ' · ' + TK.from.toUpperCase() : '');
  const y = document.getElementById('talkYou'); if (y) y.textContent = TK.you;
  const r = document.getElementById('talkReply'); if (r) r.textContent = TK.reply;
  const n = document.getElementById('talkNote'); if (n) n.textContent = TK.note;
}
// Milo's voice, saved per device (voices differ between computers and phones).
function voiceList() { try { return speechSynthesis.getVoices().filter((v) => userLang() === 'en' ? /^en/i.test(v.lang) : v.lang.toLowerCase().startsWith(userLang())).sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name)); } catch { return []; } }
try { speechSynthesis.onvoiceschanged = () => { if (route()[0] === 'settings' && route()[1] === 'voice') render(true); }; } catch {}
function voicePref() { let v = {}; try { v = JSON.parse(localStorage.getItem('milo-voice') || '{}'); } catch {} return { name: v.name || '', rate: Number(v.rate) || 1.03 }; }
function voiceSave(p) { try { localStorage.setItem('milo-voice', JSON.stringify({ ...voicePref(), ...p })); } catch {} }
function miloVoice() {
  const p = voicePref(); let voice = null;
  try { const all = speechSynthesis.getVoices(); const lg = userLang(); voice = (lg !== 'en' ? all.find((x) => x.name === p.name && x.lang.toLowerCase().startsWith(lg)) || all.find((x) => x.lang.toLowerCase().startsWith(lg)) : null) || all.find((x) => x.name === p.name) || all.find((x) => /en[-_]/i.test(x.lang) && /Daniel|Google UK English Male|Samantha|Aria|Guy/i.test(x.name)) || null; } catch {}
  return { voice, rate: p.rate };
}
// Speak out loud in Milo's voice (made on the computer), or this device's own voice as a fallback.
const SAY = { audio: null };
const VO = { job: null };
const PL = { key: '', pid: '' };
const BD = { job: null };
// While Milo talks out loud, a Stop button shows at the bottom of the screen (and Esc stops it too).
function talkingOn(on) { document.body.classList.toggle('milo-talking', !!on); let b = document.getElementById('sayStop'); if (on && !b) { b = document.createElement('button'); b.id = 'sayStop'; b.className = 'saystop'; b.dataset.act = 'say-stop'; b.innerHTML = '<span class="ss-dot"></span>Stop talking'; document.body.appendChild(b); } if (!on && b) b.remove(); }
function hushAll() { try { if (SAY.audio) { SAY.audio.pause(); SAY.audio = null; } } catch {} try { speechSynthesis.cancel(); } catch {} talkingOn(false); }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('milo-talking')) hushAll(); });
function speakHere(text, done) {
  let fin = false; const end0 = () => { if (fin) return; fin = true; talkingOn(false); done && done(); }; const end = end0; talkingOn(true);
  const eng = (S.user && S.user.prefs && S.user.prefs.tts) || '';
  if (eng === 'milo' || eng === 'openai') {
    try { if (SAY.audio) SAY.audio.pause(); speechSynthesis.cancel(); } catch {}
    api('/api/tts', { method: 'POST', body: { text } }).then((r) => {
      SAY.last = r && r.audio ? 'ok' : 'browser';
      if (!r || r.browser || !r.audio) return browserSay(text, end);
      const a = new Audio(`data:${r.type};base64,${r.audio}`); SAY.audio = a; a.playbackRate = r.type === 'audio/wav' ? 1 : Math.min(1.5, Math.max(0.7, voicePref().rate || 1));
      const pulse = setInterval(() => { const o = document.querySelector('.talk-orb .oc'); if (o) { o.style.transform = o.style.transform ? '' : 'scale(1.08)'; } }, 160);
      const stop = () => { clearInterval(pulse); end(); };
      a.onended = stop; a.onerror = () => { clearInterval(pulse); browserSay(text, end); };
      a.play().catch(() => { clearInterval(pulse); browserSay(text, end); });
    }).catch((e) => { SAY.last = 'error: ' + e.message; if (!SAY.told) { SAY.told = 1; toast(sysName() + '’s voice had a problem, so this computer’s own voice is speaking instead (that’s why voices sound the same). ' + e.message + ' Settings › Milo’s voice › Test shows more.', 12000); } browserSay(text, end); });
    setTimeout(end, Math.max(8000, text.length * 120));
    return;
  }
  browserSay(text, end);
}
function browserSay(text, done) {
  if (!('speechSynthesis' in window)) return done && done();
  const u = new SpeechSynthesisUtterance(text); const mv = miloVoice(); u.rate = mv.rate; u.pitch = 1; if (mv.voice) u.voice = mv.voice;
  try { speechSynthesis.cancel(); } catch {}
  u.onboundary = () => { const o = document.querySelector('.talk-orb .oc'); if (o) { o.style.transform = 'scale(1.08)'; setTimeout(() => { o.style.transform = ''; }, 120); } };
  let fin = false; const end = () => { if (fin) return; fin = true; done && done(); };
  u.onstart = () => talkingOn(true); u.onend = () => { talkingOn(false); end(); }; u.onerror = () => { talkingOn(false); end(); }; setTimeout(end, Math.max(4000, text.length * 90)); // if the browser blocks speech, don't get stuck
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
function talkEvent(d) {
  const here = REMOTE ? 'phone' : 'computer';
  if (!REMOTE && route()[0] !== 'talk' && ['start', 'partial', 'heard'].includes(d.type)) { go('talk'); }
  if (d.from) TK.from = d.from;
  if (d.type === 'start') { TK.state = 'listening'; TK.you = ''; }
  else if (d.type === 'partial') { TK.state = 'listening'; TK.you = d.text; const o = document.querySelector('.talk-orb .oc'); if (o) { o.style.transform = 'scale(1.1)'; setTimeout(() => { o.style.transform = ''; }, 140); } }
  else if (d.type === 'heard') { TK.you = d.text; TK.reply = ''; }
  else if (d.type === 'thinking') TK.state = 'thinking';
  else if (d.type === 'end' && TK.state === 'listening') TK.state = 'idle';
  else if (d.type === 'reply') {
    TK.reply = d.text;
    const on = d.speakOn || 'computer';
    const speakNow = on === 'both' || on === here;
    TK.note = REMOTE && on === 'phone' && TK.where === 'auto' ? 'YOUR COMPUTER CAN’T SPEAK RIGHT NOW · ANSWERING HERE' : !REMOTE && on === 'phone' ? 'ANSWERED ON YOUR PHONE' : '';
    if (speakNow) { TK.state = 'speaking'; talkPaint(); speakHere(d.text, () => { TK.state = 'idle'; talkPaint(); if (REMOTE && TK.hands) talkListen(); }); return; }
    TK.state = 'idle';
    if (REMOTE && TK.hands) setTimeout(talkListen, 2200 + Math.min(8000, d.text.length * 45));
  }
  talkPaint();
}
function talkListen() {
  if (!SR) return toast('Voice isn’t available in this browser. Type instead.');
  if (TK.rec) { try { TK.rec.stop(); } catch {} TK.rec = null; TK.state = 'idle'; talkPaint(); api('/api/talk', { method: 'POST', body: { type: 'end' } }).catch(() => {}); return; }
  const rec = new SR(); TK.rec = rec; rec.lang = userLang() !== 'en' ? userLang() : (navigator.language || 'en-US'); rec.interimResults = true; rec.continuous = false;
  let final = '';
  rec.onstart = () => { TK.state = 'listening'; TK.you = ''; talkPaint(); api('/api/talk', { method: 'POST', body: { type: 'start' } }).catch(() => {}); };
  rec.onresult = (e) => {
    let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) final += t; else interim += t; }
    TK.you = (final + ' ' + interim).trim(); talkPaint();
    const now = Date.now(); if (now - TK.lastPartial > 350) { TK.lastPartial = now; api('/api/talk', { method: 'POST', body: { type: 'partial', text: TK.you } }).catch(() => {}); }
  };
  rec.onerror = (e) => { if (e.error === 'not-allowed') toast('Allow the microphone for this page, then tap the orb again.'); };
  rec.onend = () => { TK.rec = null; const t = (final || TK.you).trim(); if (t) { TK.state = 'thinking'; talkPaint(); api('/api/talk', { method: 'POST', body: { type: 'final', text: t, want: TK.where } }).catch((err) => toast(err.message)); } else { TK.state = 'idle'; talkPaint(); } };
  try { rec.start(); } catch {}
}

// ---------- routines (scheduled workflow runs) ----------
async function routinesHtml(p) {
  const { routines, every, days } = await api(`/api/projects/${p.id}/routines`);
  const res = (l) => !l ? '<span class="mono small" style="color:var(--mut)">NOT RUN YET</span>' : `<span class="mono small" style="color:${l.result === 'started' ? 'var(--a)' : 'var(--amber)'}">${l.result.toUpperCase()}</span> <span class="muted small">${ago(l.at)} · ${h(l.note || '')}</span>`;
  return `<section class="pn col" style="gap:10px"><span class="lb okc">ROUTINES</span><span class="muted small">Run this project’s whole workflow again on a schedule, for daily reports, weekly content, inbox sweeps and more. Every run starts each step fresh, so “Your OK” steps ask you again. ${p.sync && p.sync.on ? 'Only the computer driving this project runs its routines.' : ''} ${h(sysName())} has to be open for a routine to run.</span>
  ${routines.length ? routines.map((r) => `<div class="spread" style="padding:12px 0;border-top:1px solid color-mix(in srgb,var(--a) 8%,transparent)"><span style="min-width:0;flex:1 1 280px"><b>${h(r.name)}</b><br><span class="mono small" style="color:var(--b)">${h(r.label)}</span>${r.enabled && r.next ? ` <span class="muted small">· next ${new Date(r.next).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>` : ''}<br>${res(r.last)}</span>
    <span style="display:flex;gap:8px;align-items:center">${sw(r.enabled, `data-act="routine-toggle" data-p="${p.id}" data-r="${r.id}" data-v="${r.enabled ? 0 : 1}" aria-label="Routine on or off"`)}<button class="btn2 sm" data-act="routine-run" data-p="${p.id}" data-r="${r.id}">Run now</button><button class="btn-danger" data-act="routine-del" data-p="${p.id}" data-r="${r.id}" aria-label="Delete routine">×</button></span></div>`).join('') : `<div class="empty" style="padding:18px"><span class="muted small">No routines yet.${p.tasks.length ? '' : ' Build the workflow first, then add a routine to run it on a schedule.'}</span></div>`}
  </section>
  ${p.tasks.length ? `<section class="pn col"><span class="lb okc">ADD A ROUTINE</span><form data-form="routine-add" data-id="${p.id}" class="col" style="gap:12px">
    <div class="row" style="gap:12px"><div class="field" style="flex:2 1 220px"><label class="lb" for="rn">NAME (OPTIONAL)</label><input id="rn" name="name" class="inp" placeholder="e.g. Morning store check"></div>
    <div class="field" style="flex:1 1 160px"><label class="lb" for="re">HOW OFTEN</label><select id="re" name="every" class="inp">${Object.entries(every).map(([k, l]) => `<option value="${k}" ${k === 'day' ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="field" style="flex:1 1 120px"><label class="lb" for="rti">TIME</label><input id="rti" name="time" type="time" class="inp" value="09:00"></div>
    <div class="field" style="flex:1 1 150px"><label class="lb" for="rd">DAY (ONCE A WEEK)</label><select id="rd" name="day" class="inp">${days.map((d, i) => `<option value="${i}" ${i === 1 ? 'selected' : ''}>${d}</option>`).join('')}</select></div></div>
    <div class="err" id="formErr"></div><div><button class="btn">Add routine</button></div></form></section>` : ''}`;
}

// ---------- sync & continue on another computer ----------
function syncBanner(p) {
  if (!p.sync || !p.sync.on) return '';
  if (p.sync.away) return `<section class="pn spread" role="status" style="border-color:rgba(255,196,107,.45)"><span><b style="color:var(--amber)">This project is running on ${h(p.sync.away.name)} now.</b><br><span class="muted small">This computer won’t run its steps or routines until you take it back.</span></span><a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/project/${p.id}/sync">Take it back</a></section>`;
  const l = p.sync.last;
  return `<div class="mono small" style="color:var(--mut);display:flex;gap:10px;flex-wrap:wrap;align-items:center"><span style="color:var(--a)">● SYNCED TO DRIVE</span>${l ? `<span>last checkpoint ${ago(l.at)}</span>` : ''}${p.sync.released ? '<span style="color:var(--amber)">HANDED OFF</span>' : ''}</div>`;
}
async function projSyncHtml(p) {
  const s = await api('/api/sync');
  if (!s.root) return `<section class="pn col"><span class="lb okc">CONTINUE ON ANOTHER COMPUTER</span><span class="muted small">Save this project to your Google Drive so you can pick it up on your Mac, PC or any computer with ${h(sysName())}. Set up your Drive folder first.</span><div><a class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/settings/sync">Set up sync</a></div></section>`;
  let g = null; try { g = (await api(`/api/projects/${p.id}/git`)).status; } catch {}
  const on = !!(p.sync && p.sync.on); const l = p.sync && p.sync.last;
  return `<section class="pn col" style="gap:12px;max-width:860px"><div class="spread"><span><span class="lb okc">SYNC THIS PROJECT</span><br><span class="muted small">Checkpoints go to <span class="mono">${h(s.root)}</span>. ${h(sysName())} saves one after every finished step, and every 10 minutes while steps run.</span></span>${sw(on, `data-act="sync-proj" data-id="${p.id}" data-v="${on ? 0 : 1}" aria-label="Sync this project"`)}</div>
  ${on ? `${p.sync.away ? `<div class="err">${h(p.sync.away.name)} is driving this project right now. To work on it here, continue it from <a href="#/settings/sync">Settings › Sync & devices</a>. That takes it over from the other computer.</div>` : ''}
  <div class="card" style="gap:6px"><span class="lb">LAST CHECKPOINT</span>${l ? `<span>${ago(l.at)} · ${h(l.reason || '')}${l.files ? ` · ${l.files} file${l.files === 1 ? '' : 's'} updated` : ''}</span>${l.pushed ? `<span class="small ${l.pushed.ok ? 'okc' : 'err'}">${l.pushed.ok ? 'Code pushed to GitHub.' : 'GitHub: ' + h(l.pushed.error)}</span>` : ''}` : '<span class="muted small">None yet.</span>'}</div>
  ${g && g.repo && g.remote ? `<label class="check" style="align-self:flex-start"><input type="checkbox" data-act="sync-push" data-id="${p.id}" ${p.sync.pushCode ? 'checked' : ''}>Also push the code to GitHub at each checkpoint (${h(g.remote.replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, ''))})</label>` : `<span class="muted small">Tip: link a GitHub repo in the GitHub tab so the code also lives in its repo.</span>`}
  <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn sm" data-act="sync-now" data-id="${p.id}" ${p.sync.away ? 'disabled' : ''}>Save checkpoint now</button><button class="btn2 sm" data-act="sync-release" data-id="${p.id}" ${p.sync.away ? 'disabled' : ''}>Hand off to another computer</button></div>
  <span class="muted small">Handing off saves a final checkpoint and pauses the project here. On the other computer, open ${h(sysName())} › Settings › Sync & devices and press <b>Continue here</b>. If this computer goes down without handing off, the other one can take over after 10 minutes from the last checkpoint.</span>` : '<span class="muted small">Off. Turn it on to save checkpoints of this project to Drive.</span>'}
  <span class="muted small">Never synced: API keys, passwords, chats, .env files, .git and node_modules.</span></section>`;
}
async function settingsSyncHtml() {
  const [s, f, nw] = await Promise.all([api('/api/sync'), api('/api/folders'), api('/api/network').catch(() => null)]);
  const rw = f.folders.filter((x) => x.access === 'rw');
  const parentSel = (key) => rw.length ? `<label class="sr" for="sp-${key}">Put it in</label><select id="sp-${key}" class="inp" style="width:auto;min-height:36px">${rw.map((x) => `<option value="${h(x.path)}">${h(x.name)}</option>`).join('')}</select>` : '<a class="small" href="#/settings/files">Add a folder first</a>';
  const others = nw ? nw.devices.filter((d) => !d.me) : [];
  const netHtml = !nw || !s.root ? '' : `<section class="pn col" style="gap:10px;max-width:860px"><span class="lb okc">YOUR COMPUTERS WORKING TOGETHER</span>
    <span class="muted small">Every computer with ${h(sysName())} and this same Drive folder shows up here. A step can run on another computer: only what that step needs goes through the Drive folder, it runs there in a scratch folder with that computer’s AI, the work comes back into the project, and the shared copy is deleted.</span>
    <label class="spread" style="cursor:pointer"><span><b>Take work from my other computers</b><br><span class="muted small">Only from the computers you allow below. It runs in a scratch folder, never in this computer’s own files.</span></span><input type="checkbox" class="su-switch" data-act="net-set" data-k="accept" ${nw.accept ? 'checked' : ''} aria-label="Take work from my other computers"></label>
    ${others.length ? others.map((d) => `<div class="spread" style="padding:8px 0;border-top:1px solid color-mix(in srgb,var(--a) 8%,transparent);gap:10px;flex-wrap:wrap"><span><b>${h(d.name)}</b> <span class="muted small">· ${h(d.kind || '')} · ${d.online ? `<span class="okc">on</span>${d.load ? ` · ${d.load.cpu}% busy` : ''}` : 'off'}${d.takesFromMe ? ' · takes work from this computer' : ''}</span></span><label class="row small" style="gap:8px;cursor:pointer">Allow it to send work here<input type="checkbox" class="su-switch" data-act="net-trust" data-id="${h(d.id)}" ${d.trusted ? 'checked' : ''} aria-label="Allow ${h(d.name)} to send work here"></label></div>`).join('') : `<span class="muted small">No other computers yet. Install ${h(sysName())} on them and point each one at this same Drive folder.</span>`}
    <div class="field"><label class="lb" for="netOffer">WHEN THIS COMPUTER IS WORKING FLAT OUT</label><select id="netOffer" class="inp" data-act="net-offer" style="max-width:420px"><option value="ask" ${nw.offer === 'ask' ? 'selected' : ''}>Tell me which computer is free, and I’ll send it</option><option value="auto" ${nw.offer === 'auto' ? 'selected' : ''}>Send waiting steps to a free computer by itself</option><option value="never" ${nw.offer === 'never' ? 'selected' : ''}>Keep everything on this computer</option></select></div>
    <label class="spread" style="cursor:pointer"><span><b>Share Milo memory between my computers</b><br><span class="muted small">What one learns about you, the others know. Forgetting something on one forgets it on all.</span></span><input type="checkbox" class="su-switch" data-act="net-set" data-k="share" ${nw.share ? 'checked' : ''} aria-label="Share memory"></label></section>`;
  return `${netHtml}<section class="pn col" style="gap:10px;max-width:860px"><span class="lb okc">THIS COMPUTER</span>
  ${REMOTE ? `<span>${h(s.device.name)}</span>` : `<form data-form="sync-device" class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:1 1 260px"><label class="lb" for="dn">NAME OTHER COMPUTERS SEE</label><input id="dn" name="name" class="inp" value="${h(s.device.name)}" maxlength="40"></div><button class="btn2">Save</button></form>`}</section>
  <section class="pn col" style="gap:10px;max-width:860px"><span class="lb okc">GOOGLE DRIVE FOLDER</span>
  <span class="muted small">Install <a href="https://www.google.com/drive/download/" target="_blank" rel="noopener noreferrer">Google Drive for desktop</a> on each computer and sign in with the same Google account. Then point ${h(sysName())} at your Drive here. It keeps everything in a “Milo Sync” folder.</span>
  ${s.root ? `<div class="spread"><span><span class="mono small okc">✓ SYNCING TO</span><br><span class="mono small" style="word-break:break-all">${h(s.root)}</span></span><span style="display:flex;gap:10px;align-items:center"><span class="small">Automatic checkpoints</span>${sw(s.auto, `data-act="sync-auto" data-v="${s.auto ? 0 : 1}" aria-label="Automatic checkpoints"`)}</span></div>` : ''}
  ${REMOTE ? '' : `${s.detected.length ? `<div class="col" style="gap:6px"><span class="lb">FOUND ON THIS COMPUTER</span>${s.detected.map((d) => `<div class="spread"><span class="mono small" style="word-break:break-all">${h(d)}</span><button class="btn sm" data-act="sync-use" data-path="${h(d)}">Use this</button></div>`).join('')}</div>` : '<span class="muted small">Google Drive wasn’t found automatically. Paste its folder below (on a Mac it’s usually in Finder › Google Drive › My Drive; on Windows, the G: drive › My Drive).</span>'}
  <form data-form="sync-setup" class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:1 1 320px"><label class="lb" for="sf">OR PASTE A FOLDER PATH</label><input id="sf" name="folder" class="inp mono" placeholder="${h(s.detected[0] || '')}"></div><button class="btn2">Use folder</button></form><div class="err" id="formErr"></div>`}</section>
  ${s.root ? `<section class="pn col" style="gap:4px;max-width:860px"><span class="lb okc">CONTINUE A PROJECT HERE</span><span class="muted small">Projects saved to Drive from any of your computers.</span>
  ${s.projects.length ? s.projects.map((x) => `<div class="spread" style="padding:12px 0;border-top:1px solid color-mix(in srgb,var(--a) 8%,transparent)"><span style="min-width:0;flex:1 1 260px"><b>${h(x.name)}</b> <span class="mono small" style="color:var(--mut)">${x.done}/${x.steps} STEPS DONE</span><br><span class="muted small">Checkpoint ${ago(x.savedAt)} from ${h(x.from)}${x.holder ? (x.holder.me ? (x.holder.free ? ' · handed off by this computer' : ' · driven by this computer') : x.holder.free ? ` · handed off by ${h(x.holder.name)}, ready to continue` : x.holder.active ? ` · <span style="color:var(--amber)">${h(x.holder.name)} is driving it now</span>` : ` · ${h(x.holder.name)} went quiet ${ago(x.holder.at)}`) : ''}</span></span>
    <span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${x.localId && x.holder && x.holder.me && !x.holder.free ? `<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/project/${x.localId}">Open</a>` : `${x.localId ? '' : parentSel(x.key)}<button class="btn sm" data-act="sync-continue" data-key="${x.key}" ${!x.localId && !rw.length ? 'disabled' : ''}>Continue here</button>`}</span></div>`).join('') : '<span class="muted small">Nothing yet. Turn on Sync in a project (its Sync tab) to save it here.</span>'}</section>` : ''}
  <section class="pn col" style="border-color:rgba(255,196,107,.3);max-width:860px"><span class="lb" style="color:var(--amber)">GOOD TO KNOW</span><ul class="small" style="margin:0;padding-left:18px;line-height:1.7"><li>One computer drives a project at a time. Continuing on a new computer takes over from the old one.</li><li>Sign in to your AIs (Claude Code, Codex and others) once on each computer. Keys and passwords never sync.</li><li>Files are copied, never deleted, so nothing is lost if two computers disagree.</li></ul></section>`;
}

// ---------- workers & runs ----------
async function vWorkers() {
  const { runs } = await api('/api/runs');
  const active = runs.filter((r) => ['running', 'queued'].includes(r.status));
  const rest = runs.filter((r) => !['running', 'queued'].includes(r.status)).slice(0, 60);
  return `<h1 class="h1">Workers</h1>
  <section class="pn col"><span class="lb okc">ACTIVE NOW · ${active.length}</span>${active.length ? active.map((r) => `<div class="card"><div class="spread"><span style="font-weight:500">${h(r.title)}</span>${statusTag(r.status)}</div><span class="mono small" style="color:var(--mut)">${h(ENG[r.engine])} · started ${ago(r.startedAt || r.createdAt)}</span><div style="display:flex;gap:8px"><a href="#/run/${r.id}" class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none">Watch live</a><button class="btn-danger" data-act="run-stop" data-id="${r.id}">Stop</button></div></div>`).join('') : '<span class="muted small">Nothing running right now.</span>'}</section>
  <section class="pn col"><span class="lb">RECENT RUNS</span>${rest.length ? `<div class="tablewrap"><table><thead><tr><th>RUN</th><th>ENGINE</th><th>STATUS</th><th>TIME</th></tr></thead><tbody>${rest.map((r) => `<tr><td><a href="#/run/${r.id}">${h(r.title)}</a></td><td>${h(ENG[r.engine])}</td><td>${statusTag(r.status)}</td><td class="mono small">${dur(r.durationMs)} · ${ago(r.createdAt)}</td></tr>`).join('')}</tbody></table></div>` : '<span class="muted small">No runs yet.</span>'}</section>`;
}

async function vRun(id) {
  const { run, log } = await api('/api/runs/' + id);
  const live = ['running', 'queued'].includes(run.status);
  return `<div><a href="#/workers" class="chip" style="display:inline-flex;align-items:center;text-decoration:none">← Workers</a></div>
  <section class="pn col"><div class="spread"><span class="hd" style="font-size:20px">${h(run.title)}</span>${statusTag(run.status)}</div>
  ${run.control ? `<div class="ctlbar"><b>\u{1F5A5} Computer control${['running', 'queued'].includes(run.status) ? ' is ON' : ' was used'}</b><span class="small">${['running', 'queued'].includes(run.status) ? 'This engine can see the screen and use the mouse and keyboard. Press Stop to end it right away.' : 'Every action is in the log below.'}</span></div>` : ''}
  <span class="mono small" style="color:var(--mut)">${h(run.engineName || ENG[run.engine])} \u00b7 ${h(run.cwd)} · ${dur(run.durationMs)}${run.usage.input || run.usage.output ? ` · ${fmtN(run.usage.input)} in / ${fmtN(run.usage.output)} out tokens` : ''}</span>
  ${run.error ? `<div class="err">${h(run.error)}</div>` : ''}
  ${live ? `<div><button class="btn-danger" data-act="run-stop" data-id="${run.id}">Stop</button></div>` : ''}
  <span class="lb">${live ? 'LIVE LOG' : 'LOG'}</span><div class="log" id="log-${run.id}">${h(log.join('\n'))}</div>
  ${run.summary ? `<span class="lb">FINAL REPLY</span><pre class="note">${h(run.summary)}</pre>` : ''}</section>`;
}

// ---------- reports, usage, playbook ----------
async function vReports(pid) {
  const [{ runs }, { projects }] = await Promise.all([api('/api/runs'), api('/api/projects')]);
  const done = runs.filter((r) => r.taskId && r.endedAt && (!pid || r.projectId === pid));
  return `<h1 class="h1">Reports</h1><div class="tabs"><a href="#/reports" class="chip${!pid ? ' on' : ''}" style="display:inline-flex;align-items:center;text-decoration:none">All</a>${projects.map((p) => `<a href="#/reports/${p.id}" class="chip${pid === p.id ? ' on' : ''}" style="display:inline-flex;align-items:center;text-decoration:none">${h(p.name)}</a>`).join('')}</div>
  ${done.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(340px,1fr))">${done.map((r) => `<section class="pn col" style="gap:8px"><div class="spread">${statusTag(r.status)}<span class="mono small" style="color:var(--mut)">${ago(r.endedAt)} · ${dur(r.durationMs)}</span></div><span class="hd" style="font-size:17px">${h(r.title)}</span><span class="muted small">${h((r.summary || r.error || 'No summary.').slice(0, 420))}</span><a href="#/run/${r.id}" class="small">Open full log</a></section>`).join('')}</div>` : `<div class="empty"><span class="muted">Reports appear here when tasks finish. Each one shows what the engine did, how long it took, and its final reply.</span></div>`}`;
}

const PAY = { plan: ['YOUR PLAN', 'var(--b)'], free: ['FREE TIER', 'var(--a)'], local: ['FREE · ON THIS COMPUTER', 'var(--a)'], paid: ['PAY PER USE', 'var(--amber)'], cloud: ['CLOUD GPU', 'var(--amber)'] };
const payTag = (p) => { const t = PAY[p] || PAY.paid; return `<span class="tag" style="color:${t[1]}">${t[0]}</span>`; };
// how each AI connects: an agent Milo installs and signs in, a key you paste, or a setup page
const AI_HOW = { 'Gemini CLI': { cli: 'gemini' }, 'Antigravity CLI': { cli: 'agy' }, 'Claude Code': { cli: 'claude' }, Codex: { cli: 'codex' }, 'Google AI Studio key': { key: 'google' }, Groq: { key: 'groq' }, Cerebras: { key: 'cerebras' }, Mistral: { key: 'mistral' }, OpenRouter: { key: 'openrouter' }, 'Grok (xAI)': { key: 'xai' }, DeepSeek: { key: 'deepseek' }, 'Kimi (Moonshot)': { key: 'moonshot' }, 'Meta Muse': { key: 'meta' }, Perplexity: { key: 'perplexity' }, 'Together AI': { key: 'together' }, 'Local models': { go: 'settings/local' } };
const MORE_AIS = [['Antigravity CLI', 'free', 'Free with any Google account (best free agent)'], ['Gemini CLI', 'plan', 'Google AI plan or a Gemini key'], ['Google AI Studio key', 'free', 'Gemini models, free tier'], ['Groq', 'free', 'Very fast, free tier'], ['Cerebras', 'free', 'Very fast, free tier'], ['Mistral', 'free', 'Free tier'], ['OpenRouter', 'free', 'Hundreds of models, some free'], ['Local models', 'local', 'Free, private, no limits'], ['Claude Code', 'plan', 'Your Claude plan'], ['Codex', 'plan', 'Your ChatGPT plan'], ['Grok Build', 'plan', 'Your SuperGrok or X Premium+ plan (beta)'], ['Grok (xAI) key', 'paid', 'Pay per use'], ['DeepSeek', 'paid', 'Very cheap per use'], ['Kimi (Moonshot)', 'paid', 'Pay per use'], ['Meta Muse', 'paid', 'Pay per use'], ['Perplexity', 'paid', 'Search answers'], ['Together AI', 'paid', 'Open models, pay per use']];
// ---------- Hardware: how hard this computer is working, and what's using it ----------
const HW = { timer: 0 };
function hwBar(pct, tone) { const p = Math.max(0, Math.min(100, Math.round(pct || 0))); return `<div class="hwbar${p > 85 ? ' hot' : p > 65 ? ' warm' : ''}"><i style="width:${p}%"></i></div>`; }
// What's inside this computer: the chip (Apple M chips: performance, efficiency and graphics cores), each memory
// stick, and each physical drive (SSD, NVMe, hard drive, anything plugged in).
function hwInside(v) {
  if (!v) return '';
  const c = v.chip, r = v.ram, st = v.storage || [];
  const chip = c ? `<div class="pn col hwcard"><span class="lb okc">${c.apple ? 'CHIP' : 'PROCESSOR CHIP'}</span><b>${h(c.name)}</b>${c.model ? `<span class="muted small">${h(c.model)}</span>` : ''}<span class="small">${c.cores} cores${c.perf ? ` · ${c.perf} performance + ${c.eff} efficiency` : ''}${c.threads && c.threads !== c.cores ? ` · ${c.threads} threads` : ''}${c.ghz ? ` · up to ${c.ghz} GHz` : ''}</span>${c.gpuCores ? `<span class="small">${c.gpuCores}-core graphics, built into the chip</span>` : ''}</div>` : '';
  const ram = r && r.totalGB ? `<div class="pn col hwcard"><span class="lb okc">MEMORY (RAM)</span><b>${r.totalGB} GB${r.type ? ' ' + h(r.type) : ''}${r.speed ? ` · ${r.speed} MT/s` : ''}</b>${r.unified ? '<span class="muted small">Unified memory: shared by the processor and graphics, built into the chip (can’t be upgraded).</span>' : ''}${(r.modules || []).length ? `<span class="small">${r.modules.length} stick${r.modules.length === 1 ? '' : 's'}:</span>${r.modules.map((m) => `<span class="muted small">· ${m.gb} GB${m.maker && !/^unknown/i.test(m.maker) ? ' ' + h(m.maker) : ''}${m.part ? ' ' + h(m.part) : ''}${m.slot ? ` <span class="mono">(${h(m.slot)})</span>` : ''}</span>`).join('')}` : ''}</div>` : '';
  const sto = st.length ? `<div class="pn col hwcard" style="grid-column:span 2"><span class="lb okc">STORAGE · ${st.length} DRIVE${st.length === 1 ? '' : 'S'}</span>${st.map((d) => `<div class="spread small" style="gap:10px"><span><b>${h(d.name)}</b> <span class="tag">${h(d.type)}</span>${d.external ? ' <span class="xtag">PLUGGED IN</span>' : ''}</span><span class="mono" style="color:var(--mut)">${d.sizeGB >= 1000 ? (Math.round(d.sizeGB / 100) / 10) + ' TB' : Math.round(d.sizeGB) + ' GB'}${d.bus ? ' · ' + h(d.bus) : ''}${d.health ? ` · <span style="color:${d.health === 'Healthy' ? 'var(--a)' : '#FFC46B'}">${h(d.health)}</span>` : ''}</span></div>`).join('')}<span class="muted small">Physical drives. Free space per drive is under Drives.</span></div>` : '';
  return chip || ram || sto ? `<section class="hwgrid"><div class="col" style="grid-column:1/-1"><span class="lb">WHAT’S INSIDE</span></div>${chip}${ram}${sto}</section>` : '';
}
// Your other computers (when they share the Drive folder): how busy each one is, right now.
function hwNet() {
  const n = HW.net; if (!n || !n.devices || n.devices.length < 2) return HW.net && HW.net.on === false ? '' : '';
  const bar = (v) => v == null ? '' : hwBar(v);
  return `<section class="pn col" style="gap:10px"><span class="lb okc">ALL YOUR COMPUTERS</span><div class="hwgrid">${n.devices.map((d) => { const l = d.load || {}; return `<div class="pn col hwcard"><span class="spread"><b>${h(d.name)}${d.me ? ' (this one)' : ''}</b><span class="small ${d.online ? 'okc' : 'muted'}">${d.online ? '● on' : 'off'}</span></span><span class="muted small">${h(d.kind || '')}${l.chip ? ' · ' + h(l.chip) : ''}${l.memGB ? ` · ${Math.round(l.memGB)} GB` : ''}${l.gpuName ? ' · ' + h(l.gpuName) : ''}</span>${d.online && l.cpu != null ? `<span class="small">Processor ${l.cpu}%</span>${bar(l.cpu)}<span class="small">Memory ${l.mem}%</span>${bar(l.mem)}${l.gpu != null ? `<span class="small">Graphics ${l.gpu}%</span>${bar(l.gpu)}` : ''}` : ''}${(l.drives || []).length ? `<span class="muted small">${l.drives.map((x) => `${h(x.name)}: ${Math.round(x.freeGB)} GB free`).join(' · ')}</span>` : ''}${(d.ais || []).length ? `<span class="muted small">AIs: ${d.ais.slice(0, 5).map((a) => h(a.name)).join(', ')}</span>` : ''}${!d.me ? `<span class="muted small">${d.takesFromMe ? 'Takes work from this computer' : 'Doesn’t take work from this computer yet'}</span>` : ''}</div>`; }).join('')}</div></section>`;
}
function hwBody(x) {
  const g = x.gpu; const mem = x.memory; const ai = x.ai;
  const gpuPct = g && g.totalGB ? (g.usedGB / g.totalGB) * 100 : 0;
  const aiRows = ai === null ? '<span class="muted small">Milo’s own AI isn’t running right now.</span>' : !ai.length ? '<span class="muted small">No AI is loaded right now. One loads when you ask it something, and lets go after 30 minutes of quiet.</span>'
    : ai.map((m) => `<div class="spread small hwrow"><span><b>${h(m.model)}</b> <span class="muted">· ${m.gb} GB${m.gpuGB ? ` · ${m.gpuGB >= m.gb - 0.2 ? 'all on the graphics card (fast)' : `${m.gpuGB} GB on the graphics card, the rest in memory (slower)`}` : ' · in memory, not on the graphics card (slower)'}</span></span><button class="btn2 sm" data-act="hw-unload" data-v="${h(m.model)}">Free it up</button></div>`).join('');
  return `<section class="hwgrid">
    <div class="pn col hwcard"><span class="lb okc">PROCESSOR</span><span class="hwbig mono">${x.cpu.load}%</span>${hwBar(x.cpu.load)}<span class="muted small">${h(x.cpu.name)} · ${x.cpu.cores} cores</span></div>
    <div class="pn col hwcard"><span class="lb okc">MEMORY</span><span class="hwbig mono">${mem.usedGB} <small>of ${mem.totalGB} GB</small></span>${hwBar(mem.usedGB / mem.totalGB * 100)}<span class="muted small">Milo itself: ${mem.miloGB} GB</span></div>
    <div class="pn col hwcard"><span class="lb okc">GRAPHICS</span>${g ? (g.noLive ? `<span class="small"><b>${h(g.name)}</b>${g.vramGB ? ` · ${g.vramGB} GB` : ''}</span><span class="muted small">Live numbers need an NVIDIA card (or a Mac).</span>` : `<span class="hwbig mono">${g.util}%${g.tempC ? ` <small>${g.tempC}°C</small>` : ''}</span>${hwBar(g.util)}${g.totalGB ? `<span class="small">Graphics memory: ${g.usedGB} of ${g.totalGB} GB</span>${hwBar(gpuPct)}` : g.shared ? '<span class="muted small">Shares the computer’s memory.</span>' : ''}<span class="muted small">${h(g.name)}</span>`) : '<span class="muted small">No graphics card found.</span>'}</div>
    ${x.disk ? `<div class="pn col hwcard"><span class="lb okc">DISK</span><span class="hwbig mono">${x.disk.freeGB} <small>GB free</small></span>${hwBar((1 - x.disk.freeGB / x.disk.totalGB) * 100)}<span class="muted small">of ${x.disk.totalGB} GB, where your Milo folder is</span></div>` : ''}
  </section>
  ${(x.drives || []).length > 1 || (x.drives || []).some((d) => d.external) ? `<section class="pn col" style="gap:8px"><span class="lb okc">DRIVES</span>${x.drives.map((d) => `<div class="col" style="gap:4px"><div class="spread small"><span><b>${h(d.name)}</b>${d.external ? ' <span class="xtag">PLUGGED IN</span>' : ''}</span><span class="mono" style="color:var(--mut)">${d.freeGB} GB free of ${d.totalGB} GB</span></div>${hwBar((1 - d.freeGB / d.totalGB) * 100)}</div>`).join('')}</section>` : ''}
  ${hwInside(x.inside)}
  <section class="pn col" style="gap:8px"><span class="lb okc">MILO’S OWN AI IN MEMORY</span>${aiRows}<span class="muted small">Only AIs that are loaded use memory. Downloaded ones just take disk space until you use them.</span></section>
  ${g && g.apps && g.apps.length ? `<section class="pn col" style="gap:6px"><span class="lb">USING THE GRAPHICS CARD</span>${g.apps.map((a) => `<div class="spread small"><span>${h(a.name)}</span><span class="mono" style="color:var(--mut)">${a.gb == null ? '' : a.gb + ' GB'}</span></div>`).join('')}</section>` : ''}`;
}
// Where each of Milo's own AIs lives (which drive) and runs (which graphics card). Milo suggests better spots from what
// the computer is doing (Unreal on one card, a full drive) but never moves anything without a click. "Not now" hides an idea for 3 days.
const APL = { open: '', data: null, poll: null };
async function hwPlaceHtml() {
  let x; try { x = await api('/api/placement'); } catch { return ''; } APL.data = x;
  if (!x.models.length && !x.suggestions.length) return '';
  const G = x.gpus || [], D = x.drives || [];
  const gname = (id) => id === 'all' ? (G.length > 1 ? 'Any graphics card' : 'The graphics card') : id === 'cpu' ? 'Processor only' : ((G.find((g) => g.id === id) || {}).name || 'A card that isn’t in');
  const sug = x.suggestions.map((t) => `<div class="plsug${t.tone === 'warn' ? ' warn' : ''}"><div class="col" style="gap:3px;min-width:0;flex:1 1 260px"><b>${h(t.title)}</b><span class="muted small">${h(t.why)}</span></div><div class="row" style="gap:6px;flex-wrap:wrap">${t.act ? `<button class="btn sm" data-act="pl-do" data-id="${h(t.id)}">Do it</button>` : ''}${t.ask ? `<button class="btn2 sm" data-act="pl-ask" data-id="${h(t.id)}">Ask the orb why</button>` : ''}<button class="btn2 sm" data-act="pl-later" data-id="${h(t.id)}">Not now</button></div></div>`).join('');
  const cards = G.length > 1 ? `<div class="plgpus">${G.map((g) => `<div class="plgpu"><span class="lb okc">CARD ${g.index + 1}</span><b class="small">${h(g.name)}</b>${g.live ? `<span class="mono small">${g.util}% busy · ${g.usedGB} of ${g.totalGB} GB</span>${hwBar(g.usedGB / g.totalGB * 100)}` : `<span class="muted small">${g.totalGB ? g.totalGB + ' GB' : ''}</span>`}<span class="muted small">${g.apps.length ? 'Using it: ' + h([...new Set(g.apps.map((a) => a.name))].join(', ')) : 'Nothing heavy on it'}</span></div>`).join('')}</div>` : '';
  const row = (m) => { const op = APL.open === m.model;
    return `<div class="plrow"><div class="col" style="gap:2px;min-width:0;flex:1 1 220px"><b>${h(m.name)}</b><span class="muted small mono">${m.sizeGB} GB${m.loaded ? ' · in use now' : ''}</span></div>
      <span class="small plwhere">${svg('M4 7h16v10H4zM8 17v2M16 17v2')} ${h(m.drive)}${m.external ? ` <span class="xtag">${m.missing ? 'NOT PLUGGED IN' : 'PLUGGED IN'}</span>` : ''}</span>
      <span class="small plwhere">${svg('M5 7h14v10H5zM9 3v4M15 3v4M9 17v4M15 17v4')} ${h(gname(m.gpu))}</span>
      <button class="btn2 sm" data-act="pl-move" data-m="${h(m.model)}" aria-expanded="${op}">${op ? 'Close' : 'Move'}</button></div>
      ${op ? `<div class="plform"><label class="small col" style="gap:4px">Keep it on<select class="inp" id="plDrive">${D.map((d) => `<option value="${h(d.root)}"${d.root === m.driveRoot ? ' selected' : ''}>${h(d.name)}${d.external ? ' (plugged in)' : ''} · ${d.freeGB} GB free</option>`).join('')}</select></label>
        <label class="small col" style="gap:4px">Run it on<select class="inp" id="plGpu">${['all', ...G.map((g) => g.id), 'cpu'].map((id) => `<option value="${h(id)}"${id === m.gpu ? ' selected' : ''}>${h(gname(id))}</option>`).join('')}</select></label>
        <label class="small row" style="gap:8px;align-items:center"><input type="checkbox" id="plFree"> Remove the old copy after it’s moved (frees ${m.sizeGB} GB on ${h(m.drive)})</label>
        <span class="muted small">Plugged-in drives work the same; the AI just takes a few seconds longer to wake up. If you unplug the drive, the AI waits until it’s back. “Processor only” is slower but leaves every graphics card free.</span>
        <div class="row" style="gap:8px"><button class="btn sm" data-act="pl-go" data-m="${h(m.model)}">Move it</button><button class="btn2 sm" data-act="pl-move" data-m="${h(m.model)}">Cancel</button></div></div>` : ''}`; };
  const j = x.job;
  return `<section class="pn col" style="gap:10px"><div class="spread"><span class="lb okc">WHERE YOUR AIS LIVE AND RUN</span><button type="button" class="btn2 sm" data-act="orb-about" data-v="AI placement">Ask the orb</button></div>
    <span class="muted small">Each of ${h(sysName())}’s own AIs is kept on a drive and runs on a graphics card. Move one any time, to an external drive or a second graphics card. ${h(sysName())} suggests better spots when it sees one, but never moves anything without your click.</span>
    ${j && (!j.done || Date.now() - (APL.jobSeen || 0) < 15000) ? `<div class="pljob col" style="gap:6px"><span class="small">${h(j.error || j.msg)}</span>${j.done ? '' : hwBar(j.pct)}</div>` : ''}
    ${sug ? `<div class="col" style="gap:8px"><span class="lb" style="color:var(--amber)">IDEAS · ${x.suggestions.length}</span>${sug}</div>` : ''}
    ${cards}<div class="col" style="gap:0">${x.models.map(row).join('')}</div></section>`;
}
async function plRefresh() { const el = document.getElementById('hwPlace'); if (el) el.innerHTML = await hwPlaceHtml(); }
function plWatch() { clearInterval(APL.poll); APL.poll = setInterval(async () => { if (route()[0] !== 'hardware') { clearInterval(APL.poll); return; } let r; try { r = await api('/api/placement/job'); } catch { return; } const j = r.job; if (!j) return;
  if (j.done) { clearInterval(APL.poll); APL.jobSeen = Date.now(); APL.open = ''; toast(j.error || j.msg, 8000); } await plRefresh(); }, 1500); }
async function plMove(model, body) { try { await api('/api/placement/move', { method: 'POST', body: { model, ...body } }); APL.open = ''; await plRefresh(); plWatch(); } catch (e) { toast(e.message); } }
async function vHardware(devId) {
  let x, n = null;
  try { [x, n] = await Promise.all([api('/api/hardware'), REMOTE ? null : api('/api/network').catch(() => null)]); } catch (e) { return `<div class="pn err">${h(e.message)}</div>`; }
  HW.net = n; const devs = (n && n.devices) || []; const me = devs.find((d) => d.me);
  const tabs = devs.length > 1 ? `<div class="wftabs hwtabs" role="tablist">${devs.map((d) => { const lim = d.online ? hwLimits(d.me ? n.load : d.load) : []; const on = d.me ? !devId || devId === d.id : devId === d.id; return `<a class="chip${on ? ' on' : ''}" href="#/hardware/${d.me ? '' : d.id}" role="tab" aria-selected="${on}">${lim.length ? `<span class="hwwarn" title="${h(lim.map((y) => y[0] + ' ' + y[1]).join(', '))}">${svg('M12 3l10 18H2zM12 10v5M12 18h.01')}</span>` : `<i class="hwdot${d.online ? ' on' : ''}"></i>`}${h(d.name)}${d.me ? ' (this one)' : ''}</a>`; }).join('')}</div>` : '';
  const other = devId && devs.find((d) => d.id === devId && !d.me);
  clearInterval(HW.timer);
  if (other) {
    HW.timer = setInterval(async () => { if (route()[0] !== 'hardware' || route()[1] !== devId) { clearInterval(HW.timer); return; } try { HW.net = await api('/api/network'); const el = document.getElementById('hwLive'); const d2 = HW.net.devices.find((d) => d.id === devId); if (el && d2) el.innerHTML = hwOther(d2); } catch {} }, 10000);
    return `<div class="spread"><div><h1 class="h1">Hardware</h1><span class="muted small">Your computers. Updates every few seconds.</span></div></div>${tabs}<div id="hwLive" class="col" style="gap:14px">${hwOther(other)}</div>`;
  }
  HW.timer = setInterval(async () => { if (route()[0] !== 'hardware' || route()[1]) { clearInterval(HW.timer); return; } try { HW.n = (HW.n || 0) + 1; if (HW.n % 5 === 0) HW.net = await api('/api/network').catch(() => HW.net); const y = await api('/api/hardware'); const el = document.getElementById('hwLive'); if (el) el.innerHTML = hwLimitNote(me ? { ...me, load: HW.net && HW.net.load } : null) + hwBody(y); } catch {} }, 3000);
  return `<div class="spread"><div><h1 class="h1">Hardware</h1><span class="muted small">${h(x.computer)}, live. Updates every few seconds.${REMOTE ? ' This is the computer your phone is connected to; switch computers in Settings › Your Milos.' : ''}</span></div></div>${tabs}
    <div id="hwLive" class="col" style="gap:14px">${hwLimitNote(me ? { ...me, load: n.load } : null)}${hwBody(x)}</div>${REMOTE ? '' : `<div id="hwPlace">${await hwPlaceHtml()}</div>`}`;
}
// What's close to its limit on a computer, in plain words, and what you can do about it.
function hwLimitNote(d) {
  const lim = d && hwLimits(d.load); if (!lim || !lim.length) return '';
  return `<section class="pn col hwlimit" style="gap:6px"><span class="lb" style="color:#FFC46B">${svg('M12 3l10 18H2zM12 10v5M12 18h.01')} ${h(d.name)} IS CLOSE TO ITS LIMITS</span>${lim.map(([k, v]) => `<span class="small"><b>${h(k)}</b>: ${h(v)}</span>`).join('')}<span class="muted small">Give it fewer steps at once, send some to another computer (the pencil next to COMPUTER on a workflow step), pause a workflow, or free up Milo’s own AI below.</span></section>`;
}
function hwOther(d) {
  const l = d.load || {}; const bar = (v) => v == null ? '' : hwBar(v);
  if (!d.online) return `<section class="pn col"><b>${h(d.name)} is off</b><span class="muted small">Last seen ${ago(d.lastSeen)}. Turn it on with ${h(sysName())} running to see it here.</span></section>`;
  return `${hwLimitNote(d)}<section class="hwgrid">
    <div class="pn col hwcard"><span class="lb okc">PROCESSOR</span><span class="hwbig mono">${l.cpu ?? '–'}%</span>${bar(l.cpu)}<span class="muted small">${h(l.chip || '')}${l.cores ? ' · ' + l.cores + ' cores' : ''}</span></div>
    <div class="pn col hwcard"><span class="lb okc">MEMORY</span><span class="hwbig mono">${l.mem ?? '–'}%</span>${bar(l.mem)}<span class="muted small">${l.memGB ? Math.round(l.memGB) + ' GB' : ''}</span></div>
    <div class="pn col hwcard"><span class="lb okc">GRAPHICS</span>${l.gpu != null ? `<span class="hwbig mono">${l.gpu}%</span>${bar(l.gpu)}` : ''}<span class="muted small">${h(l.gpuName || 'Built-in graphics')}${l.gpuGB ? ` · ${l.gpuGB} GB` : ''}</span></div></section>
    ${(l.drives || []).length ? `<section class="pn col" style="gap:8px"><span class="lb okc">DRIVES</span>${l.drives.map((x) => `<div class="col" style="gap:4px"><div class="spread small"><span><b>${h(x.name)}</b>${x.external ? ' <span class="xtag">PLUGGED IN</span>' : ''}</span><span class="mono" style="color:var(--mut)">${Math.round(x.freeGB)} GB free of ${Math.round(x.totalGB)}</span></div>${hwBar((1 - x.freeGB / x.totalGB) * 100)}</div>`).join('')}</section>` : ''}
    <section class="pn col" style="gap:6px"><span class="lb okc">ON IT</span><span class="small">${(d.ais || []).length ? 'AIs: ' + d.ais.map((a) => h(a.name)).join(', ') : 'No AIs connected.'}</span><span class="small">${d.takesFromMe ? 'Takes work from this computer.' : 'Doesn’t take work from this computer yet (turn it on there, in Settings › Sync & devices).'}${d.jobs ? ` Working on ${d.jobs} step${d.jobs === 1 ? '' : 's'} for you right now.` : ''}</span><span class="muted small">${h(d.kind || '')}${d.version ? ' · Milo ' + h(d.version) : ''} · updated ${ago(d.lastSeen)}</span></section>`;
}
async function vUsage() {
  const u = await api('/api/usage');
  const maxP = Math.max(1, ...u.byProject.map((x) => x.minutes));
  const cloudSpent = u.cloud.reduce((n, c) => n + (c.spent || 0) + (c.costUsd || 0), 0);
  const COLORS = ['var(--a)', 'var(--b)', '#FFC46B', '#C3A6FF', '#FF8A7A', '#7CE0FF', '#B6FF5C', '#FF7AC6'];
  const have = new Set([...u.engines, ...u.idle].map((e) => e.name.split(' · ')[0].toLowerCase()));
  const projOpts = SB.projects.filter((p) => p.kind !== 'workflow');
  return `<h1 class="h1">Usage</h1>${projOpts.length ? `<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><span class="small">See the full usage report for</span><select id="usageProj" class="inp" style="width:auto;min-height:36px">${projOpts.map((p) => `<option value="${p.id}">${h(p.name)}</option>`).join('')}</select><button class="btn2 sm" data-act="usage-proj">Show report</button></div>` : ''}
  <section class="pn col" style="gap:6px"><span class="lb">LAST ${u.days} DAYS · WHAT ${h(sysName().toUpperCase())} RAN</span><span class="muted small">Every run your AIs did for you: how many, how long, tokens, and money where the service reports it. Local models are free and have no limits. Claude and ChatGPT plans don’t share how much of your limit is left with other apps, so ${h(sysName())} shows what it ran.</span></section>
  <div class="ustat">${[['Runs', u.total.runs], ['Time worked', dur(u.total.minutes * 60000)], ['Tokens', fmtN(u.total.tokens)], ['Spent (API keys)', usd(u.total.costUsd)], ['Cloud GPU spent', usd(cloudSpent)]].map(([a, b]) => `<div><span class="lb">${a}</span><b>${b}</b></div>`).join('')}</div>
  ${u.engines.length ? `<section class="pn col" style="gap:10px"><span class="lb">WHO DID THE WORK</span><span class="muted small">Each colour is one AI’s share of the runs. It’s not a limit or a battery.</span>
    <div class="ustack">${u.engines.map((e, i) => `<i style="width:${Math.max(e.share, 1)}%;background:${COLORS[i % COLORS.length]}" title="${h(e.name)}: ${e.share}%"></i>`).join('')}</div>
    <div class="ulegend">${u.engines.map((e, i) => `<span><i style="background:${COLORS[i % COLORS.length]}"></i>${h(e.name)} <b class="mono">${e.share}%</b></span>`).join('')}</div></section>
  <div class="grid">${u.engines.map((e) => `<section class="pn col" style="gap:8px"><div class="spread"><span class="hd" style="font-size:17px">${h(e.name)}</span>${payTag(e.pay)}</div><span class="muted small">${h(e.plan)}</span>
    <span class="mono" style="font-size:28px;color:var(--a)">${e.runs} <span style="font-size:13px;color:var(--mut)">RUNS</span></span>
    <span class="mono small">${e.done} done · ${e.failed} failed · ${dur(e.minutes * 60000)}</span>
    <span class="mono small" style="color:var(--mut)">${fmtN(e.input)} tokens in · ${fmtN(e.output)} out</span>
    <span class="mono small" style="${e.pay === 'local' || e.pay === 'free' ? 'color:var(--a)' : ''}">${e.pay === 'local' ? 'Cost: free, no limits' : e.pay === 'plan' ? 'Cost: included in your plan' : e.costUsd ? 'Spent: ' + usd(e.costUsd) + ' (as reported)' : e.pay === 'free' ? 'Cost: free tier' : 'Spent: not reported'}</span></section>`).join('')}</div>`
  : `<div class="empty"><span class="muted">No usage yet. Run a task or a chat and it shows up here.</span></div>`}
  ${u.idle.length ? `<section class="pn col" style="gap:8px"><span class="lb">CONNECTED, NOT USED YET</span><div class="tabs">${u.idle.map((e) => `<span class="chip" style="cursor:default;display:inline-flex;gap:8px;align-items:center">${h(e.name)} ${payTag(e.pay)}</span>`).join('')}</div></section>` : ''}
  <section class="pn col" style="gap:10px"><div class="spread"><span class="lb">CLOUD GPU</span><a class="small" href="#/settings/cloud">Cloud GPU settings →</a></div>
    ${u.cloud.length ? u.cloud.map((c) => `<div class="spread" style="padding:10px 0;border-top:1px solid color-mix(in srgb,var(--a) 8%,transparent)"><span style="min-width:0;flex:1 1 240px"><b>${h(c.name)}</b> ${c.stopped ? '<span class="tag okc">✓ STOPPED</span>' : '<span class="tag" style="color:var(--amber)">● IN USE</span>'}<br><span class="mono small" style="color:var(--mut)">${c.hourly ? usd(c.hourly) + '/hour · ' : ''}${c.hoursMonth} h this month · ${c.hours} h total${c.lastUsed ? ' · last used ' + ago(new Date(c.lastUsed).toISOString()) : ''}</span></span>
      <span style="display:flex;gap:12px;align-items:center"><span class="mono" style="font-size:20px;color:var(--a)" title="Estimated from when ${h(sysName())} used it">${usd(c.spent + c.costUsd)}</span><span class="mono small" style="color:var(--mut)">TOTAL SPENT</span>${c.stopped ? '' : `<button class="btn2 sm" data-act="cloud-stopped" data-id="${c.id}" title="Tick this after you stop the server on the provider’s site">I stopped it</button>`}</span></div>`).join('') + `<span class="muted small">Rented servers are estimated from when ${h(sysName())} used them, at the hourly price you entered. Your provider’s bill is the final word. Tick “I stopped it” after stopping a server so the clock stops here too.</span>`
    : `<span class="muted small">No cloud GPU connected. Rent a graphics card by the hour (RunPod, Vast.ai) or use a pay-per-use GPU cloud, and its cost shows up here.</span>`}</section>
  <section class="pn col" style="gap:10px"><div class="spread"><span class="lb">MORE AIS YOU CAN ADD</span><a class="small" href="#/settings/engines">Add one →</a></div><div class="aicat">${MORE_AIS.filter(([n]) => !have.has(n.toLowerCase().split(' (')[0])).map(([n, pay, w]) => `<a href="#/settings/${pay === 'local' ? 'local' : 'engines'}" class="aicard"><b>${h(n)}</b><span class="muted small">${h(w)}</span>${payTag(pay)}</a>`).join('')}</div></section>
  ${u.byProject.length ? `<section class="pn col"><span class="lb">TIME BY PROJECT</span>${u.byProject.map((x) => `<div class="col" style="gap:6px"><div class="spread small"><span>${h(x.name)}</span><span class="mono">${dur(x.minutes * 60000)}</span></div><div class="bar"><div style="width:${x.minutes / maxP * 100}%"></div></div></div>`).join('')}</section>` : ''}`;
}

async function vPlaybook() {
  const pb = await api('/api/playbook');
  const head = `<h1 class="h1">Playbook</h1>
  <section class="pn col" style="gap:10px"><span class="lb okc">WHAT THE PLAYBOOK IS</span>
    <span>${h(sysName())}’s report card on your AIs. Every time an AI does a project step, ${h(sysName())} notes what kind of job it was, whether the AI finished it first time, how long it took and what it cost. Over time it learns which of <i>your</i> AIs is best at each kind of job.</span>
    <div class="pbhow"><div><b>1 · Watches</b><span class="muted small">Every step: code, writing, research, design, numbers, planning.</span></div><div><b>2 · Scores</b><span class="muted small">Finished first time, speed, cost, for each AI and each kind of job.</span></div><div><b>3 · Suggests</b><span class="muted small">Who to put on upcoming steps. Nothing changes until you press Apply.</span></div></div>
    <span class="mono small" style="color:var(--mut)">LEARNED FROM ${pb.learned} STEP RUN${pb.learned === 1 ? '' : 'S'}</span></section>`;
  if (!pb.learned) return head + `<div class="empty"><span class="hd" style="font-size:18px">Nothing to learn from yet</span><span class="muted small">Run a few project steps with different AIs. After two runs of a kind of job, the Playbook starts picking winners.</span><a href="#/projects" class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none">Go to projects</a></div>`;
  return head + `
  ${pb.tips.length ? `<section class="pn col" style="gap:10px"><span class="lb" style="color:var(--amber)">SUGGESTIONS · ${pb.tips.length}</span>${pb.tips.map((t, i) => `<div class="spread" style="padding:10px 0;border-top:1px solid color-mix(in srgb,var(--a) 8%,transparent)"><span style="min-width:0;flex:1 1 300px"><b>${h(t.project)} · ${h(t.step)}</b><br><span class="small">Switch from ${h(t.from)} to <b>${h(t.toName)}</b>. <span class="muted">${h(t.why)}</span></span></span><span style="display:flex;gap:8px"><button class="btn sm" data-act="pb-apply" data-p="${t.projectId}" data-t="${t.taskId}" data-v="${h(t.to)}">Apply</button><a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/project/${t.projectId}">Open</a></span></div>`).join('')}</section>` : `<section class="pn"><span class="muted small">No suggestions right now: your upcoming steps already use the AI that does that kind of job best.</span></section>`}
  <section class="pn col" style="gap:4px"><span class="lb okc">BEST AI FOR EACH KIND OF JOB</span>
    <div class="pbrow pbh"><span>JOB</span><span>BEST AT IT</span><span>FIRST TIME</span><span>AVG TIME</span><span>FREE PICK</span></div>
    ${pb.jobs.map((j) => `<div class="pbrow"><span><b>${h(j.name)}</b><br><span class="mono small" style="color:var(--mut)">${j.runs} run${j.runs === 1 ? '' : 's'}</span></span><span>${j.best ? `<b>${h(j.best.name)}</b>` : '<span class="muted small">Needs 2+ runs</span>'}</span><span class="mono">${j.best ? j.best.rate + '%' : '—'}</span><span class="mono">${j.best ? dur(j.best.avgMin * 60000) : '—'}</span><span class="small">${j.budget ? `${h(j.budget.name)} <span class="mono">${j.budget.rate}%</span>` : '<span class="muted">—</span>'}</span></div>`).join('')}</section>
  <section class="col" style="gap:10px"><span class="lb">REPORT CARD FOR EACH AI</span><div class="grid">${pb.cards.map((e) => `<section class="pn col" style="gap:8px"><div class="spread"><span class="hd" style="font-size:17px">${h(e.name)}</span>${payTag(e.pay)}</div><span class="mono" style="font-size:28px;color:var(--a)">${e.rate}% <span style="font-size:13px;color:var(--mut)">FINISHED FIRST TIME</span></span><span class="mono small" style="color:var(--mut)">${e.runs} step runs · ${e.failed} failed · avg ${dur(e.avgMin * 60000)}${e.avgCost ? ' · avg ' + usd(e.avgCost) : ''}</span>${e.bestAt.length ? `<span class="small">Best at: <b>${e.bestAt.map(h).join(', ')}</b></span>` : '<span class="muted small">Not the top pick for any job yet.</span>'}</section>`).join('')}</div></section>`;
}

// ---------- settings: permissions overview, connectors, devices ----------
async function permOverview(pr) {
  const [f, e, ph] = await Promise.all([api('/api/folders').catch(() => ({ folders: [] })), engineChoices().catch(() => ({})), S.user.role === 'admin' && !REMOTE ? api('/api/phone').catch(() => null) : null]);
  const rw = (f.folders || []).filter((x) => x.access === 'rw').length, ro = (f.folders || []).filter((x) => x.access === 'ro').length;
  const ctl = e.control || {};
  const row = (name, what, state, tone, where) => `<div class="prow"><span><b>${name}</b><br><span class="muted small">${what}</span></span><span class="tag" style="color:${tone}">${state}</span>${where ? `<a class="small" href="#/${where}">Change</a>` : '<span class="small muted">Always</span>'}</div>`;
  const web = (pr.perms || {}).web || 'ask';
  return `<section class="pn col" style="gap:4px"><span class="lb okc">WHAT ${h(sysName().toUpperCase())} IS ALLOWED TO DO</span><span class="muted small" style="margin-bottom:6px">One place to see every permission. The bottom ones are built-in safety rules: ${h(sysName())} always asks you first.</span>
    ${row('Search and read the web', 'For local models, cloud GPUs and API-key AIs. Pages it reads are saved to Milo/Research.', web === 'on' ? 'ALWAYS ALLOWED' : web === 'off' ? 'OFF' : 'ASKS EACH TIME', web === 'off' ? 'var(--mut)' : 'var(--a)', 'settings/web')}
    ${row('Your folders', 'AIs only work inside project folders you add.', `${rw} CAN CHANGE · ${ro} READ ONLY`, 'var(--a)', 'settings/files')}
    ${row('See your screen', 'Only while you share it with the orb, and only sent to your AI when you ask.', 'ONLY WHEN YOU SHARE', 'var(--a)', 'settings/voice')}
    ${row('Hear you', 'Only while you talk to it (Talk mode, the mic button, or holding the shortcut).', 'ONLY WHEN YOU TALK', 'var(--a)', 'settings/voice')}
    ${row('Use the mouse and keyboard', 'Lets Claude Code, Codex and Gemini CLI control the computer when a step allows it.', ctl.enabled && ctl.ready ? 'ON' : 'OFF', ctl.enabled ? 'var(--amber)' : 'var(--mut)', S.user.role === 'admin' && !REMOTE ? 'settings/control' : '')}
    ${ph ? row('Your phone', 'Paired phones can run everything here through an encrypted link.', ph.enabled ? `ON · ${ph.devices.length} PHONE${ph.devices.length === 1 ? '' : 'S'}` : 'OFF', ph.enabled ? 'var(--a)' : 'var(--mut)', 'settings/phone') : ''}
    ${row('Work in your accounts', 'GitHub, Vercel, Supabase, Stripe and more, through the AIs you connect them to.', 'ONLY WHAT YOU CONNECT', 'var(--a)', 'settings/connectors')}
    ${row('Run on its own', 'Start the next step when one finishes, and run routines on schedule.', 'YOUR CHOICE PER PROJECT', 'var(--a)', 'settings/guard')}
    <span class="lb" style="margin-top:10px;color:var(--amber)">ALWAYS ASKS YOU FIRST</span>
    ${row('Delete, move or overwrite your files', '', 'ASKS FIRST', 'var(--amber)', '')}
    ${row('Spend money past your caps', 'Set caps per project and in Guardrails.', 'ASKS FIRST', 'var(--amber)', '')}
    ${row('Put something live or publish it', '', 'ASKS FIRST', 'var(--amber)', '')}
    ${row('Send messages or emails as you', '', 'ASKS FIRST', 'var(--amber)', '')}
    ${row('Share anything outside this computer', 'Keys, passwords and your files never leave unless you turn on Drive sync or connect a service.', 'NEVER WITHOUT YOU', 'var(--amber)', '')}</section>`;
}
async function connectorsHtml() {
  const [e, sy, cn] = await Promise.all([engineChoices(), api('/api/sync').catch(() => ({})), S.user.role === 'admin' && !REMOTE ? api('/api/connections').catch(() => null) : null]);
  const g = e.git || {};
  const card = (name, what, state, on, btns) => `<div class="card concard${on ? ' on' : ''}"><div class="spread"><span class="hd" style="font-size:17px">${name}</span><span class="tag" style="color:${on ? 'var(--a)' : 'var(--mut)'}">${state}</span></div><span class="muted small">${what}</span><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto">${btns}</div></div>`;
  const link = (to, l, primary) => `<a class="${primary ? 'btn' : 'btn2'} sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/${to}">${l}</a>`;
  const preset = (key) => cn && cn.presets.find((x) => x.key === key);
  const mcp = (key, name, what) => { const x = preset(key); const on = !!(x && x.added); return card(name, what, on ? '✓ CONNECTED' : 'NOT CONNECTED', on, cn ? (on ? link('settings/connections', 'Manage') : `<button class="btn sm" data-act="conn-add" data-v="${key}" ${cn.ais.length ? '' : 'disabled title="Install Claude Code, Codex or Gemini CLI first"'}>Connect</button>${x && (x.google || x.key === 'slack') ? zapAlt(cn.presets.some((z) => z.key === 'zapier' && z.added)) : ''}`) : '<span class="muted small">Connect it on the computer, as the admin.</span>'); };
  return `<section class="pn col" style="gap:6px"><span class="lb okc">CONNECTORS</span><span class="muted small">Your accounts and apps that ${h(sysName())}’s AIs can work in. Each one signs in with that service’s own sign-in, so ${h(sysName())} never sees your passwords. AIs still ask before anything risky (going live, spending, deleting).</span></section>
  <span class="lb">YOUR CODE AND FILES</span><div class="grid">
    ${card('GitHub', 'Saves every project as a repo, so your code is backed up and has a history. Needed to push and to bring repos in.', g.ghUser ? '✓ ' + h(g.ghUser) : g.gh ? 'NOT SIGNED IN' : 'NOT INSTALLED', !!g.ghUser, (g.gh && !g.ghUser && !REMOTE ? '<button class="btn sm" data-act="tool-login" data-v="gh">Sign in to GitHub</button>' : '') + link('settings/repos', g.ghUser ? 'Your repos' : 'Set up', !g.gh))}
    ${card('Google Drive', 'Backs up projects and lets you continue them on another computer. Uses Google Drive for desktop.', sy.root ? '✓ SYNCING' : 'NOT SET UP', !!sy.root, link('settings/sync', sy.root ? 'Manage' : 'Set up', !sy.root))}
    ${card('Your Milo folder', 'Projects, Inbox, Research and Migrations on this computer.', (S.user.prefs || {}).home ? '✓ READY' : 'NOT SET UP', !!(S.user.prefs || {}).home, link('settings/web', 'Manage'))}
  </div>
  <span class="lb">BUILD AND RUN YOUR APPS</span><div class="grid">
    ${mcp('vercel', 'Vercel', 'Deploy sites, read build logs and set environment settings.')}
    ${mcp('supabase', 'Supabase', 'Databases, tables, sign-ins and storage.')}
    ${mcp('stripe', 'Stripe', 'Payments, customers and products. Sales numbers also show in each project’s Live numbers tab.')}
    ${mcp('browser', 'Web browser', 'The AI opens websites, clicks and fills in forms in its own browser.')}
  </div>
  <span class="lb">EMAIL, CALENDAR AND CHAT</span><div class="grid">
    ${mcp('gmail', 'Gmail', 'Ask “what came in today?”, find emails, and draft replies for your OK.')}${mcp('gcal', 'Google Calendar', 'Ask “what’s on tomorrow?” and add events.')}${mcp('slack', 'Slack', 'Read channels and draft messages for your OK.')}
  </div>
  <details class="pn"><summary class="small">How to set up Gmail, Calendar and Slack</summary><ol class="steps small"><li><b>Google (Gmail and Calendar):</b> open <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer">Google Cloud console</a> and use “Personal mode onboarding”. It makes the project, turns on Gmail and Calendar, and gives you a client ID. Then press Connect here and sign in with Google when your AI asks.</li><li><b>Slack:</b> create a Slack app for your workspace, turn on MCP under Agents & AI Apps, then press Connect here and sign in to Slack.</li><li>Milo always asks before sending an email, an invite or a message as you.</li></ol></details>
  <span class="lb">DESIGN, DOCS AND MEDIA</span><div class="grid">
    ${mcp('figma', 'Figma', 'Build from your Figma designs.')}${mcp('notion', 'Notion', 'Read and write your Notion pages.')}${mcp('linear', 'Linear', 'Read and update your issues.')}
    ${mcp('higgsfield', 'Higgsfield', 'AI images and video.')}${mcp('tripo', 'Tripo 3D', 'Words or pictures into 3D models.')}${mcp('blender', 'Blender', 'Build 3D scenes.')}
  </div>
  ${cn ? connMoreHtml(cn) : ''}
  <section class="pn col" style="gap:6px"><span class="lb">ANYTHING ELSE</span><span class="muted small">Most apps now offer an “MCP server” (look for “connect to Claude”). Add any of them by its address.</span><div>${S.user.role === 'admin' && !REMOTE ? link('settings/connections', 'Add any MCP server', true) : ''}</div></section>`;
}
const FEATURED = new Set(['vercel', 'supabase', 'stripe', 'browser', 'figma', 'notion', 'linear', 'higgsfield', 'tripo', 'blender', 'gmail', 'gcal', 'slack']);
function connMoreHtml(cn) {
  const more = cn.presets.filter((x) => !FEATURED.has(x.key));
  const zap = cn.presets.some((x) => x.key === 'zapier' && x.added);
  const cats = [...new Set(more.map((x) => x.cat).filter(Boolean))];
  const badge = (x) => x.via === 'zapier' ? '<span class="tag" style="color:var(--amber)">THROUGH ZAPIER</span>' : x.google ? '<span class="tag" style="color:var(--b)">GOOGLE SETUP</span>' : x.keyed ? '<span class="tag" style="color:var(--b)">API KEY</span>' : x.pasteUrl ? '<span class="tag" style="color:var(--b)">YOUR LINK</span>' : '<span class="tag okc">OFFICIAL</span>';
  const btn = (x) => x.added ? '<span class="tag okc">✓ CONNECTED</span>'
    : x.via === 'zapier' ? (zap ? `<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="https://mcp.zapier.com" target="_blank" rel="noopener noreferrer">Turn on in Zapier ↗</a>` : `<button class="btn2 sm" data-act="conn-key" data-v="zapier">Connect Zapier first</button>`)
    : x.keyed || x.pasteUrl ? `<button class="btn sm" data-act="conn-key" data-v="${x.key}" ${cn.ais.length ? '' : 'disabled'}>Connect</button>`
    : `<button class="btn sm" data-act="conn-add" data-v="${x.key}" ${cn.ais.length ? '' : 'disabled'}>Connect</button>${x.keyAlt ? `<button class="btn2 sm" data-act="conn-key" data-v="${x.key}">Use a key</button>` : ''}${x.google || x.key === 'slack' ? zapAlt(zap) : ''}`;
  return `<details class="pn connmore" ${S.connOpen ? 'open' : ''} data-act-toggle="conn-more"><summary><span class="lb">SHOW MORE · ${more.length} CONNECTORS</span><span class="muted small"> Outlook, Teams, Zoom, Dropbox, HubSpot, Salesforce, Shopify, QuickBooks, Canva, Asana, Resend and more</span></summary>
    <div class="col" style="gap:12px;margin-top:12px"><span class="muted small"><b>Official</b> ones connect with that company’s own sign-in. <b>Through Zapier</b> ones work after you connect Zapier once (free plan available) and turn the app on there. Milo still asks before sending, buying or posting anything.</span>
    <input class="inp" data-input="conn-search" placeholder="Search: email, invoices, shopify, meetings…">
    <div class="tabs"><button class="chip on" data-act="conn-cat" data-v="">All</button>${cats.map((c) => `<button class="chip" data-act="conn-cat" data-v="${h(c)}">${h(c)}</button>`).join('')}</div>
    <div class="grid" id="connGrid">${more.map((x) => `<div class="card concard${x.added ? ' on' : ''}" data-cat="${h(x.cat || '')}" data-text="${h((x.name + ' ' + x.what + ' ' + (x.cat || '')).toLowerCase())}"><div class="spread"><span class="hd" style="font-size:16px">${h(x.name)}</span>${badge(x)}</div><span class="muted small">${h(x.what)}</span><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto">${btn(x)}${x.site ? `<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="${h(x.site)}" target="_blank" rel="noopener noreferrer">About</a>` : ''}</div></div>`).join('')}</div></div></details>`;
}
function filterConns() {
  const q = ((document.querySelector('[data-input=conn-search]') || {}).value || '').toLowerCase().trim(); const cat = S.connCat || '';
  document.querySelectorAll('#connGrid .concard').forEach((el) => { el.style.display = (!cat || el.dataset.cat === cat) && (!q || q.split(/\s+/).every((w) => el.dataset.text.includes(w))) ? '' : 'none'; });
}
document.addEventListener('input', (ev) => { if (ev.target.dataset && ev.target.dataset.input === 'conn-search') filterConns(); });
document.addEventListener('toggle', (ev) => { if (ev.target.classList && ev.target.classList.contains('connmore')) S.connOpen = ev.target.open; }, true);
const DEV_ICON = { 'Windows PC': 'M3 5h18v11H3zM8 20h8M12 16v4', MacBook: 'M5 5h14v10H5zM2 18h20', 'Mac mini': 'M4 10h16v6H4zM7 13h2', iMac: 'M3 4h18v12H3zM9 20h6M12 16v4', 'Mac Studio': 'M5 8h14v10H5zM8 12h2', 'Mac Pro': 'M6 3h12v18H6z', Mac: 'M5 5h14v10H5zM2 18h20', 'Linux computer': 'M3 5h18v11H3zM8 20h8', phone: 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2', orb: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z' };
async function devicesHtml() {
  let d = null; try { d = await api('/api/devices'); } catch { return ''; }
  const nick = d.nicknames || {};
  const row = (icon, name, kind, state, tone, note, key) => { const nn = key && nick[key]; return `<div class="devrow"><span class="devico">${svg(DEV_ICON[icon] || DEV_ICON.Mac)}</span><span style="min-width:0;flex:1"><b>${h(nn || name)}</b> <span class="mono small" style="color:var(--mut)">${h(nn ? name + ' · ' + kind : kind)}</span><br><span class="muted small">${note}</span></span>${key ? `<button class="mh-ib" data-act="dev-nick" data-k="${h(key)}" data-v="${h(nn || name)}" title="Give it a nickname" aria-label="Nickname ${h(nn || name)}">${svg('M4 20h4L19 9l-4-4L4 16zM14 6l4 4')}</button>` : ''}<span class="tag" style="color:${tone}">${state}</span></div>`; };
  const comps = d.computers.length ? d.computers : [{ ...d.me, me: true, online: true, projects: [] }];
  const list = [
    ...comps.map((c) => row(c.kind, c.name, c.kind || '', c.me ? 'THIS COMPUTER' : c.online ? '● ONLINE' : 'OFFLINE', c.me || c.online ? 'var(--a)' : 'var(--mut)', c.me ? 'You’re using it now. Your AIs run here.' : `${c.online ? 'Running Milo now' : 'Last seen ' + ago(c.lastSeen)}${c.projects && c.projects.length ? ' · driving ' + c.projects.map(h).join(', ') : ''}${c.running ? ` · ${c.running} running` : ''}`, 'pc:' + (c.id || c.name))),
    ...d.phones.map((p) => row('phone', p.name, 'Phone', d.phoneOn ? (p.lastSeen && Date.now() - new Date(p.lastSeen) < 10 * 60e3 ? '● CONNECTED' : 'PAIRED') : 'PHONE ACCESS OFF', d.phoneOn ? 'var(--a)' : 'var(--mut)', `Paired ${ago(p.pairedAt)}${p.lastSeen ? ' · last used ' + ago(p.lastSeen) : ''}. A remote for this computer.`, 'phone:' + (p.id || p.name))),
    d.orb ? row('orb', 'Desktop orb', 'On this computer', d.orb.running ? '● ON' : d.orb.installed ? 'OFF' : 'NOT SET UP', d.orb.running ? 'var(--a)' : 'var(--mut)', 'The little Milo that floats over every app.') : ''
  ].join('');
  const add = [
    ['Windows PC', 'Windows PC', 'Download Milo on it, sign in to your AIs, and pick the same Google Drive folder below. Projects can move between computers.'],
    ['MacBook', 'MacBook', 'Same as any computer. Good for working away from your desk: press Continue here on a project to take it over.'],
    ['Mac mini', 'Mac mini (always-on hub)', 'Leave Milo running on it 24/7 with Keep awake on. Routines and long builds run all night, and your phone always has a computer to reach.'],
    ['phone', 'iPhone', 'Turn on Phone below, scan the QR code with the camera, then Share › Add to Home Screen. Talk to Milo and run everything from anywhere.'],
    ['phone', 'Android phone or tablet', 'Turn on Phone below, scan the QR code, then tap Install. Share links from any app to Milo.'],
    ['MacBook', 'iPad', 'Scan the same QR code. Milo opens full screen, great for watching projects and approving steps.']
  ];
  const admin = S.user.role === 'admin' && !REMOTE;
  const yours = `<section class="pn col" style="gap:10px;max-width:860px"><div class="spread"><span class="lb okc">YOUR MILO</span><span class="mono" style="color:var(--a)">${h(d.miloId)}${d.owner ? ' · OWNER' : ''}</span></div>
    <span class="muted small">This is your Milo ID. Every computer you add gets the same Milo: same account, AI keys, settings, chats and Milo ID. Projects can live on any of them, and in GitHub and Google Drive too. A fresh download on a computer you didn’t add is a brand-new, empty Milo with a different ID: it can’t see anything of yours.</span>
    ${admin ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="xfer" data-v="link">Add a computer</button><button class="btn2 sm" data-act="xfer" data-v="move">Move to a new computer</button><button class="btn-danger" data-act="xfer-remove">Remove Milo from this computer</button></div>` : ''}</section>`;
  return `${yours}<section class="pn col" style="gap:4px;max-width:860px"><span class="lb okc">YOUR DEVICES</span><span class="muted small" style="margin-bottom:6px">Every computer, phone and tablet that uses your ${h(sysName())}. Computers show up here once they share your Google Drive folder. Phones and tablets are remotes for a computer: your AIs and files stay on the computers.</span>${list}</section>
  <section class="pn col" style="gap:10px;max-width:860px"><span class="lb">ADD A DEVICE</span><div class="devadd">${add.map(([i, n, w]) => `<div class="card"><span class="devico">${svg(DEV_ICON[i])}</span><b>${n}</b><span class="muted small">${w}</span></div>`).join('')}</div>
  <div style="display:flex;gap:8px;flex-wrap:wrap">${S.user.role === 'admin' && !REMOTE ? '<a class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/settings/phone">Pair a phone or tablet</a>' : ''}<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="${h((S.meta && S.meta.web) || 'https://milo-sage-eight.vercel.app')}/download/milo.zip">Download Milo for another computer</a></div></section>`;
}

// ---------- Milo Studio, Minis, memory, notifications ----------
const onLook = (f) => (EVX.look = EVX.look || []).push(f);
const AIR = {};
async function aiRanked(need) { if (!AIR[need] || Date.now() - AIR[need].at > 60000) { try { AIR[need] = { at: Date.now(), list: (await api('/api/ai/ranked?need=' + need)).ranked }; } catch { AIR[need] = { at: Date.now(), list: [] }; } } return AIR[need].list; }
async function aiPick(name, need, value, label) {
  const l = await aiRanked(need); const best = l[0];
  return `<div class="field" style="flex:1 1 220px"><label class="lb" for="ai-${name}">${label || 'AI'}</label><select id="ai-${name}" name="${name}" class="inp">${`<option value="auto" ${!value || value === 'auto' ? 'selected' : ''}>Best available${best ? ' (' + h(best.name) + ')' : ''}</option>`}${l.map((e) => `<option value="${h(e.id)}" ${value === e.id ? 'selected' : ''}>${h(e.name)}${e.free ? ' · free' : ''}</option>`).join('')}</select></div>`;
}
const stTag = (s) => s === 'running' || s === 'building' ? '<span class="tag" style="color:var(--b)">WORKING…</span>' : s === 'failed' ? '<span class="tag" style="color:var(--red)">DIDN’T FINISH</span>' : '<span class="tag okc">DONE</span>';
// ---- Studio › Workflows: creative pipelines, step by step, each with its own tool, AI, effort and checks ----
// ---- Workflows: boards of AI steps for anything (Studio is one kind of many) ----
const WFK = { studio: ['M4 20h16M6 16l3-9 3 6 2-4 4 7M15 5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0', '#FF6FB5'], research: ['M11 11m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M20 20l-4-4M8 11h6M11 8v6', '#4C8DF6'], build: ['M8 9l-4 3 4 3M16 9l4 3-4 3M13 6l-2 12', '#3DD68C'], business: ['M4 8h16v11H4zM9 8V5h6v3M4 13h16', '#FFCC3D'], content: ['M4 5h16v14H4zM8 9h8M8 13h8M8 17h5', '#FF9A3C'], data: ['M4 20h16M7 16v-5M12 16V7M17 16v-8', '#34E3C4'], thinking: ['M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z', '#9B6BFF'], support: ['M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.6A8 8 0 1 1 21 12zM9 11h.01M12 11h.01M15 11h.01', '#FF5A5A'], watch: ['M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12zM12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', '#B6E84A'], personal: ['M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z', '#FF8FB8'], custom: ['M6 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M18 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 7l3 9M16 7l-3 9', '#B8C4CC'] };
const wfIcon = (k, big) => { const [d, c] = WFK[k] || WFK.custom; return `<span class="wfic${big ? ' big' : ''}" style="--c:${c}">${svg(d)}</span>`; };
function wfToolsStrip(T) {
  const ready = Object.entries(T).filter(([k, t]) => t.ready && !['any', 'write'].includes(k));
  return `<section class="pn col" style="gap:8px"><div class="spread"><span class="lb okc">YOUR CREATIVE TOOLS</span><a class="small" href="#/studio/plug">Connect more →</a></div>
    <div class="row" style="gap:6px;flex-wrap:wrap">${ready.length ? ready.map(([, t]) => `<span class="tag okc">✓ ${h(t.name)}</span>`).join('') : '<span class="muted small">Only Milo’s own tools so far.</span>'}${Object.entries(T).filter(([k, t]) => !t.ready && ['higgsfield', 'tripo', 'blender', 'openai_img', 'runway', 'elevenlabs'].includes(k)).map(([, t]) => `<a class="tag" href="#/studio/plug" style="text-decoration:none;opacity:.65">+ ${h(t.name)}</a>`).join('')}</div></section>`;
}
function wfMine(fl, cat) {
  const K = fl.kinds || {}; const mine = (fl.mine || []).filter((w) => !cat || w.cat === cat);
  return `<section class="pn col" style="gap:10px"><div class="spread" style="flex-wrap:wrap;gap:8px"><span class="muted small">Boards you design: add steps, branch them, give each its own AI, tool, computer, effort and checks, and zoom out to see it all. Run them on their own, or add them to a project as a branch or a separate tree.</span><button class="btn" data-act="wf-new" data-cat="${h(cat || '')}">+ New workflow</button></div>
    ${mine.length ? `<div class="flowgrid">${mine.map((w) => `<a class="flowcard" href="#/project/${w.id}"><span class="row" style="gap:10px;align-items:center">${wfIcon(w.cat)}<b>${h(w.name)}</b></span><span class="muted small">${(K[w.cat] || {}).name || 'Your own'} · ${w.steps} step${w.steps === 1 ? '' : 's'}${w.about ? ' · ' + h(w.about) : ''}</span></a>`).join('')}</div>` : '<span class="muted small">None yet. Start a blank board, or open Presets and make one your own.</span>'}</section>`;
}
function wfPresets(fl, cat, open) {
  const K = fl.kinds || {}; const ex = fl.flows.filter((f) => !cat || f.cat === cat);
  const kinds = [...new Set(ex.map((f) => f.cat))];
  return `<section class="pn col" style="gap:8px"><span class="muted small">Starting points only. Opening one makes your own copy: every step can be changed, added, branched or taken out, and it’s saved in My workflows. People will find uses nobody planned for, and that’s the point.</span>
    ${kinds.map((k) => `<details class="wfkind"${open ? ' open' : ''}><summary>${wfIcon(k)}<span><b>${h((K[k] || {}).name || k)}</b> <span class="muted small">· ${h((K[k] || {}).blurb || '')} · ${ex.filter((f) => f.cat === k).length}</span></span></summary><div class="flowgrid">${ex.filter((f) => f.cat === k).map((f) => `<button type="button" class="flowcard" data-act="wf-from" data-v="${f.key}" style="text-align:left;cursor:pointer"><b>${h(f.name)}</b><span class="muted small">${h(f.blurb)}</span><span class="flowmini">${f.steps.map((x) => `<i>${h(x.t)}</i>`).join('<em>→</em>')}</span></button>`).join('')}</div></details>`).join('')}</section>`;
}
async function studioFlowsHtml() {
  const fl = await api('/api/studio/flows'); S.cache.flowTools = fl.tools;
  return wfToolsStrip(fl.tools || {}) + `<div class="spread"><span class="lb okc">STUDIO WORKFLOWS</span><a class="small" href="#/workflows">All workflows (research, build, business…) →</a></div>` + ((fl.mine || []).some((w) => w.cat === 'studio') ? wfMine(fl, 'studio') : '') + wfPresets(fl, 'studio', true);
}
async function vWorkflows(tab) {
  const fl = await api('/api/studio/flows'); S.cache.flowTools = fl.tools;
  const n = (fl.mine || []).length; if (tab !== 'mine' && tab !== 'presets') tab = n ? 'mine' : 'presets';
  return `<h1 class="h1">Workflows</h1><div class="wftabs"><a class="chip${tab === 'mine' ? ' on' : ''}" href="#/workflows/mine">My workflows${n ? ' · ' + n : ''}</a><a class="chip${tab === 'presets' ? ' on' : ''}" href="#/workflows/presets">Presets</a></div>
    ${tab === 'mine' ? wfMine(fl, '') : wfPresets(fl, '', false)}`;
}
// Put a workflow on a project's board (from either side): its own tree, or a branch after one of the project's steps.
async function wfAttachModal(fromId, toId) {
  const fl = await api('/api/studio/flows');
  const projs = SB.projects.filter((p) => p.kind !== 'workflow' && p.kind !== 'automation');
  modal(`<h2 class="h2" style="margin:0">${toId ? 'Add a workflow to this board' : 'Add this workflow to a project'}</h2>
    <form data-form="wf-attach" class="col" style="gap:12px">
      ${toId ? `<input type="hidden" name="to" value="${h(toId)}"><div class="field"><label class="lb" for="atW">WORKFLOW</label><select id="atW" name="from" class="inp">${(fl.mine || []).map((w) => `<option value="${w.id}">${h(w.name)}</option>`).join('')}</select>${(fl.mine || []).length ? '' : '<span class="muted small">You haven’t saved a workflow yet. Make one in Workflows.</span>'}</div>`
        : `<input type="hidden" name="from" value="${h(fromId)}"><div class="field"><label class="lb" for="atP">PROJECT</label><select id="atP" name="to" class="inp" data-wf-proj>${projs.map((p) => `<option value="${p.id}">${h(p.name)}</option>`).join('')}</select>${projs.length ? '' : '<span class="muted small">Make a project first.</span>'}</div>`}
      <div class="field"><label class="lb" for="atA">WHERE ON THE BOARD</label><select id="atA" name="after" class="inp"><option value="">Its own tree (separate, on the same board)</option></select><span class="muted small">Or pick a step: the workflow branches off after it and starts when that step is done.</span></div>
      <div class="err" id="formErr"></div><div class="row" style="gap:8px;justify-content:flex-end"><button type="button" class="btn2" data-act="modal-close">Cancel</button><button class="btn">Add it</button></div></form>`);
  const fill = async (pid) => { const sel = document.getElementById('atA'); if (!sel || !pid) return; try { const r = await api('/api/projects/' + pid); sel.innerHTML = '<option value="">Its own tree (separate, on the same board)</option>' + r.project.tasks.map((t) => `<option value="${t.id}">A branch after “${h(t.title)}”</option>`).join(''); } catch {} };
  fill(toId || (projs[0] || {}).id); const ps = document.getElementById('atP'); if (ps) ps.addEventListener('change', () => fill(ps.value));
}
const STUDIO = [['flows', 'Workflows'], ['powers', 'Superpowers'], ['edit', 'Photo editor'], ['video', 'Video tools'], ['plug', 'Studio connectors'], ['research', 'Deep research'], ['tasks', 'Hand-off tasks'], ['photos', 'Photo finder'], ['meetings', 'Meeting notes'], ['listen', 'Listen'], ['tools', 'Make a tool'], ['watchers', 'Watchers']];
async function vStudio(tab, id) {
  if (!tab) tab = 'flows';
  const st = await api('/api/studio');
  const pr = await api('/api/projects').catch(() => ({ projects: [] }));
  const projSel = (name, label) => `<div class="field" style="flex:1 1 200px"><label class="lb" for="ps-${name}">${label || 'SAVE TO PROJECT'}</label><select id="ps-${name}" name="${name}" class="inp"><option value="">${label ? 'None' : 'Milo/Research'}</option>${pr.projects.map((p) => `<option value="${p.id}">${h(p.name)}</option>`).join('')}</select></div>`;
  let body = '';
  if (tab === 'flows') { body = await studioFlowsHtml(); }
  else if (tab === 'edit') {
    const pw = await api('/api/powers'); const can = pw.powers.find((x) => x.id === 'image');
    const ideas = ['Remove the background', 'Make it look professional for my website', 'Brighter, sharper and more colorful', 'Put it on a clean white background for a product listing', 'Turn it into a bold poster', 'Make it look like a magazine cover'];
    body = `<section class="pn col" style="gap:12px"><span class="lb okc">PHOTO EDITOR</span><span class="muted small">Pick a photo and say what to change. Milo edits it with OpenAI’s or Google’s image AI (your key) and saves the result in Milo/Research/Images. Your original isn’t changed.</span>
      ${can && can.on ? '' : '<span class="small" style="color:#FFC46B">Needs an OpenAI or Google AI Studio key. <a href="#/settings/engines">Connect one in Engines</a> (Google’s has a free tier).</span>'}
      <form data-form="photo-edit" class="col" style="gap:10px"><label class="dropzone" id="peDrop"><input type="file" accept="image/png,image/jpeg,image/webp" id="peFile" hidden><img id="pePrev" alt="" hidden><span id="peHint">${svg('M4 16l4-4 3 3 5-5 4 4M4 5h16v14H4z')}<b>Pick a photo</b><span class="muted small">or drop one here</span></span></label>
      <div class="field"><label class="lb" for="peP">WHAT SHOULD CHANGE?</label><textarea id="peP" name="prompt" class="inp" rows="2" placeholder="e.g. remove the background and add a soft shadow"></textarea></div>
      <div class="ideas">${ideas.map((x) => `<button type="button" class="chip" data-act="pe-idea" data-v="${h(x)}">${h(x)}</button>`).join('')}</div>
      <div class="row" style="gap:8px;align-items:flex-end"><div class="field" style="flex:0 0 220px"><label class="lb" for="peV">USE</label><select id="peV" name="via" class="inp"><option value="">Pick for me</option><option value="openai">OpenAI</option><option value="google">Google Gemini</option></select></div><button class="btn" id="peGo">Edit photo</button></div></form></section>
      ${pw.history.filter((x) => x.power === 'edit' || x.power === 'image').slice(0, 12).map((x) => `<section class="pn col" style="gap:8px"><div class="spread"><span><b>${h(x.question.slice(0, 140))}</b><br><span class="mono small" style="color:var(--mut)">${x.power === 'edit' ? 'EDIT' : 'NEW IMAGE'} · ${h(x.provider || '')} · ${ago(x.at)}</span></span></div>${x.file ? `<img src="/api/powers/${x.id}/image" alt="${h(x.question.slice(0, 80))}" style="max-width:100%;max-height:420px;border-radius:14px;align-self:flex-start">` : ''}</section>`).join('')}`;
  } else if (tab === 'video') {
    const v = await api('/api/video');
    body = `<section class="pn col" style="gap:12px"><span class="lb okc">VIDEO TOOLS</span><span class="muted small">Quick edits to a video on your computer, done on your computer: trim, resize for any platform, shrink, GIF, audio. The new file is saved next to the original.</span>
      ${!v.ready ? `<div class="spread" style="gap:12px;flex-wrap:wrap"><span>${v.installing ? '<span class="spin"></span> Setting up the video tools…' : 'Video tools need a one-time setup (about 70 MB).'}</span>${v.installing ? '' : '<button class="btn" data-act="tool-install" data-v="ffmpeg">Set up video tools</button>'}</div>` : `
      <form data-form="video" class="col" style="gap:10px"><label class="dropzone" id="vdDrop"><input type="file" accept="video/*" id="vdFile" hidden><span id="vdHint">${svg('M4 6h12v12H4zM16 10l4-2v8l-4-2')}<b>Pick a video</b><span class="muted small">or drop one here</span></span></label>
      <input type="hidden" name="file" id="vdPath">
      <div class="ops">${v.ops.map(([k, l, w], i) => `<label class="opcard"><input type="radio" name="op" value="${k}" ${i === 0 ? 'checked' : ''}><b>${h(l)}</b><span class="muted small">${h(w)}</span></label>`).join('')}</div>
      <div class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:0 0 150px"><label class="lb" for="vdS">START (MM:SS)</label><input id="vdS" name="start" class="inp" placeholder="0:00"></div><div class="field" style="flex:0 0 150px"><label class="lb" for="vdE">END (MM:SS)</label><input id="vdE" name="end" class="inp" placeholder="0:30"></div><span class="muted small" style="flex:1 1 200px">Start and end are for Trim (and GIF start).</span><button class="btn">Make it</button></div></form>`}</section>
      ${v.jobs.map((j) => `<section class="pn spread" style="gap:10px"><span style="min-width:0"><b>${h(j.op)}</b> <span class="muted small">· ${h(j.src.split(/[\\/]/).pop())}</span><br><span class="mono small" style="color:${j.status === 'failed' ? 'var(--red)' : 'var(--mut)'}">${j.status === 'running' ? 'WORKING…' : j.status === 'done' ? 'READY · ' + h(j.out.split(/[\\/]/).pop()) : 'DIDN’T WORK · ' + h(j.error || '')}</span></span>${j.status === 'done' && !REMOTE ? `<button class="btn2 sm" data-act="vd-show" data-id="${j.id}">Show in folder</button>` : j.status === 'running' ? '<span class="spin"></span>' : ''}</section>`).join('')}`;
  } else if (tab === 'plug') {
    const [cn, f] = await Promise.all([api('/api/connections').catch(() => null), api('/api/folders').catch(() => ({ folders: [] }))]);
    const STUDIO_KEYS = ['canva', 'figma', 'cloudinary', 'huggingface', 'elevenlabs', 'replicate', 'runway', 'adobe', 'miro', 'framer', 'webflow', 'gamma', 'pexels', 'unsplash', 'spotify', 'youtube', 'vimeo', 'descript', 'heygen', 'synthesia'];
    const items = cn ? cn.presets.filter((x) => x.cat === 'Design & media' || STUDIO_KEYS.includes(x.key)) : [];
    const rw = (f.folders || []).filter((x) => x.access === 'rw');
    const REPOS = [['comfyanonymous/ComfyUI', 'ComfyUI', 'Make images and video with AI models on your own graphics card, using building blocks.'], ['danielgatis/rembg', 'rembg', 'Remove backgrounds from photos, free and on your computer.'], ['xinntao/Real-ESRGAN', 'Real-ESRGAN', 'Make small or blurry photos and videos bigger and sharper.'], ['openai/whisper', 'Whisper', 'Turn speech in videos into text and subtitles.'], ['ahujasid/blender-mcp', 'Blender MCP', 'Let your AI build 3D scenes in Blender.'], ['AUTOMATIC1111/stable-diffusion-webui', 'Stable Diffusion WebUI', 'The classic way to make AI images on your own computer.']];
    body = `<section class="pn col" style="gap:10px"><span class="lb okc">CREATIVE APPS</span><span class="muted small">Plug your creative tools into Milo so any AI you use can work with them: designs, photos, video, voice and 3D.</span>
      <div class="aicat">${items.map((x) => `<div class="aicard${x.added ? ' on' : ''}"><b>${h(x.name)}${x.added ? ' <span class="okc">✓</span>' : ''}</b><span class="muted small">${h(x.what || '')}</span><span class="aiact"><span></span>${x.added ? '<span class="tag okc">CONNECTED</span>' : cn.ais.length ? `<button class="btn sm" data-act="conn-add" data-v="${x.key}">Connect</button>` : '<a class="small" href="#/settings/engines">Connect an AI first</a>'}</span></div>`).join('') || '<span class="muted small">Open Settings › Connectors to see every app.</span>'}</div>
      <a class="small" href="#/settings/connectors">See all 120+ connectors →</a></section>
      <section class="pn col" style="gap:10px"><span class="lb okc">CREATIVE TOOLS FROM GITHUB</span><span class="muted small">Free, open-source tools you can download into Milo. Then ask any AI to set them up and use them for you.</span>
      <div class="aicat">${REPOS.map(([full, n, w]) => `<div class="aicard"><b>${h(n)}</b><span class="muted small">${h(w)}</span><span class="aiact"><a class="small" href="https://github.com/${full}" target="_blank" rel="noopener noreferrer">See it ↗</a>${rw.length && !REMOTE ? `<button class="btn sm" data-act="repo-clone" data-v="${full}">Download</button>` : ''}</span></div>`).join('')}</div>
      ${rw.length ? `<select id="cloneParent" class="sr" aria-hidden="true">${rw.map((x) => `<option>${h(x.path)}</option>`).join('')}</select>` : '<span class="small muted">To download one, add a folder Milo can change in Settings › Files & folders.</span>'}</section>`;
  } else if (tab === 'powers') {
    const pw = await api('/api/powers'); const sel = S.power || 'auto';
    body = `<section class="pn col" style="gap:10px"><span class="lb okc">AI SUPERPOWERS</span><span class="muted small">Things only one AI company can do, used through that company’s official service with your key. Milo picks the right one from how you ask, or you choose. The orb uses them too: ask it “what are people saying on X about…” or “coffee shops open near me”.</span>
    <div class="aicat">${pw.powers.map((x) => `<button class="aicard${x.on ? ' on' : ''}${sel === x.id ? ' pick' : ''}" data-act="power-pick" data-v="${x.id}" style="text-align:left;cursor:pointer"><b>${h(x.name)}${x.on ? ' <span class="okc">✓</span>' : ''}</b><span class="muted small">${h(x.what)}</span><span class="tag" style="color:${x.on ? 'var(--a)' : 'var(--amber)'}">${x.on ? h(x.who) : 'ADD A ' + h(x.needs.join(' OR ').toUpperCase()) + ' KEY'}</span></button>`).join('')}</div>
    <form data-form="power" class="col" style="gap:10px"><div class="row" style="gap:8px;align-items:flex-end"><div class="field" style="flex:0 0 200px"><label class="lb" for="pwp">POWER</label><select id="pwp" name="power" class="inp"><option value="auto">Pick for me</option>${pw.powers.map((x) => `<option value="${x.id}" ${sel === x.id ? 'selected' : ''} ${x.on ? '' : 'disabled'}>${h(x.name)}${x.on ? '' : ' (needs a key)'}</option>`).join('')}</select></div><div class="field" style="flex:1 1 320px"><label class="lb" for="pwq">ASK</label><input id="pwq" name="question" class="inp" placeholder="What are people saying on X about flood barriers in Tampa?" required></div><button class="btn">Go</button></div><div class="err" id="formErr"></div></form>
    ${pw.powers.some((x) => !x.on) ? '<span class="small"><a href="#/settings/engines">Add keys in Settings › Engines</a>. Google AI Studio and Grok have free or cheap tiers.</span>' : ''}</section>
    ${pw.history.map((x) => `<section class="pn col" style="gap:8px"><div class="spread"><span><b>${h(x.question.slice(0, 140))}</b><br><span class="mono small" style="color:var(--mut)">${h((pw.powers.find((p) => p.id === x.power) || {}).name || x.power)} · ${h(x.provider || '')} · ${ago(x.at)}</span></span></div>${x.file ? (REMOTE ? '<span class="muted small">Image saved on your computer.</span>' : `<img class="pwimg" alt="" src="/api/powers/${x.id}/image">`) : `<div class="mdx">${md(x.text || '')}</div>`}${(x.sources || []).length ? `<details><summary class="small">${x.sources.length} source${x.sources.length === 1 ? '' : 's'}</summary><ul class="small">${x.sources.map((s2) => `<li><a href="${h(s2.url)}" target="_blank" rel="noopener noreferrer">${h(s2.title || s2.url)}</a></li>`).join('')}</ul></details>` : ''}</section>`).join('')}`;
  } else if (tab === 'research') {
    if (id) { const r = await api('/api/studio/research/' + id); body = `<a href="#/studio/research" class="btn2 sm" style="display:inline-flex;text-decoration:none;align-self:flex-start">← All research</a><section class="pn col"><div class="spread"><span class="lb">${h((r.engine || '').toUpperCase())} · ${ago(r.at)}</span><span style="display:flex;gap:6px"><button class="btn2 sm" data-act="listen-make" data-k="researchId" data-v="${r.id}">Listen</button>${r.file ? `<button class="btn2 sm" data-act="open-path" data-v="${h(r.file)}">Open file</button>` : ''}</span></div><div class="mdx">${r.text ? md(r.text) : h(r.error || 'Still working…')}</div></section>`; }
    else body = `<section class="pn col" style="gap:10px"><span class="lb okc">DEEP RESEARCH</span><span class="muted small">Ask a real question. Milo searches the web widely, reads the best sources, checks them against each other and writes a report with every source listed. It uses your strongest AI unless you pick one.</span>
    <form data-form="research" class="col" style="gap:10px"><label class="sr" for="rq">Question</label><textarea id="rq" name="question" class="inp" rows="3" placeholder="What are the best-selling flood barrier products in Florida, their prices, and who installs them?" required></textarea>
    <div class="row" style="gap:10px;align-items:flex-end">${await aiPick('engine', 'research')}${projSel('projectId')}<button class="btn">Research it</button></div><div class="err" id="formErr"></div></form></section>
    ${st.research.length ? `<section class="pn col" style="gap:4px"><span class="lb">YOUR RESEARCH</span>${st.research.map((x) => `<a class="srow" href="#/studio/research/${x.id}"><span><b>${h(x.title || x.question.slice(0, 90))}</b><br><span class="mono small" style="color:var(--mut)">${h(x.engine || '')} · ${ago(x.at)}</span></span>${stTag(x.status)}</a>`).join('')}</section>` : ''}`;
  } else if (tab === 'tasks') {
    const f = await api('/api/folders').catch(() => ({ folders: [] })); const rw = f.folders.filter((x) => x.access === 'rw');
    let web = null; if (id === 'web' && window.miloDesktop && window.miloDesktop.webClip) { try { web = await window.miloDesktop.webClip(); } catch {} }
    body = `<section class="pn col" style="gap:10px"><span class="lb okc">HAND-OFF TASKS</span><span class="muted small">Hand Milo a job in a folder and walk away: “sort my Downloads into folders”, “rename these photos by date”, “fill in this spreadsheet from the PDFs”. With the web browser on, it can also go to websites for you. It never deletes (unwanted files go to a _to_delete folder) and stops to ask before buying, sending, publishing or submitting anything.</span>
    ${rw.length ? `<form data-form="handoff" class="col" style="gap:10px"><label class="sr" for="hj">The job</label>${web ? `<span class="muted small">From the page you were on: <b>${h(web.title || web.url)}</b>. Say what Milo should do there. It opens the page in its own browser and asks before buying, sending or submitting anything.</span>` : ''}<textarea id="hj" name="job" class="inp" rows="3" placeholder="Sort everything in this folder into Invoices, Photos and Other, and make a list of the invoices with dates and amounts." required ${web ? 'data-autofocus' : ''}>${web ? h(`Start at ${web.url}\n\nWhat to do: `) : ''}</textarea>
    <div class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:2 1 260px"><label class="lb" for="hf">FOLDER</label><input id="hf" name="folder" class="inp mono" list="hfl" value="${h(rw[0].path)}"><datalist id="hfl">${rw.map((x) => `<option value="${h(x.path)}">`).join('')}</datalist></div>${await aiPick('engine', 'agent', '', 'AI AGENT')}</div>
    <label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="browser" ${web ? 'checked' : ''}> Let it use its own web browser</label><div class="err" id="formErr"></div><div><button class="btn">Hand it off</button></div></form>` : '<span class="err">Add a folder Milo can change first: <a href="#/settings/files">Files & folders</a>.</span>'}</section>
    ${st.handoffs.length ? st.handoffs.map((x) => `<section class="pn col" style="gap:6px"><div class="spread"><span><b>${h(x.job.slice(0, 120))}</b><br><span class="mono small" style="color:var(--mut)">${h(x.folder)} · ${h(x.engineName || x.engine || '')} · ${ago(x.at)}${x.browser ? ' · WITH BROWSER' : ''}</span></span>${stTag(x.status)}</div>${x.report ? `<details ${x.status !== 'running' ? 'open' : ''}><summary class="small">Report</summary><div class="mdx">${md(x.report)}</div></details>` : ''}${x.runId ? `<a class="small" href="#/run/${x.runId}">Watch it work →</a>` : ''}</section>`).join('') : ''}`;
  } else if (tab === 'photos') {
    const j = id ? st.photos.find((x) => x.id === id) : null;
    if (j) body = `<a href="#/studio/photos" class="btn2 sm" style="display:inline-flex;text-decoration:none;align-self:flex-start">← Photo finder</a><section class="pn col" style="gap:8px"><div class="spread"><span><b>Photos of ${h(j.what)}</b><br><span class="mono small" style="color:var(--mut)">${h(j.library ? 'Apple Photos' : j.folder)} · ${h(j.engineName)} · ${ago(j.at)}</span></span>${stTag(j.status)}</div>
      ${j.step === 'mac-access' ? `<div class="err">Your Mac blocked Milo from reading the Photos library. Turn on Full Disk Access for Terminal (Milo runs inside it): System Settings › Privacy & Security › Full Disk Access › Terminal. Then start Milo again.</div>${REMOTE ? '' : '<div><button class="btn sm" data-act="mac-access">Open that setting</button></div>'}` : `<span class="small">${h(j.step)}</span>`}
      ${j.status === 'running' ? `<div class="bar"><div style="width:${j.total ? Math.round(j.scanned / j.total * 100) : 3}%"></div></div><div><button class="btn2 sm" data-act="photo-stop" data-id="${j.id}">Stop</button></div>` : ''}</section>
      ${(j.groups || []).map((g) => `<section class="pn col" style="gap:8px"><div class="spread"><span><b>${h(g.name)}</b>${g.guess ? ' <span class="tag">CLOSEST MATCH</span>' : ''}<br><span class="muted small">${h(g.address || g.kind || '')}</span></span><span class="mono" style="color:var(--a)">${g.count} photo${g.count === 1 ? '' : 's'}</span></div><span class="mono small" style="color:var(--mut)">${g.first ? h(g.first.slice(0, 10)) : ''}${g.last && g.last !== g.first ? ' → ' + h(g.last.slice(0, 10)) : ''}${g.lat != null ? ` · <a href="https://www.openstreetmap.org/?mlat=${g.lat}&mlon=${g.lon}#map=18/${g.lat}/${g.lon}" target="_blank" rel="noopener noreferrer">map ↗</a>` : ''}</span>
        ${REMOTE ? '' : `<div class="phgrid">${g.photos.slice(0, 8).map((p) => `<img loading="lazy" alt="" src="/api/photos/${j.id}/preview?f=${encodeURIComponent(p.file)}">`).join('')}</div>`}</section>`).join('')}`;
    else body = `<section class="pn col" style="gap:10px"><span class="lb okc">PHOTO FINDER</span><span class="muted small">Find every photo of something and where you took it: “coffee” gives you a list of the coffee shops you were at, with dates. Run it on the computer that has your photos (like your Mac mini). Milo looks at small copies with an AI that can see pictures (free local models first) and looks up the places on OpenStreetMap. Your photos stay on your computer unless you pick an online AI.</span>
    <form data-form="photos" class="col" style="gap:10px"><div class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:1 1 200px"><label class="lb" for="phw">WHAT TO LOOK FOR</label><input id="phw" name="what" class="inp" placeholder="coffee" required></div>
    <div class="field" style="flex:2 1 280px"><label class="lb" for="phs">WHERE</label><select id="phs" name="src" class="inp">${st.mac ? '<option value="library">My Apple Photos library</option>' : ''}<option value="folder">A folder…</option></select></div></div>
    <div class="field"><label class="lb" for="phf">FOLDER (IF NOT THE PHOTOS LIBRARY)</label><input id="phf" name="folder" class="inp mono" placeholder="${st.mac ? '/Users/you/Pictures/Trip' : 'C:\\Users\\you\\Pictures'}"></div>
    <div class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:1 1 140px"><label class="lb" for="phfr">FROM (OPTIONAL)</label><input id="phfr" name="from" type="date" class="inp"></div><div class="field" style="flex:1 1 140px"><label class="lb" for="phto">TO (OPTIONAL)</label><input id="phto" name="to" type="date" class="inp"></div><div class="field" style="flex:1 1 140px"><label class="lb" for="phl">LOOK AT UP TO</label><select id="phl" name="limit" class="inp">${[500, 2000, 5000, 20000].map((n) => `<option ${n === 2000 ? 'selected' : ''} value="${n}">${n.toLocaleString()} photos</option>`).join('')}</select></div>${await aiPick('engine', 'vision', '', 'AI THAT SEES PICTURES')}</div>
    <label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="places" checked> Only photos with a location, and find the places</label>
    <span class="muted small">Milo can only read folders you’ve added in <a href="#/settings/files">Files & folders</a> (read only is enough). For the Photos library, add your Pictures folder.</span><div class="err" id="formErr"></div><div><button class="btn">Find them</button></div></form></section>
    ${st.photos.length ? `<section class="pn col" style="gap:4px"><span class="lb">EARLIER SEARCHES</span>${st.photos.map((x) => `<a class="srow" href="#/studio/photos/${x.id}"><span><b>${h(x.what)}</b><br><span class="mono small" style="color:var(--mut)">${x.matched} of ${x.total} matched · ${(x.groups || []).length} places · ${ago(x.at)}</span></span>${stTag(x.status)}</a>`).join('')}</section>` : ''}`;
  } else if (tab === 'meetings') {
    const m = id ? st.meetings.find((x) => x.id === id) : null;
    if (m) body = `<a href="#/studio/meetings" class="btn2 sm" style="display:inline-flex;text-decoration:none;align-self:flex-start">← Meetings</a><section class="pn col" style="gap:10px"><div class="spread"><span><b>${h(m.title)}</b><br><span class="mono small" style="color:var(--mut)">${ago(m.at)}${m.minutes ? ' · ' + m.minutes + ' min' : ''}</span></span>${stTag(m.status)}</div>
      ${m.notes ? `<span class="lb">SUMMARY</span><span>${h(m.notes.summary)}</span>${m.notes.decisions.length ? `<span class="lb">DECISIONS</span><ul class="small">${m.notes.decisions.map((x) => `<li>${h(x)}</li>`).join('')}</ul>` : ''}<span class="lb">ACTION ITEMS</span><ul class="small">${m.notes.actions.map((a) => `<li>${h(a.task)}${a.who ? ` <span class="muted">(${h(a.who)})</span>` : ''}${a.when ? ` <span class="muted">by ${h(a.when)}</span>` : ''}</li>`).join('') || '<li>None</li>'}</ul>
      ${m.notes.actions.length && pr.projects.length ? `<form data-form="meet-proj" data-id="${m.id}" class="row" style="gap:10px;align-items:flex-end">${projSel('projectId', 'ADD ACTION ITEMS TO')}<button class="btn2">Add as project steps</button></form>` : ''}<span class="lb">NOTES</span><ul class="small">${m.notes.notes.map((x) => `<li>${h(x)}</li>`).join('')}</ul>` : '<span class="muted">Writing the notes…</span>'}</section>`;
    else body = `<section class="pn col" style="gap:10px"><span class="lb okc">MEETING NOTES</span><span class="muted small">Record a meeting or a call on this device. Milo writes the summary, decisions and action items, and can add the action items to a project. Let everyone know you’re recording.</span>
    <form data-form="meeting" class="col" style="gap:10px"><div class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:2 1 240px"><label class="lb" for="mtt">NAME</label><input id="mtt" name="title" class="inp" placeholder="Call with Anthony about the Tampa job"></div>${projSel('projectId')}</div>
    <div class="rec" id="recBox"><button type="button" class="btn" data-act="rec-toggle" id="recBtn">${REC.on ? 'Stop recording' : '● Start recording'}</button><span class="mono small" id="recTime">${REC.on ? 'RECORDING' : ''}</span></div>
    <details><summary class="small">Or paste a transcript</summary><textarea name="transcript" class="inp" rows="5" placeholder="Paste the meeting transcript here"></textarea></details><div class="err" id="formErr"></div><div><button class="btn2">Make notes from the pasted transcript</button></div></form></section>
    ${st.meetings.length ? `<section class="pn col" style="gap:4px"><span class="lb">MEETINGS</span>${st.meetings.map((x) => `<a class="srow" href="#/studio/meetings/${x.id}"><span><b>${h(x.title)}</b><br><span class="mono small" style="color:var(--mut)">${ago(x.at)}${x.notes ? ' · ' + x.notes.actions.length + ' action items' : ''}</span></span>${stTag(x.status)}</a>`).join('')}</section>` : ''}`;
  } else if (tab === 'listen') {
    body = `<section class="pn col" style="gap:10px"><span class="lb okc">LISTEN</span><span class="muted small">Turn a project, a research report or your day into a short spoken briefing, for the truck or a walk. It uses Milo’s own voice if you have it.</span>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" data-act="listen-make" data-k="" data-v="">My day</button>${pr.projects.slice(0, 8).map((p) => `<button class="btn2 sm" data-act="listen-make" data-k="projectId" data-v="${p.id}">${h(p.name)}</button>`).join('')}</div></section>
    ${st.listens.map((x) => `<section class="pn col" style="gap:8px"><div class="spread"><span><b>${h(x.title)}</b><br><span class="mono small" style="color:var(--mut)">${ago(x.at)}</span></span>${stTag(x.status)}</div>${x.status === 'done' ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="listen-play" data-id="${x.id}" data-audio="${x.audio ? 1 : 0}">▶ Play</button><button class="btn2 sm" data-act="listen-stop">Stop</button></div><details><summary class="small">Read it</summary><p class="small" style="white-space:pre-wrap">${h(x.script || '')}</p></details>` : ''}</section>`).join('')}`;
  } else if (tab === 'tools') {
    body = `<section class="pn col" style="gap:10px"><span class="lb okc">MAKE ME A TOOL</span><span class="muted small">Describe a small app and Milo builds it as a board: a quote calculator, a job tracker, a price list, a checklist. Your strongest AI builds it. Tools run in a locked box: no internet, and their data stays in your Milo.</span>
    <form data-form="tool" class="col" style="gap:10px"><textarea name="description" class="inp" rows="3" placeholder="A flood barrier quote calculator: enter opening widths and heights, pick aluminum or steel, add install cost, and show a total with tax." required></textarea>
    <div class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:2 1 200px"><label class="lb" for="tln">NAME</label><input id="tln" name="name" class="inp" placeholder="Quote calculator" required></div><div class="field" style="flex:0 0 90px"><label class="lb" for="tli">ICON</label><input id="tli" name="icon" class="inp" value="🧰" maxlength="4"></div>${await aiPick('engine', 'deep')}</div><div class="err" id="formErr"></div><div><button class="btn">Build it</button></div></form></section>
    ${st.tools.length ? `<div class="grid">${st.tools.map((x) => `<section class="pn col" style="gap:6px"><div class="spread"><span class="hd" style="font-size:17px">${h(x.icon)} ${h(x.name)}</span>${x.status === 'ready' ? '<span class="tag okc">READY</span>' : stTag(x.status === 'building' ? 'running' : x.status)}</div><span class="muted small">${h((x.want || '').slice(0, 140))}</span><div style="display:flex;gap:6px">${x.status === 'ready' ? `<a class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/tool/${x.id}">Open</a>` : ''}<button class="btn-danger" data-act="tool-del" data-id="${x.id}">Delete</button></div></section>`).join('')}</div>` : ''}`;
  } else if (tab === 'watchers') {
    body = `<section class="pn col" style="gap:10px"><span class="lb okc">WATCHERS</span><span class="muted small">Milo keeps an eye on things and tells you (on your phone too) when something changes that you care about: a price drops, a competitor changes their page, there’s news on a topic, or people post about your business on X.</span>
    <form data-form="watcher" class="col" style="gap:10px"><div class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:1 1 160px"><label class="lb" for="wk">WATCH</label><select id="wk" name="kind" class="inp"><option value="page">A web page</option><option value="news">News on a topic</option><option value="x">Posts on X</option></select></div><div class="field" style="flex:3 1 300px"><label class="lb" for="wt">PAGE ADDRESS, TOPIC OR NAME</label><input id="wt" name="target" class="inp" placeholder="https://competitor.com/pricing  or  flood barriers Florida" required></div></div>
    <div class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:3 1 300px"><label class="lb" for="wa">TELL ME WHEN (OPTIONAL)</label><input id="wa" name="about" class="inp" placeholder="the price drops under $500 / a new product / anything about hurricanes"></div><div class="field" style="flex:1 1 140px"><label class="lb" for="we">CHECK</label><select id="we" name="every" class="inp"><option value="hour">Every hour</option><option value="6h">Every 6 hours</option><option value="day" selected>Every day</option></select></div></div><div class="err" id="formErr"></div><div><button class="btn">Start watching</button></div></form></section>
    ${st.watchers.map((w) => `<section class="pn col" style="gap:6px"><div class="spread"><span style="min-width:0"><b style="word-break:break-all">${h(w.target)}</b><br><span class="mono small" style="color:var(--mut)">${{ page: 'WEB PAGE', news: 'NEWS', x: 'POSTS ON X' }[w.kind]} · ${h(w.every === '6h' ? 'every 6 hours' : 'every ' + w.every)}${w.about ? ' · ' + h(w.about) : ''}</span></span><span style="display:flex;gap:6px"><button class="btn2 sm" data-act="watch-check" data-id="${w.id}">Check now</button><button class="btn-danger" data-act="watch-del" data-id="${w.id}">Stop</button></span></div><span class="small">${h(w.status || 'Starting…')}${w.lastCheck ? ` <span class="muted">· ${ago(w.lastCheck)}</span>` : ''}</span>${(w.hits || []).slice(0, 5).map((x) => `<div class="small" style="padding:6px 0;border-top:1px solid color-mix(in srgb,var(--a) 8%,transparent)">${h(x.summary)} <a href="${h(x.link)}" target="_blank" rel="noopener noreferrer">open ↗</a> <span class="muted">${ago(x.at)}</span></div>`).join('')}</section>`).join('')}`;
  }
  return `<h1 class="h1">Studio</h1><div class="tabs" role="group" aria-label="Studio">${STUDIO.map(([k, l]) => `<a href="#/studio/${k}" class="chip${tab === k ? ' on' : ''}" style="display:inline-flex;align-items:center;text-decoration:none">${l}</a>`).join('')}</div>${body}`;
}

// ---------- a tool made by Milo ----------
// ---------- Pods: Personal On-Demand Software ----------
// Describe a game, a tool, a calculator, a tracker or an interactive visual, and an AI builds it as one
// page that runs right here, in a locked-down frame. Change it by saying what to change.
const POD_KINDS = [['game', '🎮', 'Game'], ['tool', '🧰', 'Tool'], ['calc', '🧮', 'Calculator'], ['tracker', '✅', 'Tracker'], ['dash', '📊', 'Dashboard'], ['quiz', '❓', 'Quiz'], ['visual', '✨', 'Visual'], ['story', '📖', 'Story']];
// Pods: one tile that cycles through real things a Pod can be. Press it to use the idea.
const POD_SUGG = ['🎮 A neon space shooter with power-ups and a boss every 5 levels', '🧩 A daily word puzzle like Wordle, with a streak counter', '🐍 Snake, but the walls move and there are portals', '🃏 A solitaire game with undo and a timer', '🏎️ A top-down racing game with drifting and lap times', '🧠 A memory card-matching game with three difficulty levels', '♟️ A chess board for two players with move history', '🎲 A dice roller for board games that keeps score',
  '🏠 A mortgage calculator with extra payments and a payoff chart', '💸 A split-the-bill calculator with tip and uneven shares', '📈 A savings goal tracker that shows when I’ll get there', '🧾 An invoice maker that adds up line items and tax', '💱 A currency converter with my favorite currencies pinned', '⛽ A road trip fuel cost calculator for my car',
  '✅ A habit tracker with streaks and a year-long heatmap', '🏋️ A workout log that charts my lifts over time', '💧 A water intake tracker with a daily goal ring', '📚 A reading list with progress bars and ratings', '🌱 A plant watering schedule that reminds me what’s due', '😴 A sleep log that shows my weekly average',
  '⏱️ A pomodoro timer with a daily focus log', '🗓️ A weekly meal planner that builds my shopping list', '🎯 A goal board: big goals broken into small steps', '📦 A home inventory list with photos and where things are', '🎁 A gift idea list per person with budgets', '✈️ A packing checklist that changes with trip length and weather',
  '📊 A dashboard where I paste numbers and it charts them', '🗂️ A simple kanban board for my to-dos', '📝 A meeting notes template that pulls out action items', '🧮 A pricing calculator for my services with discounts', '📇 A contacts list with notes and follow-up dates', '🕒 A time tracker that totals hours by client',
  '❓ Flashcards for learning Spanish travel phrases', '🌍 A world capitals quiz with a leaderboard', '🎹 A little piano you can play with the keyboard', '🎨 A pixel art editor that saves my drawings', '🔁 A unit converter for length, weight and temperature', '🎂 A countdown to my next birthday and holidays'].sort(() => Math.random() - 0.5);
const POD_IDEAS = { game: 'A neon space shooter with power-ups and a boss every 5 levels', tool: 'A flood barrier quote builder: pick width and height, add install, show the total', calc: 'A mortgage calculator with extra payments and a payoff chart', tracker: 'A habit tracker with streaks and a monthly heatmap', dash: 'A sales dashboard where I type my numbers and it charts the month', quiz: 'Flashcards to learn Spanish travel phrases', visual: 'Calming particles that follow my mouse, with color themes', story: 'A choose-your-own-adventure heist story' };
async function vPods() {
  const st = await api('/api/studio'); const pods = st.tools || [];
  clearInterval(S.podSugT); let si = 0; S.podSugT = setInterval(() => { const el = document.getElementById('podSug'); if (!el) { clearInterval(S.podSugT); return; } si = (si + 1) % POD_SUGG.length; el.classList.remove('in'); void el.offsetWidth; el.textContent = POD_SUGG[si]; el.classList.add('in'); }, 3200);
  return `<div class="spread"><div><div class="titlerow"><h1 class="h1">Pods</h1>${acroPill(['Personal', 'On-Demand', 'Software'])}</div><span class="muted small">Describe it, and an AI builds it. Games, tools, calculators, trackers, dashboards. They run right here.</span></div></div>
  <section class="pn podnew"><form data-form="pod" class="col" style="gap:12px">
    <label class="sr" for="podIn">What should it be?</label><textarea id="podIn" name="description" class="inp" rows="3" placeholder="Describe what you want, in a sentence or two" required></textarea>
    <button type="button" class="podsugg" data-act="pod-sugg" title="Use this idea"><span class="ps-l">Idea</span><span id="podSug" class="ps-t">${h(POD_SUGG[0])}</span><span class="ps-go">Use it ›</span></button>
    <div class="row" style="gap:10px;align-items:flex-end">${await aiPick('engine', 'deep', '', 'AI THAT BUILDS IT')}<button class="btn">${svg('M12 5v14M5 12h14')} Build it</button></div></form></section>
  ${pods.length ? `<section class="col" style="gap:10px"><span class="lb">YOUR PODS</span><div class="podgrid">${pods.map((t) => `<a href="#/tool/${t.id}" class="podcard">
    <div class="podthumb">${t.status === 'ready' && !REMOTE ? `<iframe tabindex="-1" loading="lazy" sandbox="allow-scripts" src="/api/studio/tools/${t.id}/page?v=${encodeURIComponent(t.updatedAt || '')}" title=""></iframe>` : `<span class="podph">${h(t.icon)}</span>`}</div>
    <div class="podmeta"><b>${h(t.icon)} ${h(t.name)}</b><span class="muted small">${t.status === 'building' ? '<span class="spin"></span> Building…' : t.status === 'failed' ? 'Didn’t build. Open to try again.' : (t.engine ? 'Built by ' + h(t.engine) : 'Ready')}</span></div></a>`).join('')}</div></section>` : `<div class="empty"><span class="muted">Your Pods show up here. Describe one above, or use the idea.</span></div>`}`;
}
// ---------- Settings › Admin › Backups ----------
// Things only a real computer or phone can prove. Tick each one as you try it; anything that doesn't work
// gets a note, so it can be fixed.
const DEV_CHECKS = [
  ['walk', 'Desktop character walks and perches', 'Settings › Orb › Roaming: try Walk, then Perch. It should stroll along the bottom of the screen and sit on top of windows.'],
  ['resize', 'Desktop character resizes', 'Open the orb panel, press the resize button, drag the corner. The desktop one should grow and shrink too.'],
  ['icon', 'Windows icon looks right', 'Check the taskbar, Start menu and desktop shortcut.'],
  ['faceid', 'Face ID on the phone app', 'Settings on the phone › Your Milos & lock: turn on Face ID, close the app, open it again.'],
  ['cowork', 'Cowork between two computers', 'Add a friend with their Milo code, share a project, and have them open it.'],
  ['chars', 'Drawing your own character', 'Settings › Orb › Make your own: describe one (try adding a photo).'],
  ['hey', '“Hey Milo”', 'Turn it on in Setup or Settings › Voice, then say “Hey Milo” and ask something.'],
  ['talk', 'Talk mode from the phone', 'On the phone, press the orb and talk. The computer should answer.'],
  ['update', 'Updating', 'When the next version comes, update and check Milo comes back on its own.']
];
function devCheckPanel() {
  const st = (S.user.prefs || {}).devCheck || {}; const done = DEV_CHECKS.filter(([k]) => st[k]).length;
  return `<section class="pn col" style="gap:10px"><div class="spread"><span class="lb">TRY ON REAL DEVICES</span><span class="mono small" style="color:var(--mut)">${done} of ${DEV_CHECKS.length} checked</span></div>
  <span class="muted small">These can only be proven on your own computer and phone. Try each one and mark it.</span>
  ${DEV_CHECKS.map(([k, title, how]) => { const x = st[k]; return `<div class="dcrow"><span style="flex:1"><b>${h(title)}</b> ${x ? (x.ok ? '<span class="okc small">✓ works</span>' : '<span class="small" style="color:var(--red,#e5484d)">✗ doesn’t work</span>') : ''}<br><span class="muted small">${h(how)}</span>${x && !x.ok && x.note ? `<br><span class="small">Your note: ${h(x.note)}</span>` : ''}</span>
    <span class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn2 sm" data-act="dc-mark" data-k="${k}" data-v="1" aria-pressed="${!!(x && x.ok)}">Works</button><button class="btn2 sm" data-act="dc-mark" data-k="${k}" data-v="0" aria-pressed="${!!(x && !x.ok)}">Doesn’t</button></span></div>`; }).join('')}</section>`;
}
async function backupPanel() {
  if (REMOTE) return '';
  const { backups } = await api('/api/backups').catch(() => ({ backups: [] }));
  const fmt = (n) => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
  return `<section class="pn col" style="gap:12px"><div class="spread" style="gap:10px;flex-wrap:wrap"><span><span class="lb">BACKUPS</span><br><span class="muted small">Every day Milo saves a copy of your projects, chats, settings and keys on this computer, and keeps the last 7 days. Restoring saves how things are now first, so you can undo it.</span></span><button class="btn2" data-act="bk-now">Back up now</button></div>
    ${backups.length ? `<div class="col" style="gap:6px">${backups.map((b) => `<div class="spread bkrow"><span><b>${h(new Date(b.at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</b> <span class="muted small">${fmt(b.size)}${b.kind === 'before-restore' ? ' · saved just before a restore' : ''}</span></span><button class="btn2 sm" data-act="bk-restore" data-v="${h(b.file)}">Restore</button></div>`).join('')}</div>` : '<span class="muted small">The first backup is made a minute after Milo starts.</span>'}</section>`;
}

// ---------- Settings › Admin › Diagnostic: a full check of Milo itself ----------
const DG_ICON = { ok: '✓', warn: '!', bad: '✕' };
const DG_FIX = { 'settings/engines': 'Engines', 'settings/connections': 'Connections', 'settings/files': 'Files & folders', 'settings/phone': 'Phone', 'settings/local': 'Local models', 'settings/problems': 'Problems', 'settings/admin': 'Updates', workers: 'Workers', automations: 'Automations', chats: 'Chats', brains: 'Brains', update: 'Update Milo', cleanup: 'Clean up' };
function diagPanel() {
  const r = S.diag;
  const head = `<div class="spread" style="gap:10px;flex-wrap:wrap"><span><span class="lb">DIAGNOSTIC</span><br><span class="muted small">A full check of Milo: your AIs and connectors, speed, memory, data, disk space, background jobs and errors, with what to improve. It only looks; it doesn’t change anything.</span></span>
    <button class="btn" data-act="diag-run" ${S.diagBusy ? 'disabled' : ''}>${S.diagBusy ? '<span class="spin"></span> Checking…' : `${svg('M3 12h4l3-8 4 16 3-8h4')} ${r ? 'Run again' : 'Run full diagnostic'}`}</button></div>`;
  if (!r) return `<section class="pn col" style="gap:12px">${head}</section>`;
  if (r.error) return `<section class="pn col" style="gap:12px">${head}<span class="err">${h(r.error)}</span></section>`;
  const row = (x) => `<div class="dgrow s-${x.state}"><span class="dgic">${DG_ICON[x.state]}</span><span class="dgtx"><b>${h(x.name)}</b><span class="muted small">${h(x.detail)}</span></span>${x.fix && x.state !== 'ok' ? `<button class="btn2 sm" data-act="diag-fix" data-v="${h(x.fix)}">${h(DG_FIX[x.fix] || 'Open')}</button>` : ''}</div>`;
  const groups = r.groups.map((g) => { const l = r.items.filter((x) => x.group === g); if (!l.length) return ''; const bad = l.filter((x) => x.state !== 'ok').length; return `<details class="dggroup" ${bad ? 'open' : ''}><summary><b>${h(g)}</b><span class="muted small">${bad ? `${bad} to look at` : 'All good'}</span></summary>${l.map(row).join('')}</details>`; }).join('');
  return `<section class="pn col" style="gap:14px">${head}
    <div class="dgsum"><span class="dgchip s-bad">${r.bad} not working</span><span class="dgchip s-warn">${r.warn} to look at</span><span class="dgchip s-ok">${r.ok} fine</span><span class="muted small">Checked ${ago(r.at)}</span></div>
    ${r.improve.length ? `<div class="dgimprove"><span class="lb">WHAT TO IMPROVE</span>${r.improve.map((x) => `<div class="dgtip"><span>💡</span><span><b>${h(x.name)}:</b> ${h(x.tip)}</span>${x.fix ? `<button class="btn2 sm" data-act="diag-fix" data-v="${h(x.fix)}">${h(DG_FIX[x.fix] || 'Open')}</button>` : ''}</div>`).join('')}</div>` : ''}
    ${groups}
    ${r.cleanup && (r.cleanup.runLogs || r.cleanup.jobFiles) ? `<div class="spread dgclean"><span><b>Clean up leftovers</b><br><span class="muted small">${r.cleanup.runLogs} old run log${r.cleanup.runLogs === 1 ? '' : 's'} and ${r.cleanup.jobFiles} old scratch file${r.cleanup.jobFiles === 1 ? '' : 's'} (${h(r.cleanup.size)}). Your projects, chats, files and keys are never touched.</span></span><button class="btn2" data-act="diag-fix" data-v="cleanup">Clean up…</button></div>` : ''}</section>`;
}

// ---------- Cowork: your Crew, and sharing projects, automations and Pods ----------
const cwTag = (st) => `<span class="tag" style="color:${st === 'done' ? 'var(--a)' : st === 'running' ? 'var(--b)' : st === 'failed' ? 'var(--red)' : 'var(--mut)'}">${({ done: 'DONE', running: 'WORKING…', failed: 'DIDN’T FINISH', todo: 'TO DO', blocked: 'WAITING', review: 'CHECKING' })[st] || String(st || '').toUpperCase()}</span>`;
const CW_ICON = { project: '📁', automation: '⚡', pod: '🧩' };
const CW_KIND = { project: 'Project', automation: 'Automation', pod: 'Pod' };
async function vCowork() {
  const st = await api('/api/cowork'); S.cw = st;
  const friends = st.friends.filter((f) => f.status === 'friends');
  const reqs = st.requests.length ? `<section class="pn col" style="gap:10px;border-color:color-mix(in srgb,var(--a) 45%,transparent)"><span class="lb okc">WANTS TO JOIN YOUR CREW</span>${st.requests.map((r) => `<div class="spread"><span><b>${h(r.name)}</b> <span class="muted small">${ago(r.at)}</span></span><span class="row" style="gap:6px"><button class="btn sm" data-act="cw-req" data-id="${r.id}" data-v="1">Add to Crew</button><button class="btn2 sm" data-act="cw-req" data-id="${r.id}" data-v="0">No thanks</button></span></div>`).join('')}</section>` : '';
  const invited = st.joined.filter((j) => j.status === 'invited');
  const inv = invited.length ? `<section class="pn col" style="gap:10px;border-color:color-mix(in srgb,var(--a) 45%,transparent)"><span class="lb okc">SHARED WITH YOU · NEW</span>${invited.map((j) => `<div class="spread"><span>${CW_ICON[j.kind] || '📦'} <b>${h(j.name)}</b><br><span class="muted small">From ${h(j.from || 'your Crew')} · ${h(j.roleName)}</span></span><span class="row" style="gap:6px"><button class="btn sm" data-act="cw-accept" data-id="${j.id}">Open</button><button class="btn2 sm" data-act="cw-leave" data-id="${j.id}">Decline</button></span></div>`).join('')}</section>` : '';
  const crew = `<section class="pn col" style="gap:12px"><div class="spread"><span class="lb">YOUR CREW</span><span class="muted small">${friends.length} ${friends.length === 1 ? 'person' : 'people'}</span></div>
    ${st.friends.length ? `<div class="cwcrew">${st.friends.map((f) => `<div class="cwfriend"><span class="cwav" style="--h:${(f.name.charCodeAt(0) * 47) % 360}">${h((f.name[0] || '?').toUpperCase())}</span><span class="cwfn"><b>${h(f.name)}</b><span class="muted small">${f.status === 'friends' ? 'In your Crew' : f.note || 'Waiting for them to accept'}</span></span><button class="mh-alx" data-act="cw-unfriend" data-id="${f.id}" aria-label="Remove ${h(f.name)}" title="Remove">×</button></div>`).join('')}</div>` : '<span class="muted small">Nobody yet. Swap Milo codes with someone once, and sharing with them is one tap after that.</span>'}
    <form data-form="cw-friend" class="row" style="gap:8px;flex-wrap:nowrap"><input name="code" class="inp mono" placeholder="Paste their Milo code (starts with milo1.)" autocomplete="off" aria-label="Their Milo code" style="flex:1;min-width:0"><button class="btn">Add</button></form>
    <details class="cwmy"><summary class="small">Your Milo code (send it to people you trust)</summary><div class="row" style="gap:8px;margin-top:8px;flex-wrap:nowrap"><code class="cwcode">${h(st.code)}</code><button class="btn2 sm" data-act="copy-text" data-v="${h(st.code)}">Copy</button></div><span class="muted small">Anyone with this code can ask to join your Crew. Nothing is shared until you share it.</span></details></section>`;
  const live = st.joined.filter((j) => j.status !== 'invited');
  const withYou = `<section class="col" style="gap:10px"><span class="lb">SHARED WITH YOU</span>${live.length ? `<div class="cwgrid">${live.map((j) => `<a href="#/cowork/j/${j.id}" class="cwcard"><span class="cwic">${CW_ICON[j.kind] || '📦'}</span><span class="cwct"><b>${h(j.name)}</b><span class="muted small">${h(j.from ? 'From ' + j.from : 'Opening…')} · ${h(j.roleName || '')}</span><span class="cwst s-${j.status}">${{ live: 'Live', waiting: 'Waiting for their Milo', stopped: 'No longer shared', gone: 'Removed by the owner' }[j.status] || h(j.status)}${j.updated ? ' · updated ' + ago(j.updated) : ''}</span></span></a>`).join('')}</div>` : '<span class="muted small">When someone shares with you, it shows up here. Got a share code? Press “Join with a code”.</span>'}</section>`;
  const mine = `<section class="col" style="gap:10px"><span class="lb">YOU’RE SHARING</span>${st.shares.length ? st.shares.map((s) => `<div class="pn cwshare"><div class="spread" style="gap:10px"><span>${CW_ICON[s.kind]} <b>${h(s.name)}</b> <span class="tag">${h(s.roleName)}</span><br><span class="muted small">${s.guests.length ? 'With ' + s.guests.map((g) => h(g.name)).join(', ') : 'Nobody has opened it yet'}${s.comments.length ? ` · ${s.comments.length} comment${s.comments.length === 1 ? '' : 's'}` : ''}</span></span>
      <span class="row" style="gap:6px">${friends.length ? `<select class="inp sm" data-change="cw-send" data-id="${s.id}" aria-label="Send to someone in your Crew" style="width:auto"><option value="">Send to…</option>${friends.map((f) => `<option value="${f.id}">${h(f.name)}</option>`).join('')}</select>` : ''}<button class="btn2 sm" data-act="copy-text" data-v="${h(s.code)}">Copy share code</button><button class="btn-danger sm" data-act="cw-stop" data-id="${s.id}">Stop sharing</button></span></div>
      ${s.comments.length ? `<div class="cwcomments">${s.comments.slice(-4).map((c) => `<div class="cwcm"><b>${h(c.who)}</b> <span class="muted small">${ago(c.at)}</span><br>${h(c.text)}</div>`).join('')}</div>` : ''}</div>`).join('') : '<span class="muted small">Nothing yet. Press “Share something”.</span>'}</section>`;
  return `<div class="spread" style="gap:12px"><div><div class="titlerow"><h1 class="h1">Cowork</h1></div><span class="muted small">Share projects, automations and Pods with people who use Milo. Send a copy, or share it live so they can view, comment or edit.</span></div>
    <span class="row" style="gap:8px"><button class="btn" data-act="cw-share">${svg('M12 5v14M5 12h14')} Share something</button><button class="btn2" data-act="cw-join">Join with a code</button></span></div>
    ${reqs}${inv}${crew}${withYou}${mine}
    <span class="muted small">How it stays private: everything goes through the same encrypted relay as your phone, with its own key for each share. Keys, passwords, chats and the files on your computer are never shared. Live shares run on the owner’s computer, with the owner’s AIs.</span>`;
}
async function cwShareModal(pre) {
  const [pl, st] = await Promise.all([api('/api/projects').catch(() => ({ projects: [] })), api('/api/studio').catch(() => ({ tools: [] }))]);
  const items = [...(pl.projects || []).map((p) => ({ kind: p.kind === 'automation' ? 'automation' : 'project', id: p.id, name: p.name })), ...(st.tools || []).filter((t) => t.status === 'ready').map((t) => ({ kind: 'pod', id: t.id, name: t.name }))];
  if (!items.length) { toast('Make a project, automation or Pod first.'); return; }
  const friends = ((S.cw || {}).friends || []).filter((f) => f.status === 'friends');
  const roles = [['copy', 'Send a copy', 'They get their own version to change. Nothing syncs back.'], ['view', 'Can view', 'They see it live as it changes.'], ['comment', 'Can comment', 'They see it live and can leave comments.'], ['edit', 'Can edit', 'They can change steps and run them, using your AIs on your computer.']];
  modal(`<h2 class="h2" style="margin:0">Share something</h2>
    <form data-form="cw-share" class="col" style="gap:14px"><div class="field"><label class="lb" for="cwItem">WHAT</label><select id="cwItem" name="item" class="inp">${['project', 'automation', 'pod'].map((k) => { const l = items.filter((x) => x.kind === k); return l.length ? `<optgroup label="${CW_KIND[k]}s">${l.map((x) => `<option value="${x.kind}:${x.id}" ${pre && pre === x.id ? 'selected' : ''}>${CW_ICON[k]} ${h(x.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></div>
    <div class="field"><span class="lb">HOW</span><div class="col cwroles" style="gap:6px">${roles.map(([k, l, w], i) => `<label class="cwrole"><input type="radio" name="role" value="${k}" ${i === 1 ? 'checked' : ''}><span><b>${l}</b><br><span class="muted small">${w}</span></span></label>`).join('')}</div></div>
    <div class="field"><span class="lb">WHO</span>${friends.length ? `<div class="cwpick">${friends.map((f) => `<label class="cwpickrow"><input type="checkbox" name="friends" value="${f.id}"><span class="cwav" style="--h:${(f.name.charCodeAt(0) * 47) % 360}">${h((f.name[0] || '?').toUpperCase())}</span><b>${h(f.name)}</b></label>`).join('')}</div><span class="muted small">Pick people from your Crew, or pick nobody and you’ll get a share code to send any way you like.</span>` : '<span class="muted small">You’ll get a share code to send. Add people to your Crew in Cowork, and next time sharing is just picking them from a list.</span>'}</div>
    <div class="row" style="gap:8px;justify-content:flex-end"><button type="button" class="btn2" data-act="modal-close">Cancel</button><button class="btn">Share</button></div></form>`);
}
async function vCoworkJoined(id) {
  let j; try { j = await api('/api/cowork/joined/' + id); } catch { return '<div class="empty"><span class="muted">That share isn’t here anymore.</span></div>'; }
  S.ctx = { k: 'cowork', sub: j.name };
  const sn = j.snap; const open_ = j.status !== 'stopped' && j.status !== 'gone'; const canC = open_ && ['comment', 'edit'].includes(j.role), canE = open_ && j.role === 'edit';
  const head = `<div class="spread"><a href="#/cowork" class="chip" style="display:inline-flex;align-items:center;text-decoration:none">← Cowork</a><span class="row" style="gap:6px"><button class="btn2 sm" data-act="cw-refresh" data-id="${j.id}">Refresh</button>${j.role === 'copy' && sn ? `<button class="btn sm" data-act="cw-copy" data-id="${j.id}">Add to my Milo</button>` : ''}<button class="btn2 sm" data-act="cw-leave" data-id="${j.id}">Remove</button></span></div>
    <div><h1 class="h1" style="margin:0">${CW_ICON[j.kind] || '📦'} ${h(j.name)}</h1><span class="muted small">${j.from ? 'Shared by ' + h(j.from) : ''} · ${h(j.roleName || '')}${j.updated ? ' · updated ' + ago(j.updated) : ''}</span></div>
    ${j.status === 'stopped' ? '<section class="pn"><b>This isn’t shared with you anymore.</b> <span class="muted small">You can still see the last version.</span></section>' : ''}`;
  if (!sn) return `${head}<section class="pn podwait">${orb(80)}<b>Waiting for ${h(j.from || 'their')} Milo</b><span class="muted small">It opens as soon as their computer is on with Milo running. Milo keeps trying.</span></section>`;
  let body = '';
  if (sn.kind === 'pod') {
    body = `<div class="cwpod"><iframe sandbox="allow-scripts" title="${h(sn.name)}" srcdoc="${h(sn.html || '')}"></iframe></div>${canE ? `<form data-form="cw-improve" data-id="${j.id}" class="podchange"><input name="text" class="inp" placeholder="Change it: e.g. add a pause button" autocomplete="off" aria-label="Change it"><button class="btn">Change it</button></form><span class="muted small">Changes are built on ${h(j.from || 'the owner')}’s computer.</span>` : ''}`;
  } else {
    body = `${sn.about && !/_\(What is this project for\?/.test(sn.about) ? `<section class="pn"><span class="lb">ABOUT</span><div class="small" style="white-space:pre-wrap;margin-top:6px">${h(sn.about.slice(0, 1500))}</div></section>` : ''}
      <section class="col" style="gap:8px"><span class="lb">STEPS</span>${(sn.tasks || []).map((t) => `<div class="pn cwtask"><div class="spread" style="gap:10px"><span><b>${h(t.icon || '')} ${h(t.title)}</b><br><span class="muted small">${h(t.engine || (t.kind === 'approve' ? 'You approve this' : ''))}</span></span><span class="row" style="gap:6px">${cwTag(t.status)}${canE && t.kind !== 'approve' ? `<button class="btn2 sm" data-act="cw-op" data-id="${j.id}" data-op="run" data-t="${h(t.id)}">Run</button>` : ''}${canE ? `<button class="btn2 sm" data-act="cw-op" data-id="${j.id}" data-op="status" data-t="${h(t.id)}" data-s="${t.status === 'done' ? 'todo' : 'done'}">${t.status === 'done' ? 'Mark to do' : 'Mark done'}</button>` : ''}</span></div>
        ${t.goal ? `<div class="small muted" style="margin-top:6px">${h(t.goal.slice(0, 400))}</div>` : ''}${t.result ? `<details style="margin-top:6px"><summary class="small">Result</summary><div class="small" style="white-space:pre-wrap">${h(t.result)}</div></details>` : ''}</div>`).join('') || '<span class="muted small">No steps yet.</span>'}</section>
      ${canE ? `<form data-form="cw-add" data-id="${j.id}" class="row" style="gap:8px;flex-wrap:nowrap"><input name="title" class="inp" placeholder="Add a step" required aria-label="New step" style="flex:1;min-width:0"><button class="btn">Add</button></form>` : ''}`;
  }
  const comments = `<section class="pn col" style="gap:10px"><span class="lb">COMMENTS</span>${(j.comments || []).length ? j.comments.map((c) => `<div class="cwcm"><b>${h(c.who)}</b> <span class="muted small">${ago(c.at)}</span><br>${h(c.text)}</div>`).join('') : '<span class="muted small">No comments yet.</span>'}
    ${canC ? `<form data-form="cw-comment" data-id="${j.id}" class="row" style="gap:8px;flex-wrap:nowrap"><input name="text" class="inp" placeholder="Leave a comment" required aria-label="Comment" style="flex:1;min-width:0"><button class="btn">Send</button></form>` : ''}</section>`;
  return `${head}${body}${j.role === 'copy' ? '' : comments}`;
}

// ---------- Brains: knowledge libraries on this computer ----------
const BR_TYPES = [['github', 'GitHub repo', 'github.com/owner/repo'], ['url', 'Website', 'https://… (a page or a whole site)'], ['folder', 'Folder on this computer', 'C:\\Users\\you\\Documents\\Manuals'], ['note', 'Paste text', '']];
async function vBrains(id) {
  if (id) return vBrain(id);
  const { brains } = await api('/api/brains');
  const fmt = (n) => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : n > 1e3 ? Math.round(n / 1e3) + ' KB' : n + ' B';
  return `<div class="spread" style="gap:12px"><div><h1 class="h1">Brains</h1><span class="muted small">Knowledge libraries that live on your computer: GitHub repos, websites, manuals, your own folders. Milo searches them whenever you chat, even offline, and tells you which source it used.</span></div></div>
    <section class="pn"><form data-form="brain-new" class="col" style="gap:10px"><span class="lb">NEW BRAIN</span><div class="row" style="gap:8px;flex-wrap:wrap"><input name="name" class="inp" placeholder="Name it: e.g. Survival library, Our workflow, Electronics" style="flex:1 1 240px"><input name="about" class="inp" placeholder="What it’s for (optional)" style="flex:2 1 260px"><button class="btn">${svg('M12 5v14M5 12h14')} Make it</button></div></form></section>
    <form data-form="brain-search" class="row" style="gap:8px;flex-wrap:nowrap"><input name="q" class="inp" placeholder="Search all your Brains (works offline)" aria-label="Search your Brains" style="flex:1;min-width:0" value="${h(S.brQ || '')}"><button class="btn2">Search</button></form>
    <div id="brHits"></div>
    ${brains.length ? `<div class="cwgrid">${brains.map((b) => `<a href="#/brains/${b.id}" class="cwcard"><span class="cwic">${h(b.icon)}</span><span class="cwct"><b>${h(b.name)}</b><span class="muted small">${b.sources.length} source${b.sources.length === 1 ? '' : 's'} · ${fmt(b.bytes)} of text${b.busy ? ' · <span class="spin"></span> adding' : ''}</span>${b.about ? `<span class="muted small">${h(b.about)}</span>` : ''}${b.on === false ? '<span class="cwst">Paused: Milo won’t use it</span>' : ''}</span></a>`).join('')}</div>` : `<div class="empty">${orb(60, 'mini', true)}<span class="muted">No Brains yet. Make one for anything you want Milo to know cold: your work, a hobby, or everything you’d need if the internet went down.</span></div>`}`;
}
async function vBrain(id) {
  let b; try { b = (await api('/api/brains/' + id)).brain; } catch { return '<div class="empty"><span class="muted">That Brain isn’t here anymore.</span></div>'; }
  S.ctx = { k: 'brains', sub: b.name, rk: 'brain', rid: b.id };
  const t = S.brType || 'github'; const tt = BR_TYPES.find((x) => x[0] === t);
  const fmt = (n) => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : n > 1e3 ? Math.round(n / 1e3) + ' KB' : n + ' B';
  return `<div class="spread"><a href="#/brains" class="chip" style="display:inline-flex;align-items:center;text-decoration:none">← All Brains</a><span class="row" style="gap:6px"><button class="btn2 sm" data-act="brain-on" data-id="${b.id}" data-v="${b.on === false ? 1 : 0}">${b.on === false ? 'Let Milo use it' : 'Pause it'}</button><button class="btn-danger sm" data-act="brain-del" data-id="${b.id}">Delete</button></span></div>
    <div><h1 class="h1" style="margin:0">${h(b.icon)} ${h(b.name)}</h1><span class="muted small">${b.sources.length} source${b.sources.length === 1 ? '' : 's'} · ${fmt(b.bytes)} of text · ${b.chunks} passages${b.about ? ' · ' + h(b.about) : ''}</span></div>
    <section class="pn col" style="gap:12px"><span class="lb">ADD TO THIS BRAIN</span><div class="row" style="gap:6px;flex-wrap:wrap">${BR_TYPES.filter((x) => !(REMOTE && x[0] === 'folder')).map(([k, l]) => `<button type="button" class="chip${k === t ? ' on' : ''}" data-act="brain-type" data-v="${k}">${l}</button>`).join('')}</div>
      <form data-form="brain-add" data-id="${b.id}" data-type="${t}" class="col" style="gap:8px">${t === 'note' ? `<input name="title" class="inp" placeholder="Title" required><textarea name="text" class="inp" rows="6" placeholder="Paste text: notes, a manual, how you do things…" required></textarea>` : `<input name="ref" class="inp mono" placeholder="${h(tt[2])}" required autocomplete="off">`}
      ${t === 'url' ? '<label class="small row" style="gap:8px;align-items:center">Also read up to <input name="pages" type="number" class="inp" value="30" min="1" max="500" style="width:90px"> linked pages on the same site</label>' : ''}<div><button class="btn">Add</button></div></form>
      <div class="spread" style="gap:10px;border-top:1px solid var(--line);padding-top:10px"><span class="small"><b>Not sure what to add?</b> Milo can search the web for free sources for this Brain.</span><button class="btn2 sm" data-act="brain-suggest" data-id="${b.id}">Suggest sources</button></div><div id="brSug"></div></section>
    ${await brainFlowHtml(b)}
    <section class="col" style="gap:8px"><span class="lb">SOURCES</span>${b.sources.length ? b.sources.map((s) => `<div class="pn spread" style="gap:10px"><span style="min-width:0"><b class="brsrc">${{ github: '🐙', url: '🌐', folder: '📁', note: '📝' }[s.type]} ${h(s.ref)}</b><br><span class="muted small">${s.status === 'adding' ? `<span class="spin"></span> Adding… ${s.files} file${s.files === 1 ? '' : 's'} so far` : s.status === 'failed' ? `<span class="err">${h(s.error || 'Didn’t work.')}</span>` : `${s.files} file${s.files === 1 ? '' : 's'} · ${fmt(s.bytes)} · added ${ago(s.doneAt || s.at)}`}</span></span><button class="mh-alx" data-act="brain-src-del" data-id="${b.id}" data-v="${s.id}" aria-label="Remove this source" title="Remove">×</button></div>`).join('') : '<span class="muted small">Nothing in it yet.</span>'}</section>
    <form data-form="brain-search" data-id="${b.id}" class="row" style="gap:8px;flex-wrap:nowrap"><input name="q" class="inp" placeholder="Search this Brain" aria-label="Search this Brain" style="flex:1;min-width:0"><button class="btn2">Search</button></form><div id="brHits"></div>
    <span class="muted small">Milo uses your Brains in every chat on its own, and only adds things to its memory if you ask. Tip: a GitHub repo or a documentation site is the quickest way to make Milo an expert in something.</span>`;
}
// Build a Brain with a workflow (optional): a research team, or any workflow of yours. When it finishes, everything it
// found goes into the Brain.
async function brainFlowHtml(b) {
  let fl = null; try { fl = await api('/api/studio/flows'); } catch { return ''; }
  const pre = fl.flows.filter((f) => ['research', 'thinking', 'data'].includes(f.cat));
  return `<details class="pn col" style="gap:10px"${b.buildProject ? ' open' : ''}><summary class="lb" style="cursor:pointer">BUILD IT WITH A WORKFLOW (OPTIONAL)</summary>
    <span class="muted small">Let a team of AIs gather what this Brain should know: for example a lead AI splits the topic, researchers dig in at the same time, a fact-checker checks. When it finishes, everything it found goes into this Brain.</span>
    ${b.buildProject ? `<a class="small" href="#/project/${b.buildProject}">See the workflow that’s building it →</a>` : ''}
    <form data-form="brain-flow" data-id="${b.id}" class="col" style="gap:8px"><select name="pick" class="inp">${pre.map((f) => `<option value="p:${f.key}">${h(f.name)} (preset)</option>`).join('')}${(fl.mine || []).map((w) => `<option value="w:${w.id}">${h(w.name)} (yours)</option>`).join('')}</select>
      <textarea name="focus" class="inp" rows="2" placeholder="What should it focus on? (optional) e.g. flood barrier building codes in Florida and how they changed since 2020"></textarea>
      <div class="err" id="formErr"></div><div><button class="btn2">Start building it</button></div></form></details>`;
}
function brHitsHtml(r) {
  if (!r.hits.length) return `<div class="muted small">Nothing found${r.searched ? ` in ${r.searched} passages` : ''}.</div>`;
  return `<section class="col" style="gap:8px">${r.hits.map((x) => `<div class="pn"><span class="muted small">${h(x.brain)} · ${h(x.file)}</span><div class="small" style="white-space:pre-wrap;margin-top:6px">${h(x.text.slice(0, 900))}</div></div>`).join('')}</section>`;
}
async function vTool(id) {
  const st = await api('/api/studio'); const t = st.tools.find((x) => x.id === id);
  if (!t) return '<div class="empty"><span class="muted">That Pod isn’t here anymore.</span></div>';
  S.ctx = { k: 'pod', sub: t.name, rk: 'pod', rid: t.id };
  return `<div class="spread"><a href="#/pods" class="chip" style="display:inline-flex;align-items:center;text-decoration:none">← All Pods</a><span style="display:flex;gap:6px;flex-wrap:wrap">${t.status === 'building' ? stTag('running') : ''}${t.status === 'ready' ? `<button class="btn sm" data-act="cw-share" data-id="${t.id}">${svg(ICON.cowork)} Share</button>` : ''}<button class="btn2 sm" data-act="pod-full">Full screen</button>${window.miloDesktop && window.miloDesktop.newTab ? `<button class="btn2 sm" data-act="pod-tab" data-id="${t.id}">Open in a new tab</button>` : ''}<button class="btn-danger sm" data-act="pod-del" data-id="${t.id}">Delete</button></span></div>
  <div class="podhead"><h1 class="h1" style="margin:0;display:flex;align-items:center;gap:8px">${h(t.icon)} ${h(t.name)}<button type="button" class="ib sm" data-act="rn" data-k="pod" data-id="${t.id}" data-n="${h(t.name)}" title="Rename" aria-label="Rename">${svg(ICON.pencil)}</button></h1></div>
  ${t.status === 'failed' ? `<div class="pn err">${h(t.error || 'It didn’t build.')}</div>` : ''}
  ${REMOTE ? '<section class="pn"><span class="muted">Pods open on your computer for now.</span></section>' : t.status === 'building' && !t.updatedAt ? `<section class="pn podwait">${orb(90)}<b>Building your ${t.kind === 'game' ? 'game' : 'Pod'}…</b><span class="muted small">This usually takes a minute or two. The orb taps you when it’s ready.</span></section>` : `<iframe class="toolframe" id="toolFrame" data-id="${t.id}" title="${h(t.name)}" sandbox="allow-scripts allow-forms allow-modals allow-downloads allow-pointer-lock" allow="fullscreen; gamepad" src="/api/studio/tools/${t.id}/page?v=${encodeURIComponent(t.updatedAt || '')}"></iframe>`}
  <form data-form="pod-change" data-id="${t.id}" class="podchange"><label class="sr" for="podCh">Change it</label><input id="podCh" name="description" class="inp" placeholder="Change it: e.g. make it harder, add a pause button, use blue" autocomplete="off"><button class="btn">${t.status === 'building' ? '<span class="spin"></span>' : 'Change it'}</button></form>`;
}
addEventListener('message', async (e) => {
  const fr = document.getElementById('toolFrame'); const d = e.data || {};
  if (!fr || e.source !== fr.contentWindow || !d.miloTool || !['get', 'set'].includes(d.op)) return;
  let value = null; try { value = (await api(`/api/studio/tools/${fr.dataset.id}/data`, { method: 'POST', body: { op: d.op, key: d.key, value: d.value } })).value ?? null; } catch {}
  fr.contentWindow.postMessage({ miloReply: d.req, value }, '*');
});

// ---------- Milo Minis ----------
// ---- Mini looks: 10 characters × 10 colours = 100 ways a Mini can look ----
const MINI_CHARS = [
  ['Orb', '<circle cx="24" cy="25" r="16" fill="currentColor"/><circle cx="18" cy="19" r="5" fill="#fff" opacity=".45"/>'],
  ['Robot', '<path d="M24 4v6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><circle cx="24" cy="4" r="2.5" fill="currentColor"/><rect x="9" y="11" width="30" height="27" rx="8" fill="currentColor"/><rect x="14" y="18" width="20" height="10" rx="5" fill="#0b1418"/><circle cx="19" cy="23" r="2.4" fill="#fff"/><circle cx="29" cy="23" r="2.4" fill="#fff"/><rect x="18" y="32" width="12" height="2.5" rx="1.2" fill="#0b1418" opacity=".55"/>'],
  ['Cat', '<path d="M10 14l4-10 8 8h4l8-8 4 10v16a14 12 0 0 1-28 0z" fill="currentColor"/><circle cx="18" cy="25" r="2.6" fill="#0b1418"/><circle cx="30" cy="25" r="2.6" fill="#0b1418"/><path d="M22 31l2 2 2-2" stroke="#0b1418" stroke-width="1.8" fill="none" stroke-linecap="round"/>'],
  ['Owl', '<ellipse cx="24" cy="27" rx="15" ry="17" fill="currentColor"/><path d="M11 14l5 4M37 14l-5 4" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="18" cy="23" r="6" fill="#fff"/><circle cx="30" cy="23" r="6" fill="#fff"/><circle cx="18" cy="23" r="2.8" fill="#0b1418"/><circle cx="30" cy="23" r="2.8" fill="#0b1418"/><path d="M22 29l2 3 2-3z" fill="#FFC64A"/>'],
  ['Fox', '<path d="M6 8l10 8h16l10-8-2 16-16 18-16-18z" fill="currentColor"/><path d="M14 26l10 16 10-16-10 4z" fill="#fff" opacity=".9"/><circle cx="18" cy="22" r="2.4" fill="#0b1418"/><circle cx="30" cy="22" r="2.4" fill="#0b1418"/><circle cx="24" cy="33" r="2" fill="#0b1418"/>'],
  ['Ghost', '<path d="M8 40V22a16 16 0 0 1 32 0v18l-5-4-5 4-6-4-6 4-5-4z" fill="currentColor"/><ellipse cx="18" cy="22" rx="2.6" ry="3.4" fill="#0b1418"/><ellipse cx="30" cy="22" rx="2.6" ry="3.4" fill="#0b1418"/>'],
  ['Star', '<path d="M24 4l5.6 12.4L43 18l-10 9.4L35.6 41 24 34.4 12.4 41 15 27.4 5 18l13.4-1.6z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="20" cy="23" r="2.2" fill="#0b1418"/><circle cx="28" cy="23" r="2.2" fill="#0b1418"/><path d="M21 28q3 2.4 6 0" stroke="#0b1418" stroke-width="1.6" fill="none" stroke-linecap="round"/>'],
  ['Blob', '<path d="M24 5c8 8 16 15 16 24a16 14 0 0 1-32 0c0-9 8-16 16-24z" fill="currentColor"/><circle cx="19" cy="29" r="2.6" fill="#0b1418"/><circle cx="29" cy="29" r="2.6" fill="#0b1418"/><circle cx="17" cy="21" r="3" fill="#fff" opacity=".4"/>'],
  ['Bear', '<circle cx="12" cy="13" r="6" fill="currentColor"/><circle cx="36" cy="13" r="6" fill="currentColor"/><circle cx="24" cy="26" r="16" fill="currentColor"/><ellipse cx="24" cy="31" rx="7" ry="5.5" fill="#fff" opacity=".85"/><circle cx="18" cy="23" r="2.4" fill="#0b1418"/><circle cx="30" cy="23" r="2.4" fill="#0b1418"/><ellipse cx="24" cy="29.5" rx="2.4" ry="1.8" fill="#0b1418"/>'],
  ['Penguin', '<ellipse cx="24" cy="26" rx="14" ry="18" fill="currentColor"/><ellipse cx="24" cy="30" rx="9" ry="12" fill="#fff" opacity=".9"/><circle cx="19" cy="17" r="2.4" fill="#fff"/><circle cx="29" cy="17" r="2.4" fill="#fff"/><circle cx="19" cy="17" r="1.2" fill="#0b1418"/><circle cx="29" cy="17" r="1.2" fill="#0b1418"/><path d="M21 22l3 3 3-3z" fill="#FFB03A"/>']
];
const MINI_COLORS = [['Teal', '#34E3C4'], ['Blue', '#4C8DF6'], ['Purple', '#9B6BFF'], ['Pink', '#FF6FB5'], ['Red', '#FF5A5A'], ['Orange', '#FF9A3C'], ['Gold', '#FFCC3D'], ['Green', '#3DD68C'], ['Lime', '#B6E84A'], ['Silver', '#B8C4CC']];
function miniAvatar(m, size = 40) {
  if (!m || !m.look) return `<span class="miniav emo" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.6)}px">${h((m && m.icon) || '✨')}</span>`;
  const c = MINI_CHARS[m.look.c] || MINI_CHARS[0], col = (MINI_COLORS[m.look.col] || MINI_COLORS[0])[1];
  return `<span class="miniav" style="width:${size}px;height:${size}px;color:${col}" title="${h(c[0])}"><svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${c[1]}</svg></span>`;
}
function miniLookPicker(v) {
  const lk = v.look || { c: 0, col: 0 };
  return `<div class="field" style="flex:0 0 auto"><span class="lb">LOOK</span><div class="row" style="gap:8px;align-items:center">${miniAvatar({ look: lk }, 44).replace('class="miniav"', 'class="miniav" id="miniPrev"')}
    <select class="inp" id="mlc" aria-label="Character" data-act="mini-look" style="width:120px">${MINI_CHARS.map((c, i) => `<option value="${i}" ${lk.c === i ? 'selected' : ''}>${c[0]}</option>`).join('')}</select>
    <span class="minicols" role="radiogroup" aria-label="Colour">${MINI_COLORS.map(([n, hex], i) => `<button type="button" class="minicol${lk.col === i ? ' on' : ''}" data-act="mini-col" data-v="${i}" title="${n}" aria-label="${n}" style="background:${hex}"></button>`).join('')}</span>
    <input type="hidden" name="look" id="mlook" value="${lk.c}:${lk.col}"></div></div>`;
}
function miniLookPaint() { const c = +(document.getElementById('mlc') || {}).value || 0; const col = +((document.querySelector('.minicol.on') || {}).dataset || {}).v || 0; const inp = document.getElementById('mlook'); if (inp) inp.value = c + ':' + col; const pv = document.getElementById('miniPrev'); if (pv) pv.outerHTML = miniAvatar({ look: { c, col } }, 44).replace('class="miniav"', 'class="miniav" id="miniPrev"'); }
async function vMinis(id) {
  let mt = ''; if (id === 'mine' || id === 'presets') { mt = id; id = undefined; }
  const { minis, starters } = await api('/api/minis');
  const m = id && id !== 'new' ? minis.find((x) => x.id === id) : null;
  if (id) {
    if (m) S.ctx = { k: 'minis', sub: m.name, rk: 'mini', rid: m.id };
    const s0 = !m && S.miniStart ? starters.find((x) => x.name === S.miniStart) : null; const v = m || s0 || {};
    return `<a href="#/minis" class="btn2 sm" style="display:inline-flex;text-decoration:none;align-self:flex-start">← Milo Minis</a><section class="pn col" style="gap:12px;max-width:860px"><span class="lb okc">${m ? 'EDIT MINI' : 'NEW MINI'}</span>
    <form data-form="mini" data-id="${m ? m.id : ''}" class="col" style="gap:12px"><div class="row" style="gap:10px;align-items:flex-end">${miniLookPicker(v)}<div class="field" style="flex:1 1 240px"><label class="lb" for="mn">NAME</label><input id="mn" name="name" class="inp" value="${h(v.name || '')}" placeholder="Leave empty for “Mini ${minis.length + 1}”"></div>${await aiPick('engine', 'deep', v.engine, 'WHICH AI IT USES')}</div>
    <div class="field"><label class="lb" for="mins">WHAT IT DOES</label><textarea id="mins" name="instructions" class="inp" rows="5" required placeholder="You write quotes for FloodGuard USA flood barriers…">${h(v.instructions || '')}</textarea></div>
    <div class="field"><label class="lb" for="mno">WHAT IT SHOULD KNOW (OPTIONAL)</label><textarea id="mno" name="notes" class="inp" rows="4" placeholder="Prices, products, your tone, anything it should always keep in mind">${h(v.notes || '')}</textarea></div>
    ${(() => { const pid = m ? m.projectId : S.miniProject; return `<div class="field"><label class="lb" for="mpj">PROJECT (OPTIONAL)</label><select id="mpj" name="projectId" class="inp"><option value="">Not in a project</option>${SB.projects.filter((p) => p.kind !== 'workflow').map((p) => `<option value="${p.id}" ${pid === p.id ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select><span class="muted small">Its chats use the project’s brief and files, and it shows on the project’s page.</span></div>`; })()}
    <div class="field"><label class="lb" for="mf">ITS FILES (OPTIONAL)</label><div class="row" style="gap:8px;flex-wrap:wrap">${window.miloDesktop && window.miloDesktop.pickFolder ? '<button type="button" class="btn2 sm" data-act="mini-pick">Pick a folder…</button>' : ''}<input id="mf" name="folder" class="inp mono" style="flex:1 1 260px" value="${h(v.folder || '')}" placeholder="A folder with price sheets, examples, docs"></div><span class="muted small">It can read what’s in this folder (it never changes your files).</span></div>
    ${await (async () => { let fl = null; try { fl = await api('/api/studio/flows'); } catch { return ''; } const cur = v.workflow || '';
      return `<div class="field"><label class="lb" for="mwf">ITS WORKFLOW (OPTIONAL)</label><select id="mwf" name="workflow" class="inp"><option value="">None: it just chats</option>${(fl.mine || []).map((w) => `<option value="w:${w.id}" ${cur === 'w:' + w.id ? 'selected' : ''}>${h(w.name)} (yours)</option>`).join('')}${fl.flows.map((f) => `<option value="p:${f.key}" ${cur === 'p:' + f.key ? 'selected' : ''}>${h(f.name)} (preset)</option>`).join('')}</select><span class="muted small">A team of AI steps this Mini can run for its job (on its schedule too). Design one in <a href="#/workflows">Workflows</a>.</span></div>`; })()}
    ${(() => { const sc = v.schedule || {}; const on = !!sc.on || !!S.miniSched; if (S.miniSched) { S.miniSched = false; setTimeout(() => { const x = document.querySelector('.schedbox'); if (x) x.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 150); } const ev = sc.every || 'day'; const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      return `<section class="schedbox${on ? ' on' : ''}"><label class="spread" style="cursor:pointer"><span><span class="lb okc">RUNS ON ITS OWN</span><br><span class="muted small">Optional. Give it a job to do on a schedule. Each run shows up as a chat, and Milo taps you when it’s done. You can turn this on later too.</span></span><input type="checkbox" class="su-switch" name="schedOn" value="on" ${on ? 'checked' : ''} data-act="sched-toggle" aria-label="Runs on its own"></label>
      <div class="schedfields"><div class="field"><label class="lb" for="mjt">ITS JOB EACH TIME</label><textarea id="mjt" name="schedTask" class="inp" rows="2" placeholder="e.g. Check my quotes from the last 3 days that haven’t been answered and write a friendly follow-up for each">${h(sc.task || '')}</textarea></div>
      <div class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:1 1 180px"><label class="lb" for="mje">HOW OFTEN</label><select id="mje" name="schedEvery" class="inp">${[['hour', 'Every hour'], ['day', 'Every day'], ['weekdays', 'Every weekday'], ['week', 'Once a week'], ['month', 'Once a month (the 1st)']].map(([k, l]) => `<option value="${k}" ${ev === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field" style="flex:1 1 160px"><label class="lb" for="mjd">ON</label><select id="mjd" name="schedDay" class="inp">${DAYS.map((d, i) => `<option value="${i}" ${(sc.day ?? 1) === i ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
      <div class="field" style="flex:0 0 140px"><label class="lb" for="mjti">AT</label><input id="mjti" name="schedTime" type="time" class="inp" value="${h(sc.time || '08:00')}"></div></div>
      <span class="muted small">Runs while Milo is running on this computer. Every hour uses the minutes you set (8:15 means quarter past each hour). “On” is for once a week.</span></div></section>`; })()}
    <div class="field"><label class="lb" for="mst">THINGS TO ASK IT (ONE PER LINE)</label><textarea id="mst" name="starters" class="inp" rows="3">${h((v.starters || []).join('\n'))}</textarea></div>
    <div class="err" id="formErr"></div><div style="display:flex;gap:8px"><button class="btn">${m ? 'Save' : 'Make my Mini'}</button>${m ? `<button type="button" class="btn-danger" data-act="mini-del" data-id="${m.id}">Delete</button>` : ''}</div></form></section>`;
  }
  const mtab = mt || (minis.length ? 'mine' : 'presets');
  return myPresetTabs('minis', mtab, minis.length, `<div class="spread"><h1 class="h1">Milo Minis</h1><span class="row" style="gap:8px;flex-wrap:wrap"><button class="btn2" data-act="mini-bring">Bring in a bot (Grok, ChatGPT, Gemini…)</button><a href="#/minis/new" class="btn" style="display:inline-flex;align-items:center;text-decoration:none" data-act="mini-new">New Mini</a></span></div>
  <section class="pn col" style="gap:6px"><span class="muted small">Little Milos you set up for one job, with their own instructions, knowledge and files. They use your best AI unless you pick one, and remember everything in Milo memory.</span></section>
  ${minis.length ? `<div class="grid">${minis.map((x) => `<section class="pn col" style="gap:8px"><div class="spread"><span class="hd" style="font-size:18px;display:flex;align-items:center;gap:10px">${miniAvatar(x, 34)} ${h(x.name)}</span><a class="small" href="#/minis/${x.id}">Edit</a></div>${x.schedule && x.schedule.on ? `<span class="tag okc" style="align-self:flex-start">⏰ ${({ hour: 'EVERY HOUR', day: 'EVERY DAY', weekdays: 'WEEKDAYS', week: 'WEEKLY', month: 'MONTHLY' })[x.schedule.every] || ''} · NEXT ${new Date(x.schedule.next).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }).toUpperCase()}</span><button class="btn2 sm" data-act="mini-run" data-id="${x.id}" style="align-self:flex-start">Run its job now</button>` : ''}<span class="muted small">${h(x.instructions.slice(0, 160))}</span>
    ${x.workflow ? `<form data-form="mini-flow" data-id="${x.id}"><button class="btn2 sm">Run its workflow</button>${x.lastFlow ? ` <a class="small" href="#/project/${x.lastFlow}">last run →</a>` : ''}</form>` : ''}${x.schedule && x.schedule.on ? '' : `<a class="small" href="#/minis/${x.id}" data-act="mini-sched" style="align-self:flex-start">Make it run on its own…</a>`}<form data-form="mini-chat" data-id="${x.id}" class="row" style="gap:6px"><input name="text" class="inp" placeholder="Ask ${h(x.name)}…" style="flex:1"><button class="btn sm">Go</button></form>${(x.starters || []).length ? `<div class="tabs">${x.starters.slice(0, 3).map((q) => `<button class="chip" data-act="mini-ask" data-id="${x.id}" data-v="${h(q)}">${h(q)}</button>`).join('')}</div>` : ''}</section>`).join('')}</div>` : ''}
  <section class="pn col" style="gap:10px"><span class="lb">START FROM ONE OF THESE</span><div class="grid">${starters.map((x) => `<button class="card" style="text-align:left;cursor:pointer" data-act="mini-start" data-v="${h(x.name)}"><b>${h(x.icon)} ${h(x.name)}</b><span class="muted small">${h(x.instructions.slice(0, 110))}…</span></button>`).join('')}</div></section>`);
}

// ---------- settings: memory and notifications ----------
async function memoryHtml() {
  const m = await api('/api/memory');
  const HEAD = `<section class="pn col" style="gap:10px;max-width:860px"><div class="spread"><span class="lb okc">MILO MEMORY · ${m.list.length}</span><span style="display:flex;gap:8px;align-items:center"><span class="small">${m.on ? 'On' : 'Off'}</span>${sw(m.on, `data-act="mem-on" data-v="${m.on ? 0 : 1}" aria-label="Milo memory"`)}</span></div>
  <span class="muted small">What Milo knows about you, used by every AI you talk to through Milo, so you don’t repeat yourself. It learns from what you say, and you can say “remember that…” anytime. It never keeps passwords, account numbers or health details. Stays on this computer.</span>
  <form data-form="mem-add" class="row" style="gap:8px"><input name="text" class="inp" placeholder="Add something, like “I run FloodGuard USA with my partner Anthony”" style="flex:1"><button class="btn2">Add</button></form><div class="err" id="formErr"></div></section>`;
  const memRow = (x) => `<div class="memrow"><span>${h(x.text)}</span><span class="mono small" style="color:var(--mut)">${x.source === 'learned' ? 'LEARNED' : 'YOU'} · ${ago(x.at)}</span><span style="display:flex;gap:4px"><button class="btn2 sm" data-act="mem-edit" data-id="${x.id}" data-v="${h(x.text)}">Edit</button><button class="btn-danger" data-act="mem-del" data-id="${x.id}">Forget</button></span></div>`;
  const mine = m.list.filter((x) => x.source !== 'learned').slice().reverse(), auto = m.list.filter((x) => x.source === 'learned').slice().reverse();
  return `${m.ask && m.ask.length ? `<section class="pn col" style="gap:10px;max-width:860px;border-color:color-mix(in srgb,#FFC46B 55%,transparent)"><span class="lb" style="color:#FFC46B">SHOULD I UPDATE MY MEMORY?</span>${m.ask.map((a) => `<div class="memask"><span class="small"><span class="muted">I have:</span> “${h(a.was)}”<br><span class="muted">You said something different. Change it to:</span> “<b>${h(a.next)}</b>”</span><span style="display:flex;gap:6px"><button class="btn sm" data-act="mem-ask" data-id="${a.id}" data-v="1">Update it</button><button class="btn2 sm" data-act="mem-ask" data-id="${a.id}" data-v="0">Keep the old one</button></span></div>`).join('')}</section>` : ''}
  ${HEAD}
  ${memTidyHtml(m)}
  <section class="pn col" style="gap:2px;max-width:860px"><span class="lb" style="margin-bottom:6px">ADDED BY YOU · ${mine.length}</span>${mine.length ? mine.map(memRow).join('') : '<span class="muted small">Nothing yet. Add something above, or say “remember that…” in any chat.</span>'}</section>
  <section class="pn col" style="gap:2px;max-width:860px"><span class="lb" style="margin-bottom:6px">LEARNED BY MILO · ${auto.length}</span><span class="muted small" style="margin-bottom:6px">Things Milo picked up from your chats. When you correct Milo, it fixes these; when something clashes, it asks you first.</span>${auto.length ? auto.map(memRow).join('') : '<span class="muted small">Milo hasn’t learned anything yet. Just talk to it.</span>'}</section>`;
}
// Milo reviews its memory in the background: merges duplicates, removes lines a newer one replaced. Shown here, with undo.
function memTidyHtml(m) {
  const t = m.tidy || {}; const l = t.last;
  const said = !l ? 'Hasn’t needed a tidy yet.' : l.undone ? `Last tidy ${ago(l.at)} was undone.` : (l.merged || l.dropped) ? `Last tidy ${ago(l.at)}: merged ${l.merged} duplicate${l.merged === 1 ? '' : 's'}, removed ${l.dropped} outdated line${l.dropped === 1 ? '' : 's'} (${l.before} → ${l.after}).` : `Last tidy ${ago(l.at)}: everything was already in order.`;
  const ch = l && !l.undone && l.changes && l.changes.length ? `<details class="small"><summary class="muted" style="cursor:pointer">What changed</summary><div class="col" style="gap:6px;margin-top:6px">${l.changes.map((c) => `<div class="memtidy"><span class="lb" style="color:${c.kind === 'drop' ? '#FFC46B' : 'var(--a)'}">${c.kind === 'drop' ? 'REMOVED (OUT OF DATE)' : 'MERGED'}</span><span class="muted">${c.was.map((w) => '“' + h(w) + '”').join('<br>')}</span><span>${c.kind === 'drop' ? 'Replaced by' : 'Now'}: “${h(c.now)}”</span></div>`).join('')}</div></details>` : '';
  return `<section class="pn col" style="gap:8px;max-width:860px"><div class="spread"><span><span class="lb okc">TIDIES ITSELF</span><br><span class="muted small">Milo reviews its memory in the background: it merges lines that say the same thing and removes ones a newer line has replaced. Nothing you added yourself is removed unless a newer line replaces it.</span></span>${sw(t.on, `data-act="mem-tidy-on" data-v="${t.on ? 0 : 1}" aria-label="Tidy memory in the background"`)}</div>
  <span class="small">${t.running ? '<span class="okc">Tidying now…</span>' : said}</span>${ch}
  <div class="row" style="gap:8px"><button class="btn2 sm" data-act="mem-tidy" ${t.running || m.list.length < 2 ? 'disabled' : ''}>Tidy now</button>${l && !l.undone && (l.merged || l.dropped) ? '<button class="btn2 sm" data-act="mem-tidy-undo">Undo last tidy</button>' : ''}</div></section>`;
}
async function alertsHtml() {
  const p = await api('/api/push'); const b = p.briefing || {};
  const can = 'serviceWorker' in navigator && 'PushManager' in window;
  return `<section class="pn col" style="gap:10px;max-width:860px"><span class="lb okc">NOTIFICATIONS ON YOUR PHONE</span><span class="muted small">Milo can tap you on the shoulder: your morning briefing, watchers that found something, and jobs that finished. Messages are encrypted for your phone; Apple and Google only pass them along.</span>
  ${REMOTE ? (can ? `<div><button class="btn" data-act="push-on">Turn on notifications on this phone</button></div><span class="muted small">On iPhone, add Milo to your Home Screen first (Share › Add to Home Screen) and open it from there.</span>` : '<span class="err">This browser can’t get notifications. On iPhone, add Milo to your Home Screen and open it from there.</span>') : '<span class="small">Open Milo on your phone, go to Settings › Notifications and press <b>Turn on notifications</b>.</span>'}
  ${p.phones.length ? `<div class="col" style="gap:4px">${p.phones.map((x) => `<div class="spread small"><span>📱 ${h(x.name)} <span class="muted">· on since ${ago(x.at)}</span></span><button class="btn-danger" data-act="push-off" data-id="${x.id}">Turn off</button></div>`).join('')}<div><button class="btn2 sm" data-act="push-test">Send a test</button></div></div>` : ''}</section>
  <section class="pn col" style="gap:10px;max-width:860px"><label class="spread" style="cursor:pointer"><span><span class="lb okc">MORNING BRIEF ON HOME</span><br><span class="muted small">The greeting card at the top of Home.</span></span><input type="checkbox" class="su-switch" data-act="brief-home" ${(S.user.prefs || {}).homeBrief !== false ? 'checked' : ''} aria-label="Morning brief on Home"></label></section>
  <section class="pn col" style="gap:10px;max-width:860px"><span class="lb okc">MORNING BRIEFING</span><span class="muted small">Every morning Milo writes a short briefing (what finished overnight, what’s running, what needs you, your numbers) and sends it to your phone.</span>
  <form data-form="briefing" class="row" style="gap:10px;align-items:flex-end"><label class="small" style="display:flex;gap:8px;align-items:center;min-height:44px"><input type="checkbox" name="on" ${b.on ? 'checked' : ''}> Send it</label><div class="field" style="flex:0 0 140px"><label class="lb" for="bt">AT</label><input id="bt" name="time" type="time" class="inp" value="${h(b.time || '07:30')}"></div><div class="field" style="flex:0 0 180px"><label class="lb" for="bd">ON</label><select id="bd" name="days" class="inp"><option value="every" ${b.days !== 'weekdays' ? 'selected' : ''}>Every day</option><option value="weekdays" ${b.days === 'weekdays' ? 'selected' : ''}>Weekdays</option></select></div><button class="btn2">Save</button><button type="button" class="btn2" data-act="brief-now">Brief me now</button></form>
  ${p.last ? `<div class="small" style="white-space:pre-wrap;padding:12px;border-radius:12px;background:color-mix(in srgb,var(--a) 6%,transparent)"><span class="lb">LAST BRIEFING · ${ago(p.last.at)}</span><br>${h(p.last.text)}</div>` : ''}</section>`;
}

// ---------- meeting recorder ----------
const REC = { on: false, rec: null, chunks: [], sr: null, live: '', t0: 0, timer: null, stream: null };
async function recToggle() {
  if (REC.on) { REC.on = false; clearInterval(REC.timer); try { REC.sr && REC.sr.stop(); } catch {} REC.rec.stop(); return; }
  try { REC.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast('Milo needs the microphone to record. Allow it in the browser.'); return; }
  REC.chunks = []; REC.live = ''; REC.on = true; REC.t0 = Date.now();
  REC.rec = new MediaRecorder(REC.stream); REC.rec.ondataavailable = (e) => e.data.size && REC.chunks.push(e.data); REC.rec.onstop = recDone; REC.rec.start(1000);
  if (SR) { try { const r = new SR(); r.continuous = true; r.interimResults = false; r.lang = userLang() !== 'en' ? userLang() : (navigator.language || 'en-US'); r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) REC.live += e.results[i][0].transcript + ' '; }; r.onend = () => { if (REC.on) try { r.start(); } catch {} }; r.start(); REC.sr = r; } catch {} }
  REC.timer = setInterval(() => { const el = document.getElementById('recTime'); if (el) el.textContent = '● RECORDING ' + new Date(Date.now() - REC.t0).toISOString().slice(11, 19); }, 1000);
  const b = document.getElementById('recBtn'); if (b) b.textContent = 'Stop recording';
}
async function recDone() {
  REC.stream.getTracks().forEach((t) => t.stop());
  const minutes = Math.round((Date.now() - REC.t0) / 60000);
  const f = document.querySelector('form[data-form=meeting]'); const title = f ? f.title.value : ''; const projectId = f ? f.projectId.value : '';
  const el = document.getElementById('recTime'); const say = (t) => { if (el) el.textContent = t; };
  let text = '';
  try {
    say('Turning speech into text…');
    const blob = new Blob(REC.chunks); const ctx = new AudioContext(); const buf = await ctx.decodeAudioData(await blob.arrayBuffer()); ctx.close();
    const off = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000); const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start(); const pcm = (await off.startRendering()).getChannelData(0);
    for (let i = 0; i < pcm.length; i += 16000 * 30) {
      const part = pcm.slice(i, i + 16000 * 30); const bytes = new Uint8Array(part.buffer); let bin = ''; for (let k = 0; k < bytes.length; k += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(k, k + 32768));
      const r = await api('/api/stt', { method: 'POST', body: { pcm: btoa(bin) } }); text += (r.text || '') + ' ';
      say(`Turning speech into text… ${Math.min(100, Math.round((i + 16000 * 30) / pcm.length * 100))}%`);
    }
  } catch { text = ''; }
  if (text.trim().length < 40) text = REC.live;
  if (text.trim().length < 40) { say(''); toast('Nothing clear was heard. Install Milo’s voice (it includes Milo’s ears), or use Chrome so Milo can listen live.', 9000); render(true); return; }
  try { const r = await api('/api/studio/meeting', { method: 'POST', body: { title: title || 'Meeting ' + new Date().toLocaleString(), projectId, transcript: text, minutes } }); go('studio/meetings/' + r.id); } catch (e) { toast(e.message); }
}

// ---------- listen playback ----------
const LS2 = { audio: null };
async function listenPlay(id, hasAudio) {
  listenStop();
  if (hasAudio) {
    let src = `/api/studio/listen/${id}/audio`;
    if (REMOTE) { const r = await api(src + '?b64=1'); src = URL.createObjectURL(new Blob([Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0))], { type: r.type })); }
    LS2.audio = new Audio(src); LS2.audio.play().catch(() => toast('Press Play again to start the audio.'));
  } else { const x = await api('/api/studio/listen/' + id); browserSay(x.script || '', () => {}); }
}
function listenStop() { if (LS2.audio) { LS2.audio.pause(); LS2.audio = null; } try { speechSynthesis.cancel(); } catch {} }

// ---------- phone camera: point at something and ask ----------
const CAM = { stream: null };
async function camOpen() {
  try { CAM.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); } catch { toast('Milo needs the camera for this. Allow it in your browser settings.'); return; }
  const d = document.createElement('div'); d.className = 'camview'; d.id = 'camView';
  d.innerHTML = `<video id="camVid" playsinline autoplay muted></video><div class="camui"><p id="camAns" class="camans"></p><form id="camForm" class="row" style="gap:8px"><input name="q" class="inp" placeholder="What am I looking at?" style="flex:1"><button class="btn">Ask</button></form><button class="btn2 sm" id="camClose">Close camera</button></div>`;
  document.body.appendChild(d); document.getElementById('camVid').srcObject = CAM.stream;
  document.getElementById('camClose').onclick = camClose;
  document.getElementById('camForm').onsubmit = async (e) => {
    e.preventDefault(); const q = e.target.q.value.trim() || 'What am I looking at? Tell me what I need to know.';
    const v = document.getElementById('camVid'); const c = document.createElement('canvas'); const sc = Math.min(1, 1024 / Math.max(v.videoWidth, v.videoHeight)); c.width = v.videoWidth * sc; c.height = v.videoHeight * sc; c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    const ans = document.getElementById('camAns'); ans.textContent = 'Looking…';
    try { const r = await api('/api/look', { method: 'POST', body: { question: q, images: [c.toDataURL('image/jpeg', 0.8)] } }); CAM.wait = r.id; } catch (err) { ans.textContent = err.message; }
  };
}
function camClose() { if (CAM.stream) CAM.stream.getTracks().forEach((t) => t.stop()); CAM.stream = null; const d = document.getElementById('camView'); if (d) d.remove(); }
onLook((d) => { if (!CAM.wait || d.id !== CAM.wait || d.state !== 'reply') return; const a = document.getElementById('camAns'); if (a) a.textContent = d.text; speakHere(d.text); CAM.wait = null; });

// ---------- suggestions ----------
const KINDS = [['idea', 'Idea'], ['problem', 'Something’s wrong'], ['love', 'Something I love'], ['other', 'Other']];
async function vSuggestions() {
  const sg = await api('/api/suggestions');
  const form = `<section class="pn col" style="gap:12px;max-width:820px"><span class="lb okc">SEND A SUGGESTION</span><span class="muted small">Ideas, problems, anything. It goes straight to the people who make ${h(sysName())}. Nothing else from your computer is sent.</span>
    <form data-form="suggest" class="col" style="gap:12px"><div class="tabs" role="radiogroup" aria-label="Kind">${KINDS.map(([k, l], i) => `<label class="chip" style="display:inline-flex;gap:6px;align-items:center"><input type="radio" name="kind" value="${k}" ${i === 0 ? 'checked' : ''}> ${l}</label>`).join('')}</div>
    <label class="sr" for="sgT">Your suggestion</label><textarea id="sgT" name="text" class="inp" rows="5" maxlength="4000" placeholder="What would make ${h(sysName())} better for you?" required></textarea>
    <label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="anonymous"> Send without my name</label>
    <div class="err" id="formErr"></div><div><button class="btn">Send suggestion</button></div></form></section>`;
  const sent = sg.sent.length ? `<section class="pn col" style="gap:6px;max-width:820px"><span class="lb">YOU SENT</span>${sg.sent.slice(0, 20).map((x) => `<div style="padding:8px 0;border-top:1px solid color-mix(in srgb,var(--a) 8%,transparent)"><span class="tag">${h((KINDS.find((k) => k[0] === x.kind) || KINDS[0])[1].toUpperCase())}</span> <span class="mono small" style="color:var(--mut)">${ago(x.at)}</span><br><span class="small">${h(x.text)}</span></div>`).join('')}</section>` : '';
  if (!(sg.owner && S.user.role === 'admin')) return `<h1 class="h1">Suggestions</h1>${form}${sent}`;
  const list = sg.list || []; const f = S.sgFilter || 'new';
  const shown = list.filter((x) => f === 'all' || x.status === f);
  const ST = [['new', 'New'], ['read', 'Read'], ['planned', 'Planned'], ['done', 'Done'], ['dismissed', 'Dismissed'], ['all', 'All']];
  return `<h1 class="h1">Suggestions inbox</h1>
  <section class="pn col" style="gap:6px"><span class="lb okc">YOU’RE THE ${h(sysName().toUpperCase())} OWNER</span><span class="muted small">Suggestions written in every other ${h(sysName())} come here. Only this computer can read them: it holds the owner key, and only its fingerprint is stored online. ${list.filter((x) => x.status === 'new').length} new.</span>${sg.error ? `<span class="err">${h(sg.error)}</span>` : ''}</section>
  <div class="tabs">${ST.map(([k, l]) => `<button class="chip${f === k ? ' on' : ''}" data-act="sg-filter" data-v="${k}">${l} <span class="mono small">${k === 'all' ? list.length : list.filter((x) => x.status === k).length}</span></button>`).join('')}</div>
  ${shown.length ? shown.map((x) => `<section class="pn col" style="gap:8px"><div class="spread"><span><span class="tag">${h((KINDS.find((k) => k[0] === x.kind) || KINDS[0])[1].toUpperCase())}</span> <b>${h(x.from)}</b> <span class="mono small" style="color:var(--mut)">#${h(x.fromId)} · ${ago(x.at)}${x.version ? ' · v' + h(x.version) : ''}</span></span><span class="tag">${h(x.status.toUpperCase())}</span></div>
    <span style="white-space:pre-wrap">${h(x.text)}</span>
    <div style="display:flex;gap:6px;flex-wrap:wrap">${[['read', 'Mark read'], ['planned', 'Plan it'], ['done', 'Done'], ['dismissed', 'Dismiss']].filter(([k]) => k !== x.status).map(([k, l]) => `<button class="btn2 sm" data-act="sg-mark" data-id="${x.id}" data-v="${k}">${l}</button>`).join('')}<button class="btn2 sm" data-act="sg-chat" data-id="${x.id}">Talk it through with an AI</button></div></section>`).join('') : `<div class="empty"><span class="muted">Nothing here${f === 'new' ? ' yet. New suggestions show up here, and ' + h(sysName()) + ' tells you when they arrive' : ''}.</span></div>`}
  <details class="pn"><summary class="small">Send a suggestion yourself</summary>${form}</details>`;
}

// ---------- problems ----------
async function problemsHtml() {
  const { problems: list } = await api('/api/problems');
  const open = list.filter((x) => x.status === 'open'); const closed = list.filter((x) => x.status !== 'open');
  const card = (x) => `<section class="pn col pbcard${x.status === 'open' ? ' open' : ''}" style="gap:8px"><div class="spread"><span><b>${h(x.title)}</b>${x.count > 1 ? ` <span class="tag" style="color:var(--amber)">${x.count}×</span>` : ''}<br><span class="mono small" style="color:var(--mut)">${h(x.area.toUpperCase())} · ${ago(x.at)}</span></span><span class="tag" style="color:${x.status === 'open' ? 'var(--red)' : 'var(--a)'}">${x.status === 'open' ? 'OPEN' : x.status === 'fixed' ? '✓ FIXED' : 'DISMISSED'}</span></div>
    <div class="pbwhy"><span class="lb">WHY</span><span>${h(x.why)}</span></div><div class="pbwhy"><span class="lb okc">HOW TO FIX IT</span><span>${h(x.fix)}</span></div>
    ${x.error ? `<details><summary class="small">The exact error</summary><pre class="log" style="max-height:220px;white-space:pre-wrap">${h(x.error)}${x.detail ? '\n\n' + h(x.detail) : ''}</pre></details>` : ''}
    ${x.status === 'open' ? `<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="pb-fix" data-id="${x.id}">Fix it with ${h(sysName())}</button>${x.retry && x.retry.kind === 'task' ? `<button class="btn2 sm" data-act="pb-retry" data-id="${x.id}" data-p="${x.retry.projectId}" data-t="${x.retry.taskId}">Try again</button>` : ''}${x.go ? `<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/${h(x.go)}">Go there</a>` : ''}${x.runId ? `<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/run/${h(x.runId)}">Open the log</a>` : ''}<button class="btn2 sm" data-act="pb-set" data-id="${x.id}" data-v="fixed">It’s fixed</button><button class="btn2 sm" data-act="pb-set" data-id="${x.id}" data-v="dismissed">Dismiss</button></div>` : ''}</section>`;
  return `<section class="pn col" style="gap:6px"><span class="lb okc">PROBLEMS</span><span class="muted small">Every time something fails (an AI step, an install, a download, the voice, sync, live numbers), it’s written down here: what failed, why in plain words, and how to fix it. ${h(sysName())} also tells you the moment it happens and can fix it with you.</span></section>
  ${open.length ? open.map(card).join('') : `<div class="empty"><span class="okc">✓ Nothing is broken right now.</span></div>`}
  ${closed.length ? `<div class="spread"><span class="lb">FIXED AND DISMISSED</span><button class="btn2 sm" data-act="pb-clear">Clear these</button></div>${closed.slice(0, 40).map(card).join('')}` : ''}`;
}
function problemCard(d) {
  const c = document.createElement('div'); c.className = 'permcard pn probcard'; c.setAttribute('role', 'alert');
  c.innerHTML = `<span class="lb" style="color:var(--red)">SOMETHING FAILED</span><b>${h(d.title)}</b><span class="small">${h(d.why)}</span><span class="muted small">${h(d.fix)}</span><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-pf="fix">Fix it with ${h(sysName())}</button><button class="btn2 sm" data-pf="see">See details</button><button class="btn2 sm" data-pf="x">Later</button></div>`;
  c.addEventListener('click', async (ev) => { const b = ev.target.closest('[data-pf]'); if (!b) return; c.remove(); if (b.dataset.pf === 'see') go('settings/problems'); if (b.dataset.pf === 'fix') fixWithMilo(d.id); });
  let box = document.getElementById('permbox'); if (!box) { box = document.createElement('div'); box.id = 'permbox'; document.body.appendChild(box); }
  box.appendChild(c); setTimeout(() => c.remove(), 60000);
  const sp = ((S.user || {}).prefs || {}); if (sp.speakProblems !== false && route()[0] === 'talk') speakHere(`Something failed: ${d.title}. ${d.why}`);
}
async function fixWithMilo(id) {
  let x = null; try { x = ((await api('/api/problems')).problems || []).find((p) => p.id === id); } catch {}
  if (!x) return;
  HP.open = true; HP.hidden = false; helperDraw();
  helperSend(`This just failed in Milo and I need help fixing it, step by step in plain words.\nWhat failed: ${x.title} (${x.area})\nMilo's read on why: ${x.why}\nExact error: ${x.error.slice(0, 1200)}${x.detail ? '\nLast lines of the log:\n' + x.detail.slice(-1200) : ''}`, false);
}

// ---------- settings ----------
async function vSettings(tab, bodyOnly) {
  const admin = S.user.role === 'admin';
  const tabs = [['account', 'Account'], ['orb', 'Orb'], ['engines', 'Engines'], ['connectors', 'Connectors'], ['repos', 'GitHub repos'], ['local', 'Local models'], ['cloud', 'Cloud GPU'], ['web', 'Permissions'], ['files', 'Files & folders'], ['sync', 'Sync & devices'], ['look', 'Appearance'], ['voice', 'Milo’s voice'], ['guard', 'Guardrails'], ['memory', 'Memory'], ['alerts', 'Notifications'], ['problems', 'Problems'], ['data', 'Your data']].concat(admin && !REMOTE ? [['connections', 'Connections'], ['phone', 'Phone'], ['control', 'Computer control']] : []).concat(REMOTE ? [['computers', 'Your Milos & lock']] : []).concat(admin ? [['admin', 'Updates & system']] : []);
  let body = '';
  if (tab === 'orb') {
    const orbAi = await orbAiHtml();
    const sp = sndPrefs(); const row = (id, name) => `<div class="snd${sp.id === id ? ' on' : ''}"><button class="snd-play" data-act="snd-try" data-v="${id}" aria-label="Play ${h(name)}">${svg('M8 5v14l11-7z')}</button><span class="grow">${h(name)}</span>${sp.id === id ? '<span class="tag okc">IN USE</span>' : `<button class="btn2 sm" data-act="snd-use" data-v="${id}">Use</button>`}</div>`;
    const cp = charPref(); const mine = (await api('/api/characters').catch(() => ({ characters: [] }))).characters;
    const tile = (id, name, blurb, custom) => `<button type="button" class="chtile${cp.id === id ? ' on' : ''}" data-act="char-use" data-v="${id}" data-c="${custom ? 1 : ''}" aria-pressed="${cp.id === id}"><span class="chprev">${charHtml(74, { id, custom })}</span><b>${h(name)}</b><span class="muted small">${h(blurb)}</span>${custom ? `<span class="chdel" data-act="char-del" data-v="${id}" role="button" aria-label="Delete ${h(name)}" title="Delete">×</span><span class="chredo" data-act="char-redo" data-v="${id}" data-n="${h(name)}" role="button">Modify it</span>` : ''}</button>`;
    body = (route()[0] === 'setup' ? '' : orbAi) + `<section class="pn col" style="gap:14px"><span class="lb">CHARACTER</span><span class="muted small">Pick how Milo looks on your screen. The corner orb in the app and the desktop orb both change. They all listen, think, talk and tap you the same way.</span>
      <div class="chgrid">${(window.MiloChars ? window.MiloChars.list : []).map((c) => tile(c.id, c.name, c.blurb)).join('')}${mine.map((c) => tile(c.id, c.name, 'Made by you', true)).join('')}</div>
      <div class="field"><span class="lb">WHERE IT HANGS OUT ON YOUR DESKTOP</span><div class="row" style="gap:6px;flex-wrap:wrap">${[['float', 'Stays where I put it'], ['walk', 'Walks along the bottom'], ['perch', 'Sits on my window']].map(([k, l]) => `<button type="button" class="chip${(((S.user || {}).prefs || {}).orbRoam || 'float') === k ? ' on' : ''}" data-act="char-roam" data-v="${k}">${l}</button>`).join('')}</div><span class="muted small">Walking: it strolls along the bottom of your screen and stops for a rest now and then. Sitting: it hops onto the top of the window you’re using, and walks the bottom when that window fills the screen. Drag it anywhere and it stays there for a moment.${navigator.platform && /mac/i.test(navigator.platform) ? ' On a Mac, sitting on windows needs Milo allowed under Privacy & Security › Accessibility.' : ''}</span></div></section>
    <section class="pn col" style="gap:12px"><span class="lb">MAKE YOUR OWN</span><span class="muted small">Describe a character and your AI draws it. Add a reference photo if you like. It takes about a minute.</span>
      <form data-form="char-make" class="col" style="gap:10px"><div class="row" style="gap:8px;flex-wrap:wrap"><input name="name" class="inp" placeholder="Name it: e.g. Sparky" required maxlength="40" style="flex:1 1 180px"><label class="btn2 sm snd-up" style="align-self:center">${svg('M4 16l4-4 4 4 4-6 4 6M4 20h16')}<span id="charImgName">Add a reference photo</span><input type="file" accept="image/png,image/jpeg,image/webp" data-act="char-img" hidden></label></div>
      <textarea name="describe" class="inp" rows="3" required placeholder="What it looks like: e.g. a tiny glowing fairy with blue wings that floats and sparkles"></textarea><div><button class="btn">${svg('M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z')} Draw it</button></div></form></section>
    <section class="pn col" style="gap:14px"><span class="lb">NOTIFICATION SOUND</span>
      <label class="spread" style="cursor:pointer"><span>Play a sound when the orb has news<br><span class="muted small">Finished jobs, things that need you, problems and updates. The desktop orb uses the same sound.</span></span><input type="checkbox" class="su-switch" data-act="snd-on" ${sp.on ? 'checked' : ''} aria-label="Play a sound"></label>
      <div class="field"><label class="lb" for="sndVol">VOLUME</label><input id="sndVol" type="range" min="0" max="100" value="${Math.round(sp.vol * 100)}" data-act="snd-vol" class="snd-vol"></div></section>
    <section class="pn col" style="gap:6px"><span class="lb">SOUNDS</span><div class="sndgrid">${(window.MiloSounds ? window.MiloSounds.list : []).map((x) => row(x.id, x.name)).join('')}${row('none', 'No sound')}</div></section>
    <section class="pn col" style="gap:10px"><span class="lb">YOUR OWN SOUND</span>
      ${sp.name ? `${row('custom', sp.name)}<div><button class="link small" data-act="snd-del">Remove my sound</button></div>` : '<span class="muted small">Use any short sound: a chime you like, your own voice, a ding. MP3, WAV, M4A or OGG, up to 1.5 MB. It stays on this computer.</span>'}
      <label class="btn2 sm snd-up">${svg('M12 16V4M6 10l6-6 6 6M4 20h16')}<span>${sp.name ? 'Upload a different sound' : 'Upload a sound'}</span><input type="file" accept="audio/*" data-act="snd-file" hidden></label></section>`;
  } else if (tab === 'account') {
    const pr = S.user.prefs || {};
    body = `<section class="pn col" style="max-width:720px"><span class="lb">PROFILE</span>
    <form data-form="profile" class="col" style="gap:12px"><div class="field"><label class="lb" for="pn">NAME</label><input id="pn" name="name" class="inp" value="${h(S.user.name)}"></div>
    <div class="field"><span class="lb">EMAIL</span><span>${h(S.user.email)} ${S.user.role === 'admin' ? '<span class="tag okc">ADMIN</span>' : ''}</span></div>
    <div class="field"><label class="lb" for="de">DEFAULT ENGINE</label><select id="de" name="defaultEngine" class="inp">${engOptions((await engineChoices()).list || [], prefEngine(await engineChoices()))}</select><span class="muted small">${h(sysName())} always uses your choice. It never switches engines on its own.</span></div>
    <div class="field"><label class="lb" for="as">ANSWER STYLE</label><select id="as" name="style" class="inp"><option value="short" ${pr.style !== 'detailed' ? 'selected' : ''}>Short and simple</option><option value="detailed" ${pr.style === 'detailed' ? 'selected' : ''}>More detail</option></select></div>
    <div><button class="btn">Save</button></div></form></section>
    <section class="pn col" style="max-width:720px"><span class="lb">PASSWORD</span><form data-form="chpw" class="col" style="gap:12px"><div class="field"><label class="lb" for="op">CURRENT PASSWORD</label><input id="op" name="old" type="password" class="inp" autocomplete="current-password"></div><div class="field"><label class="lb" for="np">NEW PASSWORD</label><input id="np" name="password" type="password" class="inp" autocomplete="new-password" minlength="8"></div><div class="err" id="formErr"></div><div><button class="btn2">Change password</button></div></form></section>
    ${REMOTE ? '' : `<section class="pn spread" style="max-width:720px"><span><span class="lb">GUIDED SETUP</span><br><span class="muted small">Walk through AIs, folders, permissions, accounts, phone and voice again.</span></span><a href="#/setup/ai" class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none">Run setup again</a></section>`}
    <div><button class="btn2" data-act="logout">Sign out</button></div>`;
  } else if (tab === 'engines') {
    const e = await api('/api/engines'); S.cache.eng = e; S.cache.engAt = Date.now();
    const { providers } = await api('/api/vault/providers');
    let inst = null; if (!REMOTE) { try { inst = await api('/api/install'); } catch {} }
    S.cache.instRunning = inst && Object.values(inst.tools).some((t) => t.job && t.job.status === 'running');
    const agentCard = (k) => { const c = e.cli[k]; return `<div class="card"><div class="spread"><span class="hd" style="font-size:18px">${h(c.name)}</span><span class="mono small ${c.installed ? 'okc' : ''}" style="${c.installed ? '' : 'color:var(--amber)'}">${c.installed ? '\u2713 INSTALLED' : 'NOT INSTALLED'}</span></div>${c.installed ? `<span class="mono small" style="color:var(--mut)">${h(c.version || c.path)}</span><span class="muted small">${h(c.plan)}.</span>${REMOTE ? '' : `<div><button class="btn2 sm" data-act="tool-login" data-v="${k}">Sign in</button></div>`}` : `<span class="muted small">${canInstall() ? `One click installs it with ${h(c.name)}\u2019s official installer. Then press Sign in.` : 'Ask your admin to install it on this computer.'}</span><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${toolBtn(inst, k)}<a href="${h(c.install)}" target="_blank" rel="noopener noreferrer" class="small">More info \u2197</a></div>`}${toolLog(inst, k)}</div>`; };
    const localList = e.list.filter((x) => x.kind === 'local');
    body = `<section class="pn col"><div class="spread"><span class="lb okc">READY TO WORK · ${e.list.length} ENGINE${e.list.length === 1 ? '' : 'S'}</span><span style="display:flex;gap:6px;flex-wrap:wrap">${REMOTE ? '' : '<button class="btn2 sm" data-act="scan-open" title="A one-time, read-only look for AI tools anywhere on this computer">Find AIs on this computer</button>'}<button class="btn2 sm" data-act="eng-refresh">Check again</button></span></div>
    ${e.list.length ? `<div class="tabs">${e.list.map((x) => `<span class="chip on" style="cursor:default">${h(x.name)}</span>`).join('')}</div>` : '<span class="muted small">Nothing connected yet. Use any of the options below.</span>'}
    <span class="muted small">Pick any of these for a chat or a task. ${h(sysName())} always uses the engine you choose.</span></section>
    <section class="pn col" style="gap:10px"><span class="lb okc">EVERY AI ${h(sysName().toUpperCase())} WORKS WITH</span><span class="muted small">Green tags are free or have a free tier. Connect as many as you like: ${h(sysName())} can put each one on the jobs it’s best at (see the Playbook).</span>
    <div class="aicat">${MORE_AIS.map(([n, pay, w]) => { const on = e.list.some((x) => x.name.toLowerCase().startsWith(n.toLowerCase().split(' (')[0].replace(' key', '').replace('google ai studio', 'google ai'))) || (n === 'Local models' && e.list.some((x) => x.kind === 'local'));
      const how = AI_HOW[n] || {}; const cli = how.cli && e.cli[how.cli];
      const btn = on ? (cli ? `<button class="btn2 sm" data-act="tool-login" data-v="${how.cli}">Sign in again</button>` : '') : how.cli ? `<button class="btn sm" data-act="cg-open" data-v="${how.cli}">Connect</button>` : how.key ? `<button class="btn sm" data-act="key-connect" data-v="${how.key}" data-n="${h(n)}" data-u="${h((providers.find((p) => p.key === how.key || p.id === how.key) || {}).keyUrl || '')}">Connect</button>` : how.go ? `<a class="btn sm" href="#/${how.go}" style="display:inline-flex;align-items:center;text-decoration:none">Set up</a>` : '';
      return `<div class="aicard${on ? ' on' : ''}"><b>${h(n)}${on ? ' <span class="okc">✓</span>' : cli && cli.installed ? ' <span class="tag okc" style="font-size:9px">ON THIS PC</span>' : ''}</b><span class="muted small">${h(w)}</span><span class="aiact">${payTag(pay)}${btn}</span></div>`; }).join('')}</div></section>
    <section class="pn col"><span class="lb okc">AI AGENTS ON THIS COMPUTER</span><span class="muted small">They work inside your project folders on the plans you already pay for: read and edit files, run commands and, if you allow it, control the computer.</span>
    <div class="grid">${['claude', 'codex', 'grok', 'agy', 'gemini'].filter((k) => e.cli[k]).map(agentCard).join('')}</div></section>
    <section class="pn col"><span class="lb okc">ANY OTHER COMMAND-LINE AI</span><span class="muted small">${h(sysName())} looks for Aider, OpenCode, GitHub Copilot CLI, Cursor Agent, Qwen Code, Goose, Amp and Crush. You can also add any tool that takes a prompt.</span>
    ${e.extras.length ? `<div class="col" style="gap:8px">${e.extras.map((x) => `<div class="spread card" style="flex-direction:row"><span><b>Found: ${h(x.name)}</b><br><span class="mono small" style="color:var(--mut)">${h(x.template)}</span></span>${S.user.role === 'admin' && !REMOTE ? `<button class="btn sm" data-act="custom-add" data-n="${h(x.name)}" data-v="${h(x.template)}">Add as engine</button>` : ''}</div>`).join('')}</div>` : ''}
    ${e.custom.length ? e.custom.map((c) => `<div class="spread" style="padding:8px 0;border-bottom:1px solid color-mix(in srgb,var(--a) 7%,transparent)"><span><b>${h(c.name)}</b><br><span class="mono small" style="color:var(--mut)">${h(c.template)}</span></span>${S.user.role === 'admin' && !REMOTE ? `<button class="btn-danger" data-act="custom-del" data-id="${h(c.id)}">Remove</button>` : ''}</div>`).join('') : ''}
    ${S.user.role === 'admin' && !REMOTE ? `<form data-form="custom-engine" class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:1 1 160px"><label class="lb" for="cn">NAME</label><input id="cn" name="name" class="inp" placeholder="My AI tool"></div><div class="field" style="flex:3 1 320px"><label class="lb" for="ct">COMMAND (USE {prompt} WHERE THE TASK GOES)</label><input id="ct" name="template" class="inp mono" placeholder="mytool --yes --message {prompt}"></div><button class="btn2">Add</button></form><div class="err" id="formErr2"></div><span class="muted small">It runs inside the project folder. Only add tools you trust.</span>` : ''}</section>
    <section class="pn col"><span class="lb okc">LOCAL MODELS</span><span class="muted small">${localList.length ? `${localList.length} local model${localList.length === 1 ? '' : 's'} ready: ${localList.map((x) => h(x.name.replace(/^Local · /, ''))).join(', ')}.` : 'Free models that run on your graphics card show up here once Ollama is running.'} <a href="#/settings/local">Manage local models</a></span></section>
    ${REMOTE ? '<section class="pn"><span class="muted small">Add API keys on your computer, so keys are never typed on a phone.</span></section>' : `<section class="pn col" style="max-width:860px"><span class="lb okc">ADD AN API KEY</span><span class="muted small">Paste any key: Grok, Gemini, ChatGPT, Claude, Perplexity, OpenRouter, Groq, or any OpenAI-compatible service. ${h(sysName())} recognizes it and picks a good model. Keys are encrypted and stay on this computer.</span>
    <form data-form="add-key" class="col" style="gap:10px"><label for="nk" class="sr">API key</label><input id="nk" name="key" type="password" class="inp mono" placeholder="Paste an API key" autocomplete="off">
    <div class="row" style="gap:10px"><div class="field" style="flex:1 1 220px"><label class="lb" for="kp">SERVICE (AUTO-DETECTED IF BLANK)</label><select id="kp" name="provider" class="inp"><option value="">Detect from the key</option>${providers.map((p) => `<option value="${p.id}">${h(p.name)}</option>`).join('')}</select></div><div class="field" style="flex:2 1 260px"><label class="lb" for="kb">BASE URL (CUSTOM SERVICES ONLY)</label><input id="kb" name="baseUrl" class="inp mono" placeholder="https://api.example.com/v1"></div></div>
    <div class="err" id="formErr"></div><div><button class="btn">Connect</button></div></form>
    <div class="small muted">Where to get keys: ${providers.filter((p) => p.keyUrl).map((p) => `<a href="${h(p.keyUrl)}" target="_blank" rel="noopener noreferrer">${h(p.name)}</a>`).join(' · ')}</div></section>`}
    ${e.keys.length ? `<section class="pn col"><span class="lb">CONNECTED BY KEY</span>${e.keys.map((k) => `<div class="card"><div class="spread"><span style="font-weight:600">${h(k.name)}</span><span class="mono small" style="color:var(--mut)">${h(k.mask)}</span><span style="display:flex;gap:6px"><button class="btn2 sm" data-act="key-refresh" data-id="${k.id}">Refresh models</button><button class="btn-danger" data-act="key-del" data-id="${k.id}">Disconnect</button></span></div>
      <div class="field"><label class="lb" for="km-${k.id}">MODEL ${h(sysName().toUpperCase())} USES</label>${k.models.length ? `<select id="km-${k.id}" class="inp" style="max-width:420px" data-change="key-model" data-id="${k.id}">${k.models.map((m) => `<option ${m === k.model ? 'selected' : ''}>${h(m)}</option>`).join('')}</select>` : `<input id="km-${k.id}" class="inp mono" style="max-width:420px" data-change="key-model" data-id="${k.id}" value="${h(k.model || '')}" placeholder="model name">`}</div></div>`).join('')}</section>` : ''}
    <section class="pn col"><span class="lb okc">TOOLS</span>
    <div class="spread"><span><b>Git</b><br><span class="muted small">Saves versions of your projects. Needed for GitHub.</span></span>${e.git.git ? '<span class="mono small okc">\u2713 INSTALLED</span>' : toolBtn(inst, 'git')}</div>${toolLog(inst, 'git')}
    <div class="spread"><span><b>GitHub CLI</b><br><span class="muted small">${e.git.gh ? (e.git.ghUser ? `Signed in as ${h(e.git.ghUser)}.` : 'Installed, not signed in yet.') : 'Signs this computer in to GitHub so pushing and your repo list just work.'} <a href="#/settings/repos">GitHub repos</a></span></span>${e.git.gh ? (e.git.ghUser ? '<span class="mono small okc">\u2713 READY</span>' : (REMOTE ? '' : '<button class="btn sm" data-act="tool-login" data-v="gh">Sign in to GitHub</button>')) : toolBtn(inst, 'gh')}</div>${toolLog(inst, 'gh')}
    <div class="spread"><span><b>Computer control</b><br><span class="muted small">Lets Claude Code, Codex and Gemini CLI use the screen, mouse and keyboard when a task allows it.</span></span>${e.control.enabled && e.control.ready ? '<span class="mono small okc">✓ ON</span>' : S.user.role === 'admin' && !REMOTE ? '<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/settings/control">Set up</a>' : '<span class="mono small" style="color:var(--mut)">OFF</span>'}</div></section>`;
  } else if (tab === 'local') {
    const l = await api('/api/local'); ST.job = l.job && !(l.job.done && !l.job.error) ? l.job : ST.job;
    const have = (m) => l.models.some((x) => x.name === m || x.name === m + ':latest');
    const busy = ST.job && !ST.job.done;
    const FITL = { great: ['Runs great here', 'okc'], ok: ['Runs fine here', 'okc'], slow: ['Works here, but slowly', 'amb'], no: ['Too big for this computer', 'amb'], cloud: ['Runs on Ollama’s servers', 'okc'] };
    const fitTag = (f) => `<span class="mono small ${FITL[f][1] === 'okc' ? 'okc' : ''}" style="${FITL[f][1] === 'amb' ? 'color:var(--amber)' : ''}">${FITL[f][0]}</span>`;
    const name = (m) => (l.catalog.find((c) => c.model === m) || { name: m }).name;
    const teamCard = (tm) => { const got = have(tm.lead) && (!tm.helper || have(tm.helper)); const mine = l.team && l.team.lead === 'ollama:' + tm.lead && l.team.helper === (tm.helper ? 'ollama:' + tm.helper : '');
      return `<div class="card lteam${tm.helper ? ' swarm' : ''}"><span class="spread"><b>${h(tm.name)}</b>${fitTag(tm.fit)}</span>
      <div class="lt-diagram">${tm.helper ? `<span class="lt-lead">${h(name(tm.lead))}<em>leads</em></span><span class="lt-arrow">→</span><span class="lt-helpers">${Array.from({ length: tm.helpers }, () => '<i></i>').join('')}<em>${tm.helpers} × ${h(name(tm.helper))}</em></span>` : `<span class="lt-lead">${h(name(tm.lead))}<em>does it all</em></span>`}</div>
      <span class="muted small">${h(tm.note)}</span><span class="mono small" style="color:var(--mut)">${tm.gb} GB total download</span>
      ${mine && got ? '<span class="mono small okc">✓ SET UP</span>' : got && !tm.helper ? '<span class="mono small okc">✓ INSTALLED</span>' : `<div><button class="btn sm" data-act="local-team" data-v="${tm.id}" ${busy || REMOTE ? 'disabled' : ''}>${got ? 'Use this team' : 'Download and set up'}</button></div>`}</div>`; };
    const noRoom = (gb) => l.freeGB != null && gb + 1 > l.freeGB;
    const modelCard = (c) => `<div class="card lmodel${c.fit === 'no' || (!c.cloud && noRoom(c.gb)) ? ' dim' : ''}">${!c.cloud && noRoom(c.gb) && !have(c.model) ? `<span class="mono small" style="color:var(--amber)">Needs ${Math.ceil(c.gb + 1)} GB free, this computer has ${l.freeGB} GB</span>` : ''}<span class="spread"><b>${h(c.name)}</b><span class="mono small" style="color:var(--mut)">${c.cloud ? 'no download' : c.gb + ' GB'}</span></span><span class="mono small" style="color:var(--mut)">${h(c.maker)}${c.moe ? ' · light on memory' : ''}</span><span class="muted small">${h(c.good)}</span>${fitTag(c.fit)}
      ${have(c.model) ? `<span class="mono small okc">✓ ${c.cloud ? 'ADDED' : 'INSTALLED'}</span>` : `<div><button class="btn2 sm" data-act="local-pull" data-v="${h(c.model)}" ${busy || REMOTE || c.fit === 'no' || (!c.cloud && l.freeGB != null && c.gb + 1 > l.freeGB) ? 'disabled' : ''}>${c.cloud ? 'Add to Milo' : 'Download'}</button></div>`}</div>`;
    body = `<section class="pn col" style="gap:10px"><span class="lb okc">FREE AI ON THIS COMPUTER</span><span class="muted small">These run on your own computer through Ollama, a free app ${h(sysName())} sets up for you. No account, no per-use cost, and private files never leave your machine. Big paid AIs are still better at hard work. These cover the rest for free.</span>
      <span class="small"><span class="scan-ico">${svg('M4 5h16v11H4zM8 20h8M12 16v4')}</span> <b>Scanned:</b> ${h(l.computer)}${l.gpu.shared ? ' (memory shared with the graphics)' : ''} · Ollama ${l.running ? '<span class="okc">running</span>' : l.installed ? '<span style="color:var(--amber)">installed, not running</span>' : '<span class="muted">not installed yet: the first download installs it</span>'}</span>
      <div id="localJob">${localJobHtml()}</div></section>
    ${l.teams.length ? `<section class="col" style="gap:10px"><span class="lb">SUGGESTED FOR THIS COMPUTER</span><div class="lteams">${l.teams.map(teamCard).join('')}</div>
      <span class="muted small">A swarm team runs one strong model as the lead and several small copies as helpers, all on this computer. The lead plans and checks, the helpers do the pieces at the same time. Use it on any workflow step: turn on <b>Run as a swarm</b> and press <b>Use my local team</b>.</span></section>` : ''}
    ${l.tiers.map(([k, label, sub]) => { const list = l.catalog.filter((c) => c.tier === k); return list.length ? `<section class="col" style="gap:10px"><span class="spread" style="flex-wrap:wrap;gap:8px"><span class="lb">${h(label.toUpperCase())}</span><span class="muted small">${h(sub)}${k === 'cloud' && !REMOTE ? ' <button class="link" data-act="tool-login" data-v="ollama">Sign in to Ollama</button>' : ''}</span></span><div class="lmodels">${list.map(modelCard).join('')}</div></section>` : ''; }).join('')}
    ${l.models.length ? `<section class="pn col"><span class="lb">INSTALLED</span>${l.models.map((m) => `<div class="spread small"><span class="mono">${h(m.name)}</span><span class="mono" style="color:var(--mut)">${m.sizeGB} GB</span></div>`).join('')}</section>` : ''}`;
  } else if (tab === 'web') {
    const [pr, lk] = await Promise.all([api('/api/perms'), api('/api/look').catch(() => ({ engines: [] }))]);
    const onTop = `<section class="pn col" style="gap:10px"><span class="lb okc">MILO ON TOP</span><span class="muted small">A small Milo window that stays on top of every app (Chrome and Edge). Say “Hey Milo” and ask about anything. Share your screen with it and ask “what am I looking at?”, or say “watch this” on a video and then “explain” to get the steps. Milo only sees your screen while you share it, and only sends screenshots to your AI when you ask.</span>
      <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">${'documentPictureInPicture' in window ? '<button class="btn sm" data-hp="popout">Open Milo on top</button>' : '<span class="small" style="color:var(--amber)">Open Milo in Chrome or Edge on a computer to use this.</span>'}
      <div class="field" style="flex:1 1 260px"><label class="lb" for="visE">AI THAT LOOKS AT YOUR SCREEN</label><select id="visE" class="inp" data-change="vision-engine">${lk.engines.length ? `<option value="">Best available</option>${lk.engines.map((e) => `<option value="${h(e.id)}" ${lk.pick === e.id ? 'selected' : ''}>${h(e.name)}</option>`).join('')}` : '<option value="">None of your AIs can see pictures yet</option>'}</select></div></div></section>`;
    body = `${await permOverview(pr)}${onTop}<section class="pn col" style="gap:16px"><span class="lb okc">WEB ACCESS AND YOUR MILO FOLDER</span>${permsForm({ perms: pr.perms, parts: pr.parts, home: pr.home, suggest: pr.suggest }, false)}
      <span class="muted small">Projects can only be created in folders you add under Files & folders. AIs only work inside their project’s folder.</span></section>`;
  } else if (tab === 'cloud') {
    const c = await api('/api/cloud');
    const pre = c.presets.find((x) => x.id === (CL.preset || 'runpod')) || c.presets[0];
    const srv = (e) => `<div class="card col" style="gap:8px"><span class="spread"><b>${h(e.name)}</b><button class="link" data-act="cloud-del" data-id="${e.id}">Remove</button></span>
      <span class="mono small" style="color:var(--mut);word-break:break-all">${h(e.baseUrl)}</span>
      <span class="small">${e.models.length ? `Models: <span class="mono">${e.models.slice(0, 6).map(h).join(', ')}${e.models.length > 6 ? '…' : ''}</span> · using <b class="mono">${h(e.model || '')}</b>` : '<span style="color:var(--amber)">No models on it yet.</span>'}</span>
      ${e.cloud.rented ? `<span class="muted small">${e.cloud.hourly ? `About $${Number(e.cloud.hourly).toFixed(2)}/hour while it’s on. ` : ''}Milo reminds you after ${e.cloud.idleMin} minutes without use, so you remember to stop it.</span>` : ''}
      ${e.cloud.server ? `<form class="row" data-form="cloud-pull" data-id="${e.id}" style="gap:8px;flex-wrap:wrap"><select name="model" class="inp" style="flex:1 1 200px">${c.catalog.map((m) => `<option value="${h(m.model)}">${h(m.name)} · ${m.gb} GB</option>`).join('')}</select><button class="btn2 sm">Download a model onto it</button></form><span class="small okc" id="cpull-${e.id}"></span>` : ''}</div>`;
    body = `<section class="pn col" style="gap:10px"><span class="lb okc">RENT A GRAPHICS CARD</span>
      <span class="muted small">No big graphics card? Rent one by the hour, or use a pay-per-use GPU cloud, and ${h(sysName())} uses it like any other AI: chats, Talk, workflow steps and swarms. A rented card with 48 GB or more runs the high-end models from Local models. Your files go to that server while it works, so pick a provider you trust.</span>
      <span class="muted small">Have a gaming PC? Choose “Another computer at home” and use its graphics card from your laptop for free.</span></section>
    ${c.servers.length ? `<section class="col" style="gap:10px"><span class="lb">CONNECTED</span><div class="lmodels">${c.servers.map(srv).join('')}</div></section>` : ''}
    <section class="pn col" style="gap:12px"><span class="lb">CONNECT ONE</span>
      <div class="tabs">${c.presets.map((x) => `<button class="chip${x.id === pre.id ? ' on' : ''}" data-act="cloud-preset" data-v="${x.id}">${h(x.name)}</button>`).join('')}</div>
      <ol class="steps small">${pre.steps.map((x) => `<li>${h(x)}</li>`).join('')}</ol>
      <form class="col" data-form="cloud-add" style="gap:10px"><input type="hidden" name="preset" value="${pre.id}">
        <div class="row" style="gap:10px;flex-wrap:wrap"><div class="field" style="flex:1 1 180px"><label class="lb" for="cl-n">NAME</label><input id="cl-n" name="name" class="inp" value="${h(pre.name)}"></div>
        <div class="field" style="flex:3 1 320px"><label class="lb" for="cl-u">ADDRESS</label><input id="cl-u" name="url" class="inp mono" placeholder="${h(pre.url)}" required></div></div>
        <div class="row" style="gap:10px;flex-wrap:wrap"><div class="field" style="flex:2 1 240px"><label class="lb" for="cl-k">KEY</label><input id="cl-k" name="key" type="password" class="inp" placeholder="${h(pre.keyNote)}" autocomplete="off"></div>
        ${pre.hourly ? '<div class="field" style="flex:1 1 140px"><label class="lb" for="cl-h">COST PER HOUR ($)</label><input id="cl-h" name="hourly" type="number" step="0.01" min="0" class="inp" placeholder="optional"></div>' : ''}</div>
        <div><button class="btn">Connect</button></div></form>
      <span class="muted small">Keys are stored encrypted on this computer. Rented servers cost money while they’re switched on, even when idle: stop them on the provider’s site when you’re done.</span></section>`;
  } else if (tab === 'files') {
    const f = await api('/api/folders');
    body = `<section class="pn col"><span class="lb okc">FOLDERS ${h(sysName().toUpperCase())} CAN USE</span><span class="muted small">${h(sysName())} only sees folders you add here. Projects can only be created inside a read & write folder.</span>
    ${f.folders.length ? f.folders.map((x) => `<div class="spread" style="padding:10px 0;border-bottom:1px solid color-mix(in srgb,var(--a) 7%,transparent)"><span style="min-width:0;flex:1 1 260px"><span style="font-weight:600">${h(x.name)}</span><br><span class="mono small" style="color:var(--mut);word-break:break-all">${h(x.path)}</span></span>
      <label class="sr" for="fa-${x.id}">Access</label><select id="fa-${x.id}" class="inp" style="width:auto" data-change="folder-access" data-id="${x.id}"><option value="rw" ${x.access === 'rw' ? 'selected' : ''}>Read & write</option><option value="r" ${x.access === 'r' ? 'selected' : ''}>Read only</option><option value="off" ${x.access === 'off' ? 'selected' : ''}>Paused</option></select>
      <span style="display:flex;gap:6px"><button class="btn2 sm" data-act="open-folder" data-path="${h(x.path)}">Open</button><button class="btn-danger" data-act="folder-del" data-id="${x.id}">Remove</button></span></div>`).join('') : '<span class="muted small">No folders yet.</span>'}
    ${REMOTE ? '<span class="muted small">Add folders on your computer.</span>' : `<form data-form="add-folder" class="col" style="gap:10px"><div class="field"><label class="lb" for="fp">FOLDER PATH ON THIS COMPUTER</label><input id="fp" name="path" class="inp mono" placeholder="${h(f.home + f.sep)}Projects" required><span class="muted small">Tip: in Finder or File Explorer, right-click a folder and copy its path, then paste it here.</span></div>
    <div class="field"><label class="lb" for="fac">ACCESS</label><select id="fac" name="access" class="inp" style="max-width:260px"><option value="rw">Read & write</option><option value="r">Read only</option></select></div><div class="err" id="formErr"></div><div><button class="btn">Add folder</button></div></form>`}</section>
    <section class="pn col" style="border-color:rgba(255,196,107,.3)"><span class="lb" style="color:var(--amber)">ALWAYS TRUE</span><ul class="small" style="margin:0;padding-left:18px;line-height:1.7"><li>System folders and security folders (like .ssh) can’t be added.</li><li>Every engine runs inside its project folder, with the project lock on (Guardrails).</li><li>Files are read on this computer. Only what a task needs goes to the engine you chose.</li></ul></section>`;
  } else if (tab === 'sync') {
    body = (await devicesHtml()) + (await settingsSyncHtml());
  } else if (tab === 'problems') {
    body = await problemsHtml();
  } else if (tab === 'memory') {
    body = await memoryHtml();
  } else if (tab === 'alerts') {
    body = await alertsHtml();
  } else if (tab === 'connectors') {
    body = await connectorsHtml();
  } else if (tab === 'voice') {
    const heyOn = !!((S.user.prefs || {}).heyMilo);
    const hey = `<section class="pn col" style="gap:8px;max-width:860px"><label class="spread" style="cursor:pointer"><span><span class="lb okc">“HEY MILO”</span><br><span class="muted small">Say “Hey Milo” (then what you need) and the orb wakes up and answers out loud. Works on this ${REMOTE ? 'phone' : 'computer'} while Milo is open. Only “Hey Milo” does anything; nothing is recorded or kept.${REMOTE ? '' : ' If this computer’s browser can’t listen, Milo uses its own ears (install Milo’s voice below).'}</span></span><input type="checkbox" class="su-switch" data-act="hey-toggle" ${heyOn ? 'checked' : ''} aria-label="Hey Milo"></label>${heyOn ? `<span class="small ${WK.on ? 'okc' : ''}">${WK.on ? '● Listening for “Hey Milo”' : 'Not listening right now (the microphone may be blocked).'}</span>` : ''}</section>
    <section class="pn col" style="gap:10px;max-width:860px"><div class="spread" style="gap:12px;flex-wrap:wrap"><span><span class="lb okc">TEST MY MIC AND VOICE</span><br><span class="muted small">Not hearing you, or every voice sounds the same? Press this, say a sentence, and Milo tells you exactly what’s wrong.</span></span><button class="btn2" data-act="mic-test">Test</button></div><div id="micTest" class="col" style="gap:8px"></div></section>`;
    const [lv, lk, vo, bd] = await Promise.all([api('/api/levels'), api('/api/look').catch(() => ({ engines: [] })), api('/api/voice').catch(() => ({ engine: 'browser', voices: [], openaiVoices: [] })), api('/api/buddy').catch(() => ({}))]);
    const bj = BD.job || (bd.job && (!bd.job.done || bd.job.error) ? bd.job : null);
    const vs = voiceList(); const cur = voicePref();
    const vj = VO.job || (vo.job && (!vo.job.done || vo.job.error) ? vo.job : null);
    const eng = vo.engine;
    const ecard = (id, title, sub, extra) => `<button type="button" class="pchoice${eng === id ? ' on' : ''}" aria-pressed="${eng === id}" data-act="tts-engine" data-v="${id}" ${extra || ''}><b>${title}</b><span class="muted small">${sub}</span></button>`;
    const voiceRow = eng === 'milo' ? `<select id="vName" class="inp" data-change="tts-voice">${vo.voices.map((v) => `<option value="${v.id}" ${(vo.voice || 'bm_george') === v.id ? 'selected' : ''}>${h(v.name)} · ${h(v.note)}</option>`).join('')}</select>`
      : eng === 'openai' ? `<select id="vName" class="inp" data-change="tts-voice">${vo.openaiVoices.map((v) => `<option value="${v}" ${(vo.voice || 'onyx') === v ? 'selected' : ''}>${h(v[0].toUpperCase() + v.slice(1))}</option>`).join('')}</select>`
      : vs.length ? `<select id="vName" class="inp" data-change="voice-name"><option value="">Automatic</option>${vs.map((v) => `<option value="${h(v.name)}" ${cur.name === v.name ? 'selected' : ''}>${h(v.name)} · ${h(v.lang)}${v.localService ? '' : ' (online)'}</option>`).join('')}</select>` : `<span class="muted small">This computer has only one built-in voice. For different voices and speeds, pick <b>${h(sysName())}’s own voice</b> above and press Get (free).</span>`;
    const cl = lv.levels.find((x) => x.n === lv.current) || lv.levels[3];
    const lsel = await langSelect('langSel', userLang());
    body = hey + `<section class="pn col" style="gap:10px"><span class="lb okc">LANGUAGE</span><div class="row" style="gap:12px;align-items:center;flex-wrap:wrap"><div style="flex:0 1 280px">${lsel}</div><span class="muted small" style="flex:1 1 300px">${h(sysName())} answers, talks and listens in this language, and translates the app the first time each page opens (with your own AI), then keeps it.</span></div></section>
    <section class="pn col" style="gap:14px"><span class="lb okc">HOW ${h(sysName().toUpperCase())} TALKS TO YOU</span>
      <span class="muted small">Pick the level that fits you. ${h(sysName())} uses it in chats, the corner helper, Talk mode and ${h(sysName())} on top. Change it any time.</span>
      <div class="lvls" role="radiogroup" aria-label="Speech level">${lv.levels.map((x) => `<button type="button" role="radio" aria-checked="${x.n === cl.n}" class="lvl${x.n === cl.n ? ' on' : ''}" data-act="set-level" data-v="${x.n}"><span class="mono">${x.n}</span><b>${h(x.name)}</b>${x.n === 4 ? '<span class="muted small">default</span>' : ''}</button>`).join('')}</div>
      <div class="card col" style="gap:6px"><span class="lb">SOUNDS LIKE</span><span>“${h(cl.sample)}”</span></div></section>
    <section class="pn col" style="gap:14px"><span class="lb okc">${h(sysName().toUpperCase())}’S VOICE</span>
      <div class="pchoices">${ecard('milo', `${h(sysName())}’s own voice`, vo.installed ? 'A natural voice made on your computer. Free, private, works offline. Your phone hears it too.' : 'A natural voice made on your computer. Free and private. One-time download of about 100 MB.')}${vo.openai ? ecard('openai', 'OpenAI voices', 'Very natural. Uses your OpenAI key; costs a little per answer.') : ''}${ecard('browser', 'This device’s voice', 'The voice built into this browser. Works everywhere, sounds more robotic.')}</div>
      ${eng === 'milo' && (!vo.installed || (vo.job && vo.job.error)) ? `<div class="card col" style="gap:8px">${vj ? `<span class="small ${vj.error ? '' : 'okc'}" style="${vj.error ? 'color:var(--amber)' : ''}" id="voiceMsg">${h(vj.msg)}</span>` : ''}${!vj || vj.done ? `<div><button class="btn sm" data-act="voice-install" ${REMOTE ? 'disabled' : ''}>${vj && vj.error ? 'Try again' : `Get ${h(sysName())}’s voice`}</button></div>` : ''}${REMOTE ? '<span class="muted small">Do this on your computer.</span>' : ''}</div>` : ''}
      ${eng !== 'milo' || (vo.installed && !(vo.job && vo.job.error)) ? `<div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end"><div class="field" style="flex:2 1 260px"><label class="lb" for="vName">VOICE</label>${voiceRow}</div>
        <div class="field" style="flex:1 1 180px"><label class="lb" for="vRate">SPEED · <span id="vRateV">${cur.rate.toFixed(2)}×</span></label><input id="vRate" type="range" min="0.7" max="1.5" step="0.05" value="${cur.rate}" data-change="voice-rate" aria-label="Speaking speed"></div>
        <button class="btn2" data-act="voice-try">Hear it</button></div>` : ''}</section>
    <section class="pn col buddycard" style="gap:12px"><span class="lb okc">${h(sysName().toUpperCase())} ON YOUR DESKTOP</span>
      <div class="row" style="gap:18px;align-items:center;flex-wrap:wrap"><div class="buddyprev">${orb(84, 'mini')}<span class="bp-bubble">It looks like you’re watching a tutorial. Want me to explain the steps?</span></div>
      <span class="muted small" style="flex:1 1 320px">A little ${h(sysName())} orb that floats over every app, like the old Office helper. Click it to ask anything. Drag it anywhere. Ask “what’s on my screen?” or have it watch a video and explain the steps. It pops up when a project step finishes. Press <b>${S.meta.platform === 'darwin' ? '⌘' : 'Ctrl'}+Shift+Space</b> from any app to talk to it, and again to send. Right-click it for options.</span></div>
      ${REMOTE ? '<span class="muted small">Set this up on your computer.</span>' : !bd.installed ? `<div class="col" style="gap:8px">${bj ? `<span class="small ${bj.error ? '' : 'okc'}" style="${bj.error ? 'color:var(--amber)' : ''}" id="buddyMsg">${h(bj.msg)}</span>` : ''}${!bj || bj.done ? `<div><button class="btn" data-act="buddy-install">Get the desktop orb</button></div><span class="muted small">A one-time download of about 100 MB into ${h(sysName())}’s folder. The first time it looks at your screen, your computer asks you to allow it.${S.meta.platform === 'darwin' ? ' On a Mac: System Settings › Privacy & Security › Screen Recording.' : ''}</span>` : ''}</div>`
        : `<div class="row" style="gap:10px;align-items:center;flex-wrap:wrap"><span class="small ${bd.connected ? 'okc' : 'muted'}">${bd.connected ? '● On your desktop now' : bd.lastError ? '<span style="color:var(--amber)">Didn’t start: ' + h(bd.lastError) + '</span>' : bd.on ? 'Starting…' : 'Off'}</span><button class="${bd.on && !bd.lastError ? 'btn2' : 'btn'} sm" data-act="buddy-on" data-v="${bd.on && !bd.lastError ? 0 : 1}">${bd.lastError ? 'Try again' : bd.on ? 'Turn it off' : 'Turn it on'}</button><span class="muted small">It starts with ${h(sysName())} when it’s on. Talking to it needs ${h(sysName())}’s voice (above), which includes its ears.</span></div>`}</section>
    <section class="pn col" style="gap:10px"><span class="lb okc">${h(sysName().toUpperCase())} ON TOP (BROWSER)</span><span class="muted small">The AI behind the floating ${h(sysName())} orb. ${h(sysName())}’s own local brain is the default; pick a bigger AI for harder questions about your screen.</span>
      <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end"><div class="field" style="flex:1 1 280px"><label class="lb" for="orbE">ORB BRAIN</label><select id="orbE" class="inp" data-change="vision-engine">${lk.engines.length ? `<option value="">${h(sysName())} (local), or the best available</option>${lk.engines.map((e) => `<option value="${h(e.id)}" ${lk.pick === e.id ? 'selected' : ''}>${h(e.name)}</option>`).join('')}` : '<option value="">No AI that can see pictures yet: get the starter brain in Local models</option>'}</select></div>
      ${'documentPictureInPicture' in window && !REMOTE ? '<button class="btn sm" data-hp="popout">Open the orb</button>' : ''}</div></section>`;
  } else if (tab === 'look') {
    const cur = (S.user.prefs || {}).theme || S.meta.theme;
    const pr2 = S.user.prefs || {}; const look = pr2.look || 'milo', mode = pr2.mode || 'day';
    const lookCard = (k, title, sub, prev) => `<button class="card" data-act="look" data-v="${k}" aria-pressed="${look === k}" style="text-align:left;color:var(--ink);gap:10px;${look === k ? 'border:2px solid var(--ink)' : ''}">${prev}<b>${title}</b><span class="muted small">${sub}</span></button>`;
    body = `<section class="pn col"><div class="spread" style="gap:12px;flex-wrap:nowrap;align-items:center"><span><b>Simple menu</b><br><span class="muted small">Show only Home, Chats, Projects and Automations in the menu. Everything else still works; it’s just out of the way.</span></span>${sw(isSimple(), 'data-act="simple-toggle" aria-label="Simple menu"')}</div></section>
    <section class="pn col"><span class="lb">STYLE</span><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">
      ${lookCard('milo', 'Milo', 'The sci-fi operator look: glowing orb, grid and HUD.', '<span style="display:block;height:78px;border-radius:10px;background:#04080B;background-image:linear-gradient(rgba(92,255,224,.08) 1px,transparent 1px),linear-gradient(90deg,rgba(92,255,224,.08) 1px,transparent 1px);background-size:14px 14px;position:relative"><span style="position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#F2FFFC,#5CFFE0 40%,#0b3a35);box-shadow:0 0 18px #5CFFE0"></span></span>')}
      ${lookCard('classic', 'Classic', 'Clean and simple, like ChatGPT and Claude. Day or night.', '<span style="display:flex;height:78px;border-radius:10px;overflow:hidden;border:1px solid #e5e5e5"><span style="width:30%;background:#f4f4f4"></span><span style="flex:1;background:#fff;display:flex;flex-direction:column;gap:6px;padding:10px"><i style="height:8px;width:70%;border-radius:4px;background:#e9e9e9"></i><i style="height:8px;width:50%;border-radius:4px;background:#e9e9e9;align-self:flex-end"></i><i style="margin-top:auto;height:14px;border-radius:8px;border:1px solid #e5e5e5"></i></span></span>')}</div>
      ${look === 'classic' ? `<span class="lb" style="margin-top:6px">MODE</span><div class="tabs">${[['day', '☀ Day'], ['night', '☾ Night'], ['auto', 'Match my computer']].map(([k, l]) => `<button class="chip${mode === k ? ' on' : ''}" data-act="look-mode" data-v="${k}">${l}</button>`).join('')}</div>` : ''}</section>
    <section class="pn col"><span class="lb">COLOR THEME</span><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr))">${Object.entries(THEMES).map(([k, t]) => `<button class="card" data-act="theme" data-v="${k}" aria-pressed="${cur === k}" style="text-align:left;color:var(--ink);${cur === k ? 'border:2px solid ' + t[1] : ''}"><span style="display:flex;gap:6px"><span style="width:26px;height:26px;border-radius:50%;background:${t[1]};box-shadow:0 0 12px ${t[1]}"></span><span style="width:26px;height:26px;border-radius:50%;background:${t[2]}"></span></span><span>${t[0]}</span></button>`).join('')}</div></section>`;
    if (window.miloDesktop && window.miloDesktop.browser) { const wm = (S.user.prefs || {}).webMode, ws = (S.user.prefs || {}).webSearch || 'google';
      body += `<section class="pn col" style="gap:8px;max-width:860px"><span class="lb okc">WEB BROWSER</span><div class="spread" style="gap:10px;flex-wrap:wrap"><span class="small">${wm === 'system' ? 'The globe button opens your usual browser.' : wm === 'milo' ? `Milo’s built-in browser, searching with ${h({ google: 'Google', bing: 'Bing', duckduckgo: 'DuckDuckGo', brave: 'Brave Search' }[ws] || ws)}.` : 'Not chosen yet: Milo asks the first time you press the globe.'}</span><button class="btn2 sm" data-act="web-pref-reset">Change</button></div></section>`; }
  } else if (tab === 'guard') {
    const s = await api('/api/settings');
    const g = s.guard;
    const dis = admin ? '' : 'disabled';
    body = `<section class="pn col" style="max-width:820px"><span class="lb" style="color:var(--amber)">GUARDRAILS${admin ? '' : ' · SET BY YOUR ADMIN'}</span>
    <div class="spread"><span><b>Project lock</b><br><span class="muted small">Writes a locked settings file into each project so Claude Code stays inside it. Codex always runs in its workspace sandbox.${S.meta.platform === 'win32' ? ' Note: Claude Code’s sandbox isn’t available on native Windows; the permission rules still apply.' : ''}</span></span>${sw(g.projectLock, `data-act="guard" data-k="projectLock" data-v="${g.projectLock ? 0 : 1}" aria-label="Project lock" ${dis}`)}</div>
    <div class="spread"><span><b>Auto-start the next task on handoff</b><br><span class="muted small">Projects can still turn this off one by one.</span></span>${sw(s.features.autoRun, `data-act="feature" data-k="autoRun" data-v="${s.features.autoRun ? 0 : 1}" aria-label="Auto-start" ${dis}`)}</div>
    <div class="field"><label class="lb" for="mp">TASKS RUNNING AT THE SAME TIME</label><select id="mp" class="inp" style="max-width:200px" data-change="guard-max" ${dis}>${[1, 2, 3, 4, 6, 8].map((n) => `<option ${g.maxParallel === n ? 'selected' : ''}>${n}</option>`).join('')}</select><span class="muted small">Fewer runs at once makes your plan limits last longer.</span></div>
    <div class="field"><label class="lb" for="cpm">CLAUDE CODE PERMISSION MODE</label><select id="cpm" class="inp" style="max-width:320px" data-change="guard-cpm" ${dis}>${[['acceptEdits', 'Edit files, ask for anything else (recommended)'], ['dontAsk', 'Refuse anything not pre-approved'], ['plan', 'Plan only, no changes'], ['default', 'Default']].map(([v, l]) => `<option value="${v}" ${g.claudePermissionMode === v ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="muted small">Unattended runs can’t answer questions, so anything that needs approval is skipped and noted in the log.</span></div>
    <div class="field"><label class="lb" for="ga">GEMINI CLI APPROVALS</label><select id="ga" class="inp" style="max-width:360px" data-change="guard-ga" ${dis}>${[['auto_edit', 'Edit files automatically, skip anything else (recommended)'], ['yolo', 'Allow everything, including commands'], ['plan', 'Plan only, no changes'], ['default', 'Default']].map(([v, l]) => `<option value="${v}" ${(g.geminiApproval || 'auto_edit') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="field"><label class="lb" for="cs">CODEX SANDBOX</label><select id="cs" class="inp" style="max-width:320px" data-change="guard-cs" ${dis}><option value="workspace-write" ${g.codexSandbox === 'workspace-write' ? 'selected' : ''}>Edit inside the project only (recommended)</option><option value="read-only" ${g.codexSandbox === 'read-only' ? 'selected' : ''}>Read only</option></select></div></section>`;
  } else if (tab === 'data') {
    const s = await api('/api/settings');
    body = `<div class="row"><section class="pn col" style="flex:1.3 1 340px"><span class="lb okc">SAVED ON THIS COMPUTER</span><span class="mono small" style="word-break:break-all">${h(s.dataDir)}</span><ul class="small" style="margin:0;padding-left:18px;line-height:1.7"><li>Your account, chats, projects list, runs and logs</li><li>API keys, encrypted with a key that never leaves this computer</li><li>Project files stay in the folders you chose</li></ul><span class="muted small">AI requests go straight from this computer to the engines you use. Nothing passes through a ${h(sysName())} server.</span></section>
    <section class="pn col" style="flex:1 1 300px"><span class="lb">YOUR DATA, YOUR CALL</span>${REMOTE ? '<span class="muted small">Export or delete your data from Milo on your computer.</span>' : '<a href="/api/export" class="btn2" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none" download>Export my data</a><button class="btn-danger" data-act="delete-account">Delete my account</button>'}<span class="muted small">Deleting removes your account, keys, folders list and chats from ${h(sysName())}. Your project folders and files stay on your computer.</span></section></div>`;
  } else if (tab === 'computers' && REMOTE) {
    const cur = (activePair() || {}).channel; const lk = LS.get('lock') || {};
    body = `<section class="pn col" style="max-width:720px;gap:10px"><span class="lb okc">YOUR MILOS</span><span class="muted small">This phone stays connected and signed in until you sign out. Each Milo is its own computer with its own projects. Switch any time.</span>
    ${pairs().map((p) => `<div class="mrow${p.channel === cur ? ' on' : ''}"><span class="mrow-i">${orb(26, 'mini')}</span><span class="mrow-t"><b>${h(p.name)}</b>${p.channel === cur ? ' <span class="tag okc">IN USE</span>' : ''}<br><span class="mono small" style="color:var(--mut)">${h(p.platform === 'win32' ? 'Windows' : p.platform === 'darwin' ? 'Mac' : p.platform || '')}${LS.get('token.' + p.channel) ? ' · signed in' : ' · signed out'}</span></span>
      <span class="mrow-a">${p.channel === cur ? '<button class="btn2 sm" data-act="logout">Sign out</button>' : `<button class="btn sm" data-act="switch-pc" data-v="${h(p.channel)}">Switch to it</button>`}<button class="btn2 sm" data-act="copy-pair" data-v="${h(p.channel)}" title="Copy this computer’s pairing link, to pair Milo on your Home Screen or another phone">Copy pairing link</button><button class="btn-danger sm" data-act="forget-pc" data-v="${h(p.channel)}">Forget</button></span></div>`).join('')}
    <span class="lb" style="margin-top:6px">CONNECT TO ANOTHER MILO</span><span class="muted small">On that computer open Milo, go to <b>Settings › Phone</b>, turn on phone access, and scan its QR code with this phone’s camera. It’s added here, and you can switch between them.</span></section>
    <section class="pn col" style="max-width:720px;gap:10px"><label class="spread" style="cursor:pointer"><span><span class="lb okc">LOCK WITH FACE ID</span><br><span class="muted small">Milo asks for Face ID (or your fingerprint) when you open it on this phone, and again after 5 minutes away. If Face ID doesn’t work, use your phone’s passcode or your Milo password.</span></span><input type="checkbox" class="su-switch" data-act="lock-toggle" ${lk.on ? 'checked' : ''} aria-label="Lock with Face ID"></label>
    ${window.PublicKeyCredential ? '' : '<span class="err">This browser can’t use Face ID. Open Milo from your Home Screen in Safari or Chrome.</span>'}</section>`;
  } else if (tab === 'connections' && admin && !REMOTE) {
    const c = await api('/api/connections');
    const AIN = { claude: 'Claude Code', codex: 'Codex', gemini: 'Gemini CLI', agy: 'Antigravity CLI' };
    body = `<section class="pn col" style="gap:8px"><span class="lb okc">CONNECTIONS</span><span class="muted small">Plug outside services into your AIs — make images and video with Higgsfield, 3D models with Tripo, scenes in Blender, or anything else that offers an <b>MCP server</b> (most AI tools do now). ${h(sysName())} adds each one to ${c.ais.length ? c.ais.map((a) => AIN[a]).join(', ') : 'Claude Code, Codex, Gemini CLI and Antigravity CLI'}, so every task can use it. Connections work with those AIs (not with API keys or local models, which only write text).</span>
      ${c.ais.length ? '' : `<div class="err">Install Claude Code, Codex, Antigravity or Gemini CLI first: <a href="#/settings/engines">Settings › Engines</a>.</div>`}</section>
    ${c.connections.length ? `<section class="pn col"><div class="spread"><span class="lb">CONNECTED</span><button class="btn2 sm" data-act="conn-sync">Re-connect to my AIs</button></div>${c.connections.map((x) => `<div class="card"><div class="spread"><span style="font-weight:600">${h(x.name)}</span><span style="display:flex;gap:8px;flex-wrap:wrap">${x.signIn ? `<button class="btn sm" data-act="conn-signin" data-id="${x.id}">Sign in</button>` : ''}<button class="btn-danger" data-act="conn-del" data-id="${x.id}" data-name="${h(x.name)}">Remove</button></span></div>${x.what ? `<span class="muted small">${h(x.what)}</span>` : ''}<span class="mono small" style="color:var(--mut);word-break:break-all">${h(x.url || x.command)}</span><span class="small">${Object.entries(x.results).map(([a, v]) => v === 'ok' ? `<span class="tag" style="color:var(--a)">${h(AIN[a] || a)} ✓</span>` : `<span class="tag" style="color:var(--amber)" title="${h(v)}">${h(AIN[a] || a)} — didn’t connect</span>`).join(' ')}</span></div>`).join('')}</section>` : ''}
    <section class="pn col"><span class="lb">READY TO CONNECT</span><span class="muted small">More than 100 more are in <a href="#/settings/connectors">Connectors › Show more</a>.</span><div class="grid">${c.presets.filter((x) => !x.cat).map((x) => `<div class="card"><span style="font-weight:600">${h(x.name)}</span><span class="muted small">${h(x.what)}</span>${x.needs && !c.tools[x.needs] ? `<span class="small" style="color:var(--amber)">Needs ${x.needs === 'uv' ? '“uv” (free, from astral.sh/uv)' : 'Node.js'} on this computer.</span>` : ''}<div style="display:flex;gap:8px;margin-top:auto">${x.added ? '<span class="tag" style="color:var(--a)">CONNECTED</span>' : `<button class="btn sm" data-act="conn-add" data-v="${x.key}" ${c.ais.length ? '' : 'disabled'}>Connect</button>`}<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="${h(x.site)}" target="_blank" rel="noopener noreferrer">About</a></div></div>`).join('')}</div></section>
    <section class="pn col" style="max-width:820px"><span class="lb">ADD ANY MCP SERVER</span><span class="muted small">Find a service’s MCP details on its website (look for “MCP” or “connect to Claude”). Paste its web address, or the command it says to run.</span>
      <form data-form="conn-custom" class="col" style="gap:12px"><div class="field"><label class="lb" for="cn">NAME</label><input id="cn" name="name" class="inp" placeholder="e.g. My CRM" required></div>
      <div class="row" style="gap:12px"><div class="field" style="flex:1 1 280px"><label class="lb" for="cu">WEB ADDRESS</label><input id="cu" name="url" class="inp mono" placeholder="https://example.com/mcp"></div><div class="field" style="flex:1 1 280px"><label class="lb" for="cc">OR COMMAND</label><input id="cc" name="command" class="inp mono" placeholder="npx -y some-mcp-server"></div></div>
      <details><summary class="small">It needs an API key</summary><div class="row" style="gap:12px;margin-top:10px"><div class="field" style="flex:1 1 200px"><label class="lb" for="ckn">KEY NAME</label><input id="ckn" name="secretName" class="inp mono" placeholder="Authorization (web) or API_KEY (command)"></div><div class="field" style="flex:2 1 280px"><label class="lb" for="ckv">KEY</label><input id="ckv" name="secret" type="password" class="inp mono" autocomplete="off"></div></div><span class="muted small">The key is stored encrypted in ${h(sysName())} and in your AIs’ own settings on this computer.</span></details>
      <div class="err" id="formErr"></div><div><button class="btn" ${c.ais.length ? '' : 'disabled'}>Connect</button></div></form></section>`;
  } else if (tab === 'repos') {
    body = await vRepos(route()[2] || 'tools');
  } else if (tab === 'control' && admin && !REMOTE) {
    const c = await api('/api/control');
    body = `<section class="pn col" style="max-width:860px;border-color:rgba(255,138,122,.4)"><div class="spread"><span><b>Computer control</b><br><span class="muted small">Lets an engine see the screen and use the mouse, keyboard and apps on this computer, for things like Unreal, Blender or any app without a better connection.</span></span>${c.ready ? sw(c.enabled, `data-act="control-on" data-v="${c.enabled ? 0 : 1}" aria-label="Computer control"`) : ''}</div>
    ${c.ready ? `<span class="mono small ${c.enabled ? 'okc' : ''}" style="${c.enabled ? '' : 'color:var(--mut)'}">${c.enabled ? '\u25cf ON: tasks can opt in' : 'OFF'}</span>` : `<span class="muted small">First, ${h(sysName())} installs a small free desktop tool (computer-control-mcp, open source). It takes a minute.</span><div><button class="btn" data-act="control-setup" ${c.busy ? 'disabled' : ''}>${c.busy ? 'Installing\u2026' : 'Install the desktop tool'}</button></div>`}
    ${c.log ? `<div class="log" style="max-height:220px">${h(c.log)}</div>` : ''}</section>
    <section class="pn col" style="max-width:860px"><span class="lb" style="color:var(--amber)">HOW IT STAYS SAFE</span><ul class="small" style="margin:0;padding-left:18px;line-height:1.7">
    <li>Off until you turn it on here, and each task must also tick \u201cLet this task control the computer.\u201d</li>
    <li>When a control task starts, ${h(sysName())} opens its live page with a red banner and a <b>Stop</b> button. Stop also works from your phone.</li>
    <li>Engines are told to stop and ask before sending, buying, deleting or signing in, and never to type passwords.</li>
    <li>Every click and keystroke is listed in the run\u2019s log.</li>
    ${c.platform === 'darwin' ? '<li><b>Mac:</b> the first time, macOS asks you to allow <b>Accessibility</b> and <b>Screen Recording</b> for Terminal (or the app running Milo). Allow both in System Settings \u203a Privacy & Security.</li>' : ''}
    ${c.platform === 'win32' ? '<li><b>Windows:</b> it can\u2019t click inside windows that run as administrator unless Milo does too.</li>' : ''}
    <li>Only use it while you\u2019re around, and don\u2019t leave sensitive accounts open on screen.</li></ul></section>`;
  } else if (tab === 'phone' && admin && !REMOTE) {
    body = await vPhone();
  } else if (tab === 'admin' && admin) {
    body = `<section class="pn col" style="gap:12px"><span class="lb">SETUP AND WALKTHROUGH</span><span class="muted small">See exactly what a new person sees, or finish setting Milo up yourself. Nothing you’ve already set up is lost: each step shows what’s done, and you can skip anything.</span>
      <div class="row" style="gap:8px;flex-wrap:wrap"><a href="#/setup/welcome" class="btn" style="text-decoration:none;display:inline-flex;align-items:center;gap:6px">${svg('M5 12l4 4L19 6')} Run setup</a><button class="btn2" data-act="run-tour">${svg('M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z')} Run walkthrough</button><button class="btn2" data-act="run-tour-settings">Settings walkthrough</button></div></section>` + await vAdmin() + diagPanel() + await backupPanel() + devCheckPanel();
  }
  const ASKS = { connectors: ['What kind of connector are you looking for?', 'e.g. “something that reads my QuickBooks” or “post to Instagram”'], repos: ['What kind of repo are you looking for?', 'e.g. “an open-source CRM I can run myself” or “a video editing tool”'] };
  if (ASKS[tab]) body = `<form class="askbar" data-form="askbar" data-ctx="${tab}" autocomplete="off">${orb(34, 'mini')}<span class="askq"><b>${ASKS[tab][0]}</b><input name="text" class="inp" placeholder="${h(ASKS[tab][1])}" aria-label="${h(ASKS[tab][0])}"></span><button class="btn">Ask Milo</button></form>` + body;
  if (bodyOnly) return body;
  const GROUPS = [['General', ['account', 'look', 'orb', 'voice', 'alerts', 'memory']], ['AI', ['engines', 'local', 'cloud', 'connectors', 'repos']], ['This computer', ['web', 'files', 'control', 'guard']], ['Devices', ['sync', 'phone', 'connections', 'computers']], ['Help & data', ['problems', 'data', 'admin']]];
  const name = Object.fromEntries(tabs); const cur = name[tab] ? tab : 'account';
  const nav = GROUPS.map(([g, ks]) => { const it = ks.filter((k) => name[k]); return it.length ? `<div class="setgrp"><span class="lb">${h(g)}</span>${it.map((k) => `<a href="#/settings/${k}" class="${k === cur ? 'on' : ''}" ${k === cur ? 'aria-current="page"' : ''}>${name[k]}${k === 'problems' && SB.problems ? `<span class="navbadge">${SB.problems}</span>` : ''}</a>`).join('')}</div>` : ''; }).join('');
  return `<div class="settings${route()[1] ? ' has-tab' : ''}"><aside class="setnav" aria-label="Settings sections"><h1 class="h1">Settings</h1>${nav}</aside><div class="setbody col"><a href="#/settings" class="setback">‹ All settings</a><h2 class="seth">${name[cur] || 'Settings'}</h2>${body}</div></div>`;
}

async function vAdmin() {
  const a = await api('/api/admin');
  const s = a.settings, sy = a.system;
  const u = await api('/api/update').then((x) => (UP.s = { ...(UP.s || {}), ...x })).catch(() => UP.s || {}); // always the saved settings, fresh
  const upd = `<section class="pn col"><span class="lb">UPDATES</span><div class="spread" style="flex-wrap:wrap;gap:10px"><span>You have <b>Milo ${h(sy.version)}</b>. ${u.latest ? `<span class="okc">Milo ${h(u.latest)} is ready.</span>` : u.checkedAt ? '<span class="muted">This is the newest version.</span>' : ''}</span>
    <span class="row" style="gap:8px">${u.latest ? '<button class="btn sm" data-act="upd-go">Update now</button>' : ''}<button class="btn2 sm" data-act="upd-check">Check now</button><button class="btn2 sm" data-act="upd-back" title="Put back the version you had before the last update">Go back a version</button></span></div>
    ${u.latest && u.notes && u.notes.length ? updNotesHtml(u) : ''}
    <div class="spread" style="gap:12px;border-top:1px solid var(--line);padding-top:10px;flex-wrap:nowrap;align-items:center"><span style="flex:1"><b>Update automatically?</b><br><span class="muted small">Milo installs new versions by itself, but only when nothing is running, no routine is about to start, and you haven’t used Milo for 15 minutes. If it can’t tell, it waits.</span></span>${sw(!!(u.auto && u.auto.on), `data-act="upd-auto" data-v="${u.auto && u.auto.on ? 0 : 1}" aria-label="Update automatically"`)}</div>
    <div class="row" style="gap:8px;align-items:center;border-top:1px solid var(--line);padding-top:10px"><span style="flex:1"><b>Get new versions</b><br><span class="muted small">${u.channel === 'beta' ? 'As soon as they’re out. You try them first.' : 'About 6 hours after they’re out, once they’ve been tried.'}${u.soon ? ` Milo ${h(u.soon)} is out and reaches you soon.` : ''}</span></span><select class="inp" style="width:auto" data-change="upd-channel" aria-label="When to get new versions"><option value="stable" ${u.channel !== 'beta' ? 'selected' : ''}>After they’ve been tried</option><option value="beta" ${u.channel === 'beta' ? 'selected' : ''}>Right away (early)</option></select></div>
    ${u.auto && u.auto.on ? `<div class="row" style="gap:8px;align-items:center"><span class="small">When</span><select class="inp" style="width:auto" data-change="upd-auto-when" aria-label="When to update"><option value="free" ${u.auto.when !== 'night' ? 'selected' : ''}>Whenever Milo is free</option><option value="night" ${u.auto.when === 'night' ? 'selected' : ''}>Only overnight (1–6 am)</option></select>${u.latest && u.auto.waitingFor && u.auto.waitingFor.length ? `<span class="muted small">Milo ${h(u.latest)} is waiting: ${h(u.auto.waitingFor.join(', '))}.</span>` : ''}</div>` : ''}
    <span class="muted small">${u.auto && u.auto.on ? 'Every update is checked against its fingerprint and your current version is backed up first, so “Go back a version” can undo it.' : 'Milo checks for updates every 30 minutes and asks before installing.'} Updates only replace Milo’s own app files.</span></section>`;
  const ig = await api('/api/integrity').catch(() => ({ status: 'unchecked' }));
  const igTxt = { genuine: ['✓ GENUINE', 'var(--a)', `Every file matches what the Milo website published for ${h(sy.version)}.`], changed: ['FILES CHANGED', 'var(--red)', `${(ig.changed || []).length} changed, ${(ig.missing || []).length} missing, ${(ig.extra || []).length} added. If you didn’t change them, press Repair.`], unknown: ['NOT PUBLISHED YET', 'var(--mut)', 'This version has no published fingerprints to check against.'], offline: ['CAN’T CHECK', 'var(--amber)', 'Milo couldn’t reach the Milo website. It tries again later.'], unchecked: ['CHECKING SOON', 'var(--mut)', 'Milo checks itself a minute after it starts, then every day.'] }[ig.status] || ['', 'var(--mut)', ''];
  const sec = `<section class="pn col"><div class="spread"><span class="lb">SECURITY · GENUINE CHECK</span><span class="tag" style="color:${igTxt[1]}">${igTxt[0]}</span></div><span class="small">${igTxt[2]}${ig.checkedAt ? ` <span class="muted">Checked ${ago(ig.checkedAt)}.</span>` : ''}</span>
    ${ig.status === 'changed' ? `<details><summary class="small">Which files</summary><pre class="log" style="max-height:200px">${h([...(ig.changed || []).map((x) => 'changed  ' + x), ...(ig.missing || []).map((x) => 'missing  ' + x), ...(ig.extra || []).map((x) => 'added    ' + x)].join('\n'))}</pre></details>` : ''}
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn2 sm" data-act="ig-check">Check now</button>${REMOTE ? '' : `<button class="${ig.status === 'changed' ? 'btn' : 'btn2'} sm" data-act="ig-repair">Repair Milo</button>`}</div>
    <span class="muted small">Milo compares its own files with the fingerprints published on the Milo website, and only installs updates from there that pass the same check. Repair reinstalls the official files for this version. Projects, chats, keys and settings aren’t touched.</span></section>`;
  const quit = REMOTE ? '' : `<section class="pn col" style="gap:8px"><div class="spread"><span><span class="lb">QUIT MILO</span><br><span class="muted small">Stops Milo on this computer. Routines, watchers and your phone link pause until you open Milo again.</span></span><button class="btn-danger" data-act="quit-milo">Quit Milo</button></div></section>`;
  return `${upd}${sec}${quit}<div class="row">
  <section class="pn col" style="flex:1 1 340px"><span class="lb">BRANDING</span><form data-form="admin-brand" class="col" style="gap:10px"><div class="field"><label class="lb" for="sn">ASSISTANT NAME</label><input id="sn" name="sysName" class="inp" value="${h(s.sysName)}" maxlength="24"></div>
    <div class="field"><label class="lb" for="dt">THEME</label><select id="dt" name="theme" class="inp">${Object.entries(THEMES).map(([k, t]) => `<option value="${k}" ${s.theme === k ? 'selected' : ''}>${t[0]}</option>`).join('')}</select></div><div><button class="btn sm">Save</button></div></form></section></div>
  <section class="pn col"><span class="lb">FEATURES</span>
    <div class="spread"><span>Chats</span>${sw(s.features.chats, `data-act="feature" data-k="chats" data-v="${s.features.chats ? 0 : 1}" aria-label="Chats"`)}</div>
    <div class="spread"><span>Auto-start tasks on handoff</span>${sw(s.features.autoRun, `data-act="feature" data-k="autoRun" data-v="${s.features.autoRun ? 0 : 1}" aria-label="Auto-start"`)}</div>
    <span class="muted small">Guardrails live in their own tab.</span></section>
  <section class="pn col"><div class="spread"><span class="lb">SYSTEM</span><button class="btn2 sm" data-act="admin-open-data">Open data folder</button></div>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px">${[['Version', sy.version], ['Node', sy.node], ['Platform', sy.platform], ['Address', 'localhost:' + sy.port], ['Running for', sy.uptimeMin + ' min'], ['Claude Code', sy.claude.installed ? sy.claude.version || 'found' : 'not found'], ['Codex', sy.codex.installed ? sy.codex.version || 'found' : 'not found']].map(([k, v]) => `<div class="card" style="gap:2px"><span class="lb">${k}</span><span class="mono small" style="word-break:break-all">${h(v)}</span></div>`).join('')}<div class="card" style="gap:2px"><span class="lb">Data folder</span><span class="mono small" style="word-break:break-all">${h(sy.dataDir)}</span></div></div></section>
  <section class="pn col"><span class="lb">ACTIVITY</span>${a.activity.length ? `<div class="tablewrap"><table><thead><tr><th>WHEN</th><th>WHO</th><th>WHAT</th></tr></thead><tbody>${a.activity.map((x) => `<tr><td class="mono small">${ago(x.at)}</td><td class="small">${h(x.email || '—')}</td><td class="small">${h(x.text)}</td></tr>`).join('')}</tbody></table></div>` : '<span class="muted small">Nothing yet.</span>'}</section>`;
}

// ---------- My tabs (custom dashboards) ----------
async function loadBoards() { try { S.boards = (await api('/api/boards')).boards; } catch { S.boards = []; } }
const WTYPES = { stat: 'Number', chart: 'Graph', report: 'Daily report', checklist: 'Checklist', note: 'Note', links: 'Links', project: 'Project card' };
function chartSvg(points, kind) {
  if (!points || !points.length) return '<span class="muted small">No data yet.</span>';
  const W = 600, H = 180, pad = 26, max = Math.max(1, ...points.map((p) => p.value));
  const x = (i) => pad + (points.length === 1 ? (W - 2 * pad) / 2 : i * (W - 2 * pad) / (points.length - 1));
  const y = (v) => H - pad - (v / max) * (H - 2 * pad);
  let marks = '';
  if (kind === 'bar') { const bw = Math.max(6, (W - 2 * pad) / points.length * 0.6); marks = points.map((p, i) => { const cx = pad + (i + 0.5) * (W - 2 * pad) / points.length; return `<rect x="${cx - bw / 2}" y="${y(p.value)}" width="${bw}" height="${H - pad - y(p.value)}" rx="3" fill="var(--a)" opacity=".85"><title>${h(p.label)}: ${p.value}</title></rect><text x="${cx}" y="${H - 8}" text-anchor="middle">${h(p.label.slice(0, 10))}</text>`; }).join(''); }
  else { const pts = points.map((p, i) => `${x(i)},${y(p.value)}`).join(' '); marks = `<polyline points="${pts}" fill="none" stroke="var(--a)" stroke-width="2.5"/><polygon points="${x(0)},${H - pad} ${pts} ${x(points.length - 1)},${H - pad}" fill="var(--a)" opacity=".08"/>` + points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="3" fill="var(--a)"><title>${h(p.label)}: ${p.value}</title></circle>${points.length <= 14 || i % Math.ceil(points.length / 7) === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${h(p.label.slice(0, 8))}</text>` : ''}`).join(''); }
  return `<svg class="wchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Chart"><line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="currentColor" opacity=".2"/><text x="${pad}" y="14" opacity=".6">${fmtN(max)}</text>${marks}</svg>`;
}
function widgetHtml(w, i, n, edit) {
  const d = w.data || {}, c = w.cfg;
  let body = '';
  if (w.type === 'stat') body = `<span class="wbig">${h(c.source === 'manual' ? c.value || '—' : fmtN(d.value))}</span>${c.note ? `<span class="muted small">${h(c.note)}</span>` : ''}`;
  if (w.type === 'chart') body = chartSvg(d.points, c.kind);
  if (w.type === 'note') body = `<div class="wnote">${h(c.text || '').replace(/\n/g, '<br>')}</div>`;
  if (w.type === 'checklist') body = c.items.length ? c.items.map((it, k) => `<label class="wcheck"><input type="checkbox" data-act="w-check" data-w="${w.id}" data-k="${k}" ${it.done ? 'checked' : ''}><span class="${it.done ? 'done' : ''}">${h(it.t)}</span></label>`).join('') : '<span class="muted small">No items.</span>';
  if (w.type === 'links') body = c.items.length ? c.items.map((it) => `<a class="wlink" href="${h(it.url)}" target="_blank" rel="noopener noreferrer">${h(it.label || it.url)} \u2197</a>`).join('') : '<span class="muted small">No links.</span>';
  if (w.type === 'project') body = d.project ? `<a href="#/project/${d.project.id}" class="hd" style="font-size:18px;color:var(--ink)">${h(d.project.name)}</a><span class="mono small">${d.project.done}/${d.project.tasks} DONE${d.project.running ? ' \u00b7 ' + d.project.running + ' RUNNING' : ''}${d.project.attention ? ' \u00b7 <span style="color:var(--amber)">' + d.project.attention + ' NEED A LOOK</span>' : ''}</span>${d.project.recent.map((t) => `<div class="spread small"><span>${h(t.id)} ${h(t.title)}</span>${statusTag(t.status)}</div>`).join('')}` : '<span class="muted small">Pick a project in edit.</span>';
  if (w.type === 'report') body = `<span class="mono small" style="color:var(--mut)">${c.time ? 'DAILY AT ' + h(c.time) : 'ON DEMAND'}${d.engineName ? ' \u00b7 ' + h(d.engineName) : ''}${c.last && c.last.at ? ' \u00b7 LAST ' + ago(c.last.at).toUpperCase() : ''}</span>
    ${d.running ? '<span class="typing">Writing the report\u2026</span>' : c.last && c.last.text ? `<div class="wreport${c.last.error ? ' err' : ''}">${h(c.last.text)}</div>` : '<span class="muted small">No report yet. Press Run now.</span>'}
    <div><button class="btn2 sm" data-act="w-report" data-w="${w.id}" ${d.running ? 'disabled' : ''}>Run now</button></div>`;
  const tools = edit ? `<span class="wtools"><button class="iconbtn" data-act="w-move" data-w="${w.id}" data-v="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move left">\u2190</button><button class="iconbtn" data-act="w-move" data-w="${w.id}" data-v="1" ${i === n - 1 ? 'disabled' : ''} aria-label="Move right">\u2192</button><button class="iconbtn" data-act="w-size" data-w="${w.id}" aria-label="Change size">${{ s: 'S', m: 'M', l: 'L' }[w.size]}</button><button class="iconbtn" data-act="w-edit" data-w="${w.id}" aria-label="Edit">\u270e</button><button class="iconbtn danger" data-act="w-del" data-w="${w.id}" aria-label="Delete">\u00d7</button></span>` : '';
  return `<section class="pn widget w-${w.size}"><div class="spread"><span class="lb">${h(w.title || WTYPES[w.type])}</span>${tools}</div>${body}</section>`;
}
async function vTab(id) {
  let res; try { res = await api('/api/boards/' + id); } catch { return '<div class="empty"><span class="muted">This tab was removed.</span></div>'; }
  const b = res.board; S.board = b; S.boardMeta = { metrics: res.metrics, series: res.series };
  const edit = !!S.tabEdit;
  const eng = await engineChoices();
  return `<div class="spread"><h1 class="h1"><span class="tabico big" aria-hidden="true">${h(b.icon)}</span> ${h(b.name)}</h1><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="w-add">Add widget</button><button class="btn2 sm" data-act="tab-edit">${edit ? 'Done editing' : 'Edit tab'}</button></div></div>
  ${edit ? `<section class="pn col" style="gap:10px"><div class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:0 0 90px"><label class="lb" for="ti2">ICON</label><input id="ti2" class="inp" maxlength="4" value="${h(b.icon)}" data-change="tab-icon"></div><div class="field" style="flex:1 1 240px"><label class="lb" for="tn2">TAB NAME</label><input id="tn2" class="inp" value="${h(b.name)}" data-change="tab-name"></div><button class="btn-danger" data-act="tab-del">Delete tab</button></div></section>` : ''}
  <section class="pn col aibuild"><span class="lb okc">BUILD WITH AI</span><form data-form="tab-ai" class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:3 1 320px"><label class="lb" for="tai">DESCRIBE WHAT YOU WANT ON THIS TAB</label><input id="tai" name="text" class="inp" placeholder="e.g. A morning brief: what ran overnight, what needs me, a daily report at 7am, and my store's weekly numbers"></div>
  <div class="field" style="flex:1 1 180px"><label class="lb" for="tae">ENGINE</label><select id="tae" name="engine" class="inp">${engOptions(eng.list || [], prefEngine(eng))}</select></div><button class="btn">Build it</button></form></section>
  ${b.widgets.length ? `<div class="wgrid">${b.widgets.map((w, i) => widgetHtml(w, i, b.widgets.length, edit)).join('')}</div>` : `<div class="empty"><span class="hd" style="font-size:18px">An empty tab</span><span class="muted small">Add numbers, graphs, daily reports, checklists, notes, links or project cards. Or describe what you want above and ${h(sysName())} builds it.</span></div>`}
  ${S.wEdit ? widgetForm(S.wEdit, eng) : ''}`;
}
function widgetForm(w, eng) {
  const c = w.cfg || {}; const M = S.boardMeta || { metrics: {}, series: {} };
  const t = w.type;
  const opt = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${h(v)}</option>`).join('');
  return `<div class="overlay" role="dialog" aria-label="Widget"><form class="dialog col" data-form="w-save" style="gap:12px;max-width:560px;width:100%">
  <span class="hd" style="font-size:20px">${w.id ? 'Edit widget' : 'Add a widget'}</span>
  <div class="row" style="gap:10px"><div class="field" style="flex:1 1 160px"><label class="lb" for="wt">TYPE</label><select id="wt" name="type" class="inp" data-change="w-type" ${w.id ? 'disabled' : ''}>${opt(WTYPES, t)}</select></div><div class="field" style="flex:2 1 220px"><label class="lb" for="wti">TITLE</label><input id="wti" name="title" class="inp" value="${h(w.title || '')}" placeholder="${h(WTYPES[t])}"></div></div>
  ${t === 'stat' ? `<div class="field"><label class="lb" for="wsrc">SHOWS</label><select id="wsrc" name="source" class="inp"><option value="metric" ${c.source !== 'manual' ? 'selected' : ''}>A number Milo tracks</option><option value="manual" ${c.source === 'manual' ? 'selected' : ''}>A number I type in</option></select></div>
    <div class="field"><label class="lb" for="wm">MILO NUMBER</label><select id="wm" name="metric" class="inp">${opt(M.metrics, c.metric)}</select></div>
    <div class="row" style="gap:10px"><div class="field" style="flex:1"><label class="lb" for="wv">MY NUMBER</label><input id="wv" name="value" class="inp" value="${h(c.value || '')}"></div><div class="field" style="flex:2"><label class="lb" for="wn">NOTE</label><input id="wn" name="note" class="inp" value="${h(c.note || '')}"></div></div>` : ''}
  ${t === 'chart' ? `<div class="row" style="gap:10px"><div class="field" style="flex:1"><label class="lb" for="wk">STYLE</label><select id="wk" name="kind" class="inp"><option value="line" ${c.kind !== 'bar' ? 'selected' : ''}>Line</option><option value="bar" ${c.kind === 'bar' ? 'selected' : ''}>Bars</option></select></div><div class="field" style="flex:2"><label class="lb" for="wsrc">DATA</label><select id="wsrc" name="source" class="inp"><option value="metric" ${c.source !== 'data' ? 'selected' : ''}>Something Milo tracks</option><option value="data" ${c.source === 'data' ? 'selected' : ''}>My own numbers</option></select></div></div>
    <div class="field"><label class="lb" for="wm">MILO DATA</label><select id="wm" name="metric" class="inp">${opt(M.series, c.metric)}</select></div>
    <div class="field"><label class="lb" for="wd">MY NUMBERS (ONE "LABEL, VALUE" PER LINE, OR PASTE FROM A SPREADSHEET)</label><textarea id="wd" name="data" class="inp mono" placeholder="Mon, 12&#10;Tue, 18&#10;Wed, 9">${h(c.data || '')}</textarea></div>` : ''}
  ${t === 'report' ? `<div class="field"><label class="lb" for="wp">WHAT SHOULD THE REPORT COVER?</label><textarea id="wp" name="prompt" class="inp" placeholder="What ran overnight, what finished, what failed, and what needs me today. Keep it under 10 bullets.">${h(c.prompt || '')}</textarea></div>
    <div class="row" style="gap:10px"><div class="field" style="flex:2"><label class="lb" for="we">ENGINE</label><select id="we" name="engine" class="inp">${engOptions(eng.list || [], c.engine || prefEngine(eng))}</select></div><div class="field" style="flex:1"><label class="lb" for="wtm">EVERY DAY AT</label><input id="wtm" name="time" type="time" class="inp" value="${h(c.time || '')}"></div></div><span class="muted small">Leave the time empty to run it only when you press Run now. Milo has to be running at that time.</span>` : ''}
  ${t === 'note' ? `<div class="field"><label class="lb" for="wx">TEXT</label><textarea id="wx" name="text" class="inp" style="min-height:140px">${h(c.text || '')}</textarea></div>` : ''}
  ${t === 'checklist' ? `<div class="field"><label class="lb" for="wi">ITEMS (ONE PER LINE)</label><textarea id="wi" name="items" class="inp" style="min-height:140px">${h((c.items || []).map((i) => i.t).join('\n'))}</textarea></div>` : ''}
  ${t === 'links' ? `<div class="field"><label class="lb" for="wl">LINKS (ONE "NAME, https://…" PER LINE)</label><textarea id="wl" name="links" class="inp mono" style="min-height:120px">${h((c.items || []).map((i) => i.label + ', ' + i.url).join('\n'))}</textarea></div>` : ''}
  ${t === 'project' ? `<div class="field"><label class="lb" for="wpj">PROJECT</label><select id="wpj" name="projectId" class="inp">${(S.cache.projList || []).map((p) => `<option value="${p.id}" ${p.id === c.projectId ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></div>` : ''}
  <div class="field"><label class="lb" for="wsz">SIZE</label><select id="wsz" name="size" class="inp" style="max-width:200px"><option value="s" ${w.size === 's' ? 'selected' : ''}>Small</option><option value="m" ${w.size === 'm' ? 'selected' : ''}>Medium</option><option value="l" ${w.size === 'l' ? 'selected' : ''}>Full width</option></select></div>
  <div class="err" id="formErr"></div>
  <div class="spread"><button type="button" class="btn2" data-act="w-cancel">Cancel</button><button class="btn">${w.id ? 'Save' : 'Add to tab'}</button></div></form></div>`;
}
const strip = (ws) => ws.map((w) => ({ id: w.id, type: w.type, title: w.title, size: w.size, cfg: w.cfg }));
async function saveWidgets(ws) { await api('/api/boards/' + S.board.id, { method: 'PATCH', body: { widgets: strip(ws) } }); }

// ---------- GitHub repos ----------
async function vRepos(sub) {
  const tabA = (k, to, l) => `<a href="#/settings/repos${to}" class="chip${sub === k ? ' on' : ''}" style="display:inline-flex;align-items:center;text-decoration:none">${l}</a>`;
  const subs = `<div class="tabs" role="group" aria-label="Repo lists">${tabA('tools', '', 'Our repos')}${tabA('downloaded', '/downloaded', 'Downloaded repos')}${tabA('mine', '/mine', 'Your GitHub')}</div>`;
  if (sub === 'downloaded') return subs + await reposDownloaded();
  if (sub === 'mine') {
    const [m, f] = await Promise.all([api('/api/repos/mine'), api('/api/folders')]);
    const rw = f.folders.filter((x) => x.access === 'rw');
    const head = m.source ? `<span class="muted small">${m.source === 'gh' ? `Every repo on GitHub account <b>${h(m.account)}</b> and its organizations, read with the GitHub CLI.` : `Public repos of <b>${h(m.account)}</b>. Install and sign in to the GitHub CLI (Settings \u203a Engines) to also see private ones.`}</span>`
      : `<span class="muted small">Sign in with the GitHub CLI (Settings \u203a Engines \u203a Tools) to list all your repos, including private ones. Or type your GitHub username to list your public repos.</span>
        <form data-form="gh-user" class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:1 1 240px"><label class="lb" for="ghu">GITHUB USERNAME</label><input id="ghu" name="user" class="inp mono" value="${h(m.ghUser)}" placeholder="DNALabs-1"></div><button class="btn2">Show my repos</button></form>`;
    return `${subs}<section class="pn col"><span class="lb okc">REPOS YOU\u2019VE BUILT \u00b7 ${m.repos.length}</span>${head}</section>
    ${m.repos.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">${m.repos.map((r) => `<section class="pn col" style="gap:8px"><div class="spread"><span style="font-weight:600;word-break:break-all">${h(r.full)}</span>${r.private ? '<span class="tag">PRIVATE</span>' : '<span class="tag okc">PUBLIC</span>'}</div>
      <span class="muted small">${h(r.description || 'No description.')}</span><span class="mono small" style="color:var(--mut)">${r.language ? h(r.language) + ' \u00b7 ' : ''}updated ${ago(r.updated)}</span>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" target="_blank" rel="noopener noreferrer" href="${h(r.url)}">Open on GitHub \u2197</a>
      ${r.project ? `<a class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/project/${r.project.id}">Open project</a>` : (REMOTE || !rw.length ? '' : `<button class="btn sm" data-act="repo-clone" data-v="${h(r.full)}">Work on it in ${h(sysName())}</button>`)}</div></section>`).join('')}</div>` : (m.source ? '<div class="empty"><span class="muted">No repos found on this account yet.</span></div>' : '')}
    ${rw.length ? `<select id="cloneParent" class="sr" aria-hidden="true">${rw.map((x) => `<option>${h(x.path)}</option>`).join('')}</select>` : ''}`;
  }
  const { repos, git, categories } = await api('/api/repos');
  const using = (r) => r.installed || (r.app && r.addedAt);
  const card = (r) => `<section class="pn col repo" style="gap:8px" data-cat="${h(r.cat || 'Added by you')}" data-text="${h((r.full + ' ' + (r.why || r.description || '') + ' ' + (r.cat || '')).toLowerCase())}"><div class="spread"><a href="https://github.com/${h(r.full)}" target="_blank" rel="noopener noreferrer" style="font-weight:600;word-break:break-all;color:var(--ink)">${h(r.full)} ↗</a><span style="display:flex;gap:6px">${r.pro ? '<span class="tag protag">\u2605 PRO</span>' : ''}${r.installed ? '<span class="tag okc">INSTALLED</span>' : r.app && r.addedAt ? '<span class="tag okc">USING</span>' : ''}</span></div>
    <span class="muted small">${h(r.why || r.description || '')}</span>
    <span class="mono small" style="color:var(--mut)">${r.source === 'milo' ? h(r.cat) : 'ADDED BY YOU'}${r.app ? ' · APP' : ''}${r.license ? ' · ' + h(r.license) : ''}${r.stars ? ' · ★ ' + fmtN(r.stars) : ''}${r.pulledAt ? ' · updated ' + ago(r.pulledAt) : ''}</span>
    ${REMOTE ? '' : `<div style="display:flex;gap:8px;flex-wrap:wrap">${r.busy ? '<span class="mono small" style="color:var(--b)">WORKING…</span>'
      : r.app ? `<a class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none" target="_blank" rel="noopener noreferrer" href="${h(r.app)}">Download app ↗</a>${r.addedAt ? `<button class="btn-danger" data-act="repo-forget" data-v="${h(r.full)}">Not using</button>` : `<button class="btn2 sm" data-act="repo-track" data-v="${h(r.full)}">I use this</button>`}`
      : r.installed ? `<button class="btn2 sm" data-act="repo-install" data-v="${h(r.full)}">Update</button><button class="btn2 sm" data-act="repo-open" data-v="${h(r.full)}">Open folder</button><button class="btn-danger" data-act="repo-remove" data-v="${h(r.full)}">Remove</button>`
      : `<button class="btn sm" data-act="repo-install" data-v="${h(r.full)}" ${git ? "" : "disabled"}>Download</button>`}${r.source === 'user' && !r.app ? `<button class="btn-danger" data-act="repo-forget" data-v="${h(r.full)}">Take off list</button>` : ''}</div>`}</section>`;
  const mineList = repos.filter((r) => using(r) || r.source === 'user');
  const cats = categories.filter((c) => repos.some((r) => r.cat === c));
  return `${subs}<section class="pn col"><span class="lb okc">${repos.length} REPOS · ${repos.filter((r) => r.pro).length} PRO PICKS · ${repos.filter(using).length} IN USE</span><span class="muted small">Repos picked by the ${h(sysName())} team: tools from GitHub that make ${h(sysName())} and your AIs stronger. Download one and it shows up in <a href="#/settings/repos/downloaded">Downloaded repos</a>, where you turn it on or off, update it, improve it or remove it. <b>Install</b> downloads a copy into ${h(sysName())}’s repos folder so engines can use it; <b>Update</b> gets the latest; <b>Remove</b> deletes the copy. Full programs show <b>Download app</b> instead. ${git ? '' : '<b>Install Git first</b> (Settings › Engines › Tools).'}</span>
  ${REMOTE ? '' : `<form data-form="repo-add" class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:1 1 320px"><label class="lb" for="ra">ADD ANY REPO (OWNER/NAME OR GITHUB LINK)</label><input id="ra" name="repo" class="inp mono" placeholder="https://github.com/owner/name"></div><button class="btn2">Add to my list</button></form><div class="err" id="formErr"></div>`}
  <div class="field"><label class="lb" for="rs">SEARCH</label><input id="rs" class="inp" data-input="repo-search" placeholder="video, captions, 3D, invoices, tokens…"></div>
  <div class="tabs" role="group" aria-label="Categories"><button class="chip on" data-act="repo-cat" data-v="">All</button><button class="chip" data-act="repo-cat" data-v="__pro">\u2605 Pro picks</button>${mineList.length ? '<button class="chip" data-act="repo-cat" data-v="__mine">In use / added</button>' : ''}${cats.map((c) => `<button class="chip" data-act="repo-cat" data-v="${h(c)}">${h(c)}</button>`).join('')}</div></section>
  <div class="grid" id="repoGrid" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">${[...repos.filter((r) => r.source === 'user'), ...repos.filter((r) => r.source === 'milo' && r.pro), ...repos.filter((r) => r.source === 'milo' && !r.pro)].map((r) => card(r).replace('class="pn col repo"', `class="pn col repo" data-pro="${r.pro ? 1 : 0}" data-mine="${using(r) || r.source === 'user' ? 1 : 0}"`)).join('')}</div>`;
}

async function reposDownloaded() {
  const [{ repos, git }, f] = await Promise.all([api('/api/repos'), api('/api/folders').catch(() => ({ folders: [] }))]);
  const rw = f.folders.filter((x) => x.access === 'rw');
  const mine = repos.filter((r) => r.installed || r.source === 'user' || (r.app && r.addedAt));
  const card = (r) => { const on = r.installed && !r.off; return `<section class="pn col" style="gap:8px"><div class="spread"><a href="https://github.com/${h(r.full)}" target="_blank" rel="noopener noreferrer" style="font-weight:600;word-break:break-all;color:var(--ink)">${h(r.full)} ↗</a>${r.installed ? `<span style="display:flex;gap:8px;align-items:center"><span class="small">${on ? 'On' : 'Off'}</span>${sw(on, `data-act="repo-on" data-v="${h(r.full)}" data-on="${on ? 0 : 1}" aria-label="Let my AIs use ${h(r.full)}" ${REMOTE ? 'disabled' : ''}`)}</span>` : r.app ? '<span class="tag">APP</span>' : '<span class="tag" style="color:var(--amber)">NOT DOWNLOADED</span>'}</div>
    <span class="muted small">${h(r.why || r.description || '')}</span>
    <span class="mono small" style="color:var(--mut)">${r.source === 'milo' ? 'FROM OUR REPOS' : 'ADDED BY YOU'}${r.pulledAt ? ' · updated ' + ago(r.pulledAt) : ''}${r.installed ? (on ? ' · YOUR AIS CAN USE IT' : ' · HIDDEN FROM YOUR AIS') : ''}</span>
    ${REMOTE ? '' : `<div style="display:flex;gap:8px;flex-wrap:wrap">${r.busy ? '<span class="mono small" style="color:var(--b)">WORKING…</span>' : r.app ? `<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" target="_blank" rel="noopener noreferrer" href="${h(r.app)}">Download app ↗</a><button class="btn-danger" data-act="repo-forget" data-v="${h(r.full)}">Not using</button>`
      : `${r.installed ? `<button class="btn2 sm" data-act="repo-install" data-v="${h(r.full)}">Update</button>` : `<button class="btn sm" data-act="repo-install" data-v="${h(r.full)}" ${git ? '' : 'disabled'}>Download</button>`}<button class="btn sm" data-act="repo-improve" data-v="${h(r.full)}" ${rw.length ? '' : 'disabled title="Add a folder in Files & folders first"'}>Modify or improve</button>${r.installed ? `<button class="btn2 sm" data-act="repo-open" data-v="${h(r.full)}">Open folder</button><button class="btn-danger" data-act="repo-remove" data-v="${h(r.full)}">Remove</button>` : `<button class="btn-danger" data-act="repo-forget" data-v="${h(r.full)}">Take off list</button>`}`}</div>`}</section>`; };
  return `<section class="pn col" style="gap:8px"><span class="lb okc">DOWNLOADED REPOS · ${mine.filter((r) => r.installed).length} ON THIS COMPUTER · ${mine.filter((r) => r.installed && !r.off).length} ON</span><span class="muted small">Repos you downloaded from Our repos or added yourself. <b>On</b> means your AIs can use it as a tool in every project step. <b>Modify or improve</b> makes your own copy as a project, so your AIs can change it without touching the original.</span>
  ${REMOTE ? '' : `<form data-form="repo-add" class="row" style="gap:10px;align-items:flex-end"><div class="field" style="flex:1 1 320px"><label class="lb" for="ra">ADD ANY REPO (OWNER/NAME OR GITHUB LINK)</label><input id="ra" name="repo" class="inp mono" placeholder="https://github.com/owner/name"></div><button class="btn2">Add</button></form><div class="err" id="formErr"></div>`}</section>
  ${mine.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">${mine.map(card).join('')}</div>` : `<div class="empty"><span class="muted">Nothing downloaded yet. Pick tools in <a href="#/settings/repos">Our repos</a>, or add any GitHub repo above.</span></div>`}
  ${rw.length ? `<label class="sr" for="improveParent">Folder for copies</label><select id="improveParent" class="sr">${rw.map((x) => `<option>${h(x.path)}</option>`).join('')}</select>` : ''}`;
}

function filterRepos() {
  const q = ((document.getElementById('rs') || {}).value || '').toLowerCase().trim();
  const cat = S.repoCat || '';
  document.querySelectorAll('#repoGrid .repo').forEach((el) => {
    const okCat = !cat || (cat === '__mine' ? el.dataset.mine === '1' : cat === '__pro' ? el.dataset.pro === '1' : el.dataset.cat === cat);
    const okQ = !q || q.split(/\s+/).every((w) => el.dataset.text.includes(w));
    el.style.display = okCat && okQ ? '' : 'none';
  });
}
document.addEventListener('input', (ev) => { if (ev.target.dataset && ev.target.dataset.input === 'repo-search') filterRepos(); });

// ---------- phone access (computer only) ----------
// Your own relay: the phone link and Cowork go through a free Supabase project of your own instead of
// Milo's shared one. Same encryption either way; this just means you don't share anyone's limits.
function relayBox(st) {
  const r = st.relay || {};
  return `<section class="pn col" style="max-width:860px;gap:10px"><span class="lb">RELAY</span>
  <div class="spread" style="gap:12px;flex-wrap:wrap;align-items:center"><span><b>${r.own ? 'Using your own relay ✓' : 'Your own relay (recommended)'}</b><br><span class="muted small">${r.own ? h(r.url.replace(/^https:\/\//, '')) + ' · your phone and Cowork go through it.' : '<b>Do this first.</b> The relay passes sealed messages between your computer, your phone and your Cowork Crew (it can’t read them). Set up your own on a free Supabase account so it’s yours alone: about 2 minutes, and Milo does the work.'}</span></span>
  ${r.own ? '<button class="btn2 sm" style="white-space:nowrap;flex:none" data-act="relay-off">Go back to Milo’s</button>' : '<button class="btn sm" style="white-space:nowrap;flex:none" data-act="relay-auto-show">Set up my own</button>'}</div>
  <div id="relayAuto" hidden>${st.oauth ? `<div class="col" style="gap:6px;margin-bottom:12px"><div><button class="btn" data-act="relay-connect">Connect Supabase</button></div><span class="muted small">Opens Supabase in your browser. Sign in (or make a free account) and press <b>Approve</b>. Milo does the rest. Or use a token instead:</span></div>` : ''}<ol class="small" style="margin:0 0 8px;padding-left:18px;line-height:1.8"><li>Make a free account at <a href="https://supabase.com/dashboard/sign-up" target="_blank" rel="noopener">supabase.com</a> (or sign in).</li><li>Open <a href="https://supabase.com/dashboard/account/tokens" target="_blank" rel="noopener">Access Tokens</a>, press <b>Generate new token</b>, name it “Milo”, and copy it.</li><li>Paste it here (or into the Milo orb) and press <b>Set it up</b>. Milo makes a free project called “milo-relay”, connects to it and restarts. About 2 minutes.</li></ol>
  <form class="col" data-form="relay-auto" style="gap:8px" autocomplete="off"><input class="inp mono" name="token" type="password" placeholder="sbp_…" aria-label="Supabase access token" required><div class="row" style="gap:8px;align-items:center"><button class="btn sm">Set it up</button><button type="button" class="btn2 sm" data-act="relay-show">Enter it myself instead</button><span class="small" id="relayStep"></span></div><div class="err" id="relayAutoErr"></div></form>
  <span class="muted small">Milo uses the token once to set this up and doesn’t keep it. You can delete the token on Supabase afterwards. The free plan is enough.</span></div>
  <div id="relayForm" hidden><ol class="small muted" style="margin:0 0 8px;padding-left:18px;line-height:1.7"><li>Make a free account at <b>supabase.com</b> and create a new project (the free plan is enough).</li><li>In the project, open <b>Project Settings › API</b> (or <b>API Keys</b>).</li><li>Copy the <b>Project URL</b> and the <b>publishable</b> key (also called “anon”). Never the secret one.</li><li>Paste them here and press <b>Test and switch</b>. Milo restarts, then pair your phone again with the new QR code.</li></ol>
  <form class="col" data-form="relay-own" style="gap:8px" autocomplete="off"><input class="inp" name="url" placeholder="https://abcd.supabase.co" aria-label="Project URL" required><input class="inp mono" name="key" placeholder="sb_publishable_… or eyJ…" aria-label="Publishable key" required>
  <div class="row" style="gap:8px"><button class="btn sm">Test and switch</button><button type="button" class="btn2 sm" data-act="relay-test">Just test it</button></div><div class="err" id="relayErr"></div></form>
  <span class="muted small">Friends in your Cowork Crew keep working: your new Milo code includes where to find you, and Milo still listens on its own relay for anyone with your old code.</span></div></section>`;
}
function relayAfter(r) {
  if (r.restarting) { toast('Switched. Milo is restarting; then pair your phone again with the new QR code.', 9000); setTimeout(updWaitBack, 2500); }
  else { toast('Switched. Quit and open Milo again to finish, then pair your phone again.', 12000); render(true); }
}
async function vPhone() {
  const st = await api('/api/phone'); try { st.oauth = (await api('/api/relay/auto')).oauth; } catch {}
  let qr = '';
  if (st.enabled && st.link && window.qrcode) { try { const q = window.qrcode(0, 'M'); q.addData(st.link); q.make(); qr = q.createSvgTag({ cellSize: 5, margin: 3, scalable: true }); } catch {} }
  const state = !st.enabled ? '<span class="mono small" style="color:var(--mut)">OFF</span>' : st.connected ? '<span class="mono small okc">\u25cf CONNECTED</span>' : `<span class="mono small" style="color:var(--amber)">CONNECTING\u2026 ${h(st.error || '')}</span>`;
  let al = null; try { al = await api('/api/always'); } catch {}
  const alHtml = al ? `<section class="pn col" style="max-width:860px"><span class="lb okc">ALWAYS AVAILABLE</span>
    <div class="spread"><span><b>Keep this computer awake</b><br><span class="muted small">While phone access is on, the computer won\u2019t go to sleep (the screen can still turn off).</span></span>${sw(al.keepAwake, `data-act="always" data-k="keepAwake" data-v="${al.keepAwake ? 0 : 1}" aria-label="Keep awake"`)}</div>
    <div class="spread"><span><b>Start ${h(sysName())} when ${al.platform === 'win32' ? 'Windows starts' : al.platform === 'darwin' ? 'you log in to this Mac' : 'this computer starts'}</b><br><span class="muted small">${h(sysName())} runs quietly in the background, so your phone can always reach it.</span></span>${sw(al.autostart, `data-act="always" data-k="autostart" data-v="${al.autostart ? 0 : 1}" aria-label="Start with computer"`)}</div></section>` : '';
  const ownR = st.relay && st.relay.own;
  const needRelay = !ownR && !st.enabled;
  return `${ownR ? '' : `<div class="su-good" style="max-width:860px">${needRelay ? '<b>Step 1:</b> set up your relay. It’s the private link between your phone and this computer, on your own free Supabase account, so nothing goes through anyone else’s. Then turn on phone access below.' : 'Your phone uses Milo’s shared relay for now. Set up your own below so it runs on your own free account.'}</div>${relayBox(st)}`}<section class="pn col" style="max-width:860px"><div class="spread"><span><b>${needRelay ? 'Step 2: ' : ''}Phone access</b><br><span class="muted small">Use ${h(sysName())} from your phone or any browser, anywhere. Your computer must be on with ${h(sysName())} running.</span></span>${needRelay ? '<span class="tag">AFTER STEP 1</span>' : sw(st.enabled, `data-act="phone-on" data-v="${st.enabled ? 0 : 1}" aria-label="Phone access"`)}</div>${state}</section>
  ${st.enabled ? `<div class="row"><section class="pn col" style="flex:0 1 300px;align-items:center;text-align:center"><span class="lb okc">SCAN WITH YOUR PHONE</span><div class="qrbox">${qr || '<span class="muted small">QR code unavailable. Use the link.</span>'}</div><span class="muted small">iPhone: scan this with the Camera app and open the link, tap Share \u203a Add to Home Screen, then open Milo from its new icon and tap <b>Scan the QR code</b> to pair it there. You only do this once.</span></section>
  <section class="pn col" style="flex:1 1 340px"><span class="lb">OR OPEN THIS LINK ON THE DEVICE</span><span class="mono small" style="word-break:break-all;color:var(--mut)">${h(st.link.replace(/#pair=.*/, '#pair=\u2022\u2022\u2022\u2022\u2022\u2022'))}</span><div><button class="btn2 sm" data-act="phone-copy" data-v="${h(st.link)}">Copy link</button></div>
  <span class="muted small">Treat this link like a key: anyone with it reaches your sign-in screen (they still need your password).</span>
  <span class="lb" style="margin-top:8px">PAIRED DEVICES</span>${st.devices.length ? st.devices.map((x) => `<div class="spread small"><span>${h(x.name)}</span><span class="row" style="gap:10px;align-items:center"><span class="mono" style="color:var(--mut)">last seen ${ago(x.lastSeen)}</span><button class="link small" data-act="dev-forget" data-v="${h(x.id)}">Remove</button></span></div>`).join('') : '<span class="muted small">None yet.</span>'}
  <div><button class="btn-danger" data-act="phone-reset">Sign out all phones</button></div></section></div>
  <section class="pn col" style="max-width:860px"><span class="lb okc">HOW IT STAYS PRIVATE</span><ul class="small" style="margin:0;padding-left:18px;line-height:1.7"><li>Nothing on your computer is opened to the internet. ${h(sysName())} makes one outgoing connection to a message relay.</li><li>Every message is locked with a key only this computer and your paired phones have. The relay can\u2019t read it and saves nothing.</li><li>Phones still need your password. Adding keys, folders or users can only be done here on the computer.</li></ul></section>` : ''}${alHtml}${ownR ? relayBox(st) : ''}`;
}

// ---------- help ----------
// ---------- Help: every feature, in depth (content in help-docs.js) ----------
// Help icons: our own drawings, each in its own color.
const HICON = {"what-is-milo": "M12 3l2.2 5.3L20 9l-4.4 3.8L17 19l-5-3-5 3 1.4-6.2L4 9l5.8-.7z", "setup": "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM15.5 8.5l-2 5-5 2 2-5z", "walkthroughs": "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15", "free-ai": "M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7z", "milo-folder": "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "home": "M4 11l8-7 8 7M6 9.5V20h4.5v-6h3v6H18V9.5", "chats": "M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.6A8 8 0 1 1 21 12z", "orb": "M12 12m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M12 3v2M12 19v2M3 12h2M19 12h2", "screen-help": "M3 4h18v12H3zM8 20h8M12 16v4M11 8l4 4-2 .5L14 15l-1 .5-1-2.5-1.5 1.5z", "talk": "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3", "voice": "M4 10v4h4l5 4V6L8 10zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12", "memory": "M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 0V7a3 3 0 0 0-3-3zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 0", "search": "M11 11m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M20 20l-4-4", "projects": "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8 13h8M8 16h5", "tasks": "M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1", "handbook": "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7M8 11h5", "teams": "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 4a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 6", "github-drive": "M7 18a5 5 0 0 1-.5-9.97A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9zM12 12v6M9.5 14.5L12 12l2.5 2.5", "workflows": "M6 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M18 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 7l3 9M16 7l-3 9", "network": "M3 5h8v6H3zM13 13h8v6h-8zM7 11v4h6M17 13V9h-6", "hardware-tabs": "M7 7h10v10H7zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4", "add-computer": "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7","ai-placement": "M4 7h16v10H4zM8 17v3M16 17v3M12 4v3M10 11l2 2 2-2","my-presets": "M4 6h16M4 12h16M4 18h10", "naming": "M4 20h4L19 9l-4-4L4 16zM14 6l4 4", "project-memory": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5l-2 5-5 2 2-5zM12 7V5M12 19v-2M7 12H5M19 12h-2", "project-extras": "M4 19h16M7 15v-4M12 15V7M17 15v-6", "bring-work": "M12 3v12M7 10l5 5 5-5M4 17v3h16v-3", "automations": "M13 2L4 14h7l-1 8 9-12h-7z", "minis": "M8 8h8a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3zM12 4v4M9.5 13h.01M14.5 13h.01M9.5 16h5", "pods": "M12 2l9 5v10l-9 5-9-5V7zM12 12l9-5M12 12v10M12 12L3 7", "brains": "M6 4h4v16H6zM12 4h4v16h-4zM17.5 5l3 .8-3.2 14.4-3-.8", "think-tank": "M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.5 14h9", "studio": "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4", "boards": "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z", "ai-apps": "M3 5h18v11H3zM8 20h8M12 16v4M7 9l2 2-2 2M11 13h4", "api-keys": "M15 7a4 4 0 1 1-3.9 4.8L4 19v2h3v-2h2v-2h2l1.2-1.2A4 4 0 0 1 15 7zM16 9.5h.01", "local-ai": "M12 21c-4-2-7-5.5-7-10a7 7 0 0 1 14 0c0 4.5-3 8-7 10zM12 21V11M12 14l3-3M12 12l-3-2", "which-ai": "M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 12h.01", "usage": "M4 20h16M6 16v-4M10 16V8M14 16v-6M18 16V5", "hardware": "M7 7h10v10H7zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4", "workers": "M14.7 6.3a4 4 0 0 0-5.2 5.2L3 18l3 3 6.5-6.5a4 4 0 0 0 5.2-5.2l-2.4 2.4-2.6-.4-.4-2.6z", "phone": "M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2", "relay": "M5 19a10 10 0 0 1 0-14M19 5a10 10 0 0 1 0 14M8 16a6 6 0 0 1 0-8M16 8a6 6 0 0 1 0 8M12 12m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0", "crew": "M7 11l3-3a2.5 2.5 0 0 1 3.5 0L18 12.5M3 11l4 4M21 11l-4 4M10 14l2 2a1.5 1.5 0 0 0 2-2l-1-1M8 16l2 2a1.5 1.5 0 0 0 2-2", "computers": "M3 5h13v9H3zM6 18h7M9.5 14v4M18 8h3v11h-3z", "look": "M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.5 0-1.2-1-1.5-1-2.5s.8-1.5 2-1.5h2A4.5 4.5 0 0 0 21 11 8.5 8 0 0 0 12 3zM7.5 11h.01M9.5 7h.01M14.5 7h.01", "permissions": "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2", "guardrails": "M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM9 12l2 2 4-4", "computer-control": "M6 3l12 9-5.5 1L15 19l-2.5 1-2.5-5.5L6 18z", "connectors": "M9 2v5M15 2v5M7 7h10v4a5 5 0 0 1-10 0zM12 16v6", "updates": "M12 19V5M5 12l7-7 7 7", "backups": "M4 12a8 8 0 1 1 2.3 5.7M4 18v-6h6M12 8v4l3 2", "data": "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3", "admin": "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0", "fix-mic": "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 11.5 5.4M12 18v3M3 3l18 18", "fix-signin": "M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5M10 17l5-5-5-5M15 12H3", "fix-slow": "M12 13m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 13l3-3M10 2h4", "fix-orb": "M12 12m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M3 3l18 18", "fix-stuck": "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6"};
const HCOL = ['#5CFFE0', '#B48CFF', '#FFC46B', '#4CC9F0', '#FF7A9A', '#7CFF6B', '#FF9A5C', '#6B8CFF', '#FFE45C', '#5CE1FF'];
function helpIcon(id, i, big) { const c = HCOL[i % HCOL.length]; return `<span class="hic${big ? ' big' : ''}" style="--hc:${c}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${HICON[id] || HICON['what-is-milo']}"/></svg></span>`; }
function helpLib() { return (window.MILO_HELP ? window.MILO_HELP(sysName()) : []); }
function helpFlat() { return helpLib().flatMap((s) => s.items.map((x) => ({ ...x, sec: s.sec }))); }
function helpMatch(x, q) { return !q || [x.t, x.short, x.what, x.why, ...(x.can || []), ...(x.examples || []), ...(x.how || []), x.tips || ''].join(' ').toLowerCase().includes(q); }
function vHelp() {
  const n = sysName(); const q = (S.helpQ || '').toLowerCase().trim(); const id = route()[1] || '';
  const lib = helpLib(); const flat = helpFlat(); const x = flat.find((y) => y.id === id);
  const nav = `<nav class="hlpside" aria-label="Help topics">${lib.map((s) => { const it = s.items.filter((y) => helpMatch(y, q)); return it.length ? `<div class="hs-sec"><span class="lb">${h(s.sec)}</span>${it.map((y) => `<a href="#/help/${y.id}" class="hs-link${y.id === id ? ' on' : ''}">${helpIcon(y.id, flat.indexOf(flat.find((z) => z.id === y.id)))}${h(y.t)}</a>`).join('')}</div>` : ''; }).join('') || '<span class="muted small">No match.</span>'}</nav>`;
  const top = `<div class="spread" style="flex-wrap:wrap;gap:10px"><div><h1 class="h1">How to use ${h(n)}</h1><span class="muted small">Every feature: what it is, what you can do with it, why it matters, and real examples.</span></div><span class="row" style="gap:8px;flex-wrap:wrap"><button class="btn2" data-act="tour-start">Replay the tour</button><button class="btn2" data-act="tour-settings">Tour of Settings</button></span></div>
    <div class="hlpsearch">${svg(ICON.search)}<input id="helpQ" class="inp" type="search" placeholder="Search: Pods, microphone, phone, free AI, API key…" value="${h(S.helpQ || '')}" aria-label="Search help"></div>`;
  let body;
  if (x) {
    const i = flat.indexOf(x); const prev = flat[i - 1], next = flat[i + 1];
    const blk = (title, inner) => inner ? `<section class="ha-blk"><h3>${title}</h3>${inner}</section>` : '';
    const list = (a, ol) => (a || []).length ? `<${ol ? 'ol' : 'ul'}>${a.map((t) => `<li>${h(t)}</li>`).join('')}</${ol ? 'ol' : 'ul'}>` : '';
    body = `<article class="pn hart"><a href="#/help" class="small muted" style="text-decoration:none">‹ All features</a>
      <div class="ha-head">${helpIcon(x.id, flat.indexOf(x), true)}<div><span class="lb okc">${h(x.sec.toUpperCase())}</span><h2 class="h2" style="margin:2px 0 0">${h(x.t)}</h2><span class="muted">${h(x.short || '')}</span></div></div>
      ${blk('What it is', `<p>${h(x.what)}</p>`)}${blk('What you can do with it', list(x.can))}${blk('Why it matters', x.why ? `<p>${h(x.why)}</p>` : '')}
      ${blk('Examples', (x.examples || []).length ? `<div class="ha-ex">${x.examples.map((e) => `<div class="ha-exi">${h(e)}</div>`).join('')}</div>` : '')}
      ${blk('How to use it', list(x.how, true))}${x.tips ? `<p class="hlptip"><b>Tip:</b> ${h(x.tips)}</p>` : ''}
      ${x.go || x.guide ? `<div class="row" style="gap:8px;flex-wrap:wrap">${x.go ? `<a class="btn" href="#/${h(x.go)}" style="text-decoration:none;display:inline-flex;align-items:center">Open ${h(x.t)}</a>` : ''}${x.guide && window.MiloGuide && window.MiloGuide.has(x.guide) ? `<button type="button" class="btn2 guidebtn" data-guide="${h(x.guide)}"><span class="gdot"></span>Walk me through it</button>` : ''}</div>` : ''}
      <div class="spread ha-pn">${prev ? `<a href="#/help/${prev.id}" class="small">‹ ${h(prev.t)}</a>` : '<span></span>'}${next ? `<a href="#/help/${next.id}" class="small">${h(next.t)} ›</a>` : '<span></span>'}</div></article>`;
  } else {
    const secs = lib.map((s) => [s.sec, s.items.filter((y) => helpMatch(y, q))]).filter(([, it]) => it.length);
    body = secs.length ? secs.map(([sec, it]) => `<section class="col" style="gap:8px"><span class="lb okc">${h(sec.toUpperCase())}</span><div class="hgrid">${it.map((y) => `<a href="#/help/${y.id}" class="hcard">${helpIcon(y.id, flat.findIndex((z) => z.id === y.id), true)}<b>${h(y.t)}</b><span class="muted small">${h(y.short || '')}</span></a>`).join('')}</div></section>`).join('')
      : `<div class="pn muted">Nothing matches “${h(S.helpQ)}”. Try another word, or ask the orb.</div>`;
  }
  return `${top}<div class="hlpwrap">${nav}<div class="col hlpmain" style="gap:16px">${body}</div></div>`;
}

// ---------- events ----------
document.addEventListener('submit', async (ev) => {
  const f = ev.target.closest('form[data-form]'); if (!f) return;
  ev.preventDefault();
  const kind = f.dataset.form; const fd = new FormData(f); const v = Object.fromEntries(fd.entries());
  const errEl = f.querySelector('.err');
  const fail = (e) => { if (errEl) errEl.textContent = e.message; else toast(e.message); };
  if (kind === 'pair-paste') { pairFrom(v.link); return; }
  const btn = f.querySelector('button:not([type=button])'); if (btn) btn.disabled = true;
  if (kind === 'char-redo') { try { toast('Redrawing… this takes about a minute.'); closeModal(); await api(`/api/characters/${f.dataset.id}/redo`, { method: 'POST', body: { change: v.change } }); delete CHAR.svg[f.dataset.id]; delete CHAR.loading[f.dataset.id]; helperDraw(); toast('Redrawn. The desktop orb updates within a minute.'); render(true); } catch (e) { fail(e); } finally { if (btn && document.body.contains(btn)) btn.disabled = false; } return; }
  if (kind === 'cg-code') { try { await api(`/api/install/${CG.k}/login/code`, { method: 'POST', body: { code: v.code } }); CG.q = { ...(CG.q || {}), needCode: false }; cgDraw(); toast('Sent. Finishing the sign-in…'); } catch (x) { toast(x.message); } finally { if (btn && document.body.contains(btn)) btn.disabled = false; } return; }
  if (kind === 'relay-auto') {
    const st = document.getElementById('relayStep'), er = document.getElementById('relayAutoErr'); er.textContent = '';
    const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || ''); const region = /^Europe|^Africa/.test(tz) ? 'emea' : /^Asia|^Australia|^Pacific/.test(tz) ? 'apac' : 'americas';
    try {
      const r0 = await api('/api/relay/auto', { method: 'POST', body: { token: v.token, region } }); f.reset();
      for (let i = 0; i < 200; i++) {
        await new Promise((res) => setTimeout(res, 2000));
        let j; try { j = await api('/api/relay/auto'); } catch { if (r0.restarts) { if (st) st.textContent = 'Restarting…'; updWaitBack(); return; } continue; }
        if (st && document.body.contains(st)) st.textContent = j.step || '';
        if (j.error) { er.textContent = j.error; break; }
        if (j.done) { toast('Your own relay is ready. ' + (r0.restarts ? 'Milo is restarting; then pair your phone again.' : 'Quit and open Milo again, then pair your phone again.'), 10000); if (r0.restarts) { setTimeout(updWaitBack, 2000); } else render(true); return; }
      }
    } catch (x) { er.textContent = x.message; }
    finally { if (btn && document.body.contains(btn)) btn.disabled = false; }
    return;
  }
  if (kind === 'relay-own') { const e = document.getElementById('relayErr'); e.textContent = 'Testing…'; try { const r = await api('/api/relay', { method: 'POST', body: { url: v.url, key: v.key } }); e.textContent = ''; relayAfter(r); } catch (x) { e.textContent = x.message; } finally { if (btn && document.body.contains(btn)) btn.disabled = false; } return; }
  if (kind === 'char-make') { try { toast('Drawing it… this takes about a minute.'); const r = await api('/api/characters', { method: 'POST', body: { name: v.name, describe: v.describe, image: S.charImg || '' } }); S.charImg = ''; const pr = await api('/api/profile', { method: 'POST', body: { prefs: { orbChar: { id: r.character.id, custom: true } } } }); S.user = pr.user; helperDraw(); toast(`${r.character.name} is ready, and Milo is wearing it now.`); render(true); } catch (e) { fail(e); } finally { if (btn && document.body.contains(btn)) btn.disabled = false; } return; }
  if (kind.startsWith('cw-') || kind.startsWith('brain-')) { try {
    if (kind === 'cw-friend') { await api('/api/cowork/friends', { method: 'POST', body: { code: v.code } }); toast('Request sent. They’re in your Crew once they accept.'); render(true); }
    else if (kind === 'cw-joincode') { const r = await api('/api/cowork/join', { method: 'POST', body: { code: v.code } }); closeModal(); go('cowork/j/' + r.joined); }
    else if (kind === 'cw-share') { const [k, id] = String(v.item).split(':'); const r = await api('/api/cowork/share', { method: 'POST', body: { kind: k, itemId: id, role: fd.get('role'), friends: fd.getAll('friends') } });
      modal(`<h2 class="h2" style="margin:0">Shared ✓</h2><span>${r.sentTo.length ? `Sent to ${r.sentTo.map(h).join(', ')}. ` : ''}Anyone with this code can open it in Milo › Cowork › Join with a code:</span><code class="cwcode">${h(r.code)}</code><div class="row" style="gap:8px;justify-content:flex-end"><button class="btn2" data-act="copy-text" data-v="${h(r.code)}">Copy code</button><button class="btn" data-act="modal-close">Done</button></div>`); if (route()[0] === 'cowork') render(true); }
    else if (kind === 'cw-comment' || kind === 'cw-improve' || kind === 'cw-add') { const body = kind === 'cw-comment' ? { t: 'comment', text: v.text } : kind === 'cw-improve' ? { t: 'edit', op: { op: 'improve', text: v.text } } : { t: 'edit', op: { op: 'add', title: v.title } };
      const r = await api(`/api/cowork/joined/${f.dataset.id}/act`, { method: 'POST', body }); f.reset(); toast(r.note || 'Sent.'); }
    else if (kind === 'brain-flow') { const [k, ref] = String(v.pick || '').split(':'); const r = await api('/api/brains/' + f.dataset.id + '/workflow', { method: 'POST', body: { workflow: k === 'w' ? ref : '', preset: k === 'p' ? ref : '', focus: v.focus } }); toast('Started. The Brain fills up when it finishes.'); go('project/' + r.id); }
    else if (kind === 'mini-flow') { const r = await api('/api/minis/' + f.dataset.id + '/workflow', { method: 'POST', body: {} }); toast('Its workflow is running.'); go('project/' + r.id); }
    else if (kind === 'brain-new') { const r = await api('/api/brains', { method: 'POST', body: v }); go('brains/' + r.brain.id); }
    else if (kind === 'brain-add') { await api(`/api/brains/${f.dataset.id}/sources`, { method: 'POST', body: { ...v, type: f.dataset.type } }); toast('Adding it. Big repos and sites take a few minutes; you can keep using Milo.'); render(true); }
    else if (kind === 'brain-search') { S.brQ = v.q; const el = document.getElementById('brHits'); el.innerHTML = '<span class="muted small"><span class="spin"></span> Searching…</span>'; const r = await api('/api/brains/search', { method: 'POST', body: { q: v.q, brainId: f.dataset.id } }); el.innerHTML = brHitsHtml(r); }
  } catch (e) { fail(e); } finally { if (btn && document.body.contains(btn)) btn.disabled = false; } return; }
  try {
    if (kind === 'pulse-setup') { const r = await api('/api/projects/' + f.dataset.id + '/pulse', { method: 'POST', body: v }); if (r.key) { PL.key = r.key; PL.pid = f.dataset.id; } toast('Milo Pulse is on.'); render(true); return; }
    if (kind === 'conn-key') { const r = await api('/api/connections', { method: 'POST', body: { preset: f.dataset.v, url: v.url, secret: v.secret, secretName: 'Authorization' } }); closeModal(); toast(r.warn ? 'Connected, with problems: ' + r.warn : 'Connected to your AIs.'); render(true); return; }
    if (kind === 'power') { if (btn) btn.textContent = 'Working…'; await api('/api/powers', { method: 'POST', body: v }); f.reset(); render(true); return; }
    if (kind === 'research') { const r = await api('/api/studio/research', { method: 'POST', body: v }); toast('Researching. Milo tells you when the report is ready.'); go('studio/research/' + r.id); return; }
    if (kind === 'handoff') { await api('/api/studio/handoff', { method: 'POST', body: { ...v, browser: !!v.browser } }); f.reset(); toast('Handed off. Milo reports back when it’s done.'); render(true); return; }
    if (kind === 'photos') { const r = await api('/api/photos', { method: 'POST', body: { what: v.what, library: v.src === 'library', folder: v.folder, from: v.from, to: v.to, limit: v.limit, engine: v.engine, places: !!v.places } }); go('studio/photos/' + r.id); return; }
    if (kind === 'meeting') { const r = await api('/api/studio/meeting', { method: 'POST', body: v }); go('studio/meetings/' + r.id); return; }
    if (kind === 'meet-proj') { const r = await api(`/api/studio/meetings/${f.dataset.id}/project`, { method: 'POST', body: v }); toast(`Added ${r.added} steps.`); return; }
    if (kind === 'tool') { await api('/api/studio/tools', { method: 'POST', body: { ...v, id: f.dataset.id || undefined } }); closeModal(); toast(f.dataset.id ? 'Changing it. It updates in a minute.' : 'Building your tool. It shows up in your tabs when it’s ready.'); SB.at = 0; if (!f.dataset.id) go('studio/tools'); return; }
    if (kind === 'watcher') { await api('/api/watchers', { method: 'POST', body: v }); f.reset(); toast('Watching.'); render(true); return; }
    if (kind === 'pod' || kind === 'pod-change') { const body = { description: v.description, engine: v.engine }; if (kind === 'pod-change') body.id = f.dataset.id; try { const r = await api('/api/studio/tools', { method: 'POST', body }); toast(kind === 'pod' ? 'Building it. The orb taps you when it’s ready.' : 'Changing it…'); await sideRefresh(); go('tool/' + (r.id || f.dataset.id)); render(true); } catch (e) { toast(e.message); } return; }
    if (kind === 'trigger') { try { await api(`/api/automations/${f.dataset.id}/trigger`, { method: 'POST', body: { type: v.type, every: v.every, day: Number(v.day), time: v.time, folder: v.folder } }); toast('Saved.'); render(true); } catch (e) { toast(e.message); } return; }
    if (kind === 'brand') { const colors = [0, 1, 2, 3, 4].map((i) => v['c' + i]).filter(Boolean); await api(`/api/projects/${f.dataset.id}/brand`, { method: 'POST', body: { name: v.name, tagline: v.tagline, about: v.about, audience: v.audience, voice: v.voice, heading: v.heading, body: v.body, colors } }); toast('Brand saved.'); await sideRefresh(); render(true); return; }
    if (kind === 'mini') { await api(f.dataset.id ? '/api/minis/' + f.dataset.id : '/api/minis', { method: f.dataset.id ? 'PATCH' : 'POST', body: v }); toast('Saved.'); const back = S.miniProject; S.miniProject = null; go(back && v.projectId === back ? 'project/' + back : 'minis'); return; }
    if (kind === 'mini-chat') { const r = await api(`/api/minis/${f.dataset.id}/chat`, { method: 'POST', body: { text: v.text } }); go('chats/' + r.id); return; }
    if (kind === 'mem-add') { await api('/api/memory', { method: 'POST', body: v }); f.reset(); render(true); return; }
    if (kind === 'briefing') { await api('/api/briefing', { method: 'POST', body: { on: !!v.on, time: v.time, days: v.days } }); toast('Saved.'); return; }
    if (kind === 'pair-join') { await api('/api/pair/join', { method: 'POST', body: { code: v.code, os: S.meta.platform === 'darwin' ? 'Mac' : S.meta.platform === 'win32' ? 'Windows' : 'Linux' } }); pairJoinWatch(); return; }
    if (kind === 'bring') { const r = await api('/api/transfer/bring', { method: 'POST', body: v }); toast(`Your Milo is here${r.projects ? ` with ${r.projects} projects` : ''}. Sign in with your usual email and password.`, 9000); S.meta = await api('/api/state'); location.hash = '/signin'; render(); return; }
    if (kind === 'transfer') { const r = await api('/api/transfer', { method: 'POST', body: { dest: v.dest, mode: f.dataset.mode, projects: !!v.projects } }); closeModal(); modal(`<span class="lb okc">${r.mode === 'move' ? 'MOVE FOLDER READY' : 'LINK FOLDER READY'}</span><span class="hd" style="font-size:20px">Your code</span><div class="mono" style="font-size:34px;letter-spacing:.14em;color:var(--a);text-align:center;padding:14px;border-radius:14px;background:color-mix(in srgb,var(--a) 8%,transparent)">${h(r.code)}</div><span class="small">Write it down now. It isn’t saved anywhere and isn’t shown again.</span><span class="mono small" style="word-break:break-all;color:var(--mut)">${h(r.folder)}${r.projects ? ' · ' + r.projects + ' projects copied' : ''}</span><ol class="steps small"><li>Take the drive to the new computer and download Milo there from the Milo website.</li><li>Open Milo and press <b>I already have Milo: bring it here</b>.</li><li>Pick this folder and type the code.</li>${r.mode === 'move' ? '<li>When everything works there, come back here and press <b>Remove Milo from this computer</b>.</li>' : '<li>Both computers are now the same Milo. Turn on Google Drive sync on each so projects can move between them.</li>'}</ol><div><button class="btn" data-act="modal-close">Done</button></div>`); return; }
    if (kind === 'remove-here') { if (!await confirmBox('Last check: delete Milo’s account, keys and settings from this computer? Project folders stay.')) return; await api('/api/transfer/remove', { method: 'POST', body: { confirm: v.confirm } }); document.body.innerHTML = '<div style="padding:60px;font:16px system-ui;color:#cfe">Milo has been removed from this computer. You can close this window and delete the Milo app folder.</div>'; return; }
    if (kind === 'suggest') { await api('/api/suggestions', { method: 'POST', body: { kind: v.kind, text: v.text, anonymous: !!v.anonymous } }); f.reset(); toast('Sent. Thank you!'); render(true); return; }
    if (kind === 'pulse-stripe') { await api('/api/projects/' + f.dataset.id + '/pulse/stripe', { method: 'POST', body: v }); toast('Stripe connected.'); render(true); return; }
    if (kind === 'mg-add-web' || kind === 'mg-add-local') { await api('/api/migrate', { method: 'POST', body: { ...v, kind: kind === 'mg-add-local' ? 'local' : 'web' } }); f.reset(); toast('Added.'); render(true); return; }
    if (kind === 'mg-handoff') { MG.paste[f.dataset.id] = v.text; const rr = await api('/api/migrate/' + f.dataset.id + '/handoff', { method: 'POST', body: v }); delete MG.paste[f.dataset.id]; if (rr && rr.placed != null) { MG.more = f.dataset.id; toast(`Filed ${rr.placed} files.`); } else toast('Handoff saved.'); render(true); return; }
    if (kind === 'mg-gh') { await api('/api/migrate/' + f.dataset.id + '/github', { method: 'POST', body: v }); toast('Repo made and pushed.'); render(true); return; }
    if (kind === 'cloud-add') { const r = await api('/api/cloud', { method: 'POST', body: v }); S.cache.eng = null; toast(`Connected ${r.entry.name}.`); render(true); return; }
    if (kind === 'cloud-pull') { await api('/api/cloud/' + f.dataset.id + '/pull', { method: 'POST', body: v }); const el = document.getElementById('cpull-' + f.dataset.id); if (el) el.textContent = 'Starting the download…'; if (btn) btn.disabled = false; return; }
    if (kind === 'conn-custom') {
      const r = await api('/api/connections', { method: 'POST', body: v });
      toast(r.warn ? 'Connected, with problems: ' + r.warn : 'Connected to your AIs.'); render(true); return;
    } else if (kind === 'tt-think') {
      const text = `Let's think this through together before it goes to my Think Tank (a panel of AIs that will pressure-test it). Be a sharp thinking partner: ask me the most important questions one or two at a time, push back where it's weak, point out what I haven't thought of, and help me shape it into something clear. Keep each reply short and plain.\n\nWhat I'm thinking about:\n${v.idea}`;
      const r = await api('/api/chats', { method: 'POST', body: { engine: v.engine, text } }); toast('When you’re ready, press “Send to Think Tank” at the top of the chat.', 7000); location.hash = '/chats/' + r.id; return;
    } else if (kind === 'tt-deploy') {
      const mode = ev.submitter ? ev.submitter.value : 'send';
      const answers = [...f.querySelectorAll('[data-q]')].map((el) => [el.dataset.q, el.value]);
      if (mode === 'think') {
        const eng0 = (await engineChoices()); const engine = prefEngine(eng0);
        const qa = answers.filter(([, x]) => x && x.trim()).map(([k, x]) => `${k} ${x}`).join('\n');
        const text = `I want to think this idea through before I send it to my Think Tank (a panel of AIs that will pressure-test it). Ask me the most important questions one or two at a time, point out gaps, and help me shape it into a clear plan. Keep it short and plain.\n\nMy idea:\n${v.idea}${qa ? '\n\n' + qa : ''}`;
        const r = await api('/api/chats', { method: 'POST', body: { engine, projectId: v.projectId || null, text } });
        S.tt = null; toast('Chat started. Press Think Tank at the top of the chat when you’re ready to send it.'); location.hash = '/chats/' + r.id; return;
      }
      if (Number(f.dataset.score || 0) < 45 && !await confirmBox('Milo only has a little to go on, so the advice will be more general. Send anyway?')) { if (btn) btn.disabled = false; return; }
      const r = await api('/api/thinktank', { method: 'POST', body: { idea: v.idea, kind: v.kind, title: v.title, projectId: v.projectId, engines: fd.getAll('eng'), answers } });
      S.tt = null; toast('Think Tank sent. Each AI is reviewing it now.'); go('thinktank/' + r.id); return;
    } else if (kind === 'register') {
      S.signup.email = v.email;
      if (v.password !== v.password2) throw new Error('The two passwords don\u2019t match.');
      try { const r = await api('/api/auth/register', { method: 'POST', body: { email: v.email, password: v.password, invite: v.invite } }); S.user = r.user; S.meta.hasUsers = true; connect(); location.hash = '/'; render(); }
      catch (e) { if (e.data && e.data.needInvite && !S.signup.needInvite) { S.signup.needInvite = true; renderSignup(); document.getElementById('formErr').textContent = e.message; } else throw e; }
    } else if (kind === 'login') {
      const r = await api('/api/auth/login', { method: 'POST', body: v });
      S.user = r.user; setTheme((S.user.prefs || {}).theme || S.meta.theme); applyPrefsLook(S.user.prefs); connect(); location.hash = '/home'; render();
    } else if (kind === 'cmd') {
      const text = (v.text || '').trim(); if (!text) return;
      const eng = await engineChoices(); const engine = (eng.list || []).some((e) => e.id === v.engine) ? v.engine : newEngine(eng);
      if (!engine) { toast('Connect an engine first.'); go('settings/engines'); return; }
      const r = await api('/api/chats', { method: 'POST', body: { engine, text } }); await sideRefresh(); go('chats/' + r.id);
    } else if (kind === 'newchat') {
      const text = (v.text || '').trim(); if (!text) return;
      const eng = await engineChoices(); const engine = (eng.list || []).some((e) => e.id === v.engine) ? v.engine : newEngine(eng);
      if (!engine) { toast('Connect an AI first.'); go('settings/engines'); return; }
      const c = S.clip; const att = filesText(); const body0 = att ? att + '\n\n' + text : text;
      const full = c ? `Here’s a web page I’m looking at.\nTitle: ${c.title || ''}\nAddress: ${c.url}\n\n--- PAGE TEXT ---\n${c.text || ''}\n--- END OF PAGE ---\n\n${body0}` : body0;
      const r = await api('/api/chats', { method: 'POST', body: { engine, projectId: v.projectId || '', text: S.newMini ? '' : full } });
      if (S.newMini) { await api('/api/chats/' + r.id, { method: 'PATCH', body: { miniId: S.newMini.id } }); await api(`/api/chats/${r.id}/send`, { method: 'POST', body: { text: full } }); }
      S.clip = null; S.files = null; S.newMini = null; await sideRefresh(); go('chats/' + r.id);
    } else if (kind === 'chat-send') {
      const att = filesText(); await api(`/api/chats/${f.dataset.id}/send`, { method: 'POST', body: { text: att ? att + '\n\n' + v.text : v.text } }); S.files = null; render(true);
    } else if (kind === 'new-project') {
      const r = await api('/api/projects', { method: 'POST', body: { name: v.name, parent: v.parent } }); toast('Project created.');
      if (v.reach === 'gh-new') { try { await reachGitNew(r.id, v.name); } catch (e) { toast('Project made, but GitHub said: ' + e.message, 8000); } }
      if (v.reach === 'drive') { try { await api(`/api/projects/${r.id}/sync`, { method: 'POST', body: { on: true } }); toast('Saving it to your Google Drive…'); } catch (e) { toast('Project made. ' + e.message, 8000); go('project/' + r.id + '/sync'); return; } }
      go('project/' + r.id + (v.reach === 'gh' ? '/github' : ''));
    } else if (kind === 'adopt-project') {
      try { const r = await api('/api/projects', { method: 'POST', body: { adopt: true, path: v.path } }); toast('Folder added as a project.'); go('project/' + r.id); } catch (e) { document.getElementById('formErr2').textContent = e.message; }
    } else if (kind === 'add-task') {
      const deps = fd.getAll('dep');
      const runNow = ev.submitter && ev.submitter.value === 'run';
      const r = await api(`/api/projects/${f.dataset.id}/tasks`, { method: 'POST', body: { title: v.title, engine: v.engine, goal: v.goal, inputs: v.inputs, outputs: v.outputs, checks: v.checks, dependsOn: deps, pilot: !!v.pilot, control: !!v.control } });
      if (runNow && !deps.length) { try { if (await runStep(f.dataset.id, r.task.id)) toast(`${r.task.id} started.`); } catch (e) { toast(e.message); } }
      else toast(deps.length ? `${r.task.id} added. It starts when ${deps.join(', ')} hand off.` : `${r.task.id} added to the board.`);
      render();
    } else if (kind === 'profile') {
      const r = await api('/api/profile', { method: 'POST', body: { name: v.name, prefs: { defaultEngine: v.defaultEngine, style: v.style } } }); S.user = r.user; toast('Saved.'); render(true);
    } else if (kind === 'chpw') {
      await api('/api/auth/password', { method: 'POST', body: { old: v.old, password: v.password } }); toast('Password changed.'); f.reset();
    } else if (kind === 'photo-edit') {
      const file = document.getElementById('peFile').files[0]; if (!file) { toast('Pick a photo first.'); return; }
      if (!String(v.prompt || '').trim()) { toast('Say what should change.'); return; }
      const btn = document.getElementById('peGo'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Editing… (up to a minute)';
      const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(file); });
      try { await api('/api/powers/edit', { method: 'POST', body: { data, prompt: v.prompt, via: v.via } }); orbAlert('done', 'Your edited photo is ready.', 'studio/edit'); render(true); } catch (e) { toast(e.message); btn.disabled = false; btn.textContent = 'Edit photo'; }
    } else if (kind === 'video') {
      if (!v.file) { toast('Pick a video first.'); return; }
      try { await api('/api/video', { method: 'POST', body: v }); toast('Working on it. Milo tells you when it’s ready.'); render(true); } catch (e) { toast(e.message); }
    } else if (kind === 'askbar') {
      const t = String(v.text || '').trim(); if (!t) return; HP.hidden = false; HP.open = true; helperDraw();
      const what = f.dataset.ctx === 'repos' ? 'GitHub repo' : 'connector';
      helperSend(`I'm looking for a ${what}: ${t}. Suggest the best options I can add in Milo (name, what it does, free or paid), and tell me how to add the one you recommend.`); f.reset();
    } else if (kind === 'mini-bring') {
      const x = miniBringParse(v.reply); const err = document.getElementById('mbErr');
      if (!x.instructions || x.instructions.length < 10) { if (err) err.textContent = 'That doesn’t look like the bot’s reply. It should start with NAME: and include INSTRUCTIONS:. Copy the bot’s whole answer and try again.'; return; }
      const r = await api('/api/minis', { method: 'POST', body: { name: x.name || 'My bot', icon: x.icon, instructions: x.instructions, notes: x.notes, starters: x.starters, engine: 'auto' } });
      closeModal(); toast(`${x.name || 'Your bot'} is now a Mini.`); go('minis/' + r.id);
    } else if (kind === 'add-key') {
      try { const r = await api('/api/vault', { method: 'POST', body: v }); closeModal(); orbAlert('done', `${r.entry.name} is connected. ${r.entry.models.length} models ready.`, 'settings/engines'); S.cache.eng = null; render(); }
      catch (e) { fail(e); }
    } else if (kind === 'w-save') {
      const w = S.wEdit; const t = w.type; const c = {};
      if (t === 'stat') Object.assign(c, { source: v.source, metric: v.metric, value: v.value, note: v.note });
      if (t === 'chart') Object.assign(c, { kind: v.kind, source: v.source, metric: v.metric, data: v.data });
      if (t === 'report') Object.assign(c, { prompt: v.prompt, engine: v.engine, time: v.time, last: (w.cfg || {}).last });
      if (t === 'note') c.text = v.text;
      if (t === 'checklist') { const old = (w.cfg && w.cfg.items) || []; c.items = String(v.items || '').split('\n').map((x) => x.trim()).filter(Boolean).map((x) => ({ t: x, done: !!(old.find((o) => o.t === x) || {}).done })); }
      if (t === 'links') c.items = String(v.links || '').split('\n').map((l) => { const i = l.lastIndexOf('http'); return i < 0 ? null : { label: l.slice(0, i).replace(/[,\s]+$/, '').trim(), url: l.slice(i).trim() }; }).filter(Boolean);
      if (t === 'project') c.projectId = v.projectId;
      const nw = { id: w.id, type: t, title: v.title, size: v.size, cfg: c };
      const ws = [...S.board.widgets]; const i = ws.findIndex((x) => x.id && x.id === w.id); if (i >= 0) ws[i] = nw; else ws.push(nw);
      await saveWidgets(ws); S.wEdit = null; render(true);
    } else if (kind === 'tab-ai') {
      await api(`/api/boards/${S.board.id}/ai`, { method: 'POST', body: { engine: v.engine, text: v.text } }); toast('Building your tab\u2026 widgets appear here when it\u2019s done.'); f.reset();
    } else if (kind === 'repo-add') {
      await api('/api/repos', { method: 'POST', body: { repo: v.repo } }); toast('Added to your list.'); render(true);
    } else if (kind === 'gh-user') {
      await api('/api/repos/mine/user', { method: 'POST', body: { user: v.user } }); render(true);
    } else if (kind === 'custom-engine') {
      try { await api('/api/engines/custom', { method: 'POST', body: v }); S.cache.eng = null; toast(`${v.name} added. Pick it for any chat or task.`); render(true); } catch (e) { document.getElementById('formErr2').textContent = e.message; }
    } else if (kind === 'wf-attach') {
      const r = await api('/api/studio/flows/attach', { method: 'POST', body: { from: v.from, to: v.to, after: v.after } }); closeModal(); toast(`Added ${r.steps} steps to the board.`); go('project/' + r.id);
    } else if (kind === 'git-link') {
      await api(`/api/projects/${f.dataset.id}/git/link`, { method: 'POST', body: { repo: v.repo, create: !!v.create } }); toast('Linked to GitHub.'); render(true);
    } else if (kind === 'git-push') {
      if (!await confirmBox('Save every change in this project folder and push it to GitHub?')) return;
      await api(`/api/projects/${f.dataset.id}/git/push`, { method: 'POST', body: { message: v.message } }); toast('Pushed to GitHub.'); render(true);
    } else if (kind === 'talk-type') {
      const t = String(v.text || '').trim(); if (t) { TK.you = t; TK.state = 'thinking'; talkPaint(); await api('/api/talk', { method: 'POST', body: { type: 'final', text: t, want: REMOTE ? TK.where : undefined } }); f.reset(); }
    } else if (kind === 'routine-add') {
      await api(`/api/projects/${f.dataset.id}/routines`, { method: 'POST', body: v }); toast('Routine added.'); render(true);
    } else if (kind === 'sync-setup') {
      await api('/api/sync/setup', { method: 'POST', body: { folder: v.folder } }); toast('Sync folder set.'); render(true);
    } else if (kind === 'sync-device') {
      await api('/api/sync/device', { method: 'POST', body: { name: v.name } }); toast('Saved.'); render(true);
    } else if (kind === 'add-folder') {
      const r = await api('/api/folders', { method: 'POST', body: v }); if (r.warn) toast(r.warn); render();
    } else if (kind === 'admin-brand') {
      await api('/api/admin/settings', { method: 'POST', body: { sysName: v.sysName, theme: v.theme } }); S.meta.sysName = v.sysName; document.title = v.sysName; toast('Saved.'); render();
    } else if (kind === 'admin-email') {
      await api('/api/admin/settings', { method: 'POST', body: { email: { provider: v.on ? 'resend' : 'none', apiKey: v.apiKey, from: v.from } } }); toast('Saved.'); render();
    } else if (kind === 'admin-google') {
      await api('/api/admin/settings', { method: 'POST', body: { googleClientId: v.googleClientId } }); toast('Saved.');
    }
  } catch (e) { fail(e); }
  finally { if (btn && document.body.contains(btn)) btn.disabled = false; }
});

document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, d = b.dataset;
  try {
    if (a === 'retry') { boot(); }
    else if (a === 'cloud-stopped') { await api('/api/cloud/' + d.id + '/stop', { method: 'POST' }); toast('Ticked off. The clock for this server has stopped.'); render(true); }
    else if (a === 'pb-apply') { b.disabled = true; await api(`/api/projects/${d.p}/tasks/${d.t}`, { method: 'PATCH', body: { engine: d.v } }); toast('Done. That step will use the new AI next time it runs.'); render(true); }
    else if (a === 'sg-filter') { S.sgFilter = d.v; render(true); }
    else if (a === 'sg-mark') { await api('/api/suggestions/' + d.id, { method: 'POST', body: { status: d.v } }); render(true); }
    else if (a === 'sg-chat') { const t = b.closest('section').querySelector('span[style*="pre-wrap"]'); const eng = await engineChoices(); const engine = newEngine(eng); if (!engine) { toast('Connect an AI first.'); return; } const r = await api('/api/chats', { method: 'POST', body: { engine, text: 'A Milo user sent this suggestion. Help me think it through: is it worth doing, how hard is it, and how would we build it?\n\n' + (t ? t.textContent : '') } }); go('chats/' + r.id); }
    else if (a === 'pb-fix') fixWithMilo(d.id);
    else if (a === 'pb-retry') { if (!await runStep(d.p, d.t)) return; await api('/api/problems/' + d.id, { method: 'POST', body: { status: 'fixed' } }); toast('Started again. If it fails, it comes back here.'); render(true); }
    else if (a === 'pb-set') { await api('/api/problems/' + d.id, { method: 'POST', body: { status: d.v } }); await sideRefresh(); render(true); }
    else if (a === 'pb-clear') { await api('/api/problems/clear', { method: 'POST' }); render(true); }
    else if (a === 'cam-open') camOpen();
    else if (a === 'quit-milo') { if (!await confirmBox('Quit Milo? Open it again from your desktop or Applications.')) return; await api('/api/quit', { method: 'POST' }); document.body.innerHTML = '<div style="padding:60px;font:16px system-ui;color:#cfe">Milo is closed. Open it again from your desktop, Start menu or Applications.</div>'; }
    else if (a === 'power-pick') { S.power = d.v; const sel = document.getElementById('pwp'); if (sel && !sel.querySelector(`option[value="${d.v}"]`).disabled) sel.value = d.v; document.querySelectorAll('[data-act=power-pick]').forEach((x) => x.classList.toggle('pick', x.dataset.v === d.v)); const q = document.getElementById('pwq'); if (q) q.focus(); }
    else if (a === 'conn-cat') { S.connCat = d.v; document.querySelectorAll('[data-act=conn-cat]').forEach((x) => x.classList.toggle('on', x.dataset.v === d.v)); filterConns(); }
    else if (a === 'conn-key') {
      const cn = await api('/api/connections'); const x = cn.presets.find((y) => y.key === d.v); if (!x) return;
      modal(`<span class="lb okc">CONNECT ${h(x.name.toUpperCase())}</span><span class="small">${h(x.what)}</span>
      <form data-form="conn-key" data-v="${x.key}" class="col" style="gap:10px">${x.pasteUrl ? `<div class="field"><label class="lb" for="ckU">YOUR ${h(x.name.toUpperCase())} LINK</label><input id="ckU" name="url" class="inp mono" placeholder="https://mcp.zapier.com/api/mcp/s/…/mcp" required><span class="muted small">Open <a href="${h(x.site)}" target="_blank" rel="noopener noreferrer">${h(x.site.replace('https://', ''))}</a>, make a server, add the apps you want, and copy its link.</span></div>` : ''}
      <div class="field"><label class="lb" for="ckK">${x.pasteUrl ? 'KEY (ONLY IF IT GIVES YOU ONE)' : 'API KEY'}</label><input id="ckK" name="secret" type="password" class="inp mono" autocomplete="off" ${x.keyed && !x.pasteUrl ? 'required' : ''}><span class="muted small">${h((x.keyed && x.keyed.hint) || 'Get it from the service’s settings.')} It’s stored encrypted on this computer.</span></div>
      <div class="err" id="formErr"></div><div style="display:flex;gap:8px"><button class="btn">Connect</button><button type="button" class="btn2" data-act="modal-close">Cancel</button></div></form>`);
    }
    else if (a === 'listen-make') { await api('/api/studio/listen', { method: 'POST', body: d.k ? { [d.k]: d.v } : {} }); toast('Writing your briefing. It shows up in Studio › Listen.'); go('studio/listen'); }
    else if (a === 'listen-play') listenPlay(d.id, d.audio === '1');
    else if (a === 'listen-stop') listenStop();
    else if (a === 'open-path') { await api('/api/open', { method: 'POST', body: { path: d.v.replace(/[\\/][^\\/]+$/, '') } }).catch((e) => toast(e.message)); }
    else if (a === 'rec-toggle') recToggle();
    else if (a === 'photo-stop') { await api(`/api/photos/${d.id}/stop`, { method: 'POST' }); toast('Stopping. You’ll see what was found so far.'); }
    else if (a === 'mac-access') { await api('/api/photos/mac-access', { method: 'POST' }); }
    else if (a === 'tool-del') { if (!await confirmBox('Delete this tool and its saved data?')) return; await api('/api/studio/tools/' + d.id, { method: 'DELETE' }); SB.at = 0; await sideRefresh(); if (route()[0] === 'tool') go('studio/tools'); else render(true); }
    else if (a === 'tool-improve') { modal(`<span class="lb okc">CHANGE THIS TOOL</span><form data-form="tool" data-id="${d.id}" class="col" style="gap:10px"><textarea name="description" class="inp" rows="4" placeholder="Add a tax field and a Print button" required></textarea><div class="err" id="formErr"></div><div style="display:flex;gap:8px"><button class="btn">Change it</button><button type="button" class="btn2" data-act="modal-close">Cancel</button></div></form>`); }
    else if (a === 'watch-check') { b.disabled = true; b.textContent = 'Checking…'; const r = await api(`/api/watchers/${d.id}/check`, { method: 'POST' }); toast(r.status || 'Checked.'); render(true); }
    else if (a === 'watch-del') { await api('/api/watchers/' + d.id, { method: 'DELETE' }); render(true); }
    else if (a === 'mini-start') { S.miniStart = d.v; S.miniProject = null; go('minis/new'); }
    else if (a === 'mini-new') { S.miniStart = ''; S.miniProject = null; }
    else if (a === 'mini-del') { if (!await confirmBox('Delete this Mini? Its chats stay.')) return; await api('/api/minis/' + d.id, { method: 'DELETE' }); go('minis'); }
    else if (a === 'mini-ask') { const r = await api(`/api/minis/${d.id}/chat`, { method: 'POST', body: { text: d.v } }); go('chats/' + r.id); }
    else if (a === 'mem-on') { await api('/api/memory', { method: 'POST', body: { on: d.v === '1' } }); render(true); }
    else if (a === 'mem-tidy-on') { await api('/api/memory/tidy', { method: 'POST', body: { on: d.v === '1' } }); render(true); }
    else if (a === 'mem-tidy') { b.disabled = true; b.textContent = 'Tidying…'; try { const r = await api('/api/memory/tidy', { method: 'POST', body: {} }); toast(r.merged || r.dropped ? `Merged ${r.merged}, removed ${r.dropped}.` : 'Everything was already in order.'); } catch (e) { toast(e.message); } render(true); }
    else if (a === 'mem-tidy-undo') { await api('/api/memory/tidy/undo', { method: 'POST', body: {} }); toast('Put back as it was.'); render(true); }
    else if (a === 'mem-del') { await api('/api/memory/' + d.id, { method: 'DELETE' }); render(true); }
    else if (a === 'mem-edit') { const t = await askText('Edit', d.v); if (!t || !t.trim()) return; await api('/api/memory/' + d.id, { method: 'PATCH', body: { text: t } }); render(true); }
    else if (a === 'mem-clear') { if (!await confirmBox('Forget everything in Milo memory? This can’t be undone.')) return; await api('/api/memory/clear', { method: 'POST' }); render(true); }
    else if (a === 'push-on') { try { const { key } = await api('/api/push'); const reg = await navigator.serviceWorker.ready; if ((await Notification.requestPermission()) !== 'granted') { toast('Notifications were blocked. Allow them in this phone’s settings.'); return; } const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) }); await api('/api/push/subscribe', { method: 'POST', body: { sub: sub.toJSON(), name: /iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Android phone' : 'This device' } }); toast('Notifications are on. Sending a test…'); await api('/api/push/test', { method: 'POST' }); render(true); } catch (e) { toast('Couldn’t turn on notifications: ' + e.message); } }
    else if (a === 'push-off') { await api('/api/push/' + d.id, { method: 'DELETE' }); render(true); }
    else if (a === 'push-test') { const r = await api('/api/push/test', { method: 'POST' }); toast(r.sent ? 'Sent.' : 'No phone got it. Turn notifications on again from the phone.'); }
    else if (a === 'brief-now') { b.disabled = true; b.textContent = 'Writing…'; try { await api('/api/briefing/now', { method: 'POST' }); toast('Briefing sent.'); } catch (e) { toast(e.message); } render(true); }
    else if (a === 'xfer' && d.v === 'link') { try { await api('/api/pair', { method: 'POST' }); } catch (e) { toast(e.message); return; } pairHost(); }
    else if (a === 'pair-allow' || a === 'pair-deny') { b.disabled = true; try { await api('/api/pair/answer', { method: 'POST', body: { allow: a === 'pair-allow' } }); } catch (e) { toast(e.message); } pairHostDraw(); }
    else if (a === 'pair-folder') { closeModal(); const pl = await api('/api/transfer/places').catch(() => ({ places: [] }));
      modal(`<span class="lb okc">ADD A COMPUTER WITH A DRIVE</span><span class="small">For a computer without internet: Milo puts your account, AI keys and settings in a folder sealed with a code. Take it over on a USB drive or SSD.</span>
      <form data-form="transfer" data-mode="link" class="col" style="gap:10px"><div class="field"><label class="lb" for="xd">WHERE TO PUT IT</label><input id="xd" name="dest" class="inp mono" list="xpl" value="${h((pl.places || [])[0] || '')}" required><datalist id="xpl">${(pl.places || []).map((x) => `<option value="${h(x)}">`).join('')}</datalist></div>
      <div class="err" id="formErr"></div><div style="display:flex;gap:8px"><button class="btn">Make the folder</button><button type="button" class="btn2" data-act="modal-close">Cancel</button></div></form>`); }
    else if (a === 'xfer') {
      const pl = await api('/api/transfer/places').catch(() => ({ places: [] })); const move = d.v === 'move';
      modal(`<span class="lb okc">${move ? 'MOVE TO A NEW COMPUTER' : 'ADD A COMPUTER'}</span><span class="hd" style="font-size:20px">${move ? 'Pack up this Milo' : 'Make this Milo work on another computer'}</span>
      <span class="small">${move ? 'Milo copies your account, AI keys, settings, chats and every project folder into one folder, sealed with a code. Put it on an SSD or USB drive and take it to the new computer.' : 'Milo puts your account, AI keys and settings in one sealed folder. Put it on a USB drive (or anywhere the other computer can reach) and open it there. This computer keeps working.'}</span>
      <form data-form="transfer" data-mode="${d.v}" class="col" style="gap:10px"><div class="field"><label class="lb" for="xd">WHERE TO PUT IT</label><input id="xd" name="dest" class="inp mono" list="xpl" value="${h((pl.places || [])[0] || '')}" required><datalist id="xpl">${(pl.places || []).map((x) => `<option value="${h(x)}">`).join('')}</datalist><span class="muted small">A USB drive, an SSD, or any folder.</span></div>
      ${move ? '<label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="projects" checked> Copy every project folder too</label>' : ''}
      <div class="err" id="formErr"></div><div style="display:flex;gap:8px"><button class="btn">Make the folder</button><button type="button" class="btn2" data-act="modal-close">Cancel</button></div></form>`);
    }
    else if (a === 'xfer-remove') {
      modal(`<span class="lb" style="color:var(--red)">REMOVE MILO FROM THIS COMPUTER</span><span class="small">For a computer you’re selling or giving away. This deletes Milo’s account, AI keys, settings, chats and history from this computer. <b>Project folders aren’t touched.</b> Move your Milo to the new computer first.</span><span class="small">After this, anyone who downloads Milo here gets a brand-new, empty Milo that has nothing to do with yours.</span>
      <form data-form="remove-here" class="col" style="gap:10px"><div class="field"><label class="lb" for="rmc">TYPE REMOVE TO CONFIRM</label><input id="rmc" name="confirm" class="inp mono" autocomplete="off" required></div><div class="err" id="formErr"></div><div style="display:flex;gap:8px"><button class="btn-danger">Remove Milo from this computer</button><button type="button" class="btn2" data-act="modal-close">Cancel</button></div></form>`);
    }
    else if (a === 'ig-check') { b.disabled = true; await api('/api/integrity/check', { method: 'POST' }); render(true); }
    else if (a === 'ig-repair') { if (!await confirmBox('Reinstall Milo’s official files for this version? Milo restarts. Your projects, chats, keys and settings aren’t touched.')) return; b.disabled = true; b.textContent = 'Repairing…'; await api('/api/integrity/repair', { method: 'POST' }); toast('Repairing. Milo restarts in a moment.'); setTimeout(updWaitBack, 2000); }
    else if (a === 'repo-on') { await api('/api/repos/on', { method: 'POST', body: { full: d.v, on: d.on === '1' } }); toast(d.on === '1' ? 'On. Your AIs can use it.' : 'Off. Your AIs won’t see it.'); render(true); }
    else if (a === 'repo-improve') { const sel = document.getElementById('improveParent'); if (!sel) { toast('Add a folder in Settings › Files & folders first.'); return; } if (!await confirmBox(`Make your own copy of ${d.v} as a project in ${sel.value}? The original isn’t changed.`)) return; b.disabled = true; b.textContent = 'Copying…'; const r = await api('/api/repos/mine/clone', { method: 'POST', body: { full: d.v, parent: sel.value } }); toast('Your copy is ready. Tell Milo what to change.'); go('project/' + r.id); }
    else if (a === 'snd-try') { const p = sndPrefs(); sndPlay({ ...p, id: d.v }); }
    else if (a === 'snd-use' || a === 'snd-on') { const p = sndPrefs(); if (a === 'snd-use') { p.id = d.v; p.on = d.v !== 'none' ? true : p.on; } else p.on = b.checked; const r = await api('/api/profile', { method: 'POST', body: { prefs: { orbSound: p } } }); S.user = r.user; if (a === 'snd-use') sndPlay(p); render(true); }
    else if (a === 'snd-del') { if (!await confirmBox('Remove your own sound? Milo goes back to Chime.')) return; const r = await api('/api/orb-sound', { method: 'DELETE' }); S.user = r.user; render(true); }
    else if (a === 'key-connect') {
      modal(`<div class="cf-head">${orb(40, 'mini')}<h2 class="h2" style="margin:0">Connect ${h(d.n)}</h2></div>
        <ol class="keysteps"><li><span>Get your key from ${h(d.n)}. It opens in your browser; sign in, then press “Create key” and copy it.</span>${d.u ? `<a class="btn2 sm" href="${h(d.u)}" target="_blank" rel="noopener noreferrer">Get my key ↗</a>` : ''}</li>
        <li><span>Paste it here.</span></li></ol>
        <form data-form="add-key" class="col" style="gap:10px"><input type="hidden" name="provider" value="${h(d.v)}"><input name="key" type="password" class="inp mono" placeholder="Paste your ${h(d.n)} key" autocomplete="off" autofocus>
        <span class="muted small">Your key is locked on this computer and only used when you pick ${h(d.n)}.</span>
        <div class="row" style="gap:8px;justify-content:flex-end"><button type="button" class="btn2" data-act="modal-close">Cancel</button><button class="btn">Connect</button></div></form>`);
    }
    else if (a === 'dc-mark') { const ok = d.v === '1'; let note = ''; if (!ok) { note = await askText('What went wrong? (a few words is fine)', ''); if (note === null) return; } const cur = { ...((S.user.prefs || {}).devCheck || {}) }; const k = d.k; if (cur[k] && cur[k].ok === ok && ok) delete cur[k]; else cur[k] = { ok, note: note.slice(0, 300), at: new Date().toISOString() }; const r = await api('/api/profile', { method: 'POST', body: { prefs: { devCheck: cur } } }); S.user = r.user; render(true); }
    else if (a === 'relay-connect') { try { const r = await api('/api/relay/connect', { method: 'POST' }); if (window.miloDesktop && window.miloDesktop.openExternal) window.miloDesktop.openExternal(r.url); else window.open(r.url, '_blank', 'noopener'); toast('Finish in your browser: sign in and press Approve. Milo takes it from there.', 9000); } catch (e) { toast(e.message); } }
    else if (a === 'relay-auto-show') { const f = document.getElementById('relayAuto'); if (f) { f.hidden = false; const i = f.querySelector('input'); if (i) i.focus(); } }
    else if (a === 'relay-show') { const ra = document.getElementById('relayAuto'); if (ra) ra.hidden = true; const f = document.getElementById('relayForm'); if (f) { f.hidden = false; const i = f.querySelector('input'); if (i) i.focus(); } }
    else if (a === 'relay-test') { const f = b.closest('form'); const e = document.getElementById('relayErr'); e.textContent = 'Testing…'; try { await api('/api/relay', { method: 'POST', body: { url: f.url.value, key: f.key.value, testOnly: true } }); e.textContent = ''; toast('It works. Press “Test and switch” to use it.'); } catch (x) { e.textContent = x.message; } }
    else if (a === 'relay-off') { if (!await confirmBox('Go back to Milo’s relay? Milo restarts, and you pair your phone again.')) return; try { const r = await api('/api/relay', { method: 'POST', body: { off: true } }); relayAfter(r); } catch (e) { toast(e.message); } }
    else if (a === 'simple-off' || a === 'simple-on' || a === 'simple-toggle') { const on = a === 'simple-toggle' ? !isSimple() : a === 'simple-on'; const r = await api('/api/profile', { method: 'POST', body: { prefs: { simple: on } } }); S.user = r.user; toast(on ? 'Simple menu on. Turn it off in Settings › Appearance.' : 'All features are in the menu now. Switch back in Settings › Appearance.'); render(true); }
    else if (a === 'brief-off' || a === 'brief-home') { const on = a === 'brief-home' ? b.checked : false; const r = await api('/api/profile', { method: 'POST', body: { prefs: { homeBrief: on } } }); S.user = r.user; if (a === 'brief-off') toast('Morning brief is off. Turn it back on in Settings › Notifications.'); render(true); }
    else if (a === 'dev-nick') { const n = await askText('Nickname for this device', d.v); if (n === null) return; await api('/api/devices/nickname', { method: 'POST', body: { key: d.k, name: n } }); toast(n.trim() ? 'Renamed.' : 'Nickname removed.'); render(true); }
    else if (a === 'mem-ask') { await api('/api/memory/ask', { method: 'POST', body: { id: d.id, yes: d.v === '1' } }); toast(d.v === '1' ? 'Memory updated.' : 'Kept it as it was.'); render(true); }
    else if (a === 'cg-open') cgOpen(d.v);
    else if (a === 'cg-login') { CG.note = ''; cgLogin(); toast('Opened the sign-in again.'); }
    else if (a === 'cg-check') cgCheck(false);
    else if (a === 'cg-orb') { try { await api('/api/buddy', { method: 'POST', body: { on: true } }); toast('The desktop orb is starting. Say “help me connect” to it.'); } catch (e) { toast(e.message); } }
    else if (a === 'pe-idea') { const t = document.getElementById('peP'); if (t) { t.value = d.v; t.focus(); } }
    else if (a === 'vd-show') { await api('/api/video/' + d.id + '/show', { method: 'POST' }); }
    else if (a === 'sched-toggle') { const bx = b.closest('.schedbox'); if (bx) bx.classList.toggle('on', b.checked); }
    else if (a === 'mini-run') { const r = await api('/api/minis/' + d.id + '/run', { method: 'POST' }); go('chats/' + r.id); }
    else if (a === 'bell') { S.bellOpen = !S.bellOpen; bellPaint(); if (S.bellOpen && alSeen()) { helperDraw(); bellPaint(); } }
    else if (a === 'side-toggle') { SB.collapsed = !SB.collapsed; LS.set('sbCollapsed', SB.collapsed || null); document.querySelector('.shell').classList.toggle('sbcol', SB.collapsed); render(true); }
    else if (a === 'side-menu') { ev.preventDefault(); if (SB.menu) sideMenuClose(); else sideMenu(b); }
    else if (a.startsWith('sm-')) {
      sideMenuClose(); const k = d.k, id = d.id; const path = k === 'chat' ? '/api/chats/' + id : '/api/projects/' + id;
      const x = k === 'chat' ? SB.chats.find((c) => c.id === id) : SB.projects.find((p) => p.id === id);
      if (a === 'sm-usage') await usageModal(k, id);
      else if (a === 'sm-pin') { await api(path, { method: 'PATCH', body: { pinned: !(x && x.pinned) } }); toast(x && x.pinned ? 'Unpinned.' : 'Pinned to the top of the sidebar.'); }
      else if (a === 'sm-newtab') { window.miloDesktop.newTab(k === 'chat' ? '#/chats/' + id : '#/project/' + id); }
      else if (a === 'sm-rename') { const n = await askText('New name', x ? (x.title || x.name) : ''); if (!n || !n.trim()) return; await api(path, { method: 'PATCH', body: k === 'chat' ? { title: n.trim() } : { name: n.trim() } }); }
      else if (a === 'sm-save') { await api(path, { method: 'PATCH', body: { saved: !(x && x.saved) } }); }
      else if (a === 'sm-open') { go('project/' + id); }
      else if (a === 'sm-tt') { S.tt = { idea: '', projectId: id, title: '' }; go('thinktank/new'); }
      else if (a === 'sm-del') { if (!await confirmBox('Delete this chat? This can’t be undone.')) return; await api(path, { method: 'DELETE' }); if (route()[1] === id) go('chats'); }
      else if (a === 'sm-archive') { if (!await confirmBox('Archive this project? It leaves your lists. Its folder and files stay on your computer.')) return; await api(path, { method: 'DELETE' }); if (route()[1] === id) go('projects'); }
      else if (a === 'sm-project') {
        modal(`<span class="lb">ADD TO A PROJECT</span><span class="muted small">The chat uses that project’s brief and files as background, and shows up with the project.</span><div class="col" style="gap:6px">${SB.projects.length ? SB.projects.filter((p) => p.kind !== 'workflow').map((p) => `<button class="btn2" data-act="sm-proj-pick" data-id="${id}" data-v="${p.id}" style="justify-content:flex-start">${h(p.name)}${x && x.projectId === p.id ? ' ✓' : ''}</button>`).join('') : '<span class="muted small">No projects yet.</span>'}${x && x.projectId ? `<button class="btn-danger" data-act="sm-proj-pick" data-id="${id}" data-v="">Take it out of the project</button>` : ''}</div><div><button class="btn2 sm" data-act="modal-close">Cancel</button></div>`); return;
      }
      await sideRefresh(); if (['chats', 'project', 'projects'].includes(route()[0])) render(true);
    }
    else if (a === 'sm-proj-pick') { closeModal(); await api('/api/chats/' + d.id, { method: 'PATCH', body: { projectId: d.v } }); toast(d.v ? 'Added to the project.' : 'Taken out of the project.'); await sideRefresh(); if (route()[0] === 'chats') render(true); }
    else if (a === 'conn-add') { b.disabled = true; b.textContent = 'Connecting…'; const r = await api('/api/connections', { method: 'POST', body: { preset: d.v } }); toast(r.warn ? 'Connected, with problems: ' + r.warn : 'Connected to your AIs.'); render(true); }
    else if (a === 'conn-del') { if (!await confirmBox(`Disconnect ${d.name} from your AIs?`)) return; await api('/api/connections/' + d.id, { method: 'DELETE' }); render(true); }
    else if (a === 'conn-signin') { const r = await api(`/api/connections/${d.id}/signin`, { method: 'POST' }); toast(r.note); }
    else if (a === 'conn-sync') { b.disabled = true; await api('/api/connections/sync', { method: 'POST' }); toast('Done.'); render(true); }
    else if (a === 'tt-from-chat') { const { chat } = await api('/api/chats/' + d.id); S.tt = { idea: chat.messages.filter((m) => !m.pending && !m.error).map((m) => `${m.role === 'you' ? 'Me' : 'AI'}: ${m.text}`).join('\n\n').slice(-20000), projectId: chat.projectId || '', title: chat.title }; go('thinktank/new'); }
    else if (a === 'tt-from-project') { S.tt = { idea: '', projectId: d.id, title: '' }; go('thinktank/new'); }
    else if (a === 'tt-kind') { const f = document.getElementById('ttForm'); S.tt = { ...(S.tt || {}), idea: f.idea.value, title: f.title.value, projectId: f.projectId.value, kind: d.v }; render(true); }
    else if (a === 'tt-del') { if (!await confirmBox('Remove this Think Tank from the list? The files it saved stay on your computer.')) return; await api('/api/thinktank/' + d.id, { method: 'DELETE' }); go('thinktank'); }
    else if (a === 'tt-copy') { const t = document.getElementById('ttRaw'); if (t) { await navigator.clipboard.writeText(t.textContent); toast('Copied.'); } }
    else if (a === 'tt-download') { const t = document.getElementById('ttRaw'); if (t) { const u = URL.createObjectURL(new Blob([t.textContent], { type: 'text/markdown' })); const x = document.createElement('a'); x.href = u; x.download = (d.name || 'Think Tank') + '.md'; x.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); } }
    else if (a === 'pair-scan') { pairScan(); }
    else if (a === 'char-use') { if (ev.target.closest('.chdel')) return; const pref = { id: d.v, custom: !!d.c }; const r = await api('/api/profile', { method: 'POST', body: { prefs: { orbChar: pref } } }); S.user = r.user; helperDraw(); render(true); toast('Milo’s look is changed. The desktop orb changes within a minute.'); }
    else if (a === 'home-tab') { S.homeTab = d.v; render(true); }
    else if (a === 'char-roam') { const r = await api('/api/profile', { method: 'POST', body: { prefs: { orbRoam: d.v } } }); S.user = r.user; render(true); toast('The desktop orb picks this up within half a minute.'); }
    else if (a === 'char-redo') { modal(`<h2 class="h2" style="margin:0">Modify ${h(d.n)}</h2><form data-form="char-redo" data-id="${h(d.v)}" class="col" style="gap:12px"><textarea name="change" class="inp" rows="4" required placeholder="What to change: e.g. make the wings bigger and flap, remove the face, make it glow brighter"></textarea><span class="muted small">Your AI redraws it from the current drawing. Wings flap on their own, and a face is optional.</span><div class="row" style="gap:8px;justify-content:flex-end"><button type="button" class="btn2" data-act="modal-close">Cancel</button><button class="btn">Redraw it</button></div></form>`); }
    else if (a === 'char-del') { if (!await confirmBox('Delete this character?')) return; await api('/api/characters/' + d.v, { method: 'DELETE' }); if (charPref().id === d.v) { const r = await api('/api/profile', { method: 'POST', body: { prefs: { orbChar: { id: 'orb' } } } }); S.user = r.user; helperDraw(); } render(true); }
    else if (a === 'cw-share') { await cwShareModal(d.id); }
    else if (a === 'cw-join') { modal(`<h2 class="h2" style="margin:0">Join with a code</h2><form data-form="cw-joincode" class="col" style="gap:12px"><input name="code" class="inp mono" placeholder="Paste the share code (starts with cw1.)" required autocomplete="off" aria-label="Share code"><div class="row" style="gap:8px;justify-content:flex-end"><button type="button" class="btn2" data-act="modal-close">Cancel</button><button class="btn">Open it</button></div></form>`); }
    else if (a === 'cw-req') { await api('/api/cowork/requests/' + d.id, { method: 'POST', body: { yes: d.v === '1' } }); render(true); }
    else if (a === 'cw-accept') { await api(`/api/cowork/joined/${d.id}/accept`, { method: 'POST' }); go('cowork/j/' + d.id); }
    else if (a === 'cw-leave') { if (!await confirmBox('Remove this from your Cowork? The owner can share it again.')) return; await api('/api/cowork/joined/' + d.id, { method: 'DELETE' }); go('cowork'); }
    else if (a === 'cw-unfriend') { if (!await confirmBox('Remove them from your Crew?')) return; await api('/api/cowork/friends/' + d.id, { method: 'DELETE' }); render(true); }
    else if (a === 'cw-stop') { if (!await confirmBox('Stop sharing this? Everyone it’s shared with loses access to new changes.')) return; await api('/api/cowork/share/' + d.id, { method: 'DELETE' }); toast('Stopped sharing.'); render(true); }
    else if (a === 'cw-refresh') { await api(`/api/cowork/joined/${d.id}/refresh`, { method: 'POST' }); toast('Asked for the latest version.'); setTimeout(() => render(true), 2500); }
    else if (a === 'cw-copy') { const r = await api(`/api/cowork/joined/${d.id}/copy`, { method: 'POST' }); toast('Added to your Milo. It’s yours now.'); go(r.go); }
    else if (a === 'cw-op') { b.disabled = true; const r = await api(`/api/cowork/joined/${d.id}/act`, { method: 'POST', body: { t: 'edit', op: { op: d.op, tid: d.t, status: d.s } } }); toast(r.note || 'Sent.'); }
    else if (a === 'brain-type') { S.brType = d.v; render(true); }
    else if (a === 'brain-on') { await api('/api/brains/' + d.id, { method: 'PATCH', body: { on: d.v === '1' } }); render(true); }
    else if (a === 'brain-del') { if (!await confirmBox('Delete this Brain and everything in it? Your original files and repos aren’t touched.')) return; await api('/api/brains/' + d.id, { method: 'DELETE' }); go('brains'); }
    else if (a === 'brain-src-del') { if (!await confirmBox('Remove this source from the Brain?')) return; await api(`/api/brains/${d.id}/sources/${d.v}`, { method: 'DELETE' }); render(true); }
    else if (a === 'brain-suggest') { const el = document.getElementById('brSug'); b.disabled = true; el.innerHTML = '<div class="muted small"><span class="spin"></span> Milo is searching the web for free sources. This takes a minute…</div>';
      try { const r = await api(`/api/brains/${d.id}/suggest`, { method: 'POST', body: {} }); S.brSug = r.list; el.innerHTML = `<div class="col" style="gap:6px;margin-top:8px">${r.list.map((x, i) => `<div class="spread" style="gap:10px"><span style="min-width:0"><b>${h(x.title || x.ref)}</b><br><span class="muted small">${h(x.why || '')} · <span class="mono">${h(x.ref)}</span></span></span><button class="btn2 sm" data-act="brain-sug-add" data-id="${d.id}" data-v="${i}">Add</button></div>`).join('')}</div>`; } catch (e) { el.innerHTML = `<div class="err small">${h(e.message)}</div>`; } finally { b.disabled = false; } }
    else if (a === 'brain-sug-add') { const x = (S.brSug || [])[+d.v]; if (!x) return; b.disabled = true; await api(`/api/brains/${d.id}/sources`, { method: 'POST', body: { type: x.type, ref: x.ref, pages: 30 } }); b.textContent = 'Adding…'; toast('Adding it. You can keep using Milo.'); }
    else if (a === 'copy-pair') { const pp = pairs().find((x) => x.channel === (d.v || (activePair() || {}).channel)); if (!pp) return; const link = pairLink(pp); try { await navigator.clipboard.writeText(link); toast('Pairing link copied. Open Milo from your Home Screen and paste it into “Or paste the pairing link”. Keep it private: it lets a phone reach this computer (it still needs your password).', 9000); } catch { prompt('Copy this link:', link); } }
    else if (a === 'unpair') { if (!await confirmBox('Forget this computer on this device? You\u2019ll need to scan its QR code again.')) return; const cur = (activePair() || {}).channel; LS.set('pairs', pairs().filter((p) => p.channel !== cur)); LS.set('token.' + cur, null); LS.set('active', (pairs()[0] || {}).channel || null); if (RL) RL.close(); RL = null; S.user = null; location.hash = '/'; boot(); }
    else if (a === 'forget-pc') { if (!await confirmBox('Forget this Milo on this phone? To use it again you’ll scan its QR code.')) return; const was = (activePair() || {}).channel; LS.set('pairs', pairs().filter((p) => p.channel !== d.v)); LS.set('token.' + d.v, null); if (was === d.v) { const nx = pairs()[0]; LS.set('active', nx ? nx.channel : null); if (RL) RL.close(); RL = null; S.user = null; S.cache = {}; location.hash = '/'; boot(); } else render(true); }
    else if (a === 'lock-toggle') { if (b.checked) { const ok = await lockSetup(); b.checked = ok; } else { LS.set('lock', null); toast('Face ID lock is off.'); } }
    else if (a === 'switch-pc') { LS.set('active', d.v); if (RL) RL.close(); RL = null; S.user = null; S.cache = {}; location.hash = '/'; boot(); }
    else if (a === 'always') { await api('/api/always', { method: 'POST', body: { [d.k]: d.v === '1' } }); render(true); }
    else if (a === 'phone-on') { try { await api('/api/phone', { method: 'POST', body: { enabled: d.v === '1' } }); } catch (e) { toast(e.message); } render(true); if (d.v === '1') setTimeout(() => render(true), 2500); }
    else if (a === 'phone-reset') { if (!await confirmBox('Sign out every paired phone? They\u2019ll need to scan the new QR code.')) return; await api('/api/phone/reset', { method: 'POST' }); toast('All phones signed out. New QR code ready.'); render(true); setTimeout(() => render(true), 2500); }
    else if (a === 'phone-copy') { try { await navigator.clipboard.writeText(d.v); toast('Link copied. Open it on your phone.'); } catch { toast('Couldn\u2019t copy. Select the link and copy it.'); } }
    else if (a === 'ob-use') { const o = S.ob.uses; const i = o.indexOf(d.v); i >= 0 ? o.splice(i, 1) : o.push(d.v); renderOnboarding(); }
    else if (a === 'ob-have') { const o = S.ob.have; const i = o.indexOf(d.v); i >= 0 ? o.splice(i, 1) : o.push(d.v); renderOnboarding(); }
    else if (a === 'ob-pref') { S.ob.prefs[d.k] = d.v; renderOnboarding(); }
    else if (a === 'perm-web') { const tgt = S.ob && S.ob.step === 3 && !S.user.onboarded ? S.ob.perms : null; if (tgt) { tgt.web = d.v; renderOnboarding(); } else { await api('/api/perms', { method: 'POST', body: { web: d.v } }); render(true); } }
    else if (a === 'perm-save') { const tgt = S.ob && !S.user.onboarded ? S.ob.perms : null; const v = b.getAttribute('aria-pressed') !== 'true'; if (tgt) { tgt.saveResearch = v; renderOnboarding(); } else { await api('/api/perms', { method: 'POST', body: { saveResearch: v } }); render(true); } }
    else if (a === 'ob-home') { const hp = document.querySelector('[data-ob=home]'); if (hp) S.ob.home = hp.value; S.ob.makeHome = !S.ob.makeHome; renderOnboarding(); }
    else if (a === 'home-make') { const hp = document.getElementById('homePath'); try { const r = await api('/api/milo-folder', { method: 'POST', body: { path: hp ? hp.value : '' } }); toast('Milo folder ready at ' + r.home); S.user.prefs = { ...(S.user.prefs || {}), home: r.home }; render(true); } catch (e) { toast(e.message); } }
    else if (a === 'ob-back') { S.ob.step--; renderOnboarding(); }
    else if (a === 'ob-skip') { const k = SU_OB[S.ob.step]; if (!S.ob.skipped.includes(k)) S.ob.skipped.push(k); document.querySelector('[data-act=ob-next]').click(); return; }
    else if (a === 'su-next' && b.closest('.su-foot').dataset.k === 'brain' && !(ST.ready || ST.job || (ST.scan && ST.scan.noRoom))) { toast('Pick a brain and press its button first. It downloads in the background while you carry on.', 7000); const c = document.querySelector('.su-main .starter [data-act="starter-go"], .su-main [data-act="starter-go"]'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    else if ((a === 'su-next' || a === 'su-skip') && b.closest('.su-foot').dataset.k === 'ai' && !S.suNoAiOk) {
      // Leaving the AI step with no thinking AI connected: offer the free ones first (Milo's own AI alone is small)
      const e = S.cache.eng || await api('/api/engines').catch(() => ({ cli: {}, keys: [] }));
      const any = Object.values(e.cli || {}).some((c) => c && c.installed && c.signedIn) || (e.keys || []).length || (e.extras || []).length;
      if (!any) { modal(`<div class="cf-head">${orb(40, 'mini')}<h2 class="h2" style="margin:0">Connect a free AI first?</h2></div>
        <p class="small" style="margin:0">Milo’s own AI is great for quick questions, but it’s small. For real work, connect one of these. Both are free with a Google account and take about a minute.</p>
        <div class="su-tiles"><div class="su-tile"><b>Antigravity (Google)</b><span class="muted small">Best free agent. Works in your projects like Claude Code.</span><span class="su-tact"><button class="btn sm" data-act="cg-open" data-v="agy">Connect free</button></span></div>
        <div class="su-tile"><b>Gemini free key</b><span class="muted small">Fast for chats, the orb and your screen.</span><span class="su-tact"><button class="btn sm" data-act="key-go" data-v="google">Get free key</button></span></div></div>
        <div class="row" style="justify-content:flex-end;gap:8px"><button class="link small" data-act="su-noai-ok">Continue without</button></div>`); return; }
      b.disabled = true; await suMark('ai', a === 'su-next' ? 'done' : 'skip');
    }
    else if (a === 'su-noai-ok') { S.suNoAiOk = true; closeModal(); await suMark('ai', 'skip'); }
    else if (a === 'su-next' || a === 'su-skip') { b.disabled = true; await suMark(b.closest('.su-foot').dataset.k, a === 'su-next' ? 'done' : 'skip'); }
    else if (a === 'su-back') { const keys = suKeys(); const k = b.closest('.su-foot').dataset.k; go('setup/' + keys[Math.max(0, keys.indexOf(k) - 1)]); }
    else if (a === 'su-finish' || a === 'su-finish-skip') { await suMark('done', 'finish'); if (a === 'su-finish') setTimeout(() => tourStart('app'), 900); else api('/api/profile', { method: 'POST', body: { tourDone: true } }).catch(() => {}); }
    else if (a === 'dp-check') render(true);
    else if (a === 'dp-notify') { const r = await Notification.requestPermission(); if (r === 'granted') { if (window.miloDesktop) window.miloDesktop.notify(sysName(), 'Notifications are on.'); else new Notification(sysName(), { body: 'Notifications are on.' }); } render(true); }
    else if (a === 'dp-mic') { try { if (window.miloDesktop && window.miloDesktop.askMic && !(await window.miloDesktop.askMic())) throw new Error('no'); const ms = await navigator.mediaDevices.getUserMedia({ audio: true }); ms.getTracks().forEach((t) => t.stop()); S.cache.micReal = 'ok'; WK.denied = false; toast('Microphone is on.'); } catch (e) { S.cache.micReal = /NotFound/i.test((e && e.name) || '') ? 'none' : 'blocked'; if (S.cache.micReal === 'none') toast('No microphone found. Plug one in or turn on your headset, then press Allow again.', 8000); else if (window.miloDesktop) { try { await window.miloDesktop.openPane('mic'); } catch {} } } render(true); }
    else if (a === 'dp-mic-old') { try { if (window.miloDesktop) await window.miloDesktop.askMic(); const ms = await navigator.mediaDevices.getUserMedia({ audio: true }); ms.getTracks().forEach((t) => t.stop()); toast('Microphone is on.'); } catch { toast('The microphone wasn’t allowed. You can turn it on in your computer’s settings.'); } render(true); }
    else if (a === 'dp-pane') { if (window.miloDesktop) await window.miloDesktop.openPane(d.v); }
    else if (a === 'dp-reveal') { if (window.miloDesktop) await window.miloDesktop.reveal(); }
    else if (a === 'dp-control') { if (window.miloDesktop) await window.miloDesktop.askControl(); setTimeout(() => render(true), 1500); }
    else if (a === 'dp-login') { await api('/api/always', { method: 'POST', body: { autostart: b.checked } }); toast(b.checked ? 'Milo will start with your computer.' : 'Milo won’t start on its own.'); render(true); }
    else if (a === 'ob-next') {
      const nm = document.querySelector('[data-ob=name]'); if (nm) S.ob.name = nm.value;
      const hp = document.querySelector('[data-ob=home]'); if (hp) S.ob.home = hp.value;
      if (S.ob.step === 0 && !S.ob.homeSuggest) { try { const pr = await api('/api/perms'); S.ob.homeSuggest = pr.suggest; S.ob.parts = pr.parts; if (!S.ob.home) S.ob.home = pr.home || pr.suggest; } catch {} }
      if (S.ob.step < 1) { S.ob.step++; renderOnboarding(); return; }
      let r;
      const skipped = S.ob.skipped.filter((x) => SU_OB.includes(x)), done = SU_OB.filter((x) => !skipped.includes(x));
      try { r = await api('/api/onboarding', { method: 'POST', body: { name: S.ob.name, uses: S.ob.uses, have: S.ob.have, prefs: S.ob.prefs, perms: S.ob.perms, home: S.ob.makeHome && !skipped.includes('home') ? S.ob.home : '', done, skipped } }); } catch (e) { toast(e.message); return; }
      S.user = r.user; location.hash = REMOTE ? '/home' : '/setup/brain'; render();
    }
    else if (a === 'tour-next') tourGo(S.tour + 1);
    else if (a === 'tour-back') tourGo(S.tour - 1);
    else if (a === 'tour-skip') tourGo(99);
    else if (a === 'tour-start') tourStart('app');
    else if (a === 'bk-now') { await api('/api/backups', { method: 'POST' }); toast('Backed up.'); render(true); }
    else if (a === 'bk-restore') { if (!await confirmBox('Put Milo back the way it was at that time? Projects, chats and settings return to that point; anything newer is set aside in a backup first, so you can undo this. Milo restarts, and you may need to sign in again.')) return; await api('/api/backups/restore', { method: 'POST', body: { file: d.v } }); toast('Restored. Milo is restarting…'); setTimeout(() => location.reload(), 6000); }
    else if (a === 'diag-run') { S.diagBusy = true; render(true); try { S.diag = await api('/api/diagnose', { method: 'POST', body: { full: true } }); } catch (e) { S.diag = { error: e.message }; } S.diagBusy = false; render(true); }
    else if (a === 'diag-fix') { const v = d.v; if (v === 'update') updStart(); else if (v === 'cleanup') { const c = await api('/api/diagnose/cleanup'); if (!c.runLogs && !c.jobFiles && !c.sessions) { toast('Nothing to clean up.'); return; } if (!await confirmBox(`Delete ${c.runLogs} old run log${c.runLogs === 1 ? '' : 's'} and ${c.jobFiles} old scratch file${c.jobFiles === 1 ? '' : 's'} (${c.size})? These are leftovers Milo no longer uses. Your projects, chats, files and keys aren’t touched. This can’t be undone.`)) return; const r = await api('/api/diagnose/cleanup', { method: 'POST' }); toast(`Cleaned up ${r.removed} files and freed ${r.freed}.`); S.diag = await api('/api/diagnose', { method: 'POST', body: { full: true } }); render(true); } else go(v); }
    else if (a === 'run-tour') { location.hash = '/home'; setTimeout(() => tourStart('app'), 900); }
    else if (a === 'run-tour-settings') { setTimeout(() => tourStart('settings'), 200); }
    else if (a === 'tour-settings') tourStart('settings');
    else if (a === 'tour-project') { const pr = SB.projects.find((x) => x.kind !== 'automation'); if (!pr) { toast('Make a project first, then the tour shows you around it.'); return; } go('project/' + pr.id); setTimeout(() => tourStart('project'), 1200); }
    else if (a === 'logout') { await api('/api/auth/logout', { method: 'POST' }); S.user = null; if (REMOTE) LS.set(tokKey(), null); if (S.es) S.es.close(); location.hash = '/'; render(); }
    else if (a === 'mic') toggleMic();
    else if (a === 'chat-new') { S.clip = null; if (route()[0] === 'chats' && route()[1] === 'new') { const t = document.getElementById('cbIn'); if (t) t.focus(); } else go('chats/new'); }
    else if (a === 'side-more') { SB.more = !document.querySelector('.nmorebtn.open'); LS.set('sbMore', SB.more); const keep = S.drawer; render(true); if (keep) { S.drawer = true; const sh = document.querySelector('.shell'); if (sh) sh.classList.add('drawer'); } }
    else if (a === 'search') searchOpen();
    else if (a === 'newtab') { if (window.miloDesktop && window.miloDesktop.newTab) window.miloDesktop.newTab(location.hash && location.hash.length > 2 ? location.hash : '#/home'); else window.open(location.href, '_blank', 'noopener'); }
    else if (a === 'browser') openBrowser();
    else if (a === 'web-pref-reset') { const r = await api('/api/profile', { method: 'POST', body: { prefs: { webMode: '' } } }).catch(() => null); if (r) S.user = r.user; openBrowser(); }
    else if (a === 'web-pref') { const [mode, eng] = String(d.v).split(':'); try { const r = await api('/api/profile', { method: 'POST', body: { prefs: { webMode: mode, webSearch: eng || 'google' } } }); S.user = r.user; } catch {} closeModal(); openBrowser(); }
    else if (a === 'mini-for-project') { S.miniProject = d.id; S.miniStart = null; go('minis/new'); }
    else if (a === 'br-kit') { const f = document.querySelector('form[data-form=brand]'); const about = f ? f.about.value : ''; try { await api(`/api/projects/${d.id}/brand/make`, { method: 'POST', body: { what: 'kit', about } }); toast('Making your brand kit. Milo taps you when it’s ready.'); render(true); } catch (e) { toast(e.message); } }
    else if (a === 'br-logo') { const idea = await askText('Any ideas for the logo? Leave it empty and Milo decides.', ''); if (idea === null) return; try { await api(`/api/projects/${d.id}/brand/make`, { method: 'POST', body: { what: 'logo', idea } }); toast('Making a logo. Milo taps you when it’s ready.'); render(true); } catch (e) { toast(e.message); } }
    else if (a === 'br-make') { try { await api(`/api/projects/${d.id}/brand/make`, { method: 'POST', body: { what: d.k } }); toast('Writing it now. Milo taps you when it’s ready.'); render(true); } catch (e) { toast(e.message); } }
    else if (a === 'br-view') { const r = await api(`/api/projects/${d.id}/brand/doc/${d.k}`); modal(`<div class="spread"><span class="lb okc">${h(r.name.toUpperCase())}</span>${REMOTE ? '' : `<button class="btn2 sm" data-act="br-open" data-id="${d.id}" data-k="${d.k}">Open the file</button>`}</div><div class="mdx" style="max-height:65vh;overflow:auto">${md(r.text)}</div><div><button class="btn2 sm" data-act="modal-close">Close</button></div>`); }
    else if (a === 'br-open') { try { await api(`/api/projects/${d.id}/brand/open`, { method: 'POST', body: { k: d.k } }); } catch (e) { toast(e.message); } }
    else if (a === 'br-uselogo') { await api(`/api/projects/${d.id}/brand`, { method: 'POST', body: { logo: d.v } }); await sideRefresh(); render(true); }
    else if (a === 'quit') quitMilo();
    else if (a === 'drawer') { S.drawer = !S.drawer; document.querySelector('.shell').classList.toggle('drawer', S.drawer); }
    else if (a === 'mt-orb') { HP.open = !HP.open; helperDraw(); b.classList.toggle('on', HP.open); }
    else if (a === 'drawer-close') { S.drawer = false; document.querySelector('.shell').classList.remove('drawer'); }
    else if (a === 'pod-kind') { S.podKind = d.v; const t = document.getElementById('podIn'); const keep = t ? t.value : ''; await render(true); const t2 = document.getElementById('podIn'); if (t2) { t2.value = keep; t2.focus(); } }
    else if (a === 'pod-full') { const fr = document.getElementById('toolFrame'); if (fr && fr.requestFullscreen) fr.requestFullscreen().catch(() => {}); }
    else if (a === 'pod-tab') window.miloDesktop.newTab('#/tool/' + d.id);
    else if (a === 'pod-del') { if (!await confirmBox('Delete this Pod?')) return; await api('/api/studio/tools/' + d.id, { method: 'DELETE' }).catch(() => {}); go('pods'); }
    else if (a === 'brand-orb' && ORBD.buddy && !REMOTE) { try { await api('/api/orb/show', { method: 'POST', body: {} }); } catch {} } // the desktop orb is running: bring it back out (it may be hidden at the screen's edge) and open its chat
    else if (a === 'brand-orb') { if (!cornerOrb() && HP.hidden && !ORBD.buddy) { HP.hidden = false; try { localStorage.removeItem('milo-orb-hidden'); } catch {} } else if (!cornerOrb()) { if (alNew().length) { AL.open = true; alSeen(); } else HP.open = !HP.open; } else { HP.open = !HP.open; } helperDraw(); }
    else if (a === 'upd-icon') { const u = UP.s || {}; if (u.busy || u.waiting) { HP.open = true; helperDraw(); } else updStart(); }
    else if (a === 'ah-more') { S.ahMore = !S.ahMore; render(true); }
    else if (a === 'home-board') {
      const all = S.boards || [];
      if (!all.length) { if (await confirmBox('You don’t have any boards yet. Would you like to create one?', { yes: 'Create a board' })) { const name = ''; const r = await api('/api/boards', { method: 'POST', body: { name, icon: '\u25c6' } }); await api('/api/boards/' + r.id, { method: 'PATCH', body: { home: true } }).catch(() => {}); await loadBoards(); render(true); } return; }
      modal(`<span class="lb okc">BOARDS ON HOME</span><span class="muted small">Pick which boards show under the message box.</span><div class="col" style="gap:6px">${all.map((x) => `<label class="check"><input type="checkbox" data-hb="${x.id}" ${x.home ? 'checked' : ''}> ${h(x.icon)} ${h(x.name)}</label>`).join('')}</div><div class="row" style="gap:8px;justify-content:space-between"><button class="btn2 sm" data-act="home-board-new">+ New board</button><button class="btn sm" data-act="home-board-save">Done</button></div>`);
    }
    else if (a === 'home-board-save') { const sel = [...document.querySelectorAll('#mdl [data-hb]')].map((x) => [x.dataset.hb, x.checked]); closeModal(); for (const [id, on] of sel) { const bb = (S.boards || []).find((y) => y.id === id); if (bb && !!bb.home !== on) await api('/api/boards/' + bb.id, { method: 'PATCH', body: { home: on } }); } await loadBoards(); render(true); }
    else if (a === 'home-board-new') { closeModal(); const name = ''; const r = await api('/api/boards', { method: 'POST', body: { name, icon: '\u25c6' } }); await api('/api/boards/' + r.id, { method: 'PATCH', body: { home: true } }).catch(() => {}); await loadBoards(); render(true); }
    else if (a === 'chat-plus') { ev.preventDefault(); if (SB.menu) sideMenuClose(); else chatPlus(b); }
    else if (a === 'cp-mini') { sideMenuClose(); pickMini(d.id || ''); }
    else if (a === 'cp-mini-pick') { closeModal(); if (d.id) { await api('/api/chats/' + d.id, { method: 'PATCH', body: { miniId: d.v } }); } else S.newMini = (S.miniList || []).find((m) => m.id === d.v) || null; render(true); }
    else if (a === 'mini-off') { if (d.id) await api('/api/chats/' + d.id, { method: 'PATCH', body: { miniId: '' } }); else S.newMini = null; render(true); }
    else if (a === 'cp-file') { sideMenuClose(); pickFile(); }
    else if (a === 'files-x') { S.files = null; render(true); }
    else if (a === 'tt-panel') { sideMenuClose(); ttPanel(d.id || ''); }
    else if (a === 'tt-panel-now') { const t = document.querySelector('[data-form=tt-think] textarea'); S.ttIdea = t ? t.value : ''; ttPanel(''); }
    else if (a === 'dev-add') { await devMark(d.id, d.k); if (d.k === 'brand') go(`project/${d.id}/brand`); else render(true); }
    else if (a === 'dev-make') { try { if (d.k === 'logo') { await devMark(d.id, 'brand'); await devMark(d.id, 'logo'); go(`project/${d.id}/brand`); return; } await api(`/api/projects/${d.id}/brand/make`, { method: 'POST', body: { what: d.k } }); await devMark(d.id, d.k); await devMark(d.id, 'brand'); toast('Writing it now. Milo taps you when it’s ready. It’s saved in the Brand & marketing tab.'); render(true); } catch (e) { toast(e.message); } }
    else if (a === 'dev-mini' || (a === 'dev-sched' && d.k !== 's-run')) { try { await devMini(d.id, d.k); } catch (e) { toast(e.message); } }
    else if (a === 'dev-sched' && d.k === 's-run') { const pick = await askText('When should the whole workflow run again?', '', ['Every weekday at 8:00', 'Every day at 8:00', 'Every Monday at 8:00', 'Every hour']); if (!pick) return; const body = pick.startsWith('Every weekday') ? { every: 'weekdays', time: '08:00' } : pick.startsWith('Every day') ? { every: 'day', time: '08:00' } : pick.startsWith('Every Monday') ? { every: 'week', day: 1, time: '08:00' } : { every: 'hour', time: '08:00' }; try { await api(`/api/projects/${d.id}/routines`, { method: 'POST', body }); await devMark(d.id, 's-run'); toast('Scheduled. Change it under More › Routines.'); render(true); } catch (e) { toast(e.message); } }
    else if (a === 'dev-tpl') { b.disabled = true; try { const eng = await engineChoices(); await api(`/api/projects/${d.id}/workflow/template`, { method: 'POST', body: { template: d.k, engine: prefEngine(eng) } }); toast('Added to the workflow. Click any step to change it.'); go(`project/${d.id}/flow`); } catch (e) { toast(e.message); b.disabled = false; } }
    else if (a === 'auto-new') autoNew(d.k);
    else if (a === 'auto-run') { try { const r = await api(`/api/automations/${d.id}/run`, { method: 'POST' }); toast(`Started ${r.started} step${r.started === 1 ? '' : 's'}.`); render(true); } catch (e) { toast(e.message); } }
    else if (a === 'team-budget') { const v = await askText('Monthly budget for this key, in dollars (0 for none)', ''); if (v === null) return; try { await api('/api/team/budget', { method: 'POST', body: { engine: d.v, budget: Number(String(v).replace(/[^\d.]/g, '')) || 0 } }); render(true); } catch (e) { toast(e.message); } }
    else if (a === 'hey-toggle') { const on = b.checked; WK.denied = false; WK.userAsked = on; WK.srBroken = false; if (on) LS.set('micTold', 0); try { const r = await api('/api/profile', { method: 'POST', body: { prefs: { heyMilo: on } } }); S.user = r.user; } catch (e) { toast(e.message); } wakeSync(); setTimeout(() => render(true), 900); if (on) toast('Say “Hey Milo” any time Milo is open.'); }
    else if (a === 'clip-x') { S.clip = null; render(true); }
    else if (a === 'chat-save') { await api('/api/chats/' + d.id, { method: 'PATCH', body: { saved: d.v === '1' } }); render(true); }
    else if (a === 'chat-del') { if (!await confirmBox('Delete this chat?')) return; await api('/api/chats/' + d.id, { method: 'DELETE' }); go('chats'); }
    else if (a === 'talk-tap') { if (!TK.voiceOk && 'speechSynthesis' in window) { try { speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); TK.voiceOk = true; } catch {} } talkListen(); }
    else if (a === 'talk-voice') { TK.voiceOk = true; speakHere('Voice is on. I’m listening through your phone.'); talkBeat(); render(true); }
    else if (a === 'talk-where') { TK.where = d.v; talkSave(); render(true); }
    else if (a === 'talk-hands') { TK.hands = b.checked; talkSave(); }
    else if (a === 'routine-toggle') { await api(`/api/projects/${d.p}/routines/${d.r}`, { method: 'PATCH', body: { enabled: d.v === '1' } }); render(true); }
    else if (a === 'routine-run') { if (!await confirmBox('Run this routine now? Every step of the workflow starts fresh.')) return; await api(`/api/projects/${d.p}/routines/${d.r}/run`, { method: 'POST' }); toast('Routine started.'); render(true); }
    else if (a === 'routine-del') { if (!await confirmBox('Delete this routine? The workflow itself stays.')) return; await api(`/api/projects/${d.p}/routines/${d.r}`, { method: 'DELETE' }); render(true); }
    else if (a === 'sync-proj') { await api(`/api/projects/${d.id}/sync`, { method: 'POST', body: { on: d.v === '1' } }); toast(d.v === '1' ? 'Sync on. Saving the first checkpoint…' : 'Sync off for this project.'); setTimeout(() => render(true), 1200); }
    else if (a === 'sync-push') { await api(`/api/projects/${d.id}/sync`, { method: 'POST', body: { pushCode: b.checked } }); toast(b.checked ? 'Code will be pushed at each checkpoint.' : 'Code won’t be pushed.'); }
    else if (a === 'sync-now') { b.disabled = true; await api(`/api/projects/${d.id}/sync/now`, { method: 'POST' }); toast('Checkpoint saved to Drive.'); render(true); }
    else if (a === 'sync-release') { if (!await confirmBox('Hand this project off? Milo saves a final checkpoint and pauses the project on this computer. Then continue it on the other computer.')) return; b.disabled = true; await api(`/api/projects/${d.id}/sync/release`, { method: 'POST' }); toast('Handed off. Continue it on your other computer.'); render(true); }
    else if (a === 'sync-use') { await api('/api/sync/setup', { method: 'POST', body: { folder: d.path } }); toast('Sync folder set.'); render(true); }
    else if (a === 'sync-auto') { await api('/api/sync/auto', { method: 'POST', body: { on: d.v === '1' } }); render(true); }
    else if (a === 'sync-continue') {
      const sel = document.getElementById('sp-' + d.key); const body = { key: d.key, parent: sel ? sel.value : '' };
      b.disabled = true;
      let r = await api('/api/sync/continue', { method: 'POST', body });
      if (r.needForce) {
        if (!await confirmBox(`${r.holder} is still driving this project (last seen ${ago(r.at)}). Take it over here? The other computer will stop running it.`)) { b.disabled = false; return; }
        r = await api('/api/sync/continue', { method: 'POST', body: { ...body, force: true } });
      }
      toast('Continued here from the last checkpoint.'); go('project/' + r.id);
    }
    else if (a === 'orb-help') { const x = (S.orbHelp || {})[d.id]; if (!x) return; b.disabled = true; try { const r = await api('/api/orb/help', { method: 'POST', body: x }); toast(r.orb ? 'The orb is ready: press Start in its chat.' : 'Turn the desktop orb on first (Settings › Orb), then press this again.'); } catch (e) { toast(e.message); } b.disabled = false; }
    else if (a === 'su-main-ai') { try { const r = await api('/api/profile', { method: 'POST', body: { prefs: { ...(S.user.prefs || {}), defaultEngine: d.v } } }); S.user = r.user; toast('Done. Milo uses it for chats and projects.'); } catch (e) { toast(e.message); } render(true); }
    else if (a === 'cg-key') { try { await api(`/api/install/${CG.k}/login/key`, { method: 'POST', body: { key: d.v } }); CG.q = { ...(CG.q || {}), ask: '' }; cgDraw(); } catch (e) { toast(e.message); } }
    else if (a === 'starter-recheck') { try { const r = await api('/api/starter'); ST.scan = r; ST.pick = r.recommend; } catch {} render(true); }
    else if (a === 'pl-move') { APL.open = APL.open === d.m ? '' : d.m; await plRefresh(); }
    else if (a === 'pl-go') { const fr = document.getElementById('plDrive'), gp = document.getElementById('plGpu'), fo = document.getElementById('plFree'); b.disabled = true; await plMove(d.m, { driveRoot: fr ? fr.value : '', gpu: gp ? gp.value : 'all', freeOld: !!(fo && fo.checked) }); }
    else if (a === 'pl-do') { const t = ((APL.data || {}).suggestions || []).find((x) => x.id === d.id); if (!t || !t.act) return; const cur = (APL.data.models || []).find((m) => m.model === t.act.model) || {};
      if (!(await confirmBox(t.act.freeOld ? `${t.why} The copy on ${cur.drive || 'this computer'} is removed after it’s safely moved.` : t.why, { title: t.title + '?', yes: 'Do it', no: 'Not now' }))) return; b.disabled = true; await plMove(t.act.model, { driveRoot: t.act.driveRoot || cur.driveRoot || '', gpu: t.act.gpu || cur.gpu || 'all', freeOld: !!t.act.freeOld }); }
    else if (a === 'pl-later') { try { await api('/api/placement/later', { method: 'POST', body: { id: d.id } }); } catch {} toast('Hidden for now. It comes back in a few days if it still makes sense.'); await plRefresh(); }
    else if (a === 'pl-ask') { const t = ((APL.data || {}).suggestions || []).find((x) => x.id === d.id); if (!t) return; let orbOn = false; try { orbOn = (await api('/api/orb/about', { method: 'POST', body: { feature: 'AI placement', ask: t.ask } })).orb; } catch {} if (!orbOn) { HP.open = true; HP.hidden = false; helperDraw(); helperSend(t.ask, false); } }
    else if (a === 'orb-about') { let orbOn = false; try { orbOn = (await api('/api/orb/about', { method: 'POST', body: { feature: d.v } })).orb; } catch {} if (!orbOn) { HP.open = true; HP.hidden = false; helperDraw(); helperSend(`I'm on the ${d.v} page. What can I do with ${d.v}? I might have an idea I want to build with it.`, false); } }
    else if (a === 'wf-new' || a === 'wf-from' || a === 'wf-copy') { b.disabled = true; try { const r = await api('/api/studio/flows', { method: 'POST', body: { name: '', key: a === 'wf-from' ? d.v : '', copyOf: a === 'wf-copy' ? d.id : '', cat: d.cat || '' } }); await sideLoad(true); toast('Made it. Rename it with the pencil at the top any time.'); go('project/' + r.id); } catch (e) { toast(e.message); b.disabled = false; } }
    else if (a === 'wf-attach') { wfAttachModal(d.from || '', d.to || ''); }
    else if (a === 'net-set') { await api('/api/network', { method: 'POST', body: { [d.k]: b.checked } }); render(true); }
    else if (a === 'net-trust') { await api('/api/network', { method: 'POST', body: { trust: d.id, on: b.checked } }); render(true); }
    else if (a === 'rn') { const n = await askText('Rename', d.n || ''); if (!n || !n.trim()) return; try { await api('/api/rename', { method: 'POST', body: { kind: d.k, id: d.id, name: n.trim() } }); if (d.k === 'board') { try { await loadBoards(); } catch {} } await sideLoad(true); render(true); } catch (e) { toast(e.message); } }
    else if (a === 'usage-proj') { const v2 = (document.getElementById('usageProj') || {}).value; if (v2) await usageModal('project', v2); }
    else if (a === 'chat-act') { b.disabled = true; try { const r = await api('/api/orb/act', { method: 'POST', body: { id: d.id } }); S.actDone = { ...(S.actDone || {}), [d.id]: 1 }; toast(r.say || 'Done.'); if (r.open) location.hash = r.open.replace(/^#/, ''); else render(true); } catch (e) { toast(e.message); b.disabled = false; } }
    else if (a === 'reach-gh-new') { b.disabled = true; try { await reachGitNew(d.id, d.n); } catch (e) { toast(e.message, 8000); } render(true); }
    else if (a === 'mini-col') { document.querySelectorAll('.minicol').forEach((x) => x.classList.toggle('on', x === b)); miniLookPaint(); }
    else if (a === 'mini-pick') { const f = await window.miloDesktop.pickFolder(); if (f) { try { await api('/api/folders', { method: 'POST', body: { path: f, access: 'r' } }); } catch (e) { if (!/already added/i.test(e.message)) { toast(e.message); return; } } const i = document.getElementById('mf'); if (i) i.value = f; } }
    else if (a === 'mini-sched') { S.miniSched = true; }
    else if (a === 'proj-engine') { const v = (document.getElementById('projEng') || {}).value; if (!v) return; try { const r = await api('/api/projects/' + d.id + '/engine', { method: 'POST', body: { engine: v } }); toast(`Switched ${r.changed} step${r.changed === 1 ? '' : 's'}. The new AI picks up from the project memory.`); } catch (e) { toast(e.message); } render(true); }
    else if (a === 'open-file') { try { await api('/api/open', { method: 'POST', body: { path: d.path } }); } catch (e) { toast(e.message); } }
    else if (a === 'proj-auto') { await api('/api/projects/' + d.id, { method: 'PATCH', body: { auto: d.v === '1' } }); render(true); }
    else if (a === 'proj-archive') { if (!await confirmBox('Remove this project from Milo? Its folder and files stay on your computer.')) return; await api('/api/projects/' + d.id, { method: 'DELETE' }); go('projects'); }
    else if (a === 'task-run') { if (await runStep(d.p, d.t)) { toast(`${d.t} started.`); render(true); } }
    else if (a === 'task-done') { await api(`/api/projects/${d.p}/tasks/${d.t}`, { method: 'PATCH', body: { status: 'done' } }); render(true); }
    else if (a === 'task-del') { if (!await confirmBox(`Delete ${d.t}?`)) return; await api(`/api/projects/${d.p}/tasks/${d.t}`, { method: 'DELETE' }); render(true); }
    else if (a === 'handbook') { const eng = document.getElementById('te'); await api(`/api/projects/${d.id}/handbook`, { method: 'POST', body: { engine: eng ? eng.value : 'claude' } }); toast('Handbook task started.'); render(true); }
    else if (a === 'open-folder') { await api('/api/open', { method: 'POST', body: { path: d.path } }); if (REMOTE) toast('Opened on your computer.'); }
    else if (a === 'run-stop') { await api(`/api/runs/${d.id}/stop`, { method: 'POST' }); render(true); }
    else if (a === 'starter-go') starterGo();
    else if (a === 'set-level') { const r = await api('/api/profile', { method: 'POST', body: { prefs: { level: Number(d.v) } } }); S.user = r.user; render(true); }
    else if (a === 'tts-engine') { const r = await api('/api/profile', { method: 'POST', body: { prefs: { tts: d.v } } }); S.user = r.user; render(true); }
    else if (a === 'voice-install') { try { await api('/api/voice/install', { method: 'POST' }); VO.job = { msg: 'Getting Milo’s voice…' }; render(true); } catch (e) { toast(e.message); } }
    else if (a === 'buddy-install') { try { await api('/api/buddy/install', { method: 'POST' }); BD.job = { msg: 'Getting the desktop orb (about 100 MB, once)…' }; render(true); } catch (e) { toast(e.message); } }
    else if (a === 'buddy-on') { try { if (d.v === '1') { const st = await api('/api/buddy'); if (!st.installed) { await api('/api/buddy/install', { method: 'POST' }); BD.autoOn = true; BD.job = { msg: 'Getting the desktop orb (about 100 MB, once). It turns on by itself when it’s ready…' }; render(true); return; } } if (d.v === '1') { BD.wait = Date.now(); BD.job = null; } else BD.wait = 0; await api('/api/buddy', { method: 'POST', body: { on: d.v === '1' } }); render(true); if (d.v === '1') for (const ms of [4000, 10000, 20000, 31000]) setTimeout(() => { if (['setup', 'settings'].includes(route()[0])) render(true); }, ms); } catch (e) { toast(e.message); } }
    else if (a === 'pulse-read') { b.disabled = true; const r = await api('/api/projects/' + d.id + '/pulse/read', { method: 'POST' }).catch((e) => ({ error: e.message })); if (r.error) toast(r.error); render(true); }
    else if (a === 'pulse-newkey') { if (!await confirmBox('Make a new key? The old one stops working, so you’ll need to update MILO_PULSE_KEY on the host.')) return; const r = await api('/api/projects/' + d.id + '/pulse', { method: 'POST', body: { newKey: true } }); PL.key = r.key; PL.pid = d.id; render(true); }
    else if (a === 'pulse-off') { if (!await confirmBox('Switch off Milo Pulse for this project? Milo stops reading its numbers.')) return; await api('/api/projects/' + d.id + '/pulse', { method: 'DELETE' }); PL.key = ''; render(true); }
    else if (a === 'pulse-stripe-off') { await api('/api/projects/' + d.id + '/pulse/stripe', { method: 'POST', body: { key: '' } }); render(true); }
    else if (a === 'copy-text') { try { await navigator.clipboard.writeText(d.v); toast('Copied.'); } catch { toast('Select it and copy.'); } }
    else if (a === 'pwa-install') { if (PWA.prompt) { PWA.prompt.prompt(); try { await PWA.prompt.userChoice; } catch {} PWA.prompt = null; render(true); } }
    else if (a === 'mic-test') micTest();
    else if (a === 'key-how') keyHowModal(d.v);
    else if (a === 'help-jump') { const el = document.getElementById(d.v); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (a === 'sugg-use') { const t = document.getElementById('cbIn') || document.querySelector('textarea.cbin'); if (t) { t.value = d.v; t.focus(); t.dispatchEvent(new Event('input', { bubbles: true })); } }
    else if (a === 'pod-sugg') { const t = document.getElementById('podIn'); const s2 = document.getElementById('podSug'); if (t && s2) { t.value = s2.textContent.replace(/^\S+\s/, ''); t.focus(); } }
    else if (a === 'page-refresh') { b.classList.add('spinning'); S.cache = {}; ST.scan = null; try { await render(true); } catch {} setTimeout(() => { const x = document.querySelector('[data-act="page-refresh"]'); if (x) x.classList.remove('spinning'); }, 500); toast('Refreshed.'); }
    else if (a === 'hw-unload') { b.disabled = true; const r = await api('/api/hardware/unload', { method: 'POST', body: { model: d.v } }).catch((e) => ({ error: e.message })); toast(r.error || 'Freed up. It loads again the next time you use it.'); render(true); }
    else if (a === 'dev-forget') { try { await api('/api/relay/device/forget', { method: 'POST', body: { id: d.v } }); } catch (e) { toast(e.message); } render(true); }
    else if (a === 'key-go') { const u = d.v === 'google' ? 'https://aistudio.google.com/apikey' : (KEY_HOW[d.v] || [])[1]; keyHowModal(d.v); if (u) { try { window.open(u, '_blank', 'noopener'); } catch {} } }
    else if (a === 'mini-bring') miniBringModal();
    else if (a === 'mini-bring-copy') { try { await navigator.clipboard.writeText(MINI_BRING); toast('Copied. Paste it into your bot and send it.'); } catch { toast('Couldn’t copy. Select the text and copy it yourself.'); } }
    else if (a === 'run-stop') { hushAll(); if (d.id) { try { await api(`/api/runs/${d.id}/stop`, { method: 'POST' }); } catch {} } toast('Stopped.'); render(true); }
    else if (a === 'say-stop') hushAll();
    else if (a === 'voice-try') speakHere('Hi, I’m ' + sysName() + '. This is how I’ll sound when I talk to you.');
    else if (a === 'mg') { if (d.step === 'project' && !await confirmBox('Make the project? Milo copies the files into your Milo folder; the original stays as it is.')) return; b.disabled = true; try { const rr = await api('/api/migrate/' + d.id + '/' + d.step, { method: 'POST', body: d.skip ? { skip: true } : {} }); if (d.step === 'find' && rr) { MG.more = d.id; toast(`Found ${String(rr.file || '').split(/[\\/]/).pop()} and filed ${rr.placed} files.`); } } catch (e) { if (e.data && e.data.big) { if (confirm(e.message)) { try { await api('/api/migrate/' + d.id + '/project', { method: 'POST', body: { big: true } }); } catch (e2) { toast(e2.message); } } } else toast(e.message); } render(true); }
    else if (a === 'mg-more-done') { MG.more = ''; render(true); }
    else if (a === 'mg-copy') { const pre = b.parentElement.querySelector('pre'); try { await navigator.clipboard.writeText(pre.textContent); toast('Copied. Paste it into the old chat.'); } catch { toast('Select the text and copy it.'); } }
    else if (a === 'mg-del') { if (!await confirmBox('Take this project off the list? Nothing is deleted: any project already made stays in Milo.')) return; await api('/api/migrate/' + d.id, { method: 'DELETE' }); render(true); }
    else if (a === 'mg-add-found') { const f = (MG.found || []).filter((x) => !x.queued)[+d.i]; try { await api('/api/migrate', { method: 'POST', body: { kind: 'local', path: f.path, name: f.name, tools: f.tools } }); f.queued = true; toast(`Added ${f.name}.`); render(true); } catch (e) { toast(e.message); } }
    else if (a === 'mg-gh-keep') { b.disabled = true; try { await api('/api/migrate/' + d.id + '/github', { method: 'POST', body: { keep: true } }); } catch (e) { toast(e.message); } render(true); }
    else if (a === 'cloud-preset') { CL.preset = d.v; render(true); }
    else if (a === 'cloud-del') { if (!await confirmBox('Remove this cloud AI from Milo? The server itself keeps running until you stop it on the provider’s site.')) return; await api('/api/cloud/' + d.id, { method: 'DELETE' }); S.cache.eng = null; render(true); }
    else if (a === 'upd-later') { UP.hide = UP.s.latest; try { localStorage.setItem('milo-upd-hide', UP.hide); } catch {} updPaint(); }
    else if (a === 'upd-notes') modal(`<h2 class="h2">What’s new in Milo ${h(UP.s.latest)}</h2>${updNotesHtml(UP.s)}<p class="muted small">Your projects, chats, keys and settings stay as they are. Milo backs up the current version first, so you can go back.</p><div class="row" style="justify-content:flex-end;gap:8px"><button class="btn2" data-act="modal-close">Close</button><button class="btn" data-act="upd-go">Update now</button></div>`);
    else if (a === 'upd-go') { closeModal(); await updStart(); }
    else if (a === 'upd-auto') { const on = b.dataset.v === '1'; try { await api('/api/update/auto', { method: 'POST', body: { on, when: (UP.s && UP.s.auto && UP.s.auto.when) || 'free' } }); UP.s = await api('/api/update'); toast(on ? 'Milo will update itself when nothing is running.' : 'Milo will ask before updating.'); render(true); } catch (e) { toast(e.message); } }
    else if (a === 'upd-check') { b.disabled = true; try { UP.s = { ...(UP.s || {}), ...(await api('/api/update/check', { method: 'POST' })) }; UP.hide = ''; toast(UP.s.latest ? `Milo ${UP.s.latest} is ready.` : UP.s.error ? UP.s.error : 'You have the newest version.'); render(true); } catch (e) { toast(e.message); } }
    else if (a === 'upd-back') { if (!await confirmBox('Go back to the version you had before the last update? Milo restarts.')) return; try { await api('/api/update/rollback', { method: 'POST' }); UP.s = { ...(UP.s || {}), busy: true, step: 'Going back…' }; updPaint(); setTimeout(updWaitBack, 2500); } catch (e) { toast(e.message); } }
    else if (a === 'local-pull' || a === 'local-team') { b.disabled = true; try { await api(a === 'local-pull' ? '/api/local/pull' : '/api/local/team', { method: 'POST', body: a === 'local-pull' ? { model: d.v } : { id: d.v } }); ST.job = { step: 'check', msg: 'Checking this computer…' }; render(true); } catch (e) { toast(e.message); b.disabled = false; } }
    else if (a === 'starter-pick') { ST.pick = d.v; starterPaint(); }
    else if (a === 'scan-open') scanModal();
    else if (a === 'scan-go') { await api('/api/agents/scan', { method: 'POST' }); scanModal(); }
    else if (a === 'scan-stop') { await api('/api/agents/scan', { method: 'POST', body: { stop: true } }); scanModal(); }
    else if (a === 'scan-use') { const paths = [...document.querySelectorAll('#mdl input[data-scan]:checked')].map((x) => x.value); if (!paths.length) { toast('Tick the ones to use.'); return; } b.disabled = true; S.cache.eng = await api('/api/agents/use', { method: 'POST', body: { paths } }); S.cache.engAt = Date.now(); closeModal(); orbAlert('done', 'Milo can use those AIs now. Connect each one in Settings › Engines if it asks you to sign in.', 'settings/engines'); render(); }
    else if (a === 'eng-refresh') { b.disabled = true; b.textContent = 'Checking…'; S.cache.eng = await api('/api/engines/refresh', { method: 'POST' }); S.cache.engAt = Date.now(); const n = ['claude', 'codex', 'gemini', 'agy'].filter((k) => S.cache.eng.cli[k] && S.cache.eng.cli[k].installed).length; toast(n ? `Checked: ${n} AI agent${n === 1 ? '' : 's'} on this computer.` : 'Checked: none of these are on this computer yet. Press Connect to add one.'); render(true); }
    else if (a === 'key-refresh') { await api(`/api/vault/${d.id}/refresh`, { method: 'POST' }); toast('Model list updated.'); render(true); }
    else if (a === 'key-del') { if (!await confirmBox('Disconnect this key? It will be deleted from this computer.')) return; await api('/api/vault/' + d.id, { method: 'DELETE' }); S.cache.eng = null; render(true); }
    else if (a === 'tool-install') { if (b.dataset.su) S.suConnect = d.v; const r = await api('/api/install/' + d.v, { method: 'POST' }); if (r.opened) toast('Opened the download page.'); else { toast('Installing\u2026 you can keep using ' + sysName() + '.'); pollInstall(); } render(true); }
    else if (a === 'cg-open-cli') { closeModal(); cgOpen(d.v, true); }
    else if (a === 'tool-login') { if (['claude', 'codex', 'grok', 'gemini', 'agy', 'gh'].includes(d.v)) { cgOpen(d.v); return; } const r = await api(`/api/install/${d.v}/login`, { method: 'POST' }); toast(r.note || 'A sign-in window opened.'); }
    else if (a === 'repo-install') { b.disabled = true; await api('/api/repos/install', { method: 'POST', body: { full: d.v } }); toast('Downloading ' + d.v + '\u2026'); render(true); }
    else if (a === 'repo-remove') { if (!await confirmBox(`Remove ${d.v}? This deletes ${sysName()}\u2019s copy. It stays on your list so you can install it again.`)) return; await api('/api/repos/uninstall', { method: 'POST', body: { full: d.v } }); render(true); }
    else if (a === 'repo-forget') { if (!await confirmBox(`Take ${d.v} off your list${''}? Its downloaded copy is deleted too.`)) return; await api('/api/repos/forget', { method: 'POST', body: { full: d.v } }); render(true); }
    else if (a === 'tab-new') { ev.preventDefault(); const name = ''; const r = await api('/api/boards', { method: 'POST', body: { name, icon: '\u25c6' } }); await loadBoards(); go('tab/' + r.id); }
    else if (a === 'tab-edit') { S.tabEdit = !S.tabEdit; render(true); }
    else if (a === 'tab-del') { if (!await confirmBox(`Delete the board "${S.board.name}" and everything on it?`)) return; await api('/api/boards/' + S.board.id, { method: 'DELETE' }); S.tabEdit = false; await loadBoards(); go('home'); }
    else if (a === 'w-add') { try { S.cache.projList = (await api('/api/projects')).projects; } catch {} S.wEdit = { type: 'stat', size: 's', cfg: {} }; render(true); }
    else if (a === 'w-edit') { try { S.cache.projList = (await api('/api/projects')).projects; } catch {} S.wEdit = JSON.parse(JSON.stringify(S.board.widgets.find((x) => x.id === d.w))); render(true); }
    else if (a === 'w-cancel') { S.wEdit = null; render(true); }
    else if (a === 'w-del') { if (!await confirmBox('Remove this widget?')) return; await saveWidgets(S.board.widgets.filter((x) => x.id !== d.w)); render(true); }
    else if (a === 'w-move') { const ws = [...S.board.widgets]; const i = ws.findIndex((x) => x.id === d.w); const j = i + Number(d.v); if (j < 0 || j >= ws.length) return; [ws[i], ws[j]] = [ws[j], ws[i]]; await saveWidgets(ws); render(true); }
    else if (a === 'w-size') { const ws = S.board.widgets.map((x) => x.id === d.w ? { ...x, size: { s: 'm', m: 'l', l: 's' }[x.size] } : x); await saveWidgets(ws); render(true); }
    else if (a === 'w-check') { const ws = S.board.widgets.map((x) => x.id === d.w ? { ...x, cfg: { ...x.cfg, items: x.cfg.items.map((it, k) => k === Number(d.k) ? { ...it, done: b.checked } : it) } } : x); S.board.widgets = ws; await saveWidgets(ws); }
    else if (a === 'w-report') { await api(`/api/boards/${S.board.id}/report/${d.w}`, { method: 'POST' }); toast('Writing the report\u2026'); render(true); }
    else if (a === 'repo-cat') { S.repoCat = d.v; document.querySelectorAll('[data-act=repo-cat]').forEach((x) => x.classList.toggle('on', x === b)); filterRepos(); }
    else if (a === 'repo-track') { await api('/api/repos', { method: 'POST', body: { repo: d.v } }); toast('Marked as in use.'); render(true); }
    else if (a === 'repo-open') { await api('/api/repos/open', { method: 'POST', body: { full: d.v } }); }
    else if (a === 'repo-clone') {
      const sel = document.getElementById('cloneParent'); const opts = sel ? [...sel.options].map((o) => o.value) : [];
      if (!opts.length) { toast('Add a read & write folder first (Settings \u203a Files & folders).'); return; }
      const chosen = opts.length === 1 ? opts[0] : await askText('Download into which folder?', '', opts);
      if (!chosen) return;
      b.disabled = true; toast('Downloading ' + d.v + '\u2026');
      const r = await api('/api/repos/mine/clone', { method: 'POST', body: { full: d.v, parent: chosen } }); toast('Ready. It\u2019s a project now.'); go('project/' + r.id);
    }
    else if (a === 'custom-add') { await api('/api/engines/custom', { method: 'POST', body: { name: d.n, template: d.v } }); S.cache.eng = null; toast(`${d.n} added.`); render(true); }
    else if (a === 'custom-del') { if (!await confirmBox('Remove this engine? Tasks that use it will need another engine.')) return; await api('/api/engines/custom/' + d.id, { method: 'DELETE' }); S.cache.eng = null; render(true); }
    else if (a === 'control-on') { if (d.v === '1' && !await confirmBox('Turn on computer control? Tasks you allow will be able to use the screen, mouse and keyboard on this computer.')) return; await api('/api/control', { method: 'POST', body: { enabled: d.v === '1' } }); S.cache.eng = null; render(true); }
    else if (a === 'control-setup') { await api('/api/control/setup', { method: 'POST' }); toast('Installing. This takes a minute.'); render(true); const tick = setInterval(async () => { if (route()[1] !== 'control') return clearInterval(tick); const c = await api('/api/control'); if (!c.busy) { clearInterval(tick); S.cache.eng = null; } render(true); }, 2500); }
    else if (a === 'pull') { b.disabled = true; await api('/api/local/pull', { method: 'POST', body: { model: d.v } }); toast('Download started. You can keep using the app.'); }
    else if (a === 'folder-del') { await api('/api/folders/' + d.id, { method: 'DELETE' }); render(true); }
    else if (a === 'look' || a === 'look-mode') { const pr = { ...(S.user.prefs || {}) }; if (a === 'look') pr.look = d.v; else pr.mode = d.v; if (!pr.mode) pr.mode = 'day'; setLook(pr.look || 'milo', pr.mode); const r = await api('/api/profile', { method: 'POST', body: { prefs: { look: pr.look || 'milo', mode: pr.mode } } }); S.user = r.user; render(true); }
    else if (a === 'theme') { setTheme(d.v); const r = await api('/api/profile', { method: 'POST', body: { prefs: { theme: d.v } } }); S.user = r.user; render(true); }
    else if (a === 'guard') { await api('/api/admin/settings', { method: 'POST', body: { guard: { [d.k]: d.v === '1' } } }); render(true); }
    else if (a === 'feature') { await api('/api/admin/settings', { method: 'POST', body: { features: { [d.k]: d.v === '1' } } }); S.meta.features[d.k] = d.v === '1'; render(true); }
    else if (a === 'delete-account') { if (!await confirmBox('Delete your account? This can’t be undone. Your project folders stay on your computer.')) return; await api('/api/account', { method: 'DELETE' }); S.user = null; location.hash = '/'; boot(); }
    else if (a === 'admin-reg') { await api('/api/admin/settings', { method: 'POST', body: { registration: d.v } }); S.meta.registration = d.v; render(true); }
    else if (a === 'admin-invite') { const r = await api('/api/admin/invites', { method: 'POST', body: {} }); toast('Invite code: ' + r.code); render(true); }
    else if (a === 'admin-uninvite') { await api('/api/admin/invites/' + d.v, { method: 'DELETE' }); render(true); }
    else if (a === 'admin-disable') { await api('/api/admin/users/' + d.id, { method: 'PATCH', body: { disabled: d.v === '1' } }); render(true); }
    else if (a === 'admin-remove') { if (!await confirmBox('Remove this user? Their keys and chats are deleted. Their project folders stay on this computer.')) return; await api('/api/admin/users/' + d.id, { method: 'DELETE' }); render(true); }
    else if (a === 'admin-open-data') { await api('/api/admin/open-data', { method: 'POST' }); }
  } catch (e) { toast(e.message); }
});

document.addEventListener('input', (ev) => { if (ev.target.closest && ev.target.closest('[data-tt-meter]')) ttMeter(); });
document.addEventListener('toggle', (e) => { if (e.target && e.target.matches && e.target.matches('[data-ahbox]')) S.ahOpen = e.target.open; }, true);
document.addEventListener('change', async (ev) => {
  const el = ev.target; const k = el.dataset.change; if (!k) return;
  try {
    if (k === 'cw-send') { if (!el.value) return; await api(`/api/cowork/share/${el.dataset.id}/send`, { method: 'POST', body: { friend: el.value } }); toast('Sent.'); el.value = ''; return; }
    if (k === 'upd-channel') { try { UP.s = await api('/api/update/channel', { method: 'POST', body: { channel: el.value } }); UP.s = await api('/api/update'); toast(el.value === 'beta' ? 'You’ll get new versions as soon as they’re out.' : 'You’ll get new versions once they’ve been tried.'); render(true); } catch (e) { toast(e.message); } return; }
    if (k === 'upd-auto-when') { await api('/api/update/auto', { method: 'POST', body: { on: true, when: el.value } }); UP.s = await api('/api/update'); toast(el.value === 'night' ? 'Milo will update itself overnight.' : 'Milo will update itself when it’s free.'); render(true); return; }
    if (k === 'vision-engine') { const r = await api('/api/profile', { method: 'POST', body: { prefs: { orbEngine: el.value } } }); S.user = r.user; toast('Saved. The orb uses it from now on.'); render(true); return; }
    if (k === 'tts-voice') { const r = await api('/api/profile', { method: 'POST', body: { prefs: { ttsVoice: el.value } } }); S.user = r.user; speakHere('Hi, this is how I sound.'); return; }
    if (k === 'voice-name') { voiceSave({ name: el.value }); speakHere('Hi, this is how I sound.'); return; }
    if (k === 'voice-rate') { voiceSave({ rate: Number(el.value) }); api('/api/profile', { method: 'POST', body: { prefs: { ttsSpeed: Number(el.value) } } }).then((r) => { if (r && r.user) S.user = r.user; speakHere('This is my new speed.'); }).catch(() => {}); const o = document.getElementById('vRateV'); if (o) o.textContent = Number(el.value).toFixed(2) + '×'; return; }
    if (k === 'lang') { OBL = ''; const r = await api('/api/profile', { method: 'POST', body: { prefs: { lang: el.value } } }); S.user = r.user; I18N.set(el.value); if (S.ob && !S.user.onboarded) renderOnboarding(); else render(true); toast(el.value === 'en' ? 'Language: English' : 'Milo is switching language. The first time takes a moment.'); return; }
    if (k === 'new-engine') { setNewEngine(el.value); toast(`New chats use ${ENG[el.value] || el.value}.`); return; }
    if (k === 'cmd-engine') { setNewEngine(el.value); return; }
    if (k === 'trig-ui') { const f = el.form; f.dataset.t = f.type.value; f.dataset.e = f.every.value; return; }
    if (k === 'ptab') { if (el.value) go(`project/${el.dataset.id}/${el.value}`); return; }
    if (k === 'br-upload') { const file = el.files && el.files[0]; if (!file) return; const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(file); }); try { await api(`/api/projects/${el.dataset.id}/brand/logo`, { method: 'POST', body: { data } }); toast('Logo added.'); await sideRefresh(); render(true); } catch (e) { toast(e.message); } return; }
    if (k === 'chat-engine') { await api('/api/chats/' + el.dataset.id, { method: 'PATCH', body: { engine: el.value } }); render(true); }
    else if (k === 'chat-project') { await api('/api/chats/' + el.dataset.id, { method: 'PATCH', body: { projectId: el.value } }); render(true); }
    else if (k === 'folder-access') { await api('/api/folders/' + el.dataset.id, { method: 'PATCH', body: { access: el.value } }); toast('Access updated.'); }
    else if (k === 'guard-max') { await api('/api/admin/settings', { method: 'POST', body: { guard: { maxParallel: Number(el.value) } } }); toast('Saved.'); }
    else if (k === 'guard-cpm') { await api('/api/admin/settings', { method: 'POST', body: { guard: { claudePermissionMode: el.value } } }); toast('Saved.'); }
    else if (k === 'w-type') { S.wEdit = { type: el.value, size: ['chart', 'report'].includes(el.value) ? 'm' : 's', cfg: {}, title: (document.getElementById('wti') || {}).value || '' }; render(true); }
    else if (k === 'tab-name' || k === 'tab-icon') { await api('/api/boards/' + S.board.id, { method: 'PATCH', body: k === 'tab-name' ? { name: el.value } : { icon: el.value } }); await loadBoards(); render(true); }
    else if (k === 'key-model') { await api(`/api/vault/${el.dataset.id}/default`, { method: 'POST', body: { model: el.value } }); S.cache.eng = null; toast('Model saved.'); }
    else if (k === 'task-engine') { const e = ((S.cache.eng || {}).list || []).find((x) => x.id === el.value); const n = document.getElementById('engNote'); if (n) n.textContent = engNote(e); const w = document.getElementById('ctlWrap'); if (w) { w.style.display = e && e.canControl ? '' : 'none'; if (!(e && e.canControl)) w.querySelector('input').checked = false; } }
    else if (k === 'guard-ga') { await api('/api/admin/settings', { method: 'POST', body: { guard: { geminiApproval: el.value } } }); toast('Saved.'); }
    else if (k === 'guard-cs') { await api('/api/admin/settings', { method: 'POST', body: { guard: { codexSandbox: el.value } } }); toast('Saved.'); }
    else if (k === 'admin-role') { await api('/api/admin/users/' + el.dataset.id, { method: 'PATCH', body: { role: el.value } }); toast('Role updated.'); render(true); }
  } catch (e) { toast(e.message); render(true); }
});

window.confirmBox = (...a) => confirmBox(...a);
// Milo's own yes/no pop-up (in place of the plain system box). Resolves true or false.
function confirmBox(text, opts = {}) {
  return new Promise((done) => {
    const danger = /\b(delete|remove|erase|wipe|turn off|stop|forget|disconnect|replace)\b/i.test(text);
    const yes = opts.yes || (/^update/i.test(text) ? 'Update' : danger ? 'Yes, do it' : 'OK');
    const [first, ...rest] = String(text).split(/(?<=[.?!])\s+/);
    modal(`<div class="cf-head">${orb(40, 'mini')}<h2 class="h2" style="margin:0">${h(opts.title || first)}</h2></div>
      ${opts.title ? `<p class="cf-body" style="white-space:pre-wrap;max-height:50vh;overflow:auto">${h(text)}</p>` : rest.length ? `<p class="cf-body">${h(rest.join(' '))}</p>` : ''}
      <div class="row" style="gap:8px;justify-content:flex-end"><button class="btn2" data-act="modal-close">${h(opts.no || 'Cancel')}</button><button class="btn${danger ? ' danger' : ''}" id="cfYes">${h(yes)}</button></div>`);
    const d = document.getElementById('mdl'); d.classList.add('cf'); let val = false;
    const y = document.getElementById('cfYes'); y.addEventListener('click', () => { val = true; closeModal(); }); setTimeout(() => y.focus(), 30);
    d.addEventListener('close', () => done(val));
  });
}
// Asks for a bit of text in Milo's own pop-up (the browser's built-in prompt doesn't exist in Milo's app window).
function askText(title, def = '', choices) {
  return new Promise((done) => {
    modal(`<h2 class="h2" style="margin:0">${h(title)}</h2>${choices ? `<select id="askV" class="inp">${choices.map((c, i) => `<option value="${i}">${h(c)}</option>`).join('')}</select>` : `<input id="askV" class="inp" value="${h(def)}" autocomplete="off">`}
      <div class="row" style="gap:8px;justify-content:flex-end"><button class="btn2" data-act="modal-close">Cancel</button><button class="btn" id="askOk">OK</button></div>`);
    const d = document.getElementById('mdl'), inp = document.getElementById('askV'); let val = null;
    const ok = () => { val = choices ? choices[Number(inp.value)] : inp.value; closeModal(); };
    document.getElementById('askOk').addEventListener('click', ok);
    if (!choices) { inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } }); setTimeout(() => { inp.focus(); inp.select(); }, 30); }
    d.addEventListener('close', () => done(val));
  });
}
// A simple pop-up panel (Esc or Close to dismiss).
// Add a computer: the code to type on the new computer, then Allow when it asks to join (lib/pair.js).
let PAIRT = 0;
function pairHost() {
  modal(`<div id="pairBox" class="col" style="gap:12px"><span class="muted small">Getting a code…</span></div>`);
  const d = document.getElementById('mdl'); if (d) d.addEventListener('close', () => { clearInterval(PAIRT); api('/api/pair').then((x) => { if (x.state !== 'done') api('/api/pair', { method: 'DELETE' }).catch(() => {}); }).catch(() => {}); });
  clearInterval(PAIRT); PAIRT = setInterval(() => { if (!document.getElementById('pairBox')) { clearInterval(PAIRT); return; } pairHostDraw(); }, 1500);
  pairHostDraw();
}
async function pairHostDraw() {
  const box = document.getElementById('pairBox'); if (!box) return;
  let x; try { x = await api('/api/pair'); } catch { return; }
  const key = x.state + (x.guest ? x.guest.name : ''); if (box.dataset.k === key && x.state !== 'waiting') return; box.dataset.k = key;
  const nm = x.guest ? `<b>${h(x.guest.name)}</b>${x.guest.os ? ` (${h(x.guest.os)})` : ''}` : 'The computer';
  box.innerHTML = x.state === 'waiting' ? `<span class="lb okc">ADD A COMPUTER</span><span class="hd" style="font-size:20px">Type this code on the new computer</span>
      <div class="paircode mono" aria-label="Code">${h(x.code)}</div>
      <ol class="small" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px"><li>On the new computer, download Milo from the website and open it.</li><li>Choose <b>Connect to my Milo</b> and type this code.</li><li>Come back here and press <b>Allow</b>.</li></ol>
      <span class="muted small">Works for ${x.minutesLeft} more minute${x.minutesLeft === 1 ? '' : 's'}. Anyone with the code can only ask to join; nothing is shared until you press Allow.</span>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn2 sm" data-act="modal-close">Cancel</button><button type="button" class="link small" data-act="pair-folder">No internet on it? Use a USB drive instead</button></div>`
    : x.state === 'asking' ? `<span class="lb" style="color:var(--amber)">A COMPUTER WANTS TO JOIN</span><span class="hd" style="font-size:20px">${nm} wants to join your Milo</span>
      <span class="small">It gets your account (same email and password), your AI keys and settings. Then it sets itself up: its own Milo folder, AI brain and hardware. Only allow a computer you’re setting up right now.</span>
      <div class="row" style="gap:8px"><button class="btn" data-act="pair-allow">Allow</button><button class="btn2" data-act="pair-deny">Don’t allow</button></div>`
    : x.state === 'sending' ? `<span class="muted small">Sending…</span>`
    : x.state === 'done' ? `<span class="lb okc">CONNECTED</span><span class="hd" style="font-size:20px">${nm} is now part of your Milo</span><span class="small">On it, sign in with your usual email and password. Setup there makes its Milo folder and AI brain.</span><button class="btn sm" data-act="modal-close">Done</button>`
    : x.state === 'refused' ? `<span class="small">Not allowed. Nothing was shared.</span><button class="btn2 sm" data-act="modal-close">Close</button>`
    : `<span class="small">The code ran out. Press Add a computer again for a new one.</span><button class="btn2 sm" data-act="modal-close">Close</button>`;
}

function modal(html) {
  closeModal();
  const d = document.createElement('dialog'); d.id = 'mdl'; d.className = 'pn mdl'; d.innerHTML = `<div class="col" style="gap:14px">${html}</div>`;
  d.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && b.dataset.act === 'modal-close') closeModal(); else if (e.target === d) closeModal(); });
  d.addEventListener('close', () => d.remove());
  document.body.appendChild(d); d.showModal();
}
function closeModal() { const d = document.getElementById('mdl'); if (d) { try { d.close(); } catch {} d.remove(); } }

// ---------- voice input (browser speech recognition, where available) ----------
// ---------- the walkthrough: a spotlight on each part of Milo, short and to the point ----------
const TOURS = {
  app: [
    { title: 'A one-minute tour', text: 'Here’s everything in Milo. Skip any time, and ask the orb about anything later.' },
    { sel: '.sbnew .sbchat', route: 'home', title: 'Chats', text: 'Talk to any of your AIs. Pick which one in the message box. Every chat is kept in the sidebar.' },
    { sel: '.navlist a[href="#/projects"]', title: 'Projects', text: 'A project is a folder on your computer with its own board. Drag out steps, give each step an AI, add a checker that sends work back until it’s right, and Milo runs it all. Bring projects in from ChatGPT, Claude or Gemini from here too.' },
    { sel: '.navlist a[href="#/automations"]', title: 'Automations', text: 'A small team of AIs that does a job on its own: on a schedule, when files land in a folder, or when you press Run. Pick a starter, check the steps, done.' },
    { sel: '.navlist a[href="#/pods"]', title: 'Pods', text: 'Personal On-Demand Software. Describe a game, a tool, a calculator or a dashboard, and an AI builds it right here. Say what to change and it changes it.' },
    { sel: '.navlist a[href="#/cowork"]', title: 'Cowork', text: 'Share projects, automations and Pods with people who use Milo. Add them to your Crew once, then send a copy or share it live so they can view, comment or edit.' },
    { sel: '.navlist a[href="#/brains"]', title: 'Brains', text: 'Libraries that live on your computer: GitHub repos, websites, manuals, your own folders. Milo searches them every time you chat, even offline.' },
    { sel: '.navlist a[href="#/minis"]', title: 'Milo Minis', text: 'Little Milos for one job, each with its own instructions and files. They can run on a schedule and belong to a project.' },
    { sel: '.navlist a[href="#/studio"]', title: 'Studio', text: 'Deep research, hand-off jobs, photo finder, meeting notes, photo and video tools.' },
    { sel: '.navlist a[href="#/thinktank"]', title: 'Think Tank', text: 'Send an idea, a chat or a whole project to several AIs at once. They pressure-test it and you get one clear report.' },
    { sel: '.nmorebtn', title: 'More', text: 'Workers: what every AI is doing right now. Reports: finished work. Usage: what you’ve spent. Playbook: which AI is best at what. Suggestions: send ideas or problems.' },
    { sel: 'main .h1', route: 'workers', title: 'Workers', text: 'What every AI is doing right now, and everything it did. Stop a job here, or open one to see its whole log.' },
    { sel: 'main .h1', route: 'reports', title: 'Reports', text: 'Finished work from your projects and automations, all in one place.' },
    { sel: 'main .h1', route: 'usage', title: 'Usage', text: 'Which AI did the work, how much of each plan you’ve used and when it resets, and time spent on each project.' },
    { sel: 'main .h1', route: 'hardware', title: 'Hardware', text: 'How hard this computer is working right now: processor, memory, graphics card and disk, and which of Milo’s own AIs are loaded. Free one up with a click.' },
    { sel: 'main .h1', route: 'playbook', title: 'Playbook', text: 'Which AI Milo picks for each kind of job, a report card for each AI, and your connectors and devices.' },
    { sel: 'main .h1', route: 'suggestions', title: 'Suggestions and problems', text: 'Anything that failed shows here with a plain fix. Send an idea or a bug straight to the people who make Milo.' },
    { sel: '.sbnew .sbchat', route: 'home', title: 'Back home', text: 'All of these are in the menu under More. Next: a few handy buttons at the top.' },
    { sel: '.sbboards', title: 'Boards', text: 'Your own pages for notes, numbers and tools. Press + to make one.' },
    { sel: '#sbChats', title: 'Recent chats', text: 'Newest first, and it scrolls on its own. Press ⋯ on a chat to pin it, rename it or put it in a project.' },
    { sel: '.topbar [data-act=search]', title: 'Search', text: 'Find any chat, project, Mini or setting. Shortcut: Ctrl+K.' },
    { sel: '.topbar [data-act=newtab]', title: 'Tabs', text: 'Open more Milo screens, like browser tabs.' },
    { sel: '.topbar [data-act=browser]', title: 'Web browser', text: 'A browser inside Milo. Press “Ask Milo about this page”, or “Let Milo do it” to hand over a job.' },
    { sel: '#miloHelper .mh-orb', title: 'Your Milo orb', text: 'Ask it anything about Milo, any time, even offline. Type or say commands too: “check for updates”, “run a diagnostic”, “restart Milo”, “quit”. It also taps you when something needs you.' },
    { sel: '.topbar .updico', title: 'Updates', text: 'When a new version is ready, this icon shows up here and in the orb. You can also let Milo update itself when it’s free (Settings › Updates & system).' },
    { sel: '.sbfoot .sbset', title: 'Settings', text: 'Want a 20-second look at Settings?', end: true }
  ],
  project: [
    { sel: '.phero', title: 'Your project', text: 'Everything about this project in one place. It takes on the project’s brand once you add one.' },
    { sel: '.pteam', title: 'The AI team', text: 'Every AI working on this project and what it does. The bar shows how much room each has left: local models have no limit, plans fill up, API keys show money spent.' },
    { sel: '#wf', title: 'The workflow board', text: 'Each card is a step done by one AI. Drag from a card’s dot to the next card to connect them. Click a card to pick its AI, turn on a swarm, or add an audit loop: a checker AI that sends it back until it’s right.' },
    { sel: '.ptab[href$="/develop"]', title: 'Develop', text: 'Optional extras when you want them: a brand kit, logo, marketing plan, pitch deck, content, Minis for this project, things on a schedule, and ready-made AI teams.' },
    { sel: '.ptab-more', title: 'More', text: 'The steps as a list, reports, schedules, handoffs, runs, GitHub and sync. Ask the orb about any of it.' }
  ],
  settings: [
    { sel: '.setnav', route: 'settings/account', title: 'Settings', text: 'Every section is listed on the left and stays put while you scroll. Here’s each one in a sentence.' },
    { sel: '.setbody', route: 'settings/account', title: 'Account', text: 'Your name, which AI Milo uses by default, how long its answers are, and your password.' },
    { sel: '.setbody', route: 'settings/look', title: 'Appearance', text: 'Change how Milo looks: the sci-fi look or Classic (clean, like ChatGPT and Claude), day or night, colours and text size. Ctrl + and Ctrl − zoom too.' },
    { sel: '.setbody', route: 'settings/orb', title: 'Orb', text: 'The orb’s sound (pick one or upload your own) and the orb that floats over every app on your computer.' },
    { sel: '.setbody', route: 'settings/voice', title: 'Milo’s voice', text: 'How Milo sounds and its language. Turn on “Hey Milo” here to wake the orb with your voice.' },
    { sel: '.setbody', route: 'settings/alerts', title: 'Notifications', text: 'What Milo taps you about, phone notifications, and the morning brief.' },
    { sel: '.setbody', route: 'settings/memory', title: 'Memory', text: 'What Milo knows about you, so you don’t repeat yourself. Add things, fix them, or delete them.' },
    { sel: '.setbody', route: 'settings/engines', title: 'Engines: your AIs', text: 'Connect Claude Code, Codex, Gemini, Copilot and more with one click, paste any API key, or press “Find AIs on this computer”.' },
    { sel: '.setbody', route: 'settings/local', title: 'Local models', text: 'Free AI that runs on your own computer. Private, no account, no limits. Milo picks one that fits your graphics card.' },
    { sel: '.setbody', route: 'settings/connectors', title: 'Connectors (plug-ins)', text: 'Plug apps into your AIs: Gmail, Calendar, Slack, Notion, Higgsfield, Tripo, Blender and 100+ more. Ask the bar at the top if you’re not sure which.' },
    { sel: '.setbody', route: 'settings/repos', title: 'GitHub repos', text: 'Open-source tools Milo can install for you, and your own GitHub projects.' },
    { sel: '.setbody', route: 'settings/web', title: 'Permissions', text: 'What Milo may do: use the web, the microphone, the camera. Nothing happens without your OK.' },
    { sel: '.setbody', route: 'settings/files', title: 'Files & folders', text: 'The only folders Milo can see. Choose read only, or let it make changes.' },
    { sel: '.setbody', route: 'settings/guard', title: 'Guardrails', text: 'Safety limits: spending caps, what always needs your OK, and what Milo must never do.' },
    { sel: '.setbody', route: 'settings/sync', title: 'Sync & devices', text: 'Use Milo on more than one computer, nickname your devices, and keep projects in step.' },
    { sel: '.setbody', route: 'settings/phone', title: 'Phone', text: 'Scan the QR code to put Milo on your phone. It stays connected and signed in until you sign out.' },
    { sel: '.setbody', route: 'settings/admin', title: 'Updates & system', text: 'Updates (the orb tells you when one’s ready), starting with your computer, and keeping it awake.' },
    { sel: '#miloHelper .mh-orb', title: 'That’s it', text: 'Not sure where something is? Ask the orb. It knows all of Milo and can change settings for you.' }
    ]
};
const TR = { on: false, name: '', i: 0 };
// With the simple menu on, the tour skips what's tucked away and shows where to find it instead.
function tourSteps(name) {
  const all = TOURS[name]; if (name !== 'app' || !isSimple()) return all;
  const hidden = /pods|cowork|brains|minis|studio|thinktank|nmorebtn/;
  const out = all.filter((x) => !hidden.test(x.sel || ''));
  const at = out.findIndex((x) => /automations/.test(x.sel || '')) + 1;
  out.splice(at, 0, { sel: '[data-act="simple-off"]', title: 'Show all features', text: 'Milo starts simple. Press this any time to add Pods (build your own apps), Cowork (share with people), Brains (your offline libraries), Milo Minis, Studio, Think Tank and more to the menu.' });
  return out;
}
function tourStart(name) { TR.on = true; TR.name = name; TR.i = 0; HP.open = false; AL.open = false; try { helperDraw(); } catch {} tourShow(); }
function tourEnd() {
  TR.on = false; const el = document.getElementById('tourx'); if (el) el.remove();
  if (TR.name !== 'project') api('/api/profile', { method: 'POST', body: { tourDone: true } }).catch(() => {});
}
const tourEl = (st) => { if (!st.sel) return null; const all = [...document.querySelectorAll(st.sel)].filter((x) => x.offsetParent || x.getClientRects().length); const e = all[st.idx || 0]; if (!e) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? e : null; };
async function trStep(dir) { TR.busy = true; const c = document.querySelector('#tourx .tcard'); if (c) c.classList.add('moving'); try { await tourShow(dir); } finally { TR.busy = false; } }
async function tourShow(dir = 1) {
  const steps = tourSteps(TR.name); if (!TR.on) return;
  if (TR.i < 0) TR.i = 0;
  if (TR.i >= steps.length) return tourEnd();
  const st = steps[TR.i];
  if (st.route && route().join('/') !== st.route) { location.hash = '/' + st.route; await new Promise((z) => setTimeout(z, 700)); }
  if (st.sel === '.nmorebtn' || st.sel === '.sbboards' || st.sel === '#sbChats') { if (SB.collapsed) { SB.collapsed = false; LS.set('sbCollapsed', null); render(true); } }
  let el = null; for (let k = 0; k < (st.route ? 20 : 6) && st.sel && !(el = tourEl(st)); k++) await new Promise((r) => setTimeout(r, 100)); // not on screen soon: skip it (quickly)
  if (st.route && st.route.startsWith('settings/')) { const on = document.querySelector('.setnav a.on'); if (!on || on.getAttribute('href') !== '#/' + st.route) el = null; } // a section this Milo doesn't have
  if (st.sel && !el) { TR.i += dir; return tourShow(dir); } // not on this screen (phone, or the browser outside the Milo app)
  if (el) { const r = el.getBoundingClientRect(); if (r.top < 0 || (r.bottom > innerHeight && r.top > innerHeight * 0.5)) { el.scrollIntoView({ block: r.height > innerHeight * 0.7 ? 'start' : 'center' }); await new Promise((z) => setTimeout(z, 250)); } }
  tourDraw(el);
}
function tourDraw(el) {
  const steps = tourSteps(TR.name); const st = steps[TR.i]; let box = document.getElementById('tourx');
  if (!box) { box = document.createElement('div'); box.id = 'tourx'; document.body.appendChild(box); }
  const n = steps.length;
  box.innerHTML = `<div class="tspot${el ? '' : ' none'}"></div><div class="tcard pn" role="dialog" aria-label="Tour"><span class="lb okc">${TR.name === 'settings' ? 'SETTINGS' : 'TOUR'} · ${TR.i + 1} OF ${n}</span><b class="tct">${h(st.title)}</b><span class="tcx">${h(st.text)}</span>
    <div class="tcb">${st.end || TR.i === n - 1 ? '' : '<button class="link small" data-tour="skip">Skip tour</button>'}<span class="grow"></span>${TR.i ? '<button class="btn2 sm" data-tour="back">Back</button>' : ''}${st.end ? '<button class="btn2 sm" data-tour="done">I’m good</button><button class="btn sm" data-tour="settings">Show me Settings</button>' : `<button class="btn sm" data-tour="next">${TR.i === n - 1 ? 'Done' : 'Next'}</button>`}</div></div>`;
  tourPlace(el);
}
function tourPlace(el) {
  const box = document.getElementById('tourx'); if (!box) return;
  const spot = box.querySelector('.tspot'), card = box.querySelector('.tcard');
  if (!el) { card.style.left = '50%'; card.style.top = '50%'; card.style.transform = 'translate(-50%,-50%)'; return; }
  const r0 = el.getBoundingClientRect(), pad = 6; const r = { left: Math.max(4, r0.left), top: Math.max(4, r0.top), right: Math.min(innerWidth - 4, r0.right), bottom: Math.min(innerHeight - 4, r0.bottom) }; r.width = r.right - r.left; r.height = r.bottom - r.top;
  Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
  const cw = Math.min(340, innerWidth - 24); card.style.width = cw + 'px'; card.style.transform = 'none'; const ch = card.offsetHeight || 170; // measure after the width is set, or a tall card runs off the screen
  let x = r.right + 16, y = r.top;
  if (x + cw > innerWidth - 12) { x = r.left - cw - 16; }
  if (x < 12) { x = Math.max(12, Math.min(innerWidth - cw - 12, r.left)); y = r.bottom + 14; if (y + ch > innerHeight - 12) y = r.top - ch - 14; }
  y = Math.max(12, Math.min(innerHeight - ch - 12, y));
  card.style.left = x + 'px'; card.style.top = y + 'px';
}
addEventListener('resize', () => { if (TR.on) { const st = tourSteps(TR.name)[TR.i]; tourPlace(st && tourEl(st)); } });
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tour]'); if (!b) return;
  const a = b.dataset.tour;
  if ((a === 'next' || a === 'back') && TR.busy) return; // still moving to the last step: one press, one step
  if (a === 'next') { TR.i++; trStep(1); }
  else if (a === 'back') { TR.i--; trStep(-1); }
  else if (a === 'skip' || a === 'done') tourEnd();
  else if (a === 'settings') { TR.name = 'settings'; TR.i = 0; tourShow(1); }
});
document.addEventListener('keydown', (e) => { if (TR.on && e.key === 'Escape') tourEnd(); });

// ---------- "Hey Milo": say it and the orb wakes up (Settings › Milo’s voice) ----------
// Listens on this computer or phone only while the setting is on. Uses the browser's speech recognition when it
// works, otherwise Milo's own ears (from Milo's voice, on this computer): short bits of speech are turned into
// text here, and only "Hey Milo…" does anything. Nothing is recorded or kept.
const WK = { on: false, rec: null, stream: null, ctx: null, node: null, srBroken: false, armed: 0, busy: false, told: false, speak: false };
const WAKE_RE = /\b(hey|hi|okay|ok|yo)\s*,?\s*(milo|mylo|my low|mi lo|milow|meelo|mylow)\b[\s,.:!?]*/i;
const wakeWanted = () => !!(S.user && (S.user.prefs || {}).heyMilo) && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
function wakeSync() { if (wakeWanted()) wakeStart(); else wakeStop(); }
function wakeStop() {
  WK.on = false; try { WK.rec && WK.rec.stop(); } catch {} WK.rec = null;
  try { WK.node && WK.node.disconnect(); WK.ctx && WK.ctx.close(); } catch {} WK.node = null; WK.ctx = null;
  try { WK.stream && WK.stream.getTracks().forEach((t) => t.stop()); } catch {} WK.stream = null; try { helperDraw(); } catch {}
}
// The desktop app's built-in speech service isn't reliable, so there Milo listens with its own detector.
// If the microphone is truly blocked, it says so once and stops trying until you turn "Hey Milo" on again.
function wakeStart() { if (WK.on || WK.denied) return; WK.on = true; if (SR && !WK.srBroken && !window.miloDesktop) wakeSR(); else wakeVAD(); try { helperDraw(); } catch {} }
function wakeDenied() { WK.on = false; if (WK.denied) return; WK.denied = true; if (WK.userAsked && window.miloDesktop && window.miloDesktop.openPane) { WK.userAsked = false; try { window.miloDesktop.openPane('mic'); } catch {} toast('Your computer is blocking the microphone for Milo. In the settings window that just opened, turn the microphone on for apps, then come back.', 12000); return; } if (LS.get('micTold')) return; LS.set('micTold', 1); toast(window.miloDesktop ? '“Hey Milo” can’t hear you: the microphone is blocked for Milo. ' + (S.meta.platform === 'darwin' ? 'Open System Settings › Privacy & Security › Microphone and turn on Milo' : 'Open Windows Settings › Privacy & security › Microphone and turn on “Let desktop apps access your microphone”') + ', then turn “Hey Milo” off and on again in Settings › Milo’s voice.' : '“Hey Milo” needs the microphone. Allow it in the browser, then turn it off and on again in Settings › Milo’s voice.', 15000); }
const wakePaused = () => !!S.mic || route()[0] === 'talk' || (typeof REC !== 'undefined' && REC.on) || document.getElementById('tourx');
function wakeHeard(text) {
  text = String(text || '').trim(); if (!text || wakePaused()) return;
  if (WK.armed && Date.now() - WK.armed < 9000) { WK.armed = 0; return wakeCommand(text.replace(WAKE_RE, '')); }
  const m = text.match(WAKE_RE); if (!m) return;
  const rest = text.slice(m.index + m[0].length).trim();
  orbSound(); HP.hidden = false; HP.open = true; helperDraw();
  if (rest.length > 2) return wakeCommand(rest);
  WK.armed = Date.now();
  setTimeout(() => { const ta = document.querySelector('.mh-form textarea'); if (ta) ta.placeholder = 'Listening… say what you need'; }, 30);
}
function wakeCommand(text) { if (!text.trim()) return; WK.speak = true; HP.open = true; helperDraw(); helperSend(text); }
function wakeSR() {
  const rec = new SR(); WK.rec = rec; rec.continuous = true; rec.interimResults = false; rec.lang = userLang() !== 'en' ? userLang() : (navigator.language || 'en-US');
  rec.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) wakeHeard(e.results[i][0].transcript); };
  rec.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'audio-capture') { WK.srBroken = true; WK.rec = null; WK.on = false; wakeStart(); return; } // try Milo's own listener before giving up
    if (e.error === 'network' || e.error === 'service-not-allowed' || e.error === 'language-not-supported') { WK.srBroken = true; WK.rec = null; try { rec.abort(); } catch {} if (WK.on) { WK.on = false; wakeStart(); } }
  };
  rec.onend = () => { if (WK.rec === rec) WK.rec = null; if (WK.on && !WK.srBroken) setTimeout(() => { if (WK.on && !WK.rec) { try { wakeSR(); } catch {} } }, 400); };
  try { rec.start(); } catch { WK.srBroken = true; WK.on = false; wakeStart(); }
}
async function wakeVAD() {
  if (window.miloDesktop && window.miloDesktop.askMic) { try { if (!(await window.miloDesktop.askMic())) { wakeDenied(); return; } } catch {} } // the Mac asks your OK for the microphone first
  try { WK.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch { wakeDenied(); return; }
  if (!WK.on) return wakeStop();
  const ctx = new AudioContext({ sampleRate: 16000 }); WK.ctx = ctx;
  const src = ctx.createMediaStreamSource(WK.stream); const node = ctx.createScriptProcessor(4096, 1, 1); WK.node = node;
  let floor = 0.01, speech = [], quietMs = 0, talking = false;
  node.onaudioprocess = (ev) => {
    const d = ev.inputBuffer.getChannelData(0); let sum = 0; for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
    const rms = Math.sqrt(sum / d.length); const ms = d.length / ctx.sampleRate * 1000;
    if (!talking) floor = floor * 0.97 + rms * 0.03;
    const loud = rms > Math.max(0.012, floor * 3);
    if (loud) { talking = true; quietMs = 0; speech.push(new Float32Array(d)); }
    else if (talking) { speech.push(new Float32Array(d)); quietMs += ms; if (quietMs > 650) { const n = speech.reduce((a, x) => a + x.length, 0); const secs = n / ctx.sampleRate; const parts = speech; speech = []; talking = false; quietMs = 0; if (secs > 0.5 && secs < 9) wakeSend(parts, n); } }
    if (speech.length * ms > 10000) { speech = []; talking = false; }
  };
  src.connect(node); node.connect(ctx.destination);
}
async function wakeSend(parts, n) {
  if (WK.busy || wakePaused()) return; WK.busy = true;
  try {
    const pcm = new Float32Array(n); let o = 0; for (const p of parts) { pcm.set(p, o); o += p.length; }
    const bytes = new Uint8Array(pcm.buffer); let bin = ''; for (let k = 0; k < bytes.length; k += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(k, k + 32768));
    const r = await api('/api/stt', { method: 'POST', body: { pcm: btoa(bin) } });
    wakeHeard(r.text);
  } catch (e) {
    if (/install/i.test(e.message) && !WK.told) { WK.told = true; orbAlert('need', '“Hey Milo” on this computer needs Milo’s ears. Install Milo’s voice in Settings › Milo’s voice (it’s free and stays on this computer).', 'settings/voice', 'wake-ears'); wakeStop(); }
  } finally { WK.busy = false; }
}

// ---------- Face ID lock on the phone ----------
// A passkey made on this phone that only unlocks Milo here. Face ID (or fingerprint) is checked by the phone
// itself; if it fails the phone offers its passcode, and Milo also offers your Milo password.
const LOCK = { until: 0, hiddenAt: 0 };
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function lockSetup() {
  if (!window.PublicKeyCredential) { toast('This browser can’t use Face ID.'); return false; }
  try {
    const cred = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'Milo' }, user: { id: rnd(16), name: (S.user && S.user.email) || 'milo', displayName: (S.user && S.user.name) || 'Milo' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
    LS.set('lock', { on: true, id: b64u(cred.rawId) }); LOCK.until = Date.now() + 5 * 60000; toast('Face ID lock is on.'); return true;
  } catch (e) { toast(e.name === 'NotAllowedError' ? 'Face ID wasn’t set up.' : 'Couldn’t set up Face ID: ' + e.message); return false; }
}
const lockOn = () => REMOTE && !!(LS.get('lock') || {}).on;
async function lockFace() {
  const lk = LS.get('lock') || {};
  try { await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64u(lk.id) }], userVerification: 'required', timeout: 60000 } }); LOCK.until = Date.now() + 5 * 60000; return true; }
  catch { return false; }
}
// Shows the lock screen and resolves when unlocked.
function lockGate() {
  return new Promise((done) => {
    const d = document.createElement('div'); d.id = 'lockx'; d.className = 'lockx';
    const draw = (msg, pw) => { d.innerHTML = `<div class="lockin">${orb(120)}<h1 class="hd" style="margin:0;font-size:26px;font-weight:500">Milo is locked</h1><p class="muted" style="margin:0">${msg || 'Use Face ID to open Milo.'}</p>
      ${pw ? `<form id="lockPw" class="col" style="gap:8px;width:min(320px,100%)"><input name="password" type="password" class="inp" placeholder="Your Milo password" autocomplete="current-password" required><button class="btn">Unlock</button></form>` : `<button class="btn" id="lockGo">Unlock with Face ID</button>`}
      ${pw ? '<button class="link small" id="lockBack">Use Face ID instead</button>' : (S.user && !S.user.needsPassword ? '<button class="link small" id="lockUsePw">Use my Milo password</button>' : '')}</div>`;
      const go = d.querySelector('#lockGo'); if (go) go.onclick = tryFace;
      const up = d.querySelector('#lockUsePw'); if (up) up.onclick = () => draw('Enter your Milo password.', true);
      const bk = d.querySelector('#lockBack'); if (bk) bk.onclick = () => draw();
      const f = d.querySelector('#lockPw'); if (f) f.onsubmit = async (e) => { e.preventDefault(); try { const r = await api('/api/auth/login', { method: 'POST', body: { email: S.user.email, password: f.password.value } }); if (r && r.user) { LOCK.until = Date.now() + 5 * 60000; d.remove(); done(); } } catch (er) { draw(er.message || 'That password didn’t work.', true); } }; };
    const tryFace = async () => { if (await lockFace()) { d.remove(); done(); } else draw('Face ID didn’t work. Try again, or use your password.'); };
    draw(); document.body.appendChild(d); setTimeout(tryFace, 300);
  });
}
async function lockCheck() { if (!lockOn() || Date.now() < LOCK.until || document.getElementById('lockx')) return; await lockGate(); }
document.addEventListener('visibilitychange', () => { if (!REMOTE) return; if (document.visibilityState === 'hidden') LOCK.hiddenAt = Date.now(); else if (lockOn() && LOCK.hiddenAt && Date.now() - LOCK.hiddenAt > 5 * 60000) { LOCK.until = 0; lockCheck(); } });

// Things the orb does itself, right away: check for an update, run a check-up of every AI and connector.
async function orbCommand(text) {
  const t = text.trim().toLowerCase();
  const say = (you, milo, actions) => { HP.msgs = [...HP.msgs, { role: 'you', text: you, local: true }, { role: 'milo', text: milo, actions: actions || [], local: true }]; HP.open = true; helperDraw(); };
  if (/^(restart|relaunch|reopen) milo\b|^restart\b/.test(t) && window.miloDesktop && window.miloDesktop.relaunch) { say(text, 'Restarting Milo. I’ll be right back.'); setTimeout(() => window.miloDesktop.relaunch(), 800); return true; }
  if (/\b(check|look)\b.*\bupdates?\b|\bany updates?\b|\bupdate (milo|available)\b|^update\??$/.test(t) && !REMOTE) {
    HP.msgs = [...HP.msgs, { role: 'you', text, local: true }, { role: 'milo', text: '', pending: true, local: true }]; helperDraw();
    let u; try { u = await api('/api/update/check', { method: 'POST' }); UP.s = { ...(UP.s || {}), ...u }; updPaint(); } catch (e) { u = { error: e.message }; }
    HP.msgs = HP.msgs.filter((m) => !(m.local && m.pending));
    if (u.latest) say(null, `Milo ${u.latest} is ready (you have ${u.current}).${(u.notes || []).length ? ' What’s new: ' + u.notes.slice(0, 3).join(' ') : ''}`, [{ label: 'Update now', to: 'update' }]);
    else say(null, u.error ? `I couldn’t reach the Milo website: ${u.error}` : `You’re up to date. This is Milo ${u.current || ''}, the newest version.`);
    HP.msgs = HP.msgs.filter((m) => m.text !== null); helperDraw(); return true;
  }
  if (/\b(diagnos\w*|health ?check|check[- ]?up|test (all|my|every)|check (all|my|every)\b.*\b(ai|ais|connectors?|engines?|everything))\b/.test(t) && !REMOTE) {
    HP.msgs = [...HP.msgs, { role: 'you', text, local: true }, { role: 'milo', text: '', pending: true, local: true }]; HP.open = true; helperDraw();
    let r; try { r = await api('/api/diagnose', { method: 'POST' }); } catch (e) { r = { error: e.message }; }
    HP.msgs = HP.msgs.filter((m) => !(m.local && m.pending));
    if (r.error) { HP.msgs.push({ role: 'milo', text: 'The check-up didn’t finish: ' + r.error, local: true }); helperDraw(); return true; }
    const ic = { ok: '✓', warn: '⚠', bad: '✗' };
    const lines = r.items.map((x) => `${ic[x.state]} ${x.area} · ${x.name}: ${x.detail}`).join('\n');
    const head = r.bad || r.warn ? `Check-up done: ${r.ok} fine, ${r.warn} to look at, ${r.bad} not working.` : `Check-up done: all ${r.ok} look good.`;
    const fixes = [...new Set(r.items.filter((x) => x.state !== 'ok' && x.fix).map((x) => x.fix))].slice(0, 3).map((f) => ({ label: f === 'update' ? 'Update Milo' : 'Fix: ' + (({ 'settings/engines': 'Engines', 'settings/connections': 'Connections', 'settings/files': 'Files & folders', 'settings/phone': 'Phone', 'settings/local': 'Local models', 'settings/problems': 'Problems' })[f] || f), to: f }));
    HP.msgs.push({ role: 'milo', text: head + '\n\n' + lines, actions: fixes, local: true, pre: true }); helperDraw(); return true;
  }
  return false;
}

// ---------- one live orb at a time ----------
// The corner orb is the live one. If it's hidden, or the orb is out on your desktop, the orb next to the
// Milo name takes over: it reacts to notifications, and clicking it brings Milo up. Every other orb stays calm.
const ORBD = { buddy: false, at: 0 };
async function buddyCheck(force) { if (REMOTE || !S.user) return; if (!force && Date.now() - ORBD.at < 45000) return; ORBD.at = Date.now(); try { const was = ORBD.buddy; ORBD.buddy = !!(await api('/api/buddy')).running; if (was !== ORBD.buddy) helperDraw(); } catch {} }
const cornerOrb = () => !HP.hidden && !ORBD.buddy;
function brandOrbHtml(col) {
  const live = S.user && !cornerOrb(); const t = live ? alTop() : null;
  return `<button type="button" class="brandorb${live ? ' live' : ''}${t ? ' alert k-' + t.kind : ''}" data-act="brand-orb" title="${live ? (t ? AL_LABEL[t.kind] + ': ' + h(t.text) : ORBD.buddy ? 'Open Milo here (the orb is on your desktop)' : 'Bring the orb back') : 'Milo'}" aria-label="Milo orb">${orb(col ? 30 : 36, true, !live)}</button>`;
}
function brandOrbPaint() { const b = document.querySelector('.brand .brandorb'); if (!b) return; const n = brandOrbHtml(SB.collapsed && !REMOTE); const key = n.replace(/--d:-[\d.]+s/, ''); if (b.dataset.k === key.length + (key.match(/class="brandorb[^"]*"/) || [''])[0]) return; b.outerHTML = n; const nb = document.querySelector('.brand .brandorb'); if (nb) nb.dataset.k = key.length + (key.match(/class="brandorb[^"]*"/) || [''])[0]; }
setInterval(() => buddyCheck(), 60000);
addEventListener('milo-desk', (e) => { if (e.detail && e.detail.type === 'icon-ready') orbAlert('info', 'Milo’s new icon is ready. Restart Milo once to see it on the taskbar and desktop.', 'relaunch', 'icon-ready'); });

// ---------- quit Milo (sidebar button, or tell the orb "quit") ----------
async function quitMilo(askFirst = true) {
  if (REMOTE) { toast('Quit Milo on the computer itself.'); return; }
  if (askFirst && !await confirmBox('Quit Milo? Your phone, the orb and scheduled Minis stop until you open Milo again.', { yes: 'Quit' })) return;
  let r; try { r = await api('/api/quit', { method: 'POST' }); } catch (e) { toast(e.message); return; }
  if (r.busy) {
    const list = r.busy.map((x) => '• ' + x).join('\n') + (r.more ? `\n• and ${r.more} more` : '');
    if (!await confirmBox(`Some things are still running. Quitting now stops them part-way:\n${list}\nQuit anyway?`, { yes: 'Quit anyway' })) return;
    try { await api('/api/quit', { method: 'POST', body: { force: true } }); } catch (e) { toast(e.message); return; }
  }
  $app.innerHTML = `<section class="landing">${orb(140)}<h1 class="hd" style="margin:0;font-size:30px;font-weight:500">Milo is off</h1><p class="muted" style="margin:0">Open Milo again from the Start menu, the Dock or your desktop.</p></section>`;
  const hp = document.getElementById('miloHelper'); if (hp) hp.remove();
}

// ---------- one-time, read-only look around the computer for AI tools ----------
let scanTimer = 0;
async function scanModal() {
  clearTimeout(scanTimer);
  const { job } = await api('/api/agents/scan');
  const open = !!document.getElementById('mdl');
  const found = job ? job.found : [];
  const list = found.length ? `<div class="col scanlist" style="gap:6px">${found.map((f) => `<label class="scanrow${f.dup ? ' dup' : ''}"><input type="checkbox" data-scan value="${h(f.path)}" ${f.dup ? '' : 'checked'}><span><b>${h(f.name)}</b>${f.dup ? ' <span class="tag">ANOTHER COPY</span>' : ''}${f.from ? `<br><span class="small">${h(f.from)}</span>` : ''}<br><span class="mono small" style="color:var(--mut);word-break:break-all">${h(f.path)}</span></span></label>`).join('')}</div>${found.some((f) => f.dup) ? '<span class="muted small">“Another copy” means the same AI is also bundled inside another app. Milo only needs one, so those start unticked.</span>' : ''}` : '';
  let html;
  if (!job) html = `<span class="lb okc">FIND AIS ON THIS COMPUTER</span><span class="hd" style="font-size:20px">Can ${h(sysName())} look around once?</span>
    <span class="muted small">${h(sysName())} looks through the folder names on this computer for AI tools like Claude Code, Codex, GitHub Copilot CLI and Gemini, wherever they were installed.</span>
    <ul class="muted small" style="margin:0;padding-left:18px;line-height:1.7"><li><b>Read only.</b> It only reads folder and file names. It doesn’t open, run, change, move or delete anything.</li><li>It skips your personal folders: Documents, Desktop, Downloads, photos, music, videos and cloud drives.</li><li>Nothing leaves this computer. You pick which finds to use.</li><li>It takes up to two minutes and happens only when you press this.</li></ul>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="scan-go">Yes, look (read only)</button><button class="btn2" data-act="modal-close">Not now</button></div>`;
  else if (job.status === 'running') html = `<span class="lb okc">LOOKING AROUND · READ ONLY</span><span class="hd" style="font-size:20px"><span class="spin"></span> Looking for AI tools…</span>
    <span class="mono small" style="color:var(--mut)">${job.dirs.toLocaleString()} folders checked${job.where ? ' · ' + h(job.where.slice(-60)) : ''}</span>${list}<span class="muted small">Lots of files? Keep working: it carries on in the background and the orb tells you when it’s done.</span><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="modal-close">Keep looking in the background</button><button class="btn2 sm" data-act="scan-stop">Stop</button></div>`;
  else html = `<span class="lb okc">${found.length ? 'FOUND ' + found.length : 'NOTHING NEW FOUND'}</span><span class="hd" style="font-size:20px">${found.length ? 'These AI tools are on this computer' : 'No AI tools found'}</span>
    <span class="muted small">${job.dirs.toLocaleString()} folders checked${job.partial ? ' (stopped at the time limit)' : ''}. ${found.length ? 'Tick the ones Milo should use. It adds their folders to the places it looks, nothing else.' : 'If you know where one is, add it in Settings › Engines › custom engine, or install one from the list.'}</span>
    ${list}<div style="display:flex;gap:8px;flex-wrap:wrap">${found.length ? '<button class="btn" data-act="scan-use">Use these</button>' : ''}<button class="btn2" data-act="scan-go">Look again</button><button class="btn2" data-act="modal-close">Close</button></div>`;
  if (open) { const m = document.querySelector('#mdl .mdlbox') || document.querySelector('#mdl > *'); if (m) { const keep = [...document.querySelectorAll('#mdl input[data-scan]')].filter((x) => !x.checked).map((x) => x.value); m.innerHTML = html; keep.forEach((v) => { const x = document.querySelector(`#mdl input[data-scan][value="${CSS.escape(v)}"]`); if (x) x.checked = false; }); } }
  else modal(html);
  if (job && job.status === 'running') scanTimer = setTimeout(() => { if (document.getElementById('mdl')) scanModal(); }, 900);
}

// the Milo window's title bar and tab strip take the colours of the current look
let deskLast = '';
function deskTheme() {
  if (window.miloDesktop && window.miloDesktop.newTab && !window.miloDesktop.theme && !S.cache.oldShell) { S.cache.oldShell = true; setTimeout(() => orbAlert('update', 'One more step for the new window: quit Milo (right-click the Milo icon by the clock › Quit Milo) and open it again. That turns on the new top bar and the web browser.', '', 'oldshell'), 1500); }
  if (!window.miloDesktop || !window.miloDesktop.theme) return;
  try {
    const cs = getComputedStyle(document.body), rs = getComputedStyle(document.documentElement);
    let bg = cs.backgroundColor; if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') bg = getComputedStyle(document.documentElement).backgroundColor;
    const side = document.querySelector('nav.side'); const sbg = side ? getComputedStyle(side).backgroundColor : '';
    const t = { bg, side: sbg && !/rgba\(.*, 0\)$/.test(sbg) ? sbg : bg, fg: rs.getPropertyValue('--ink').trim() || cs.color, mut: rs.getPropertyValue('--mut').trim(), a: rs.getPropertyValue('--a').trim() };
    const k = JSON.stringify(t); if (k === deskLast) return; deskLast = k; window.miloDesktop.theme(t);
  } catch {}
}

function toggleMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('Voice input isn’t available in this browser. Chrome and Edge support it.'); return; }
  if (S.mic) { S.mic.stop(); S.mic = null; render(true); return; }
  const rec = new SR(); rec.lang = userLang() !== 'en' ? userLang() : (navigator.language || 'en-US'); rec.interimResults = true;
  rec.onresult = (e) => { const t = Array.from(e.results).map((r) => r[0].transcript).join(' '); const inp = document.querySelector('textarea.cbin') || document.getElementById('cmdIn'); if (inp) inp.value = t; };
  rec.onend = () => { S.mic = null; const inp = document.querySelector('textarea.cbin') || document.getElementById('cmdIn'); const m = document.querySelector('.mic'); if (m) m.classList.remove('live'); if (inp && inp.value.trim()) inp.form.requestSubmit(); };
  rec.onerror = () => { S.mic = null; };
  S.mic = rec; rec.start(); const m = document.querySelector('.mic'); if (m) m.classList.add('live');
}

boot();

// ---------- Milo's own dropdowns (in place of the plain system list) ----------
// Every <select> gets a Milo-styled button and list. The real <select> stays in the page (hidden) so forms,
// change handlers and keyboard users keep working exactly as before.
(() => {
  let open = null; // { sel, btn, list }
  const label = (sel) => { const o = sel.options[sel.selectedIndex]; return o ? o.textContent : ''; };
  const close = (focus) => { if (!open) return; open.list.remove(); open.btn.setAttribute('aria-expanded', 'false'); if (focus) open.btn.focus(); open = null; };
  const pick = (sel, i) => { if (sel.selectedIndex !== i) { sel.selectedIndex = i; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); } sync(sel); };
  const sync = (sel) => { const b = sel._dd; if (b) { b.querySelector('.dd-tx').textContent = label(sel); b.disabled = sel.disabled; } };
  function show(sel, btn) {
    close(); const list = document.createElement('div'); list.className = 'dd-list'; list.setAttribute('role', 'listbox');
    let idx = 0;
    for (const node of sel.children) {
      const opts = node.tagName === 'OPTGROUP' ? [...node.children] : [node];
      if (node.tagName === 'OPTGROUP') { const g = document.createElement('div'); g.className = 'dd-group'; g.textContent = node.label; list.appendChild(g); }
      for (const o of opts) {
        const i = idx++; if (o.hidden) continue;
        const it = document.createElement('div'); it.className = 'dd-opt' + (o.selected ? ' on' : '') + (o.disabled ? ' off' : ''); it.setAttribute('role', 'option'); it.setAttribute('aria-selected', o.selected ? 'true' : 'false');
        it.textContent = o.textContent; it.dataset.i = i;
        if (!o.disabled) it.addEventListener('click', () => { pick(sel, i); close(true); });
        list.appendChild(it);
      }
    }
    document.body.appendChild(list);
    const r = btn.getBoundingClientRect(); const below = innerHeight - r.bottom - 12, above = r.top - 12;
    const h = Math.min(list.scrollHeight, 320); const up = below < Math.min(h, 220) && above > below;
    Object.assign(list.style, { left: Math.max(8, Math.min(r.left, innerWidth - Math.max(r.width, 200) - 8)) + 'px', minWidth: r.width + 'px', maxHeight: Math.max(120, Math.min(320, up ? above : below)) + 'px', top: (up ? r.top - Math.min(h, above) - 6 : r.bottom + 6) + 'px' });
    const cur = list.querySelector('.dd-opt.on'); if (cur) { cur.classList.add('hl'); cur.scrollIntoView({ block: 'nearest' }); }
    btn.setAttribute('aria-expanded', 'true'); open = { sel, btn, list };
  }
  function move(d) {
    const items = [...open.list.querySelectorAll('.dd-opt:not(.off)')]; if (!items.length) return;
    let k = items.findIndex((x) => x.classList.contains('hl')); items.forEach((x) => x.classList.remove('hl'));
    k = k < 0 ? 0 : Math.max(0, Math.min(items.length - 1, k + d)); items[k].classList.add('hl'); items[k].scrollIntoView({ block: 'nearest' });
  }
  function enhance(sel) {
    if (sel._dd || sel.multiple || sel.size > 1 || sel.closest('.dd-skip')) return;
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'dd-btn ' + [...sel.classList].filter((c) => c !== 'dd-native').join(' ');
    btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
    if (sel.title) btn.title = sel.title;
    const lab = sel.id && document.querySelector(`label[for="${CSS.escape(sel.id)}"]`); btn.setAttribute('aria-label', (lab ? lab.textContent.trim() + ': ' : '') + label(sel));
    if (sel.getAttribute('style')) btn.setAttribute('style', sel.getAttribute('style'));
    btn.innerHTML = '<span class="dd-tx"></span><svg class="dd-ch" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    sel.classList.add('dd-native'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
    sel.after(btn); sel._dd = btn; sync(sel);
    if (lab) lab.addEventListener('click', (e) => { e.preventDefault(); btn.focus(); });
    btn.addEventListener('click', () => (open && open.sel === sel ? close(true) : show(sel, btn)));
    btn.addEventListener('keydown', (e) => {
      if (open && open.sel === sel) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const hl = open.list.querySelector('.dd-opt.hl'); if (hl) pick(sel, Number(hl.dataset.i)); close(true); }
        else if (e.key === 'Escape' || e.key === 'Tab') close(e.key === 'Escape');
      } else if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(sel, btn); }
    });
    sel.addEventListener('change', () => sync(sel));
    new MutationObserver(() => sync(sel)).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
  }
  const scan = (root) => (root.querySelectorAll ? root.querySelectorAll('select') : []).forEach(enhance);
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.tagName === 'SELECT') enhance(n); else scan(n); } }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => scan(document));
  scan(document);
  document.addEventListener('mousedown', (e) => { if (open && !open.list.contains(e.target) && !open.btn.contains(e.target)) close(); }, true);
  addEventListener('resize', () => close()); document.addEventListener('scroll', (e) => { if (open && !open.list.contains(e.target)) close(); }, true);
  // a select's value set by code (sel.value = x) doesn't fire events; keep the button honest
  const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(HTMLSelectElement.prototype, 'value', { get() { return desc.get.call(this); }, set(v) { desc.set.call(this, v); if (this._dd) sync(this); }, configurable: true });
})();

// Orb sound: volume and your own sound file
document.addEventListener('change', async (e) => {
  const t = e.target; if (!t || !t.dataset) return;
  if (t.dataset.act === 'snd-vol') { const p = { ...sndPrefs(), vol: Number(t.value) / 100 }; try { const r = await api('/api/profile', { method: 'POST', body: { prefs: { orbSound: p } } }); S.user = r.user; } catch {} sndPlay(p); }
  if (t.dataset.act === 'char-img' && t.files && t.files[0]) {
    const f = t.files[0]; const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); });
    const im = new Image(); await new Promise((ok) => { im.onload = ok; im.onerror = ok; im.src = url; });
    const k = Math.min(1, 768 / Math.max(im.width || 1, im.height || 1)); const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(im.width * k)); cv.height = Math.max(1, Math.round(im.height * k));
    cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); S.charImg = cv.toDataURL('image/jpeg', 0.85);
    const n = document.getElementById('charImgName'); if (n) n.textContent = '✓ ' + f.name.slice(0, 28);
  }
  if (t.dataset.act === 'snd-file' && t.files && t.files[0]) {
    const f = t.files[0]; if (f.size > 1.5 * 1024 * 1024) { toast('That sound is too big. Keep it under 1.5 MB (a few seconds).'); return; }
    const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); });
    try { const r = await api('/api/orb-sound', { method: 'POST', body: { data, name: f.name.replace(/\.[a-z0-9]+$/i, '') } }); S.user = r.user; toast('Your sound is in. That’s what the orb plays now.'); sndPlay(sndPrefs()); render(true); }
    catch (err) { toast(err.message); }
  }
});
// Zoom with Ctrl/Cmd and + or − (Ctrl/Cmd 0 resets) in Milo's app window, like any app. (Browsers zoom on their own.)
(() => {
  if (!window.miloDesktop || !window.miloDesktop.zoom) return;
  document.documentElement.style.zoom = ''; try { localStorage.removeItem('milo.zoom'); } catch {} // the old page-only zoom
  const step = async (d) => { try { const pct = await window.miloDesktop.zoom(d); if (pct) toast(`Zoom ${pct}%`, 1200); } catch {} };
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return; const k = e.key;
    const d = k === '=' || k === '+' || e.code === 'NumpadAdd' ? 1 : k === '-' || k === '_' || e.code === 'NumpadSubtract' ? -1 : k === '0' || e.code === 'Numpad0' ? 0 : null;
    if (d === null) return; e.preventDefault(); step(d);
  }, true);
  document.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); step(e.deltaY < 0 ? 1 : -1); }, { passive: false });
})();

// Studio: pick or drop a photo / video
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'peFile' && t.files[0]) { const r = new FileReader(); r.onload = () => { const im = document.getElementById('pePrev'); im.src = r.result; im.hidden = false; document.getElementById('peHint').hidden = true; }; r.readAsDataURL(t.files[0]); }
  if (t.id === 'vdFile' && t.files[0]) vdPicked(t.files[0]);
});
function vdPicked(f) {
  const p = window.miloDesktop && window.miloDesktop.filePath ? window.miloDesktop.filePath(f) : '';
  if (!p) { toast('Open Milo from its app to pick a video (the browser can’t see where files are).'); return; }
  document.getElementById('vdPath').value = p; document.getElementById('vdHint').innerHTML = `<b>${h(f.name)}</b><span class="muted small">${(f.size / 1048576).toFixed(1)} MB · ready</span>`;
}
['dragover', 'drop'].forEach((ev) => document.addEventListener(ev, (e) => {
  const z = e.target.closest && e.target.closest('.dropzone'); if (!z) return; e.preventDefault(); if (ev === 'dragover') return;
  const f = e.dataTransfer.files[0]; if (!f) return;
  if (z.id === 'peDrop') { const inp = document.getElementById('peFile'); const dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); }
  if (z.id === 'vdDrop') vdPicked(f);
}));

// Eye button on every password (and key) box, on every screen: press it to see what you typed, press again to hide.
(function eyes() {
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const SHUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.4 0-10-7-10-7a18 18 0 0 1 5.1-5.9M9.9 5.2A9.6 9.6 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2"/><path d="M2 2l20 20"/></svg>';
  const add = (inp) => {
    if (inp.dataset.eye) return; inp.dataset.eye = '1';
    const w = document.createElement('span'); w.className = 'pweye';
    const f = inp.style.flex; if (f) { w.style.flex = f; inp.style.flex = ''; }
    inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pweye-b'; b.innerHTML = EYE; b.setAttribute('aria-label', 'Show password'); b.title = 'Show';
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.innerHTML = show ? SHUT : EYE; b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); b.title = show ? 'Hide' : 'Show'; inp.focus(); });
    w.appendChild(b);
  };
  const scan = (root) => { (root.querySelectorAll ? root : document).querySelectorAll('input[type="password"]').forEach(add); };
  const start = () => { scan(document); new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches && n.matches('input[type="password"]')) add(n); else scan(n); } }).observe(document.body, { childList: true, subtree: true }); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();


// Settings › Milo's voice › Test: checks the microphone, Milo's ears and Milo's voice, and says plainly what's wrong.
async function micTest() {
  const out = document.getElementById('micTest'); if (!out) return;
  const line = (html, cls) => { const d = document.createElement('div'); d.className = 'small ' + (cls || ''); d.innerHTML = html; out.appendChild(d); return d; };
  const bad = (t) => line('✗ ' + t, 'micbad'); const good = (t) => line('✓ ' + t, 'okc');
  out.innerHTML = '';
  const win = S.meta.platform === 'win32', mac = S.meta.platform === 'darwin';
  const where = win ? 'Windows Settings › Privacy &amp; security › Microphone: turn on <b>Microphone access</b> and <b>Let desktop apps access your microphone</b>, then close and reopen Milo.' : mac ? 'System Settings › Privacy &amp; Security › Microphone: turn on <b>Milo</b>, then close and reopen Milo.' : 'Allow the microphone for this page (the lock icon by the address), then reload.';
  // 1. the microphone
  if (window.miloDesktop && window.miloDesktop.askMic) { try { if (!(await window.miloDesktop.askMic())) { bad('The computer is blocking the microphone for Milo. ' + where); return; } } catch {} }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) {
    if (/NotFound|DevicesNotFound/i.test(e.name)) bad('No microphone found. Plug one in (or turn on your headset), and check it’s picked in ' + (win ? 'Windows Settings › System › Sound › Input.' : 'your sound settings.'));
    else if (/NotReadable|TrackStart/i.test(e.name)) bad('The microphone is busy or switched off. Close other apps using it (Zoom, Discord, Teams), then try again.');
    else bad('The computer is blocking the microphone for Milo. ' + where);
    return;
  }
  const label = (stream.getAudioTracks()[0] || {}).label || 'your microphone';
  good('Milo can use the microphone: <b>' + h(label) + '</b>. ' + (win ? 'Wrong one? Pick yours in Windows Settings › System › Sound › Input.' : ''));
  const meter = line('<span class="lb">SAY A SENTENCE NOW…</span><div class="mtbar"><i></i></div>');
  const ctx = new AudioContext({ sampleRate: 16000 }); const src = ctx.createMediaStreamSource(stream); const node = ctx.createScriptProcessor(4096, 1, 1);
  const parts = []; let peak = 0;
  node.onaudioprocess = (ev) => { const d = ev.inputBuffer.getChannelData(0); parts.push(new Float32Array(d)); let s2 = 0; for (let i = 0; i < d.length; i++) s2 += d[i] * d[i]; const rms = Math.sqrt(s2 / d.length); peak = Math.max(peak, rms); const b = meter.querySelector('.mtbar i'); if (b) b.style.width = Math.min(100, rms * 900) + '%'; };
  src.connect(node); node.connect(ctx.destination);
  await new Promise((r) => setTimeout(r, 4500));
  try { node.disconnect(); src.disconnect(); ctx.close(); } catch {} stream.getTracks().forEach((t) => t.stop());
  meter.remove();
  if (peak < 0.006) { bad('Milo heard only silence. The microphone may be muted, or a different one is picked' + (win ? ' (Windows Settings › System › Sound › Input: talk and watch its bar move).' : '.')); }
  else {
    good('Sound is coming through.');
    // 2. Milo's ears turn it into words
    const n = parts.reduce((a, x) => a + x.length, 0); const pcm = new Float32Array(n); let o = 0; for (const p of parts) { pcm.set(p, o); o += p.length; }
    const bytes = new Uint8Array(pcm.buffer); let bin = ''; for (let k = 0; k < bytes.length; k += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(k, k + 32768));
    const wait = line('<span class="muted">Turning it into words…</span>');
    try { const r = await api('/api/stt', { method: 'POST', body: { pcm: btoa(bin) } }); wait.remove(); if (r.text) good('Milo heard: “' + h(r.text) + '”'); else bad('Milo’s ears didn’t catch any words. Try again a little closer to the microphone.'); }
    catch (e) { wait.remove(); if (/install/i.test(e.message)) bad('Milo needs its <b>ears</b> to understand you in the desktop app. They come with <b>' + h(sysName()) + '’s own voice</b>: pick it below and press Get (free, about 100 MB, stays on this computer).'); else bad('Milo’s ears had a problem: ' + h(e.message)); }
  }
  // 3. Milo's voice
  const eng = (S.user && S.user.prefs && S.user.prefs.tts) || '';
  if (eng === 'milo' || eng === 'openai') {
    try { const r = await api('/api/tts', { method: 'POST', body: { text: 'Testing.' } }); if (r && r.audio) good((eng === 'milo' ? sysName() + '’s own voice' : 'OpenAI’s voice') + ' works, so each voice you pick sounds different.'); else bad('Milo’s voice isn’t set up, so this computer’s own voice speaks instead.'); }
    catch (e) { bad('Milo’s voice had a problem, so this computer’s own voice is speaking instead (that’s why every voice sounds the same): ' + h(e.message)); }
  } else line('<span class="muted">You’re using this computer’s built-in voice. For natural voices that really sound different, pick <b>' + h(sysName()) + '’s own voice</b> below.</span>');
}
