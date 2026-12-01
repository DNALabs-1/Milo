import { useEffect, useRef, useState } from "react";
import { Reveal, cx, reducedMotion, useInView } from "../motion/index";

/*
 * Orchestrated swarms — the full flow, step by step:
 * You ask → Milo makes the tasks → Milo picks a lead AI per task → each lead launches its own swarm →
 * a top AI checks every piece → back to Milo → back to you.
 * One canvas, 20-second loop. Desktop runs left→right; phones run top→bottom.
 */
const LOOP = 20;
const STEPS = [
  { t: 0, name: "You ask", say: "You type what you want, in plain words." },
  { t: 2.5, name: "Milo makes the tasks", say: "Milo turns your request into clear tasks." },
  { t: 4.5, name: "Picks a lead AI", say: "Milo picks the best AI to lead each task." },
  { t: 6, name: "Leads launch swarms", say: "Each lead AI sends out its own swarm of helper agents. They all work at the same time." },
  { t: 12, name: "Top AI checks", say: "Every finished piece goes to a top AI that checks it. Nothing slips through." },
  { t: 15, name: "Back to Milo", say: "The checked work goes back to Milo, who puts it all together." },
  { t: 16.8, name: "Back to you", say: "You get one finished result, checked and ready." },
];
type RGB = [number, number, number];
const TASKS: { title: string; n: number; lead: string; ls: string; swarm: string; ss: string; sn: number; c: RGB; v: number }[] = [
  { title: "Write listings", n: 120, lead: "Claude Sonnet", ls: "Sonnet", swarm: "Claude Haiku", ss: "Haiku", sn: 16, c: [255, 160, 110], v: 30 },
  { title: "Make photos", n: 40, lead: "GPT-5", ls: "GPT-5", swarm: "Higgsfield", ss: "Higgsfield", sn: 12, c: [110, 231, 183], v: 16 },
  { title: "Answer emails", n: 60, lead: "Gemini Pro", ls: "Gemini", swarm: "Free local AI", ss: "Local AI", sn: 20, c: [196, 181, 253], v: 22 },
];
const TOTAL = TASKS.reduce((a, t) => a + t.n, 0);
const VTOTAL = TASKS.reduce((a, t) => a + t.v, 0);
const AGENTS = TASKS.reduce((a, t) => a + t.sn, 0);

type P = [number, number];
type Lay = { W: number; H: number; vert: boolean; you: P; youW: number; milo: P; aud: P; task: P[]; lead: P[]; sw: P[]; cardW: number; cardH: number; ret: P[]; fs: number; cols: number };
const HOR: Lay = {
  W: 1200, H: 600, vert: false, you: [100, 300], youW: 172, milo: [285, 300], aud: [1060, 300],
  task: [[470, 120], [470, 300], [470, 480]], lead: [[650, 120], [650, 300], [650, 480]], sw: [[840, 120], [840, 300], [840, 480]],
  cardW: 170, cardH: 60, ret: [[1060, 300], [1060, 572], [285, 572], [285, 300]], fs: 1, cols: 10,
};
const VER: Lay = {
  W: 420, H: 770, vert: true, you: [205, 46], youW: 230, milo: [205, 165], aud: [205, 668],
  task: [[70, 290], [205, 290], [340, 290]], lead: [[70, 392], [205, 392], [340, 392]], sw: [[70, 520], [205, 520], [340, 520]],
  cardW: 120, cardH: 62, ret: [[205, 668], [410, 668], [410, 165], [205, 165]], fs: 1.18, cols: 7,
};

const ease = (u: number) => (u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u));
const clamp = (u: number) => (u < 0 ? 0 : u > 1 ? 1 : u);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const qpt = (a: P, c: P, b: P, u: number): P => { const k = 1 - u; return [k * k * a[0] + 2 * k * u * c[0] + u * u * b[0], k * k * a[1] + 2 * k * u * c[1] + u * u * b[1]]; };
const along = (pts: P[], u: number): P => {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let d = clamp(u) * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) { if (d <= seg[i]) { const k = seg[i] ? d / seg[i] : 0; return [lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k)]; } d -= seg[i]; }
  return pts[pts.length - 1];
};

type Dot = { x: number; y: number; task: number };
type Piece = { task: number; dot: number; send: number; done: number; check: number };

