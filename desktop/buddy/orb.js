// Milo's desktop orb: click to talk, drag to move, right-click for options.
// Ctrl+Shift+Space (Cmd+Shift+Space on a Mac) from any app: talk. Press again to send.
const $ = (id) => document.getElementById(id);
const SEEN = new Set();
const ORB_SUGG = ['What can Milo do for me?', 'How do I make a Pod?', 'What’s a Milo Mini?', 'How do I connect my phone?', 'Plan my day', 'Help me write a quick email', 'Explain this in simple words', 'Give me 5 ideas for a weekend project', 'Summarize a long article for me', 'Make me a packing list', 'What should I cook tonight?', 'Turn my notes into a to-do list', 'Write a polite follow-up message', 'Give me a 10-minute workout', 'How do I make a project?', 'What’s Think Tank?', 'How do I connect Claude?', 'What AI should I use for coding?', 'Help me name my business', 'Draft a social media post', 'Explain how compound interest works', 'Make a grocery list for the week', 'How do I set up Hey Milo?', 'Write a thank-you note', 'Help me plan a budget', 'What are good questions for an interview?', 'Give me a fun fact', 'How do I back up Milo?', 'Help me prepare for a meeting', 'Rewrite this to sound professional', 'Give me a study plan for a test', 'What’s an automation?', 'How do I add a Brain?', 'Brainstorm gift ideas', 'Help me decide between two options', 'Write a short bio for me', 'Translate a sentence to Spanish', 'Explain a term I keep hearing', 'How do I free up memory?', 'Recommend a book like one I liked', 'Help me write a product description', 'Make a checklist for moving house', 'How do I share a project?', 'What’s my computer good at running?', 'Give me ideas for a date night', 'Help me reply to a tricky email', 'Outline a presentation', 'Explain what an API key is', 'How do I use Help with my screen?', 'Plan a road trip', 'Make a morning routine', 'Suggest a name for a pet', 'Help me write a cover letter', 'Break a big goal into steps', 'Give me 3 ways to save money', 'Explain the news simply', 'What’s a good habit to start?', 'Write a birthday message', 'Help me fix a spreadsheet formula', 'What does this error mean?', 'How do I change the orb’s look?', 'Make a weekly cleaning schedule', 'Help me write a review', 'Give me ideas for a YouTube video', 'Explain a recipe step by step', 'Help me learn a new word each day', 'What’s the best way to take notes?', 'Write a short story for kids', 'Suggest a weekend hobby', 'Help me plan a party', 'Draft a text to my landlord', 'Make me a reading list', 'Give me interview tips', 'Help me write a speech', 'Explain how AI works, simply', 'What should I ask a contractor?', 'Make a meal plan', 'Help me write an invoice', 'Give me a riddle', 'How do I make Milo talk faster?', 'Help me organize my files', 'What’s a good productivity trick?', 'Write a LinkedIn post', 'Help me compare two products', 'Teach me a quick keyboard shortcut', 'Give me ideas for a logo', 'Help me write a complaint', 'Explain taxes simply', 'Plan my week', 'Suggest a podcast topic', 'Help me write a poem', 'How do I build a habit tracker?', 'Give me a motivational push', 'Help me learn to cook', 'Explain a math problem', 'What’s a good stretch for my back?', 'Write a FAQ for my business', 'Help me set goals for the year', 'Give me a trivia question', 'How do I turn off the orb?', 'Make a list of questions to ask a doctor', 'Explain how to use a VPN', 'Help me write a newsletter', 'Suggest a good name for a project']; // a fresh three every time the chat opens
const S = { state: 'idle', open: false, msgs: [], rec: null, watching: false, pending: false, popTimer: 0 };
const SCREEN = /\b(look|looking|see|seeing|screen|this|that|here|page|video|read|explain|error|window|picture|image|showing|open)\b/i;
const WATCH = /\b(watch|keep an eye|follow along|watch this)\b/i;
const STOPWATCH = /\b(stop watching|done|that'?s it|explain|what did (you|it) (see|show)|how do (i|you) do (this|that)|summari[sz]e)\b/i;
const LABEL = { idle: 'Here if you need me', listening: 'Listening… press again to send', thinking: 'Thinking…', watching: 'Watching', speaking: 'Speaking', offline: 'Milo isn’t running' };

// ---- tabs: up to 3 chats of your own, plus one small extra tab for a walkthrough or news ----
// Walkthroughs and notifications never land in the chat you're in: they get their own little tab, which goes away
// once it's done (the walkthrough ends, or you've read the news and gone back to your chat). A chat left alone for
// 4 hours starts fresh next time (the old one stays in Milo › Chats).
const MAX_TABS = 3, IDLE_RESET = 4 * 3600e3;
const T = { tabs: [], cur: '', last: '', side: null };
const tid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const plain = (m) => ({ role: m.role, text: m.text, go: m.go || '' });
function loadTabs() {
  try { const j = JSON.parse(localStorage.getItem('orbTabs') || 'null'); if (j && Array.isArray(j.tabs)) { T.tabs = j.tabs.slice(0, MAX_TABS + 1).map((t) => ({ id: t.id || tid(), msgs: (t.msgs || []).filter((m) => m && m.text).slice(-40).map(plain), chatId: t.chatId || '', at: t.at || Date.now(), fresh: !!t.fresh, topic: t.topic || '', sys: !!t.sys })); T.cur = j.cur; } } catch {}
  if (!T.tabs.length) T.tabs = [{ id: tid(), msgs: [], chatId: '', at: Date.now(), fresh: false }];
  if (!T.tabs.some((t) => t.id === T.cur)) T.cur = T.tabs[0].id;
}
function saveTabs() { try { localStorage.setItem('orbTabs', JSON.stringify({ cur: chatTab().id, tabs: T.tabs.map((t) => ({ id: t.id, chatId: t.chatId, at: t.at, fresh: t.fresh, topic: t.topic || '', sys: !!t.sys, msgs: t.msgs.slice(-40).map(plain) })) })); } catch {} }
function chatTab() { return T.tabs.find((t) => t.id === (T.cur === 'side' ? T.last : T.cur)) || T.tabs[0]; } // where your own messages go
function viewTab() { return T.cur === 'side' && T.side ? T.side : chatTab(); } // what's on screen
function sideTab() { if (!T.side) T.side = { id: 'side', msgs: [], unread: 0, guide: null }; return T.side; }
function switchTab(id) {
  if (id === 'side') { if (!T.side) return; if (T.cur !== 'side') T.last = T.cur; T.cur = 'side'; T.side.unread = 0; }
  else { if (T.cur === 'side' && T.side && !T.side.guide && !T.side.help && !S.sg) T.side = null; T.cur = id; S.sugg = null; } // read the news, back to your chat: the news tab goes away
  saveTabs(); draw(); setTimeout(() => $('q').focus(), 30);
}
const userTabs = () => T.tabs.filter((t) => !t.sys).length;
function newChat() { if (userTabs() >= MAX_TABS) return; const t = { id: tid(), msgs: [], chatId: '', at: Date.now(), fresh: true }; T.tabs.push(t); switchTab(t.id); }
function closeTab(id) {
  T.tabs = T.tabs.filter((t) => t.id !== id); if (!T.tabs.length) T.tabs.push({ id: tid(), msgs: [], chatId: '', at: Date.now(), fresh: true });
  if (T.cur === id || (T.cur === 'side' && T.last === id)) T.cur = T.tabs[T.tabs.length - 1].id;
  saveTabs(); draw();
}
function closeSide() { if (S.sg) { S.sg = null; S.pointing = false; window.orb.pointDone && window.orb.pointDone(); } if (T.side && T.side.guide) window.orb.api('POST', '/api/orb/guide/ctl', { do: 'stop' }).catch(() => {}); T.side = null; if (T.cur === 'side') T.cur = chatTab().id; saveTabs(); draw(); }
function tabName(t, i) { const q = (t.msgs.find((m) => m.role === 'you') || {}).text; return t.topic && !q ? 'About: ' + t.topic : q ? (q.length > 16 ? q.slice(0, 15) + '…' : q) : 'Chat ' + (i + 1); }
function drawTabs() {
  const box = $('tabs'); if (!box) return; box.innerHTML = ''; const v = viewTab();
  const mk = (cls, label, title, onclick, onx) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tab ' + cls; b.title = title; const l = document.createElement('span'); l.textContent = label; b.appendChild(l); b.onclick = onclick;
    if (onx) { const x = document.createElement('i'); x.className = 'tx'; x.textContent = '×'; x.title = 'Close'; x.onclick = (e) => { e.stopPropagation(); onx(); }; b.appendChild(x); } box.appendChild(b); return b; };
  T.tabs.forEach((t, i) => mk((v === t ? 'on' : '') + (S.pending && S.pendTab === t.id ? ' busy' : ''), tabName(t, i), 'Your chat ' + (i + 1) + (T.tabs.length > 1 ? ' (× closes it here; it stays in Milo › Chats)' : ''), () => switchTab(t.id), T.tabs.length > 1 ? () => closeTab(t.id) : null));
  if (T.side) mk('side' + (v === T.side ? ' on' : '') + (T.side.unread ? ' new' : ''), T.side.guide ? (T.side.guide.title || 'Walkthrough') : T.side.help ? 'Help: ' + T.side.help.goal : 'News' + (T.side.unread ? ' · ' + T.side.unread : ''), T.side.guide ? 'The walkthrough you’re doing. It closes by itself when it ends.' : 'Notifications. This tab goes away once you’ve read it.', () => switchTab('side'), closeSide);
  if (userTabs() < MAX_TABS) { const p = document.createElement('button'); p.type = 'button'; p.className = 'tabplus'; p.textContent = '+'; p.title = 'New chat (up to ' + MAX_TABS + ')'; p.setAttribute('aria-label', 'New chat'); p.onclick = newChat; box.appendChild(p); }
}
loadTabs();

