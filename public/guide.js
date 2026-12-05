// "Let the orb walk you through it": the Milo orb takes you through a job one step at a time. It points at the
// exact button to press, box to type in, or thing to copy, and waits for you: press Next in the orb when you're
// ready (or just press the button it's pointing at). Unlike the tour, the page stays usable the whole time.
// The desktop orb shows the same steps, with its own Next button, when it's on.
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const visible = (e) => e && (e.offsetParent || e.getClientRects().length) && getComputedStyle(e).visibility !== 'hidden';
  const pick = (sel) => { for (const s of [].concat(sel || [])) { const e = [...document.querySelectorAll(s)].find(visible); if (e) return e; } return null; };
  const hash = () => location.hash.replace(/^#\/?/, '');

  // Each step: say (what to do), sel (what to point at: one selector or a list, first one found wins), route
  // (page to open first), act: 'click' moves on by itself when you press the thing; 'type' / 'copy' / 'look'
  // wait for Next. when(): skip the step if it returns false. away: true for a step done on another website.
  const GUIDES = {
    ai: { title: 'Connect an AI', steps: [
      { route: 'settings/engines', sel: '[data-act="scan-open"]', act: 'look', say: 'If you already have an AI app on this computer (Claude Code, Codex, Gemini…), press this and Milo finds it for you. Otherwise press Next.' },
      { sel: ['[data-act="cg-open"][data-v="agy"]', '[data-act="tool-login"][data-v="agy"]'], act: 'click', say: 'No paid AI? Antigravity is Google’s agent and it’s free with any Google account. Press Connect, then sign in with Google.' },
      { sel: '[data-act="cg-open"][data-v="claude"]', act: 'look', say: 'Already pay for Claude? Press Connect on Claude Code instead. Pay for ChatGPT? Use Codex. Each uses the plan you already have.' },
      { sel: 'form[data-form="add-key"] input[name="key"]', act: 'type', say: 'Have an API key from an AI company? Paste it here and press Connect. Milo works out which service it’s for.' },
      { sel: '.eng-ready, [data-act="eng-refresh"]', act: 'look', say: 'Once an AI shows under “Ready to work”, you’re set. Press Check again if it doesn’t show up straight away.' }
    ] },
    relay: { title: 'Set up your own relay', steps: [
      { route: 'settings/phone', sel: '[data-act="relay-auto-show"]', act: 'click', when: () => !!pick('[data-act="relay-auto-show"]'), say: 'Your own relay keeps your phone and Cowork on your account, not anyone else’s. Press “Set up my own”.' },
      { sel: '[data-act="relay-connect"]', act: 'click', when: () => !!pick('[data-act="relay-connect"]'), say: 'Press Connect Supabase. Your browser opens: sign in (or make a free account) and press Approve. I do the rest and tell you when it’s ready.' },
      { sel: '#relayAuto a[href*="sign-up"]', act: 'look', when: () => !pick('[data-act="relay-connect"]'), say: 'First, a free Supabase account. Press this link, sign up (or sign in), then come back here and press Next.' },
      { sel: '#relayAuto a[href*="account/tokens"]', act: 'look', away: true, when: () => !pick('[data-act="relay-connect"]'), say: 'Now press this link. On that page press “Generate new token”, call it Milo, and press the copy button next to it. Then come back and press Next.' },
      { sel: '#relayAuto input[name="token"]', act: 'type', when: () => !pick('[data-act="relay-connect"]'), say: 'Paste the token into this box (it starts with sbp_). You can also paste it straight into me.' },
      { sel: '#relayAuto form .btn', act: 'click', when: () => !pick('[data-act="relay-connect"]'), say: 'Press “Set it up”. It takes about 2 minutes. I’ll tell you each step, then Milo restarts and you pair your phone again.' }
    ] },
    phone: { title: 'Put Milo on your phone', steps: [
      { route: 'settings/phone', sel: '[data-act="relay-auto-show"]', act: 'look', when: () => !!pick('[data-act="relay-auto-show"]'), say: 'Best first: set up your own relay (press “Set up my own”, or ask me to walk you through it). Or press Next to use Milo’s for now.' },
      { sel: '[data-act="phone-on"]', act: 'click', when: () => !pick('.qrbox'), say: 'Turn on phone access with this switch.' },
      { sel: ['.qrbox', '.su-main .qrbox'], act: 'look', say: 'Open the Camera on your phone and point it at this code, then tap the link that pops up.' },
      { act: 'look', say: 'On iPhone: in Safari press Share, then “Add to Home Screen”. On Android: press ⋮, then “Install app”. Milo then opens like a normal app and stays signed in.' }
    ] },
    project: { title: 'Make a project', steps: [
      { route: 'projects/new', sel: 'form[data-form="new-project"] input[name="name"]', act: 'type', say: 'Give the project a name, like “Online store” or “Wedding plan”.' },
      { sel: 'form[data-form="new-project"] select[name="reach"]', act: 'look', say: 'Optional: if you work on more than one computer, pick GitHub or Google Drive here so you can open it anywhere. It’s saved in your Milo folder either way.' },
      { sel: 'form[data-form="new-project"] button.btn', act: 'click', say: 'Press Create project. You land on its board, where each card is a step done by an AI.' },
      { sel: ['#wf', '.phero'], act: 'look', say: 'This is your project. Add steps on the board, pick an AI for each, and press Run. Ask me about any part of it.' }
    ] },
    connector: { title: 'Connect an app', steps: [
      { route: 'settings/connectors', sel: 'input[placeholder^="Search"]', act: 'type', say: 'Type the app you want, like Gmail, Notion or Stripe.' },
      { sel: 'main [data-act="conn-add"]', act: 'click', say: 'Press Connect on it. If it needs your account, a browser window opens: sign in and press Allow. Milo never sees your password.' },
      { act: 'look', say: 'Done. Your AIs can use it in chats and projects now. Connected apps show a ✓.' }
    ] },
    automation: { title: 'Make an automation', steps: [
      { route: 'automations', sel: '[data-act="auto-new"][data-k="news"]', act: 'click', say: 'Pick a starter that’s close to what you want, like this morning news brief. Or “My automation” to start empty.' },
      { sel: '#mdl #askV', act: 'type', say: 'Give it a name (or keep this one) and press OK.' },
      { sel: '#mdl #askV', act: 'type', when: () => !!document.querySelector('#mdl #askV'), say: 'Now say what it should focus on (for the news brief: your topics) and press OK.' },
      { sel: ['[data-act="auto-run"]', '.phero'], act: 'look', say: 'Here it is. Check the steps, set when it runs by itself, and press Run now to try it.' }
    ] },
    pod: { title: 'Build a Pod', steps: [
      { route: 'pods', sel: 'form[data-form="pod"] textarea', act: 'type', say: 'Describe what you want in plain words, like “a tip calculator for my team” or “a snake game”. Any kind of thing: Milo works it out.' },
      { sel: '[data-act="pod-sugg"]', act: 'look', say: 'Stuck? This tile cycles through ideas. Press it to use one, then change it however you like.' },
      { sel: 'form[data-form="pod"] .btn', act: 'click', say: 'Press Build it. An AI makes it in a minute or two and it shows up under Your Pods.' }
    ] },
    zapier: { title: 'Connect apps through Zapier', steps: [
      { act: 'look', away: true, say: 'Zapier connects 7,000+ apps (Gmail, Google Calendar, Slack, Outlook…) with one sign-in. Open mcp.zapier.com in your browser and sign in (a free account works). Then press Next.' },
      { act: 'look', away: true, say: 'On Zapier: press “+ New MCP Server”, pick “Other” as the client, then “Add tools” and choose the apps and actions you want (for example Gmail: Find Email, Create Draft). Press Next when done.' },
      { act: 'look', away: true, say: 'Still on Zapier: open the “Connect” tab and copy your server URL (it starts with https://mcp.zapier.com). Then press Next.' },
      { route: 'settings/connectors', sel: ['[data-act="conn-key"][data-v="zapier"]', 'a[href="https://mcp.zapier.com"]'], act: 'click', say: 'Press this, then paste the URL you copied and press Connect. Everything marked “through Zapier” works after that.' },
      { sel: '#mdl input', act: 'type', when: () => !!document.querySelector('#mdl input'), say: 'Paste your Zapier URL here and press Connect.' }
    ] },
    cowork: { title: 'Add someone to your Crew', steps: [
      { route: 'cowork', sel: '[data-act="copy-text"][data-v^="milo1."]', act: 'copy', say: 'This is your Milo code. Press it to copy it, and send it to the person (text, email, anything).' },
      { sel: 'form[data-form="cw-friend"] input[name="code"]', act: 'type', say: 'Paste their Milo code here, then press Add. Once they accept, you can share with them in one press.' },
      { sel: '[data-act="cw-share"]', act: 'look', say: 'To share a project, automation or Pod, press Share something (or Share on the thing itself) and pick them.' }
    ] }
  };
  // Setup: one short guide per setup page.
  const SU = {
    orb: [{ sel: '[data-act="buddy-on"][data-v="1"]', act: 'click', say: 'Press this to put me on your desktop. I float over every app and help with anything.' }],
    ai: GUIDES.ai.steps.slice(0, 4).map((s, i) => i === 0 ? { ...s, route: undefined } : s),
    perms: [{ sel: ['.su-main [data-pm="allow"]', '.su-main [data-act="dp-notify"]', '.su-main .su-perm'], act: 'look', say: 'Turn on what you’re comfortable with. Notifications and the microphone are the useful ones. You can change any of it later.' }],
    accounts: [{ sel: '.su-main .su-body [data-act="conn-add"]', act: 'look', say: 'Connect the apps you use so your AIs can work with them. Press Connect, sign in, press Allow. Skip any you don’t need.' }],
    bring: [{ sel: '.su-main a[href="#/migrate"]', act: 'look', say: 'Started projects in ChatGPT, Claude or Gemini? Press this and Milo moves them in. Or press Continue to skip.' }],
    phone: GUIDES.phone.steps.map((s) => ({ ...s, route: undefined }))
  };
  for (const [k, steps] of Object.entries(SU)) GUIDES['setup-' + k] = { title: 'Setup', steps };

  const G = { on: false, name: '', i: 0, steps: [], el: null, raf: 0, seq: 0 };
  function box() {
    let b = $('#guidex');
    if (!b) { b = document.createElement('div'); b.id = 'guidex'; b.innerHTML = '<div class="gring"></div><div class="gpoint" aria-hidden="true">👆</div><div class="gcard" role="dialog" aria-live="polite"></div>'; document.body.appendChild(b); }
    return b;
  }
  async function show() {
    if (!G.on) return; const my = ++G.seq; const stale = () => my !== G.seq || !G.on; // a newer step took over
    while (G.i < G.steps.length && G.steps[G.i].when && !G.steps[G.i].when()) G.i++;
    if (G.i >= G.steps.length) return end(true);
    const st = G.steps[G.i];
    if (st.route && hash() !== st.route) { G.nav = Date.now(); location.hash = '/' + st.route; await new Promise((r) => setTimeout(r, 800)); if (stale()) return; }
    let el = null; for (let k = 0; k < 10 && st.sel && !(el = pick(st.sel)); k++) { await new Promise((r) => setTimeout(r, 100)); if (stale()) return; } // not there within a second: show the step anyway
    if (stale()) return; if (st.when && !st.when()) { G.i++; return show(); }
    G.el = el;
    // a step inside a dialog is finished when the dialog closes (you pressed OK)
    const dlg = el && el.closest('dialog'); if (dlg) { const at = G.i; dlg.addEventListener('close', () => { if (G.on && G.i === at) setTimeout(() => { if (G.on && G.i === at) go(1); }, 500); }, { once: true }); }
    if (el) { const r = el.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 160) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); await new Promise((z) => setTimeout(z, 350)); if (stale()) return; } }
    G.page = hash(); draw(); mirror(); flyOrb(el);
  }
  // In the desktop app, the desktop orb flies over to what the guide is pointing at.
  async function flyOrb(el) {
    if (!el || !window.miloDesktop || !window.miloDesktop.origin) return;
    try { const o = await window.miloDesktop.origin(); if (!o) return; const r = el.getBoundingClientRect(); const z = o.zoom || 1;
      const res = await fetch('/api/orb/point', { method: 'POST', headers: { 'content-type': 'application/json', 'x-milo': '1' }, body: JSON.stringify({ x: o.x + r.left * z, y: o.y + r.top * z, w: r.width * z, h: r.height * z }) }); const j = await res.json().catch(() => ({})); G.orbPoints = !!j.orb; } catch {} // the desktop orb does the pointing: no second hand here
  }
  function draw() {
    const st = G.steps[G.i]; if (!st) return; const b = box(); const n = G.steps.length;
    b.querySelector('.gcard').innerHTML = `<div class="gtop"><span class="gorb"></span><span class="lb okc">${esc((GUIDES[G.name] || {}).title || 'Guide')} · ${G.i + 1} of ${n}</span><button class="gx" data-g="stop" aria-label="Stop the walkthrough">×</button></div>
      <div class="gsay">${esc(st.say)}</div>
      <div class="gbtns">${G.i ? '<button class="btn2 sm" data-g="back">Back</button>' : ''}<span style="flex:1"></span><button class="btn sm" data-g="next">${G.i === n - 1 ? 'Done' : st.act === 'click' && G.el ? 'Next (or press it)' : 'Next when ready'}</button></div>`;
    G.html = b.querySelector('.gcard').innerHTML;
    b.classList.toggle('noel', !G.el);
    place();
  }
  function place() {
    if (!G.on) return;
    // A dialog sits on top of everything, so the guide moves inside it while it's open.
    const dlg = document.querySelector('dialog[open]'); let b = $('#guidex');
    if (!b) { b = box(); b.querySelector('.gcard').innerHTML = G.html || ''; }
    if (dlg && b.parentNode !== dlg) dlg.appendChild(b); else if (!dlg && b.parentNode !== document.body) document.body.appendChild(b);
    const ring = b.querySelector('.gring'), pt = b.querySelector('.gpoint');
    const el = G.el && document.body.contains(G.el) && visible(G.el) ? G.el : null;
    if (el) {
      const r = el.getBoundingClientRect(); const pad = 6;
      Object.assign(ring.style, { display: 'block', left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
      const below = r.bottom + 46 < innerHeight; // point from below if there's room, else from above
      Object.assign(pt.style, { display: G.orbPoints ? 'none' : 'block', left: Math.min(innerWidth - 40, Math.max(4, r.left + r.width / 2 - 16)) + 'px', top: (below ? r.bottom + 4 : r.top - 42) + 'px' });
      pt.classList.toggle('up', !below);
      // never cover the thing it's pointing at: if they overlap, the card moves to the top of the screen
      const card = b.querySelector('.gcard'); const c = card.getBoundingClientRect();
      const hit = !(c.right < r.left || c.left > r.right || c.bottom < r.top - 50 || c.top > r.bottom + 50);
      if (hit && !card.classList.contains('top')) card.classList.add('top'); else if (!hit && card.classList.contains('top') && r.bottom + 60 < innerHeight - (c.height + 120)) card.classList.remove('top');
    } else { ring.style.display = 'none'; pt.style.display = 'none'; }
    G.raf = requestAnimationFrame(place); // keep up with scrolling and the page changing
  }
  // The desktop orb (when it's on) shows the same step with its own Next button.
  function mirror() { const st = G.steps[G.i]; if (!st || window.MILO_REMOTE) return; fetch('/api/orb/guide', { method: 'POST', headers: { 'content-type': 'application/json', 'x-milo': '1' }, body: JSON.stringify({ text: st.say, i: G.i, n: G.steps.length, title: (GUIDES[G.name] || {}).title || '' }) }).catch(() => {}); }
  function go(d) { if (!G.on) return; G.i = Math.max(0, G.i + d); if (G.i >= G.steps.length) return end(true); show(); }
  function end(done) {
    G.on = false; cancelAnimationFrame(G.raf); const b = $('#guidex'); if (b) b.remove();
    if (!window.MILO_REMOTE) fetch('/api/orb/guide', { method: 'POST', headers: { 'content-type': 'application/json', 'x-milo': '1' }, body: JSON.stringify({ end: true, done: !!done }) }).catch(() => {});
  }
  // Leaving the page the walkthrough is on ends it (here and on the desktop orb). Pages the walkthrough goes to
  // itself, or that pressing the button it points at opens (like a new Pod), don't count.
  const top = (h) => String(h || '').split(/[/?]/)[0];
  addEventListener('hashchange', () => {
    if (!G.on || Date.now() - (G.nav || 0) < 1500) return;
    const h = top(hash()); if (h === top(G.page)) return;
    if (G.steps.slice(G.i).some((s) => s.route && top(s.route) === h)) return;
    end(false);
  });
  // Milo's window closing or reloading in the middle of a walkthrough: the desktop orb stops showing it too.
  addEventListener('pagehide', () => { if (G.on && !window.MILO_REMOTE) try { fetch('/api/orb/guide', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', 'x-milo': '1' }, body: JSON.stringify({ end: true }) }); } catch {} });
  function start(name) { const g = GUIDES[name]; if (!g) return false; if (G.on) end(); Object.assign(G, { on: true, name, i: 0, steps: g.steps }); show(); return true; }

  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-g]'); if (g && g.closest('#guidex')) { e.preventDefault(); const a = g.dataset.g; if (a === 'next') go(1); else if (a === 'back') go(-1); else end(false); return; }
    const w = e.target.closest('[data-guide]'); if (w) { e.preventDefault(); start(w.dataset.guide); return; }
    // pressing the thing the orb is pointing at moves on by itself
    if (G.on && G.el && G.steps[G.i] && G.steps[G.i].act === 'click' && (G.el === e.target || G.el.contains(e.target))) { const at = G.i; setTimeout(() => { if (G.on && G.i === at) go(1); }, 900); }
  }, true);
  document.addEventListener('keydown', (e) => { if (G.on && e.key === 'Escape') end(false); });

  // "Where's the backup button?": find the best match on the page you're on (buttons, links, boxes, menu
  // items, headings) and point at it, one step, with the desktop orb flying over too.
  function find(q) {
    const stop = new Set(['where', 'wheres', 'is', 'the', 'a', 'an', 'find', 'show', 'me', 'how', 'do', 'i', 'to', 'can', 'button', 'page', 'on', 'this', 'my', 'please', 'for', 'of', 'it', 'help', 'finding', 'locate', 'get']);
    const words = String(q || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !stop.has(w));
    if (!words.length) return false;
    const cands = [...document.querySelectorAll('main button, main a, main input, main select, main textarea, main summary, main h1, main h2, main h3, main .lb, nav a, .navlist a, .setnav a, .topbar button')].filter(visible).filter((e) => !e.closest('#guidex'));
    let best = null, bestScore = 0;
    for (const e of cands) {
      const t = ((e.innerText || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.title || '') + ' ' + (e.placeholder || '') + ' ' + (e.name || '')).toLowerCase();
      let sc = 0; for (const w of words) { if (new RegExp('\\b' + w).test(t)) sc += 2; else if (t.includes(w.slice(0, 5))) sc += 1; }
      if (sc && /^(button|a|input|select|textarea|summary)$/i.test(e.tagName)) sc += 0.5; // prefer things you can press
      if (sc > bestScore) { best = e; bestScore = sc; }
    }
    if (!best || bestScore < 2) return false;
    const label = (best.innerText || best.getAttribute('aria-label') || best.placeholder || '').trim().split('\n')[0].slice(0, 50);
    if (G.on) end();
    Object.assign(G, { on: true, name: '_find', i: 0, steps: [{ act: 'look', say: label ? `Here: “${label}”.` : 'Here it is.' }] });
    GUIDES._find = { title: 'Found it', steps: G.steps };
    G.el = best; best.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => { if (G.on && G.name === '_find') { draw(); flyOrb(best); } }, 380);
    setTimeout(() => { if (G.on && G.name === '_find') end(true); }, 12000);
    return true;
  }
  window.MiloGuide = { _guides: GUIDES, find, start, end, next: () => go(1), back: () => go(-1), has: (n) => !!GUIDES[n], active: () => G.on && G.name, list: () => Object.entries(GUIDES).filter(([k]) => !k.startsWith('setup-')).map(([k, v]) => [k, v.title]) };
})();
