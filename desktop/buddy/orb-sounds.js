// Milo's notification sounds, made on the fly (no sound files needed). Shared by the app and the desktop orb.
// MiloSounds.play(id, volume)  ·  MiloSounds.playUrl(url, volume)  ·  MiloSounds.list
(function () {
  let ctx = null;
  const ac = () => { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
  // one note: type, frequency (or [from, to] glide), start, length, loudness
  function tone(c, out, type, f, at, len, amp) {
    const o = c.createOscillator(), g = c.createGain(); o.type = type;
    const t = c.currentTime + at;
    if (Array.isArray(f)) { o.frequency.setValueAtTime(f[0], t); o.frequency.exponentialRampToValueAtTime(f[1], t + len * 0.8); } else o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(amp, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.05);
  }
  const S = {
    chime: [['sine', 880, 0, 0.6, 0.5], ['sine', 1318.5, 0.12, 0.8, 0.45]],
    ping: [['sine', 1046.5, 0, 0.55, 0.6], ['sine', 2093, 0, 0.25, 0.12]],
    pop: [['sine', [620, 180], 0, 0.12, 0.8]],
    bubble: [['sine', [300, 900], 0, 0.16, 0.6], ['sine', [450, 1200], 0.1, 0.14, 0.35]],
    bell: [['triangle', 660, 0, 1.4, 0.45], ['sine', 1320, 0, 1.0, 0.2], ['sine', 1980, 0, 0.6, 0.08]],
    glass: [['sine', 1568, 0, 0.9, 0.35], ['sine', 2093, 0.06, 0.9, 0.25], ['sine', 2637, 0.12, 0.7, 0.15]],
    arp: [['triangle', 523.3, 0, 0.22, 0.45], ['triangle', 659.3, 0.09, 0.22, 0.45], ['triangle', 784, 0.18, 0.4, 0.45]],
    blip: [['square', 880, 0, 0.07, 0.18], ['square', 1320, 0.08, 0.08, 0.15]],
    marimba: [['sine', 523.3, 0, 0.35, 0.6], ['sine', 2093, 0, 0.06, 0.25], ['sine', 784, 0.14, 0.35, 0.5], ['sine', 3136, 0.14, 0.05, 0.2]],
    drop: [['sine', [1400, 380], 0, 0.22, 0.6]],
    soft: [['sine', 440, 0, 0.9, 0.3], ['sine', 554.4, 0.15, 0.9, 0.22]],
    alert: [['sawtooth', 740, 0, 0.12, 0.18], ['sawtooth', 740, 0.18, 0.12, 0.18]]
  };
  const NAMES = { chime: 'Chime', ping: 'Ping', pop: 'Pop', bubble: 'Bubble', bell: 'Bell', glass: 'Glass', arp: 'Rise', blip: 'Blip', marimba: 'Marimba', drop: 'Droplet', soft: 'Soft', alert: 'Alert' };
  window.MiloSounds = {
    list: Object.keys(S).map((id) => ({ id, name: NAMES[id] })),
    play(id, vol = 0.7) {
      const notes = S[id]; if (!notes) return;
      try { const c = ac(); const out = c.createGain(); out.gain.value = Math.max(0, Math.min(1, vol)); out.connect(c.destination); for (const n of notes) tone(c, out, n[0], n[1], n[2], n[3], n[4]); } catch {}
    },
    playUrl(url, vol = 0.7) { try { const a = new Audio(url); a.volume = Math.max(0, Math.min(1, vol)); a.play().catch(() => {}); } catch {} }
  };
})();