// An answer about doing something on another website (with steps): offer to walk you through it right there.
function helpOffer(t, text) {
  const x = String(text || ''); const urls = (x.match(/https?:\/\/[^\s)>\]"'`]+/g) || []).filter((u) => !/localhost|127\.0\.0\.1/.test(u));
  const steps = (x.match(/^\s*(\d+[.)]|[-*•])\s+\S/gm) || []).length;
  if (!(steps >= 2 && /\b(sign in|log in|click|press|go to|create|api key|token|settings|console|dashboard|enable|credentials|repo|oauth)\b/i.test(x) && (urls.length || /\b(console|dashboard|github|google cloud|vercel|supabase|stripe)\b/i.test(x)))) return null;
  const q = [...t.msgs].reverse().find((m) => m.role === 'you');
  return { goal: String((q && q.text) || 'Set this up').slice(0, 200), url: ((urls.find((u) => /console|dashboard|settings|keys|new|github\.com/i.test(u)) || urls[0] || '').replace(/[.,;:]+$/, '')), notes: x.slice(0, 3000) };
}
function secs(t0) { const s = Math.max(0, Math.round((Date.now() - t0) / 1000)); return s < 60 ? s + 's' : Math.floor(s / 60) + 'm ' + (s % 60) + 's'; }
setInterval(() => { const e = document.querySelector('.think .tsec'); if (e && S.thinkAt) e.textContent = secs(S.thinkAt); }, 1000);
function set(state) { const was = S.state; S.state = state; if ((was === 'thinking') !== (state === 'thinking') && S.open) setTimeout(draw, 0); setTimeout(sendPaint, 0); $('app').className = 's-' + state + ($('app').classList.contains('dragging') ? ' dragging' : ''); $('state').textContent = LABEL[state] || ''; $('watchBtn').classList.toggle('on', S.watching); $('watchBtn').textContent = S.watching ? 'Explain what you saw' : 'Watch this'; $('talkBtn').classList.toggle('on', !!S.rec); }
function add(role, text, go, action, tab) { const t = tab || chatTab(); t.msgs.push({ role, text, go, action }); if (t.msgs.length > 40) t.msgs.splice(0, t.msgs.length - 40); if (t !== T.side) { t.at = Date.now(); saveTabs(); } draw(); }
function draw() {
  drawTabs(); const view = viewTab(), msgs = view.msgs, side = view === T.side;
  const box = $('msgs'); box.innerHTML = '';
  if (!msgs.length && !side) { const d = document.createElement('div'); d.className = 'm milo'; d.textContent = 'Hi. Ask me anything, or press Help with my screen and tell me what you need.'; box.appendChild(d);
    const row = document.createElement('div'); row.className = 'orbsugg'; S.sugg = S.sugg || ORB_SUGG.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    for (const q of S.sugg) { const b = document.createElement('button'); b.className = 'go'; b.textContent = q; b.onclick = () => command(q); row.appendChild(b); } box.appendChild(row); }
  for (const m of msgs) { const d = document.createElement('div'); d.className = 'm ' + m.role; d.textContent = m.text;
    if (m.sg && m === msgs[msgs.length - 1] && S.sg) { const row = document.createElement('div'); row.className = 'grow-btns'; for (const [k, l] of m.sg) { const b = document.createElement('button'); b.className = 'go' + (k === 'next' || k === 'again' ? ' gnext' : ''); b.textContent = l; b.onclick = () => (k === 'stop' ? sgStop() : sgStep()); row.appendChild(b); } d.appendChild(row); }
    if (m.offer && !side && m === msgs[msgs.length - 1] && !S.sg) { const b = document.createElement('button'); b.className = 'go gnext'; b.textContent = 'Walk me through it on screen ›'; b.onclick = () => { const o = m.offer; m.offer = null; const sd = sideTab(); sd.help = { ...o }; sd.msgs = sd.msgs.filter((z) => !z.sgm && !z.hb); sd.msgs.push({ role: 'milo', text: `Let’s do it: ${o.goal}.\n${o.url ? 'Open the page, then press Start. ' : 'Open the website, then press Start. '}I’ll point at each thing to press. Click me any time to make me rest.`, hb: true }); switchTab('side'); }; d.appendChild(document.createElement('br')); d.appendChild(b); }
    if (m.hb && side && T.side && T.side.help && !S.sg) { const hp = T.side.help; const row = document.createElement('div'); row.className = 'grow-btns'; // "Have the orb walk me through it", handed over from a chat
      const mk = (l, cls, f) => { const b = document.createElement('button'); b.className = 'go' + cls; b.textContent = l; b.onclick = f; row.appendChild(b); };
      if (hp.url) mk('Open the page', '', () => { hp.opened = true; window.orb.openUrl(hp.url); });
      mk(hp.url && !hp.opened ? 'Open it and start ›' : 'Start ›', ' gnext', () => { if (hp.url && !hp.opened) { hp.opened = true; window.orb.openUrl(hp.url); setTimeout(() => sgStart(hp.goal, hp), 3500); } else sgStart(hp.goal, hp); });
      mk('Not now', '', () => sgStop()); d.appendChild(row); }
    if (m.gstep && side && S.guide) { const row = document.createElement('div'); row.className = 'grow-btns'; for (const [k, l] of [['back', 'Back'], ['next', S.guide.last ? 'Done' : 'Next ›'], ['stop', 'Stop']]) { if (k === 'back' && !S.guide.i) continue; const b = document.createElement('button'); b.className = 'go' + (k === 'next' ? ' gnext' : ''); b.textContent = l; b.onclick = () => window.orb.api('POST', '/api/orb/guide/ctl', { do: k }); row.appendChild(b); } d.appendChild(row); } if (m.go) { const b = document.createElement('button'); b.className = 'go'; b.textContent = 'Open in Milo'; b.onclick = () => window.orb.openMilo(m.go); d.appendChild(document.createElement('br')); d.appendChild(b); } if (m.action && m.action.confirm && !m.action.done) { const b = document.createElement('button'); b.className = 'go yes'; b.textContent = 'Yes: ' + m.action.label; b.onclick = async () => { b.disabled = true; try { const r = await window.orb.api('POST', '/api/orb/act', { id: m.action.id }); m.action.done = true; add('milo', r.say || 'Done.', r.open); speak(r.say || 'Done.'); } catch (e) { add('milo', e.message); } }; d.appendChild(document.createElement('br')); d.appendChild(b); }
    box.appendChild(d); }
  if (!side && (S.pending ? S.pendTab === view.id : (S.state === 'thinking' || S.looking))) { // working on it: dots, what it's doing, and the seconds going by
    const d = document.createElement('div'); d.className = 'm milo think'; S.thinkAt = S.thinkAt || Date.now();
    d.innerHTML = '<span class="tdots"><i></i><i></i><i></i></span><span class="tlab"></span><span class="tsec"></span>';
    d.querySelector('.tlab').textContent = S.looking ? 'Looking at your screen' : 'Thinking'; d.querySelector('.tsec').textContent = secs(S.thinkAt); box.appendChild(d);
  } else S.thinkAt = 0;
  if (!side && view.chatId && msgs.length) { const l = document.createElement('button'); l.className = 'go hist'; l.textContent = 'See this conversation in Milo'; l.onclick = () => window.orb.openMilo('#/chats/' + view.chatId); box.appendChild(l); }
  box.scrollTop = box.scrollHeight;
}
async function open(on, toSide) { S.open = on; if (on) { loadAi(); S.sugg = null;
  for (const t of T.tabs) if (t.msgs.length && Date.now() - t.at > IDLE_RESET) { t.msgs = []; t.chatId = ''; t.fresh = true; } // left alone for hours: start fresh
  if (toSide && T.side) { if (T.cur !== 'side') T.last = T.cur; T.cur = 'side'; T.side.unread = 0; } await window.orb.big(true); $('bubble').hidden = false; $('badge').hidden = true; draw(); setTimeout(() => $('q').focus(), 50); } else { $('bubble').hidden = true; await window.orb.big(false); } }

