import React, { useEffect, useRef, useState } from "react";
import { Reveal, cx, reducedMotion, useInView } from "../motion/index";

/*
 * Orchestrated swarms — the big one. One job comes in on the left, Milo (the conductor) splits it into
 * 120 pieces, a swarm of 48 agents in three squads works them in parallel, every finished piece flies to
 * one top AI that checks it, and a single clean result comes out on the right. All drawn on one canvas,
 * 16-second loop, counters in sync.
 */
const W = 1200, H = 560, LOOP = 16, PIECES = 120;
const SQUADS = [
  { name: "Claude Haiku", n: 16, c: [255, 160, 110], cy: 130 },
  { name: "GPT-5 mini", n: 20, c: [110, 231, 183], cy: 280 },
  { name: "Free local AI", n: 12, c: [196, 181, 253], cy: 430 },
];
const CX = 300, CY = 280, AX = 900, AY = 280; // conductor, auditor
const T_SPLIT = 1.4, T_WORK = 2.6, T_WORK_END = 11.4, T_MERGE = 12.6, T_DONE = 13.4;

type Agent = { x: number; y: number; squad: number; busy: number };
type Piece = { agent: number; send: number; work: number; back: number };

function build() {
  const agents: Agent[] = [];
  SQUADS.forEach((s, si) => {
    const cols = Math.ceil(s.n / 2);
    for (let i = 0; i < s.n; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      agents.push({ x: 470 + col * 26 + (row ? 13 : 0), y: s.cy - 14 + row * 28, squad: si, busy: 0 });
    }
  });
  // deterministic pseudo-random so every loop is identical
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pieces: Piece[] = [];
  for (let i = 0; i < PIECES; i++) {
    const send = T_WORK + (i / PIECES) * (T_WORK_END - T_WORK - 2.2) + rnd() * 0.3;
    const agent = Math.floor(rnd() * agents.length);
    const sq = agents[agent].squad;
    const work = 0.6 + rnd() * 1.1 + (sq === 2 ? 0.4 : 0);
    pieces.push({ agent, send, work, back: send + 0.45 + work });
  }
  return { agents, pieces };
}