function build(L: Lay) {
  const dots: Dot[] = [];
  TASKS.forEach((t, ti) => {
    const s = L.vert ? 15 : 15, rs = 17, rows = Math.ceil(t.sn / L.cols);
    for (let i = 0; i < t.sn; i++) {
      const row = Math.floor(i / L.cols), inRow = row < rows - 1 ? L.cols : t.sn - row * L.cols, col = i % L.cols;
      dots.push({ x: L.sw[ti][0] - ((inRow - 1) * s) / 2 + col * s, y: L.sw[ti][1] - ((rows - 1) * rs) / 2 + row * rs, task: ti });
    }
  });
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pieces: Piece[] = [];
  TASKS.forEach((t, ti) => {
    const mine = dots.map((d, i) => (d.task === ti ? i : -1)).filter((i) => i >= 0);
    for (let k = 0; k < t.v; k++) {
      const send = 6.5 + (k / t.v) * 3.6 + rnd() * 0.3;
      pieces.push({ task: ti, dot: mine[Math.floor(rnd() * mine.length)], send, done: send + 0.4 + 0.5 + rnd() * 1.0, check: 0 });
    }
  });
  [...pieces].sort((a, b) => a.done - b.done).forEach((p, k) => { p.check = 12.2 + (k / pieces.length) * 2.3; });
  return { dots, pieces };
}