// ---- speaking ----
let audio = null;
// The send button turns into a stop button while Milo is thinking or talking (like Claude and ChatGPT).
function busy() { return S.pending || S.state === 'speaking' || S.state === 'thinking'; }
function sendPaint() { const b = $('sendBtn'); if (!b) return; const on = busy(); b.classList.toggle('stop', on); b.textContent = on ? '■' : '↑'; b.setAttribute('aria-label', on ? 'Stop' : 'Send'); b.title = on ? 'Stop' : 'Send'; }
function hush() { try { if (audio) { audio.pause(); audio = null; } } catch {} try { speechSynthesis.cancel(); } catch {} }
function stopAll() {
  hush();
  if (S.pending) { S.pending = false; S.ignoreNext = true; add('milo', 'Stopped.'); }
  if (S.sg) sgStop();
  set(S.watching ? 'watching' : 'idle');
}
async function speak(text) {
  hush(); set('speaking');
  const done = () => { if (S.state === 'speaking') set(S.watching ? 'watching' : 'idle'); };
  try {
    const r = await window.orb.api('POST', '/api/tts', { text });
    if (r && r.audio) { if (audio) audio.pause(); audio = new Audio(`data:${r.type};base64,${r.audio}`); audio.onended = done; audio.onerror = done; await audio.play(); return; }
  } catch {}
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text.slice(0, 600)); u.onend = done; u.onerror = done; speechSynthesis.speak(u); } catch { done(); }
}