const ease = (u: number) => (u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const curve = (x1: number, y1: number, x2: number, y2: number, u: number, bow = -30): [number, number] => {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + bow; const a = 1 - u;
  return [a * a * x1 + 2 * a * u * mx + u * u * x2, a * a * y1 + 2 * a * u * my + u * u * y2];
};

export default function Orchestra() {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const on = useInView(wrap, { once: false, threshold: 0.15 });
  const [stats, setStats] = useState({ agents: 0, done: 0, checked: 0, phase: "Waiting for a job" });

  useEffect(() => {
    const c = cv.current!; const ctx = c.getContext("2d")!;
    const { agents, pieces } = build();
    let raf = 0, t = reducedMotion() ? 14 : 0, last = performance.now(), painted = 0;
    // on phones, zoom in on the middle of the scene so the swarm stays big enough to see
    const fit = () => {
      const dpr = Math.min(2, devicePixelRatio || 1); const el = wrap.current!; const w = el.clientWidth;
      const x0 = w < 700 ? 200 : 0, vw = w < 700 ? 800 : W, k = w / vw;
      c.width = w * dpr; c.height = H * k * dpr; c.style.height = `${H * k}px`;
      ctx.setTransform(k * dpr, 0, 0, k * dpr, -x0 * k * dpr, 0);
      el.style.setProperty("--mx", `${((CX - x0) / vw) * 100}%`); el.style.setProperty("--ax", `${((AX - x0) / vw) * 100}%`);
    };
    fit(); const ro = new ResizeObserver(fit); ro.observe(wrap.current!);

    const glow = (x: number, y: number, r: number, col: number[], a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };
    const orb = (x: number, y: number, r: number, c1: string, c2: string, halo: number[], ha: number) => {
      glow(x, y, r * 3.2, halo, ha);
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      g.addColorStop(0, "#fff"); g.addColorStop(0.35, c1); g.addColorStop(1, c2);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      // faint guide lines: conductor → squads → auditor
      ctx.lineWidth = 1;
      SQUADS.forEach((s) => {
        ctx.strokeStyle = "rgba(255,255,255,.06)";
        ctx.beginPath(); ctx.moveTo(CX, CY); ctx.quadraticCurveTo((CX + 460) / 2, (CY + s.cy) / 2 - 30, 460, s.cy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(740, s.cy); ctx.quadraticCurveTo((740 + AX) / 2, (s.cy + AY) / 2 - 30, AX, AY); ctx.stroke();
      });
      // agents
      agents.forEach((a) => { a.busy = 0; });
      let doneN = 0, checkedN = 0;
      for (const p of pieces) {
        if (t >= p.send + 0.45 && t < p.back) agents[p.agent].busy = 1;
        if (t >= p.back) doneN++;
        if (t >= p.back + 0.55) checkedN++;
      }
      const live = t > T_WORK - 0.4 && t < T_MERGE + 0.4;
      agents.forEach((a, i) => {
        const col = SQUADS[a.squad].c;
        const appear = ease((t - T_SPLIT - i * 0.012) / 0.5);
        if (appear <= 0) return;
        const r = 7 * appear;
        if (a.busy) glow(a.x, a.y, 20, col, 0.55);
        ctx.fillStyle = a.busy ? `rgb(${col})` : `rgba(${col},${live ? 0.35 : 0.22})`;
        ctx.beginPath(); ctx.arc(a.x, a.y, r, 0, Math.PI * 2); ctx.fill();
      });
      // pieces in flight: out to an agent (white), back to the auditor (squad colour)
      for (const p of pieces) {
        const a = agents[p.agent], col = SQUADS[a.squad].c;
        if (t >= p.send && t < p.send + 0.45) {
          const [x, y] = curve(CX, CY, a.x, a.y, ease((t - p.send) / 0.45));
          glow(x, y, 9, [255, 255, 255], 0.8); ctx.fillStyle = "#fff"; ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
        }
        if (t >= p.back && t < p.back + 0.55) {
          const [x, y] = curve(a.x, a.y, AX, AY, ease((t - p.back) / 0.55), -20);
          glow(x, y, 10, col, 0.9); ctx.fillStyle = `rgb(${col})`; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
        }
      }
      // the job flying into the conductor, and the result flying out of the auditor
      if (t < T_SPLIT) { const u = ease(t / T_SPLIT); const x = lerp(70, CX, u); glow(x, CY, 26, [255, 255, 255], 0.5 * u + 0.2); }
      if (t > T_DONE) { const u = ease((t - T_DONE) / 0.8); glow(lerp(AX, 1130, u), AY, 30, [74, 222, 128], 0.7); }
      // conductor and auditor orbs
      const pulse = 1 + 0.06 * Math.sin(t * 6) * (live ? 1 : 0);
      orb(CX, CY, 34 * pulse, "#a5b4fc", "#4461ff", [99, 120, 255], 0.45);
      const merging = t > T_WORK_END - 1 && t < T_DONE;
      orb(AX, AY, 30 * (merging ? 1 + 0.08 * Math.sin(t * 8) : 1), "#fde68a", "#f59e0b", [251, 191, 36], merging ? 0.6 : 0.35);
      // split ring
      if (t > T_SPLIT - 0.2 && t < T_WORK + 0.6) { const u = (t - T_SPLIT + 0.2) / 1.6; ctx.strokeStyle = `rgba(165,180,252,${1 - u})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(CX, CY, 34 + u * 120, 0, Math.PI * 2); ctx.stroke(); }

      const busy = agents.filter((a) => a.busy).length;
      return { agents: busy, done: doneN, checked: checkedN };
    };

    const tick = (now: number) => {
      t += Math.min(0.25, (now - last) / 1000); last = now;
      if (t > LOOP) t = 0;
      const s = draw();
      if (now - painted > 100) {
        painted = now;
        const phase = t < T_SPLIT ? "New job: “Write 120 product listings”" : t < T_WORK ? "Milo splits it into 120 pieces" : t < T_WORK_END ? "48 agents working in parallel" : t < T_DONE ? "Claude Opus checks every piece" : "Done · every piece checked";
        setStats({ ...s, phase });
      }
      raf = requestAnimationFrame(tick);
    };
    if (on) { last = performance.now(); raf = requestAnimationFrame(tick); } else { const s = draw(); setStats({ ...s, phase: "Done · every piece checked" }); }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [on]);

  return (
    <section className="section orch" id="swarms-power">
      <div className="section-head">
        <Reveal as="p" effect="fade-up" className="t-tab eyebrow">[Orchestrated swarms]</Reveal>
        <h2 className="t-large orch-title"><Reveal as="span" effect="mask" delay={80}><span>One job in. Dozens of agents out.</span></Reveal></h2>
        <Reveal as="p" effect="fade-up" delay={220} className="t-body1 muted orch-lead">
          Milo splits big work into small pieces, sends a swarm of AI agents at them all at once, and has a top AI check every piece before you see it. Work that takes a day gets done in minutes.
        </Reveal>
      </div>

      <Reveal effect="fade-up" className="orch-stage">
        <div className="orch-top">
          <span className={cx("orch-phase", stats.agents > 0 && "on")}><i />{stats.phase}</span>
          <span className="orch-mode">◎ Cheapest · 48 helpers max · $5 cap</span>
        </div>
        <div className="orch-canvas" ref={wrap}>
          <canvas ref={cv} />
          <div className="orch-label l-job"><b>Your job</b><small>120 listings</small></div>
          <div className="orch-label l-milo"><b>Milo</b><small>splits & assigns</small></div>
          {SQUADS.map((s, i) => <div key={s.name} className="orch-label l-squad" style={{ top: `${((s.cy - 44) / H) * 100}%`, "--c": `rgb(${s.c})`, "--i": i } as React.CSSProperties}><b>{s.name} <em>×{s.n}</em></b></div>)}
          <div className="orch-label l-audit"><b>Claude Opus</b><small>checks every piece</small></div>
          <div className={cx("orch-label l-done", stats.checked >= PIECES && "on")}><b>✓ Done</b><small>120 of 120</small></div>
        </div>
        <div className="orch-stats">
          <div><b>{stats.agents}</b><small>agents working right now</small></div>
          <div><b>{stats.done}<i>/{PIECES}</i></b><small>pieces finished</small></div>
          <div><b>{stats.checked}<i>/{PIECES}</i></b><small>checked by a top AI</small></div>
          <div><b>9<i> min</i></b><small>instead of about a day</small></div>
        </div>
      </Reveal>

      <div className="orch-points">
        {[
          ["Split", "Milo breaks any big job into small pieces that can run at the same time."],
          ["Swarm", "Dozens of agents — top AIs, cheap ones or free local ones — work in parallel, within your limits."],
          ["Check", "A top AI reviews every piece and merges it into one clean result. Nothing ships unchecked."],
        ].map(([t, d], i) => (
          <Reveal effect="fade-up" delay={i * 110} className="orch-point" key={t}><span>{i + 1}</span><b>{t}</b><p>{d}</p></Reveal>
        ))}
      </div>
    </section>
  );
}