export default function Orchestra() {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const tRef = useRef(reducedMotion() ? 19 : 0);
  const on = useInView(wrap, { once: false, threshold: 0.15 });
  const [ui, setUi] = useState({ stage: 0, agents: 0, done: 0, checked: 0 });

  useEffect(() => {
    const c = cv.current!; const ctx = c.getContext("2d")!;
    const FF = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
    let L = HOR, built = build(L);
    let raf = 0, last = performance.now(), painted = 0;
    const fit = () => {
      const dpr = Math.min(2, devicePixelRatio || 1); const w = wrap.current!.clientWidth;
      const next = w < 700 ? VER : HOR; if (next !== L) { L = next; built = build(L); }
      const k = w / L.W; c.width = w * dpr; c.height = L.H * k * dpr; c.style.height = `${L.H * k}px`;
      ctx.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
    };
    fit(); const ro = new ResizeObserver(() => { fit(); if (!on) draw(); }); ro.observe(wrap.current!);

    const glow = (x: number, y: number, r: number, col: number[], a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };
    const orb = (x: number, y: number, r: number, c1: string, c2: string, halo: number[], ha: number) => {
      glow(x, y, r * 3, halo, ha);
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      g.addColorStop(0, "#fff"); g.addColorStop(0.35, c1); g.addColorStop(1, c2);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };
    const rr = (x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
    const text = (s: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = "center") => {
      ctx.font = `${weight} ${size * L.fs}px ${FF}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(s, x, y);
    };
    const line = (a: P, b: P, ctrl: P | null, alpha: number, col = "255,255,255", dash = false) => {
      if (alpha <= 0) return;
      ctx.strokeStyle = `rgba(${col},${alpha})`; ctx.lineWidth = 1.5; ctx.setLineDash(dash ? [5, 6] : []);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); if (ctrl) ctx.quadraticCurveTo(ctrl[0], ctrl[1], b[0], b[1]); else ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
    };
    const packet = (p: P, col: number[], r = 16) => { glow(p[0], p[1], r * 1.8, col, 0.9); ctx.fillStyle = `rgb(${col})`; ctx.beginPath(); ctx.arc(p[0], p[1], r / 4, 0, Math.PI * 2); ctx.fill(); };

    const draw = () => {
      const t = tRef.current; const { dots, pieces } = built;
      ctx.clearRect(0, 0, L.W, L.H);
      const stage = STEPS.reduce((s, st, i) => (t >= st.t ? i : s), 0);
      const mCtrl = (i: number): P => (L.vert ? [L.task[i][0], L.milo[1] + 60] : [L.milo[0] + 90, L.task[i][1]]);
      const aCtrl = (i: number): P => (L.vert ? [L.sw[i][0], L.aud[1] - 30] : [L.aud[0] - 60, L.sw[i][1]]);
      const swEdge = (i: number): P => (L.vert ? [L.sw[i][0], L.sw[i][1] + 22] : [L.sw[i][0] + 82, L.sw[i][1]]);

      // ---- connecting lines
      line(L.you, L.milo, null, 0.12 + (t > 1.3 && t < 2.6 ? 0.3 : 0));
      TASKS.forEach((_, i) => {
        const appear = ease((t - 2.7 - i * 0.45) / 0.5);
        line(L.milo, L.task[i], mCtrl(i), 0.14 * appear + (stage === 1 ? 0.12 * appear : 0));
        const la = ease((t - 4.6 - i * 0.4) / 0.4);
        line(L.task[i], L.lead[i], null, 0.18 * la, `${TASKS[i].c}`);
        line(swEdge(i), L.aud, aCtrl(i), t > 11.6 ? (stage === 4 ? 0.3 : 0.12) : 0, `${TASKS[i].c}`);
      });
      { // return path auditor → Milo
        const a = t > 14.6 ? (stage === 5 ? 0.45 : 0.15) : 0;
        if (a > 0) { ctx.strokeStyle = `rgba(251,191,36,${a})`; ctx.lineWidth = 1.5; ctx.setLineDash([5, 6]); ctx.beginPath(); L.ret.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); ctx.setLineDash([]); }
      }

      // ---- You card
      {
        const done = t > 17.5; const [x, y] = L.you; const w = L.youW, h = 62;
        rr(x - w / 2, y - h / 2, w, h, 14); ctx.fillStyle = done ? "#4ade80" : "#fff"; ctx.fill();
        if (done) { text("✓ Your store is ready", x, y - 9, 14, 700, "#04220f"); text(`${TOTAL} pieces, all checked`, x, y + 11, 11.5, 500, "#0b4a22"); }
        else {
          const msg = "Launch my online store"; const n = Math.floor(msg.length * clamp(t / 1.2));
          text("You", x, y - 12, 11, 600, "#6b7080");
          text(`“${msg.slice(0, n)}${n < msg.length && Math.floor(t * 3) % 2 ? "|" : ""}${n === msg.length ? "”" : ""}`, x, y + 9, 13.5, 600, "#0d1016");
        }
      }

      // ---- task cards
      TASKS.forEach((tk, i) => {
        const appear = ease((t - 2.7 - i * 0.45) / 0.5); if (appear <= 0) return;
        const [x, y] = L.task[i]; const w = L.cardW, h = L.cardH;
        const mine = pieces.filter((p) => p.task === i);
        const doneN = mine.filter((p) => t >= p.done).length, checkN = mine.filter((p) => t >= p.check + 0.5).length;
        const allOk = checkN === mine.length;
        ctx.save(); ctx.globalAlpha = appear; ctx.translate(x, y); ctx.scale(0.85 + 0.15 * appear, 0.85 + 0.15 * appear);
        rr(-w / 2, -h / 2, w, h, 12); ctx.fillStyle = "#12141c"; ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = allOk ? "rgba(74,222,128,.9)" : `rgba(${tk.c},.45)`; ctx.stroke();
        text(tk.title, 0, -h / 2 + 18, 13.5, 700, "#fff");
        text(allOk ? "✓ checked" : doneN ? `${Math.round((tk.n * doneN) / mine.length)} of ${tk.n}` : `${tk.n} pieces`, 0, -h / 2 + 36, 11.5, 500, allOk ? "#4ade80" : "#9aa0b4");
        rr(-w / 2 + 12, h / 2 - 12, w - 24, 4, 2); ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fill();
        rr(-w / 2 + 12, h / 2 - 12, (w - 24) * (doneN / mine.length), 4, 2); ctx.fillStyle = allOk ? "#4ade80" : `rgb(${tk.c})`; ctx.fill();
        ctx.restore();
      });

      // ---- lead AIs
      TASKS.forEach((tk, i) => {
        const appear = ease((t - 4.6 - i * 0.4) / 0.4); if (appear <= 0) return;
        const [x, y] = L.lead[i]; const busy = t > 6 && t < 11.5; ctx.globalAlpha = appear;
        if (busy) glow(x, y, 34, tk.c, 0.35 + 0.15 * Math.sin(t * 5 + i));
        ctx.fillStyle = `rgb(${tk.c})`; ctx.beginPath(); ctx.arc(x, y, 15 * appear, 0, Math.PI * 2); ctx.fill();
        text(tk.lead[0], x, y + 1, 13, 800, "#0d1016");
        if (L.vert) { text(tk.ls, x, y + 30, 12, 700, `rgb(${tk.c})`); text("lead", x, y + 46, 10.5, 500, "#8a8fa3"); }
        else { text(tk.lead, x, y + 32, 13, 700, `rgb(${tk.c})`); text("lead AI", x, y + 49, 11, 500, "#8a8fa3"); }
        ctx.globalAlpha = 1;
      });

      // ---- swarm agents
      const busyDots = new Set<number>(), heldDots = new Set<number>();
      for (const p of pieces) { if (t >= p.send + 0.4 && t < p.done) busyDots.add(p.dot); else if (t >= p.done && t < p.check) heldDots.add(p.dot); }
      dots.forEach((d, i) => {
        const tk = TASKS[d.task]; const lead = L.lead[d.task];
        const u = ease((t - 6 - (i % 20) * 0.015) / 0.5); if (u <= 0) return;
        const x = lerp(lead[0], d.x, u), y = lerp(lead[1], d.y, u);
        if (busyDots.has(i)) glow(x, y, 15, tk.c, 0.6);
        ctx.fillStyle = busyDots.has(i) ? `rgb(${tk.c})` : `rgba(${tk.c},${heldDots.has(i) ? 0.75 : t > 14.6 ? 0.2 : 0.32})`;
        ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
      });
      TASKS.forEach((tk, i) => {
        const a = ease((t - 6.1) / 0.5); if (a <= 0) return;
        ctx.globalAlpha = a;
        if (L.vert) text(`${tk.sn}× ${tk.ss}`, L.sw[i][0], L.sw[i][1] + 40, 11.5, 700, `rgb(${tk.c})`);
        else text(`swarm: ${tk.sn} × ${tk.swarm}`, L.sw[i][0], L.sw[i][1] - 34, 12.5, 700, `rgb(${tk.c})`);
        ctx.globalAlpha = 1;
      });

      // ---- moving work
      for (const p of pieces) {
        const d = dots[p.dot], tk = TASKS[p.task], lead = L.lead[p.task];
        if (t >= p.send && t < p.send + 0.4) { const u = ease((t - p.send) / 0.4); const q = [lerp(lead[0], d.x, u), lerp(lead[1], d.y, u)] as P; glow(q[0], q[1], 8, [255, 255, 255], 0.8); }
        if (t >= p.check && t < p.check + 0.5) { const q = qpt([d.x, d.y], aCtrl(p.task), L.aud, ease((t - p.check) / 0.5)); packet(q, tk.c, 10); }
      }
      if (t > 1.3 && t < 2.4) packet(along([L.you, L.milo], ease((t - 1.3) / 1.1)), [255, 255, 255], 18);
      if (t > 15 && t < 16.7) packet(along(L.ret, ease((t - 15) / 1.7)), [251, 191, 36], 20);
      if (t > 16.8 && t < 17.5) packet(along([L.milo, L.you], ease((t - 16.8) / 0.7)), [74, 222, 128], 20);

      // ---- Milo and the top AI
      const mBusy = stage === 1 || stage === 2 || stage === 5;
      orb(L.milo[0], L.milo[1], 30 * (mBusy ? 1 + 0.07 * Math.sin(t * 7) : 1), "#a5b4fc", "#4461ff", [99, 120, 255], mBusy ? 0.6 : 0.4);
      const msub = ["ready", "making tasks…", "picking AIs…", "watching the swarms", "waiting on checks", "putting it together…", "done"][stage];
      if (L.vert) { text("Milo", L.milo[0] - 44, L.milo[1] - 8, 15, 700, "#fff", "right"); text(msub, L.milo[0] - 44, L.milo[1] + 10, 11, 500, "#9aa0b4", "right"); }
      else { text("Milo", L.milo[0], L.milo[1] + 48, 15, 700, "#fff"); text(msub, L.milo[0], L.milo[1] + 66, 11.5, 500, "#9aa0b4"); }
      const checking = stage === 4;
      orb(L.aud[0], L.aud[1], 28 * (checking ? 1 + 0.08 * Math.sin(t * 8) : 1), "#fde68a", "#f59e0b", [251, 191, 36], checking ? 0.65 : 0.35);
      if (L.vert) { text("Claude Opus", L.aud[0] - 42, L.aud[1] - 8, 14, 700, "#fbbf24", "right"); text("checks everything", L.aud[0] - 42, L.aud[1] + 10, 11, 500, "#9aa0b4", "right"); }
      else { text("Claude Opus", L.aud[0], L.aud[1] + 46, 14, 700, "#fbbf24"); text("top AI · checks everything", L.aud[0], L.aud[1] + 64, 11.5, 500, "#9aa0b4"); }
      if (t > 16.2 && t < 17.2) { const u = (t - 16.2) / 1; ctx.strokeStyle = `rgba(165,180,252,${1 - u})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(L.milo[0], L.milo[1], 30 + u * 60, 0, Math.PI * 2); ctx.stroke(); }

      const doneV = pieces.filter((p) => t >= p.done).length, checkV = pieces.filter((p) => t >= p.check + 0.5).length;
      const live = new Set<number>(); for (const p of pieces) if (t >= p.send && t < p.done) live.add(p.dot);
      return { stage, agents: live.size, done: Math.round((TOTAL * doneV) / VTOTAL), checked: Math.round((TOTAL * checkV) / VTOTAL) };
    };

    const tick = (now: number) => {
      tRef.current += Math.min(0.25, (now - last) / 1000); last = now;
      if (tRef.current > LOOP) tRef.current = 0;
      const s = draw();
      if (now - painted > 100) { painted = now; setUi(s); }
      raf = requestAnimationFrame(tick);
    };
    if (on) { last = performance.now(); raf = requestAnimationFrame(tick); } else setUi(draw());
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [on]);

  return (
    <section className="section orch" id="swarms-power">
      <div className="section-head">
        <Reveal as="p" effect="fade-up" className="t-tab eyebrow">[Orchestrated swarms]</Reveal>
        <h2 className="t-large orch-title"><Reveal as="span" effect="mask" delay={80}><span>You ask once. A whole swarm gets it done.</span></Reveal></h2>
        <Reveal as="p" effect="fade-up" delay={220} className="t-body1 muted orch-lead">
          Milo splits your request into tasks, puts a lead AI on each one, and every lead sends out its own swarm of helpers. A top AI checks it all before it comes back to you.
        </Reveal>
      </div>

      <Reveal effect="fade-up" className="orch-stage">
        <div className="orch-steps">
          {STEPS.map((s, i) => (
            <button key={s.name} type="button" className={cx("orch-step", i === ui.stage && "on", i < ui.stage && "past")} onClick={() => { tRef.current = s.t + 0.01; }}>
              <span>{i + 1}</span><em>{s.name}</em>
            </button>
          ))}
        </div>
        <div className="orch-top">
          <p className="orch-say"><b>Step {ui.stage + 1}.</b> {STEPS[ui.stage].say}</p>
          <span className="orch-mode">◎ Your limits: {AGENTS} helpers max · $5 cap</span>
        </div>
        <div className="orch-canvas" ref={wrap}><canvas ref={cv} /></div>
        <div className="orch-stats">
          <div><b>{ui.agents}</b><small>agents working right now</small></div>
          <div><b>{ui.done}<i>/{TOTAL}</i></b><small>pieces finished</small></div>
          <div><b>{ui.checked}<i>/{TOTAL}</i></b><small>checked by a top AI</small></div>
          <div><b>9<i> min</i></b><small>instead of about a day</small></div>
        </div>
      </Reveal>

      <div className="orch-points">
        {[
          ["Milo plans", "Tell Milo what you want. It breaks the job into tasks and picks the right AI to lead each one."],
          ["Swarms work", "Each lead AI sends out its own swarm of helpers (top AIs, cheap ones or free local ones), all at the same time, within your limits."],
          ["Top AI checks", "A top AI checks every piece. Milo puts it together and hands you one finished result."],
        ].map(([t, d], i) => (
          <Reveal effect="fade-up" delay={i * 110} className="orch-point" key={t}><span>{i + 1}</span><b>{t}</b><p>{d}</p></Reveal>
        ))}
      </div>
    </section>
  );
}