// ---- asking ----
async function ask(question, images, mode, seconds) {
  const t = chatTab(); S.pendTab = t.id; set('thinking'); S.pending = true; draw();
  try { await window.orb.api('POST', '/api/look', { question, images: images || [], mode: mode || 'look', seconds: seconds || 0, chatId: t.chatId || '', fresh: !t.chatId && !!t.fresh, topic: t.topic || '' }); }
  catch (e) { S.pending = false; add('milo', e.message); set('idle'); }
}
// ---- "Where do I click?": looks at your screen and points at the next thing, step by step ----
const POINT_RE = /^(where (do|should|can) i (click|go|press|type|find)|what (do|should) i (click|press|do) next|what('?s| is) next|next step|(i )?(can'?t|cannot|can not|don'?t) (find|see)|(can|could) you (show|point|find)|show me|(where'?s|where is|where are|find|point (to|at)|help me find) )/i;
const HELPDO_RE = /^(?:help me|walk me through|guide me(?: through)?|show me how to) (set ?up|sign up|create|connect|turn on|enable|configure|install|get to|change|add|make|log ?in|open|navigate|finish|do)\b(.{3,})/i;
// Help on any website happens in the small extra tab, so your chat stays as it was.
async function sgStart(goal, opts = {}) {
  const sd = sideTab(); sd.help = { goal, url: opts.url || (sd.help && sd.help.url) || '', notes: opts.notes || (sd.help && sd.help.notes) || '' }; sd.msgs = sd.msgs.filter((m) => !m.sgm && !m.hb);
  S.sg = { goal, notes: sd.help.notes, history: [] }; if (T.cur !== 'side') T.last = T.cur; T.cur = 'side'; draw(); await sgStep();
}
function sgStop(msg) { S.sg = null; S.pointing = false; window.orb.markHide && window.orb.markHide(); window.orb.pointDone && window.orb.pointDone();
  if (T.side) { T.side.help = null; if (msg) T.side.msgs.push({ role: 'milo', text: msg, sgm: true }); else { T.side.msgs = T.side.msgs.filter((m) => !m.sgm && !m.hb); if (!T.side.msgs.length && !T.side.guide) { T.side = null; if (T.cur === 'side') T.cur = chatTab().id; } } }
  draw(); }
