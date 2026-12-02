// Milo on top: a small always-on-top Milo window (Chrome and Edge "picture-in-picture" windows) that floats
// over every app. Say "Hey Milo…" or press the mic. Share your screen with it and it can answer
// "what am I looking at?", or watch a video with you and explain how to do what it shows.
// Milo only sees your screen while you share it (the browser shows that it's shared), and only sends
// screenshots to your AI when you ask something.
const WAKE = /\b(hey|hi|okay|ok|yo)?\s*,?\s*(milo|mylo|my low|mi lo)\b[\s,.:!?]*/i;
const WATCH = /\b(watch|keep an eye|follow along|look at this video|watch this)\b/i;
const STOPWATCH = /\b(stop watching|done|that'?s it|explain|what did (you|it) (see|show)|how do (i|you) do (this|that)|summari[sz]e)\b/i;
const SCREEN = /\b(look|looking|see|seeing|screen|this|that|here|page|video|read|explain|error|window|picture|image|showing|open)\b/i;

export function makeOverlay(ctx) {
  const { api, toast, orbHtml, appCss, classicCss, onEvent, voice } = ctx;
  const OV = { win: null, stream: null, video: null, state: 'idle', reply: '', heard: '', frames: [], watchStart: 0, timer: 0, rec: null, wake: true, awaiting: false, voice: true, pending: '', needShare: false, lastSig: null, big: false };

  const say = (text, done) => {
    if (ctx.speak) { ctx.speak(text, done); return; }
    if (!OV.voice || !('speechSynthesis' in window)) { if (done) done(); return; }
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); const vs = voice ? voice() : {}; u.rate = vs.rate || 1.04; if (vs.voice) u.voice = vs.voice; u.onend = () => done && done(); u.onerror = () => done && done(); speechSynthesis.speak(u); setTimeout(() => done && done(), Math.min(20000, 1500 + text.length * 70)); } catch { if (done) done(); }
  };
  const set = (state, extra = {}) => { Object.assign(OV, extra); OV.state = state; paint(); };

  // ---- screen ----
  async function share() {
    try {
      OV.stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 2 }, audio: false });
      OV.video = document.createElement('video'); OV.video.muted = true; OV.video.playsInline = true; OV.video.srcObject = OV.stream; await OV.video.play();
      OV.stream.getVideoTracks()[0].addEventListener('ended', () => { stopWatch(false); OV.stream = null; OV.video = null; paint(); });
      OV.needShare = false; paint();
      if (OV.pending) { const q = OV.pending; OV.pending = ''; setTimeout(() => command(q), 400); } else say('I can see your screen now.');
    } catch { OV.needShare = false; OV.pending = ''; set('idle', { reply: 'I can’t see your screen without your OK. Tap me when you want me to look.' }); }
  }
  function unshare() { if (OV.stream) OV.stream.getTracks().forEach((t) => t.stop()); OV.stream = null; OV.video = null; stopWatch(false); paint(); }
  function frame(max = 1280, q = 0.62) {
    const v = OV.video; if (!v || !v.videoWidth) return '';
    const scale = Math.min(1, max / v.videoWidth); const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q);
  }
  // A tiny fingerprint of the picture, to keep only frames where something changed.
  function sig() {
    const v = OV.video; if (!v || !v.videoWidth) return null;
    const c = document.createElement('canvas'); c.width = 32; c.height = 18; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(v, 0, 0, 32, 18); const d = g.getImageData(0, 0, 32, 18).data; const out = new Uint8Array(576);
    for (let i = 0; i < 576; i++) out[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3;
    return out;
  }
  const changed = (a, b) => { if (!a || !b) return true; let t = 0; for (let i = 0; i < a.length; i++) t += Math.abs(a[i] - b[i]); return t / a.length > 3; };
  // Needs the screen: ask once (the browser shows its own "share your screen" choice), then carry on.
  function needScreen(question) {
    OV.pending = question; OV.needShare = true;
    set('idle', { heard: question, reply: '' }); say('I need to see your screen. Tap me to let me look.');
  }

  // ---- watching ----
  function startWatch() {
    if (!OV.stream) { needScreen('watch this'); return; }
    OV.frames = []; OV.watchStart = Date.now(); OV.lastSig = null; OV.seen = 0;
    clearInterval(OV.timer);
    // A screenshot every half second; only the ones where the picture changed are kept.
    OV.timer = setInterval(() => {
      OV.seen++;
      const sg = sig(); if (!sg) return;
      if (changed(sg, OV.lastSig)) { OV.lastSig = sg; const f = frame(960, 0.55); if (f) { OV.frames.push({ at: Date.now(), f }); if (OV.frames.length > 400) OV.frames.splice(0, OV.frames.length - 400); } }
      if (Date.now() - OV.watchStart > 15 * 60000) stopWatch(true, 'Explain what happened and how to do it.');
    }, 500);
    set('watching', { reply: '' }); say('Yes, watching.');
  }
  function stopWatch(ask, question) {
    if (!OV.timer) return;
    clearInterval(OV.timer); OV.timer = 0;
    if (!ask) { set('idle'); return; }
    const fr = OV.frames; const pickN = Math.min(15, fr.length);
    const chosen = pickN ? Array.from({ length: pickN }, (_, i) => fr[Math.round(i * (fr.length - 1) / Math.max(1, pickN - 1))].f) : [];
    const last = frame(960, 0.55); if (last && chosen.length < 16) chosen.push(last);
    send(question || 'Explain what you watched, and how I do it step by step.', chosen, 'watch', (Date.now() - OV.watchStart) / 1000);
  }

  // ---- asking ----
  async function send(question, images, mode = 'look', seconds = 0) {
    set('thinking', { heard: question, reply: '' });
    if (mode !== 'watch') say('Yes, thinking.');
    try { await api('/api/look', { method: 'POST', body: { question, images, mode, seconds } }); }
    catch (e) { set('idle', { reply: e.message }); say(e.message); }
  }
  function command(text) {
    const t = text.trim(); if (!t) return;
    if (OV.state === 'watching') { if (STOPWATCH.test(t) || t.length > 12) stopWatch(true, t); return; }
    if (OV.state === 'thinking') { say('Yes, still thinking.'); return; }
    if (WATCH.test(t)) { startWatch(); return; }
    if (!OV.stream && SCREEN.test(t)) { needScreen(t); return; }
    const img = OV.stream ? frame() : '';
    send(t, img ? [img] : []);
  }

  // ---- voice: "Hey Milo…" ----
  function listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast('Voice needs Chrome or Edge. You can still type.'); return; }
    if (OV.rec) return;
    const rec = new SR(); rec.continuous = true; rec.interimResults = true; rec.lang = ctx.lang && ctx.lang() !== 'en' ? ctx.lang() : (navigator.language || 'en-US');
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]; const txt = r[0].transcript;
        if (!r.isFinal) { if (OV.awaiting || WAKE.test(txt)) { OV.heard = txt.replace(WAKE, ''); paint(); } continue; }
        if (OV.awaiting) { OV.awaiting = false; command(txt); continue; }
        const m = txt.match(WAKE);
        if (m) { const rest = txt.slice(m.index + m[0].length).trim(); if (rest.length > 2) command(rest); else { OV.awaiting = true; set(OV.state === 'idle' ? 'listening' : OV.state); say('Yes?'); setTimeout(() => { if (OV.awaiting) { OV.awaiting = false; if (OV.state === 'listening') set('idle'); } }, 8000); } }
      }
    };
    rec.onend = () => { OV.rec = null; if (OV.win && OV.wake) setTimeout(listen, 400); };
    rec.onerror = (e) => { if (e.error === 'not-allowed') { OV.wake = false; toast('Milo needs microphone access to hear “Hey Milo”.'); paint(); } };
    try { rec.start(); OV.rec = rec; } catch {}
  }
  function quiet() { OV.wake = false; if (OV.rec) { try { OV.rec.stop(); } catch {} OV.rec = null; } paint(); }

  // ---- the floating window ----
  const LABEL = { idle: 'Say “Hey Milo”', listening: 'Listening…', watching: 'Watching', thinking: 'Thinking…', speaking: 'Speaking' };
  function paint() {
    const w = OV.win; if (!w) return; const d = w.document;
    const root = d.getElementById('ov'); if (!root) return;
    const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const small = w.innerHeight < 260 || w.innerWidth < 220;
    root.className = 'ov s-' + OV.state + (small ? ' small' : '') + (OV.needShare ? ' ask' : '');
    if (small) {
      root.innerHTML = `<button class="ov-orb" data-ov="${OV.needShare ? 'share' : 'orb'}" title="${OV.needShare ? 'Let Milo see your screen' : 'Milo. Say “Hey Milo”, or click to type.'}">${orbHtml(Math.min(w.innerWidth, w.innerHeight) - 46)}</button>
        <div class="ov-state mono">${OV.needShare ? 'Tap to let me look' : esc(LABEL[OV.state] || '')}${OV.state === 'watching' ? ` · ${OV.frames.length}` : ''}</div>
        ${OV.reply && OV.state === 'speaking' ? `<div class="ov-cap">${esc(OV.reply)}</div>` : ''}`;
      return;
    }
    root.innerHTML = `<button class="ov-orb" data-ov="${OV.needShare ? 'share' : 'orb'}">${orbHtml(OV.state === 'idle' ? 92 : 104)}</button>
      ${OV.needShare ? '<button class="ov-allow" data-ov="share">Let Milo see your screen</button>' : ''}
      <div class="ov-state mono">${esc(LABEL[OV.state] || '')}${OV.state === 'watching' ? ` · ${Math.round((Date.now() - OV.watchStart) / 1000)}s · ${OV.frames.length} shots` : ''}</div>
      ${OV.heard && OV.state !== 'idle' ? `<div class="ov-heard">“${esc(OV.heard)}”</div>` : ''}
      ${OV.reply ? `<div class="ov-reply">${esc(OV.reply)}</div>` : ''}
      ${OV.action ? `<button class="ov-allow" data-ov="act">Yes: ${esc(OV.action.label)}</button>` : ''}
      <form class="ov-ask" data-ov-form><input name="q" placeholder="Ask about your screen…" aria-label="Ask Milo" autocomplete="off"><button aria-label="Send">↑</button></form>
      <div class="ov-row">
        <button data-ov="mic" class="${OV.wake ? 'on' : ''}" title="${OV.wake ? 'Listening for “Hey Milo”. Click to stop.' : 'Listen for “Hey Milo”'}">${OV.wake ? 'Mic on' : 'Mic off'}</button>
        <button data-ov="share" class="${OV.stream ? 'on' : ''}">${OV.stream ? 'Stop sharing' : 'Share screen'}</button>
        <button data-ov="watch" ${OV.stream ? '' : 'disabled'}>${OV.state === 'watching' ? 'Explain' : 'Watch'}</button>
      </div>`;
  }

  async function open() {
    if (!('documentPictureInPicture' in window)) { toast('Milo on top needs Chrome or Edge on a computer.'); return; }
    if (OV.win) { OV.win.focus(); return; }
    const w = await documentPictureInPicture.requestWindow({ width: 150, height: 170 });
    w.addEventListener('resize', () => paint());
    OV.win = w;
    const d = w.document; d.title = 'Milo';
    for (const href of [appCss, classicCss]) { const l = d.createElement('link'); l.rel = 'stylesheet'; l.href = href; d.head.appendChild(l); }
    d.documentElement.className = document.documentElement.className; d.body.className = 'ovbody';
    d.body.innerHTML = '<main id="ov" class="ov"></main>';
    d.body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ov]'); if (!b) return;
      const a = b.dataset.ov;
      if (a === 'share') { if (OV.stream && !OV.needShare) unshare(); else share(); }
      else if (a === 'orb') { try { w.resizeTo(Math.max(w.outerWidth, 320), Math.max(w.outerHeight, 420)); } catch {} setTimeout(() => { paint(); const i = d.querySelector('.ov-ask input'); if (i) i.focus(); }, 80); }
      else if (a === 'mic') { if (OV.wake) quiet(); else { OV.wake = true; listen(); paint(); } }
      else if (a === 'act' && OV.action) { const ac = OV.action; OV.action = null; paint(); api('/api/orb/act', { method: 'POST', body: { id: ac.id } }).then((r) => { set('idle', { reply: r.say || 'Done.' }); say(r.say || 'Done.'); if (r.open && ctx.open) ctx.open(r.open); }).catch((e) => { set('idle', { reply: e.message }); }); }
      else if (a === 'watch') { if (OV.state === 'watching') stopWatch(true); else startWatch(); }
    });
    d.body.addEventListener('submit', (e) => { e.preventDefault(); const q = e.target.q.value; e.target.reset(); command(q); });
    w.addEventListener('pagehide', () => { quiet(); unshare(); OV.win = null; OV.state = 'idle'; OV.wake = true; });
    setInterval(() => { if (OV.state === 'watching') paint(); }, 1000);
    OV.wake = true; listen(); paint();
  }

  // Answers come back as 'look' events.
  onEvent('look', (d) => {
    if (!OV.win) return;
    if (d.state === 'reply') { OV.action = d.action && d.action.confirm ? d.action : null; if (d.action && !d.action.confirm && d.action.open) ctx.open && ctx.open(d.action.open); set('speaking', { reply: d.text }); say(d.text + (OV.action ? ' Want me to go ahead?' : ''), () => { if (OV.state === 'speaking') set('idle'); }); }
  });

  return { open, isOpen: () => !!OV.win };
}