async function sgStep() {
  if (!S.sg) return; const sg = S.sg; sg.paused = false;
  $('state').textContent = 'Looking at your screen…'; S.looking = true; S.thinkAt = Date.now(); if (S.open) draw(); // the chat stays open; it turns see-through for the screenshot
  let r; try { r = await window.orb.locate(sg.goal, sg.history, sg.notes || ''); } catch (e) { r = { error: e.message }; }
  $('state').textContent = 'Here if you need me'; S.looking = false;
  if (S.sg !== sg) return;
  const say = (text, btns, pointing) => { const t = sideTab(); t.msgs = t.msgs.filter((m) => !m.hb); t.msgs.push({ role: 'milo', text, sg: btns, sgm: true }); if (t.msgs.length > 30) t.msgs.splice(0, t.msgs.length - 30); if (T.cur !== 'side') { T.last = T.cur; T.cur = 'side'; } if (pointing) { S.pointing = true; return; } if (S.open) draw(); else open(true); }; // while it points, the chat stays tucked away
  if (!r || r.error) return say((r && r.error) || 'Something went wrong looking at your screen.', [['again', 'Try again'], ['stop', 'Stop']]);
  if (r.action === 'done') { sgStop('That’s it, you’re done!'); return speak('That’s it, you’re done!'); }
  if (!r.found) return say(`${r.say || 'I can’t see it on the screen right now.'}\nPress “Look again” when you’ve done that.`, [['again', 'Look again'], ['stop', 'Stop']]);
  sg.history.push(r.say); speak(r.say);
  say(`${sg.history.length}. ${r.say}\nI’m pointing at it. Do it, then press Next (open me to see this).`, [['next', 'Next ›'], ['stop', 'Stop']], true);
}
async function command(text) {
  const t = String(text || '').trim(); if (!t) return; clearTimeout(S.popTimer);
  if (T.cur === 'side' && !S.sg && !(T.side && T.side.help)) { T.cur = chatTab().id; if (T.side && !T.side.guide) T.side = null; } // typing on the news tab: back to your chat
  add('you', /sbp_[A-Za-z0-9_]{20,}/.test(t) ? 'sbp_•••• (Supabase token)' : t); // never show a pasted token
  if (S.watching) { if (STOPWATCH.test(t) || t.length > 12) return stopWatch(t); }
  if (S.pending) { add('milo', 'Still thinking about the last one…'); return; }
  if (WATCH.test(t)) return startWatch();
  if (S.awaitGoal) { S.awaitGoal = false; return sgStart(t); }
  if (POINT_RE.test(t.trim())) { if (/^(what (do|should) i (click|press|do) next|what('?s| is) next|next step|where (do|should|can) i (click|go|press|type)|(i )?(can'?t|cannot|don'?t) (find|see) (it|that|this|anything)|(can|could) you show me( where| how)?( it| that| this)?( please)?|show me( where| how)?( it| that| this)?( please)?)\W*$/i.test(t.trim())) { if (S.sg) return sgStep(); S.awaitGoal = true; add('milo', 'What are you trying to do? (For example: “set up a project in Google Cloud Console”.)'); return; } return sgStart(t); }
  { const hm = t.match(HELPDO_RE); // "help me set up Google Cloud Console": on-screen, step by step (Milo's own pages have their own walkthroughs)
    const miloPage = /\b(milo|relay|supabase|pods?|automations?|cowork|crew|engines?|my phone|pair)\b/i.test(t) && !/google|console|aws|azure|stripe|shopify|website|\bsite\b|portal|dashboard/i.test(t);
    if (hm && !miloPage) return sgStart(hm[2] + (hm[3] || '')); }
  if (/walk me|show me how|guide me/i.test(t)) { const l = t.toLowerCase(); const g = /relay|supabase/.test(l) ? 'relay' : /phone|pair/.test(l) ? 'phone' : /\bai\b|engine|claude|chatgpt|gemini/.test(l) ? 'ai' : /automation/.test(l) ? 'automation' : /\bpod/.test(l) ? 'pod' : /cowork|share|friend|crew/.test(l) ? 'cowork' : /connect|gmail|notion|slack|stripe|calendar/.test(l) ? 'connector' : /project/.test(l) ? 'project' : ''; if (g) { window.orb.openMilo(); setTimeout(() => window.orb.api('POST', '/api/orb/guide/ctl', { do: 'start', name: g }), 1200); add('milo', 'Opening Milo. Follow the glowing outline and the pointing hand; press Next here or in Milo when you’re ready.'); return; } }
  let img = '';
  const wantShot = S.screenAsk || SCREEN.test(t); S.screenAsk = false;
  if (wantShot) { try { img = await window.orb.shot(); } catch {} if (!img) add('milo', 'I couldn’t see your screen. On a Mac, allow Milo in System Settings › Privacy & Security › Screen Recording, then ask again.'); }
  ask(t, img ? [img] : []);
}
async function startWatch() { S.watching = true; await window.orb.watchStart(); set('watching'); add('milo', 'Yes, watching. Say or press “Explain” when you want the steps.'); speak('Yes, watching.'); }
async function stopWatch(q) {
  const r = await window.orb.watchStop(); S.watching = false;
  if (!r.frames.length) { add('milo', 'I didn’t catch anything. On a Mac, allow Milo under Screen Recording first.'); set('idle'); return; }
  ask(q || 'Explain what you watched, and how I do it step by step.', r.frames, 'watch', r.seconds);
}

// ---- push to talk (Milo's ears run on your computer) ----
async function talk() {
  if (S.rec) return stopTalk();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    const ctx = new AudioContext({ sampleRate: 16000 }); const src = ctx.createMediaStreamSource(stream);
    const node = ctx.createScriptProcessor(4096, 1, 1); const chunks = [];
    node.onaudioprocess = (e) => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    src.connect(node); node.connect(ctx.destination);
    S.rec = { stream, ctx, node, chunks, t0: Date.now() };
    set('listening'); if (!S.open) open(true);
    setTimeout(() => { if (S.rec && Date.now() - S.rec.t0 >= 29000) stopTalk(); }, 30000);
  } catch { add('milo', 'I can’t hear you. Allow the microphone for Milo, then try again.'); if (!S.open) open(true); }
}
async function stopTalk() {
  const r = S.rec; S.rec = null; if (!r) return;
  r.node.disconnect(); r.stream.getTracks().forEach((t) => t.stop()); await r.ctx.close();
  const n = r.chunks.reduce((a, c) => a + c.length, 0); const pcm = new Float32Array(n); let o = 0; for (const c of r.chunks) { pcm.set(c, o); o += c.length; }
  if (n < 16000 * 0.4) { set('idle'); return; }
  set('thinking');
  const b = new Uint8Array(pcm.buffer); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  try { const res = await window.orb.api('POST', '/api/stt', { pcm: btoa(s) }); set('idle'); if (res.text) command(res.text); else add('milo', 'I didn’t catch that.'); }
  catch (e) { set('idle'); add('milo', e.message); }
}

// ---- answers and nudges from Milo ----
window.orb.on('event', ({ type, data }) => {
  if (type === 'offline') { set('offline'); return; }
  if (S.state === 'offline') set('idle');
  if (type === 'look' && data.state === 'reply' && S.ignoreNext) { S.ignoreNext = false; return; }
  if (type === 'look' && data.state === 'reply') { const was = S.pending; S.pending = false; const cid = ((String(data.chat || '').match(/#\/chats\/([\w-]+)/) || [])[1]) || '';
    const t = (was && T.tabs.find((x) => x.id === S.pendTab)) || (cid && T.tabs.find((x) => x.chatId === cid)) || chatTab(); if (cid) { t.chatId = cid; t.fresh = false; }
    add('milo', data.text, '', data.action, t); { const of = helpOffer(t, data.text); if (of) t.msgs[t.msgs.length - 1].offer = of; } if (!S.open) { $('badge').hidden = false; buzz('info'); } speak(data.text + (data.action && data.action.confirm ? ' Want me to go ahead?' : '')); if (data.action && !data.action.confirm && data.action.open) window.orb.openMilo(data.action.open); }
  else if (type === 'notice' && data.text) { buzz('info'); pop(data.text); }
  else if (type === 'relay-setup' && data) { if (data.error) { buzz('problem'); pop(data.error); } else if (data.done) { buzz('done'); pop('Your own relay is ready. Milo restarts now; then pair your phone again in Settings › Phone.'); speak('Your own relay is ready.'); } else if (data.step && data.step !== S.relayStep) { S.relayStep = data.step; add('milo', data.step); } }
  else if (type === 'orb-point') S.pointing = true;
  else if (type === 'orb-about' && data && data.feature) { // "Talk to the orb about this" on a page in Milo: a chat about that feature
    const f = data.feature; let t = T.tabs.find((x) => x.topic === f && !x.msgs.some((m) => m.role === 'you'));
    if (!t) { const full = userTabs() >= MAX_TABS; if (full) T.tabs = T.tabs.filter((x) => !x.sys); t = { id: tid(), msgs: [], chatId: '', at: Date.now(), fresh: true, topic: f, sys: full }; T.tabs.push(t);
      t.msgs.push({ role: 'milo', text: `What about ${f} did you want to know? Or do you have an idea you want to make with it? Tell me what you’re after and I’ll suggest how to do it.` }); }
    switchTab(t.id); seen(); open(true);
    if (data.ask && !S.pending) { add('you', data.ask, '', null, t); ask(data.ask); } } // a page asked the orb a ready-made question ("Ask the orb why")
  else if (type === 'orb-help' && data && data.goal) { // a chat handed this job to the orb: it offers to walk you through it on the website
    if (S.sg) sgStop(); const sd = sideTab(); sd.help = { goal: data.goal, url: data.url || '', notes: data.notes || '' }; sd.msgs = sd.msgs.filter((m) => !m.sgm && !m.hb);
    sd.msgs.push({ role: 'milo', text: `Let’s do it: ${data.goal}.\n${data.url ? 'Open the page, then press Start. ' : 'Open the website you’re setting this up on, then press Start. '}I’ll point at each thing to press, one step at a time. Click me any time to make me rest.`, hb: true });
    if (T.cur !== 'side') T.last = T.cur; T.cur = 'side'; buzz('need'); seen(); open(true, true); speak('Let’s do it. Press start when you’re ready.');
  }
  else if (type === 'orb-guide' && data) { // a walkthrough in Milo: show the step here too, with a Next button
    if (data.end) { S.guide = null; S.guideKey = ''; // the walkthrough's tab goes away (news in it stays until you've read it)
      if (T.side) { T.side.guide = null; T.side.msgs = T.side.msgs.filter((m) => !m.gstep); if (!T.side.msgs.length || !T.side.unread) { T.side = null; if (T.cur === 'side') T.cur = chatTab().id; } }
      draw(); if (window.orb.pointDone) window.orb.pointDone(); }
    else { const key = data.i + '|' + data.text; if (S.guideKey === key) return; S.guideKey = key; // the same step only once
      const sd = sideTab(); const first = !sd.guide; sd.guide = { title: data.title || 'Walkthrough' }; S.guide = { i: data.i, last: data.i >= data.n - 1 };
      sd.msgs = sd.msgs.filter((m) => !m.gstep); sd.msgs.push({ role: 'milo', text: `${data.i + 1} of ${data.n}\n${data.text}`, gstep: true }); // only the step you're on
      if (first && T.cur !== 'side') { T.last = T.cur; T.cur = 'side'; } draw(); } // your chat stays as it was, in its own tab
  }
  else if (type === 'orb-tip' && data.text && (String(data.step).startsWith('_') || !SEEN.has('tip' + data.step))) { SEEN.add('tip' + data.step); pop(data.text); speak(data.text); } // setup guide: one note per step
  else if (type === 'handoff' && data) { buzz(data.ask ? 'need' : 'done'); pop(data.ask ? `${data.project}: “${data.title}” is waiting for your OK.` : `${data.project}: “${data.title}” is done.`, data.projectId ? `#/project/${data.projectId}` : ''); }
  else if (type === 'problem' && data) { buzz('problem'); pop(data.title || 'Something failed in Milo.', '#/settings/problems'); }
  else if (type === 'update' && data && data.latest && !data.busy && !SEEN.has('u' + data.latest)) { SEEN.add('u' + data.latest); buzz('update'); pop(`Milo ${data.latest} is ready to install.`, '#/settings/admin'); }
  else if (type === 'run' && data && data.taskId && ['done', 'failed'].includes(data.status) && !SEEN.has(data.id)) { SEEN.add(data.id); buzz(data.status === 'done' ? 'done' : 'problem'); pop(`${data.title}: ${data.status === 'done' ? 'finished' : data.status === 'failed' ? 'didn’t finish' : 'needs your check'}.`, data.projectId ? `#/project/${data.projectId}` : ''); }
});
// News makes the orb shake and run through colours until you open it (looking is enough to clear it).
const RANK = { problem: 4, need: 3, update: 2, done: 1, info: 0 };
// the orb's sound (picked in Milo › Settings › Orb)
const SND = { at: 0, last: 0, p: null, url: '' };
async function ding() {
  if (Date.now() - SND.last < 1500) return; SND.last = Date.now();
  if (!SND.p || Date.now() - SND.at > 60000) { SND.at = Date.now(); try { const st = await window.orb.api('GET', '/api/state'); SND.p = { on: true, id: 'chime', vol: 0.7, ...((((st || {}).user || {}).prefs || {}).orbSound || {}) }; if (SND.p.id === 'custom') SND.url = await window.orb.sound(); } catch {} }
  const p = SND.p || { on: true, id: 'chime', vol: 0.7 }; if (!p.on || p.id === 'none' || !window.MiloSounds) return;
  if (p.id === 'custom' && SND.url) window.MiloSounds.playUrl(SND.url, p.vol); else window.MiloSounds.play(p.id === 'custom' ? 'chime' : p.id, p.vol);
}
function buzz(kind) {
  ding(); const cur = $('app').dataset.alert; if (!cur || RANK[kind] >= RANK[cur]) $('app').dataset.alert = kind; }
function seen() { delete $('app').dataset.alert; }
// Like the old desktop helpers: a short note pops up, then tucks itself away if you don't open it.
// The chat opens and closes only when you click: news waits inside, and the orb shows a badge and glows until you look.
function pop(text, go) {
  const sd = sideTab(); sd.msgs.push({ role: 'milo', text, go }); if (sd.msgs.length > 20) sd.msgs.splice(0, sd.msgs.length - 20);
  if (!(S.open && T.cur === 'side')) sd.unread = (sd.unread || 0) + 1;
  if (S.open) { draw(); return; }
  $('badge').hidden = false;
}
window.orb.on('watching', (d) => { if (S.watching) $('state').textContent = `Watching · ${d.seconds}s · ${d.shots} shots`; });
window.orb.on('size', (d) => { $('app').classList.toggle('o-left', !!(d && d.big && d.left)); $('app').classList.toggle('o-top', !!(d && d.big && d.top)); }); // the chat opens on the side with room; the orb stays put
window.orb.on('ptt', () => talk());
window.orb.on('roam', (r) => { $('app').classList.toggle('walking', !!r.walking); $('app').classList.toggle('face-left', !!r.left); });
window.orb.on('open', () => { S.tucked = false; open(true); });
window.orb.on('untucked', () => { S.tucked = false; });
window.orb.on('closed-for-point', () => { S.open = false; $('bubble').hidden = true; });

// ---- moving and clicking the orb ----
let drag = null;
$('orb').addEventListener('pointerdown', (e) => { if (e.button !== 0) return; drag = { x: e.screenX, y: e.screenY, moved: false }; $('orb').setPointerCapture(e.pointerId); });
$('orb').addEventListener('pointermove', (e) => {
  if (!drag) return; const dx = e.screenX - drag.x, dy = e.screenY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 4) return;
  drag.moved = true; $('app').classList.add('dragging'); drag.x = e.screenX; drag.y = e.screenY; window.orb.move(dx, dy);
});
$('orb').addEventListener('pointerup', () => { const d = drag; drag = null; $('app').classList.remove('dragging'); if (!d) return; if (S.tucked) { S.tucked = false; window.orb.tuck(false); return; } if (S.resizing && !d.moved) { sizeMode(false); return; } if (d.moved) { window.orb.moved(); return; } if (S.state === 'speaking') { hush(); set('idle'); return; }
  if (S.pointing) { S.pointing = false; window.orb.pointDone && window.orb.pointDone(); window.orb.markHide && window.orb.markHide(); // clicked while pointing: back to rest until you say carry on
    if (S.sg) { S.sg.paused = true; const t = sideTab(); t.msgs.push({ role: 'milo', text: 'Resting. Press Continue when you’re ready, or just ask me something.', sg: [['next', 'Continue ›'], ['stop', 'Stop']], sgm: true }); }
    setTimeout(() => open(true, !!T.side), 480); return; }
  if ($('app').dataset.alert) { seen(); open(true, true); return; } open(!S.open); });
$('orb').addEventListener('contextmenu', (e) => { e.preventDefault(); window.orb.menu(); });
// Once you touch the chat, it stays open until you close it (a note that popped up on its own tucks away after a while only if you leave it alone).
for (const ev of ['pointerdown', 'keydown', 'focusin']) $('bubble').addEventListener(ev, () => { clearTimeout(S.popTimer); S.popTimer = 0; });
$('close').onclick = () => open(false);
$('orbhide').onclick = async () => { await open(false); S.tucked = await window.orb.tuck(true); };
$('full').onclick = () => window.orb.openMilo('');
// ---- resizing: drag the corner to make it bigger or smaller; click it (or press Esc) when it's right ----
let RS = null;
function sizeMode(on) { S.resizing = on; $('app').classList.toggle('resizing', on); $('sizeh').hidden = !on; }
$('orbsize').onclick = async () => { await open(false); sizeMode(true); };
// Walking on/off: feet = it wanders (walks or sits on your window); crossed-out feet = it stays where you put it.
function walkIcon() { const on = S.roam && S.roam !== 'float'; const b = $('orbwalk'); if (!b) return; b.classList.toggle('off', !on); b.title = on ? 'Walking: on (press to keep it still)' : 'Walking: off (press to let it walk around)'; b.setAttribute('aria-pressed', String(on)); }
$('orbwalk').onclick = async () => {
  const on = S.roam && S.roam !== 'float'; const next = on ? 'float' : (S.roamLast && S.roamLast !== 'float' ? S.roamLast : 'walk');
  if (on) S.roamLast = S.roam; S.roam = next; walkIcon(); if (window.orb.roam) window.orb.roam(next);
  try { await window.orb.api('POST', '/api/profile', { prefs: { orbRoam: next, orbRoamLast: S.roamLast } }); } catch {}
};
// Pointing at something Milo is showing you (it flew over here to do it).
window.orb.on('point', (p) => { const el = $('pointer'); if (!el) return; el.classList.toggle('down', !p.up); el.classList.add('on'); clearTimeout(S.pointT); S.pointT = setTimeout(() => el.classList.remove('on'), 7000); });
$('sizeh').addEventListener('pointerdown', async (e) => { e.preventDefault(); e.stopPropagation(); $('sizeh').setPointerCapture(e.pointerId); RS = { x: e.screenX, y: e.screenY, s0: await window.orb.sizeGet() }; });
$('sizeh').addEventListener('pointermove', (e) => { if (!RS) return; const d = ((RS.x - e.screenX) + (RS.y - e.screenY)) / 2; window.orb.size(RS.s0 + d); });
$('sizeh').addEventListener('pointerup', () => { RS = null; });
window.orb.on('zoom', (z) => { $('orb').style.zoom = z; });
$('orbset').onclick = () => { open(false); window.orb.openMilo('#/settings/orb'); };
$('ask').addEventListener('submit', (e) => { e.preventDefault(); if (busy() && !$('q').value.trim()) return stopAll(); const v = $('q').value; $('q').value = ''; if (busy()) hush(); command(v); });
$('sendBtn').addEventListener('click', (e) => { if (busy()) { e.preventDefault(); stopAll(); } });
document.querySelector('.quick').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.q === 'look') { S.screenAsk = true; add('milo', 'What do you need help with on your screen? Tell me, and I’ll take a look.'); setTimeout(() => $('q').focus(), 30); } // you say what you need; no tour of every little thing on the screen
  else if (b.dataset.q === 'watch') { if (S.watching) stopWatch(); else startWatch(); }
  else if (b.dataset.q === 'talk') talk();
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (S.state === 'speaking') { hush(); set('idle'); return; } if (S.resizing) sizeMode(false); open(false); } });
// Make the chat bigger: three sizes, press to go to the next one. Milo remembers your pick.
const CHAT_SIZES = ['normal', 'large', 'huge'];
$('chatsize').onclick = async () => { const i = (CHAT_SIZES.indexOf(S.chatSize || 'normal') + 1) % CHAT_SIZES.length; S.chatSize = CHAT_SIZES[i]; await window.orb.chatSize(S.chatSize); chatSizeIcon(); try { await window.orb.api('POST', '/api/profile', { prefs: { orbChatSize: S.chatSize } }); } catch {} };
function chatSizeIcon() { const b = $('chatsize'); if (!b) return; const big = S.chatSize === 'huge'; b.title = big ? 'Make this chat smaller' : 'Make this chat bigger'; b.setAttribute('aria-label', b.title); b.classList.toggle('on', S.chatSize && S.chatSize !== 'normal'); }
// ---- the character (Milo › Settings › Orb): the orb, one of Milo's characters, or one you made ----
const ORB_HTML = $('orb').innerHTML; let CHAR_KEY = 'orb';
async function loadChar() {
  try {
    const st = await window.orb.api('GET', '/api/state'); const pr = (((st || {}).user || {}).prefs || {}); const c = pr.orbChar || { id: 'orb' };
    if (pr.orbChatSize && pr.orbChatSize !== S.chatSize) { S.chatSize = pr.orbChatSize; if (window.orb.chatSize) window.orb.chatSize(S.chatSize); chatSizeIcon(); }
    if (window.orb.roam) window.orb.roam(pr.orbRoam || 'float'); S.roam = pr.orbRoam || 'float'; S.roamLast = pr.orbRoamLast || 'walk'; walkIcon();
    let key = c.id + (c.custom ? ':c' : ''); if (key === CHAR_KEY && !c.custom) return;
    let inner = '';
    if (c.id && c.id !== 'orb' && window.MiloChars) {
      if (c.custom) { const r = await window.orb.api('GET', '/api/characters/' + c.id); if (r && r.svg) { key += ':' + r.svg.length + ':' + r.svg.slice(-40); if (key === CHAR_KEY) return; inner = window.MiloChars.svg(c.id, r.svg); } }
      else if (window.MiloChars.has(c.id)) inner = window.MiloChars.svg(c.id);
    }
    const badge = $('badge').outerHTML; CHAR_KEY = inner ? key : 'orb';
    $('orb').innerHTML = (inner || ORB_HTML.replace(/<span id="badge"[\s\S]*?<\/span>/, '')) + (inner ? badge : '');
    if (!inner && !$('badge')) $('orb').insertAdjacentHTML('beforeend', badge);
    $('orb').classList.toggle('has-char', !!inner); if (window.orb.isChar) window.orb.isChar(!!inner);
  } catch {}
}
// Which AI answers here: pick it right in the orb (same as Milo › Settings › Orb). 👁 = can see your screen.
async function loadAi() {
  try {
    const lk = await window.orb.api('GET', '/api/look'); const sel = $('aiSel'); if (!sel || document.activeElement === sel) return;
    const all = lk.all || []; const cur = all.find((e) => e.id === lk.using);
    sel.innerHTML = '';
    const o0 = document.createElement('option'); o0.value = ''; o0.textContent = 'Pick for me' + (cur && !lk.pick ? ' (' + cur.name + ')' : ''); sel.appendChild(o0);
    for (const e of all) { const o = document.createElement('option'); o.value = e.id; o.textContent = (e.sees ? '👁 ' : '') + e.name; if (lk.pick === e.id) o.selected = true; sel.appendChild(o); }
    if (!all.length) { o0.textContent = 'No AI connected yet'; sel.disabled = true; } else sel.disabled = false;
  } catch {}
}
$('aiSel').addEventListener('change', async (e) => { try { await window.orb.api('POST', '/api/profile', { prefs: { orbEngine: e.target.value } }); add('milo', 'Okay, I’ll answer with ' + (e.target.selectedOptions[0] || {}).textContent.replace(/^👁 /, '') + ' from now on.'); } catch (er) { add('milo', er.message); } loadAi(); });
loadChar(); loadAi(); setInterval(() => { loadChar(); loadAi(); }, 30000);
set('idle'); draw();
