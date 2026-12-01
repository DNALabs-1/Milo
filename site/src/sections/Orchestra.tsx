import { useEffect, useRef, useState } from "react";
import { Reveal, cx, reducedMotion, useInView } from "../motion/index";

/*
 * Orchestrated swarms, shown as a living tree with as few words as possible:
 * you ask → Milo splits the job into task blocks → each block goes to a main agent → the main agent
 * spins up its own swarm and breaks its block into small pieces (the block visibly shrinks, cell by cell)
 * → every swarm agent gets its own piece, works it, takes another → a top AI checks every piece →
 * back to Milo → back to you. Desktop runs left→right, phones top→bottom. 20-second loop.
 */
const LOOP = 20;
const STEPS = [
  { t: 0, name: "You ask", say: "You say what you want." },
  { t: 2.5, name: "Milo splits it", say: "Milo splits the job into tasks and hands each to a main agent." },
  { t: 4.5, name: "Swarms spin up", say: "Each main agent spins up its own swarm." },
  { t: 5.4, name: "Pieces go out", say: "Each task breaks into small pieces. Every agent gets its own piece, all at once." },
  { t: 12.2, name: "Top AI checks", say: "A top AI checks every piece." },
  { t: 15, name: "Back to Milo", say: "Milo puts it all together." },
  { t: 16.8, name: "Back to you", say: "You get one finished result." },
];
type RGB = [number, number, number];
type P = [number, number];
const TASKS: { word: string; n: number; main: string; ini: string; sn: number; c: RGB }[] = [
  { word: "Listings", n: 120, main: "Sonnet", ini: "S", sn: 12, c: [255, 160, 110] },
  { word: "Photos", n: 40, main: "GPT-5", ini: "G", sn: 8, c: [110, 231, 183] },
  { word: "Emails", n: 60, main: "Gemini", ini: "G", sn: 12, c: [196, 181, 253] },
];
const WAVES = 3;
const TOTAL = TASKS.reduce((a, t) => a + t.n, 0);
const AGENTS = TASKS.reduce((a, t) => a + t.sn, 0);

type Lay = { W: number; H: number; vert: boolean; you: P; youW: number; milo: P; aud: P; block: P[]; main: P[]; ret: P[]; fs: number };
const HOR: Lay = {
  W: 1200, H: 620, vert: false, you: [92, 310], youW: 160, milo: [268, 310], aud: [1050, 310],
  block: [[410, 130], [410, 310], [410, 490]], main: [[490, 130], [490, 310], [490, 490]],
  ret: [[1050, 310], [1050, 592], [268, 592], [268, 310]], fs: 1,
};
const VER: Lay = {
  W: 420, H: 650, vert: true, you: [205, 44], youW: 230, milo: [205, 150], aud: [205, 590],
  block: [[70, 245], [205, 245], [340, 245]], main: [[70, 318], [205, 318], [340, 318]],
  ret: [[205, 590], [410, 590], [410, 150], [205, 150]], fs: 1.18,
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

type Agent = { x: number; y: number; task: number };
type Piece = { task: number; agent: number; cell: number; send: number; done: number; check: number };

function build(L: Lay) {
  const agents: Agent[] = [];
  TASKS.forEach((tk, ti) => {
    const [mx, my] = L.main[ti];
    if (L.vert) {
      const cols = 3, gx = 34, gy = 36;
      for (let i = 0; i < tk.sn; i++) { const r = Math.floor(i / cols), c = i % cols; agents.push({ x: mx + (c - 1) * gx, y: my + 70 + r * gy, task: ti }); }
    } else {
      const cols = Math.ceil(tk.sn / 2), gx = 50;
      for (let i = 0; i < tk.sn; i++) { const r = Math.floor(i / cols), c = i % cols; agents.push({ x: 620 + c * gx + (r ? 25 : 0), y: my - 26 + r * 52, task: ti }); }
    }
  });
  let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pieces: Piece[] = [];
  TASKS.forEach((_, ti) => {
    const mine = agents.map((a, i) => (a.task === ti ? i : -1)).filter((i) => i >= 0);
    let cell = 0;
    for (let w = 0; w < WAVES; w++) mine.forEach((ai, j) => {
      const send = 5.4 + w * 1.95 + j * 0.06 + rnd() * 0.35;
      pieces.push({ task: ti, agent: ai, cell: cell++, send, done: send + 0.45 + 0.9 + rnd() * 0.7, check: 0 });
    });
  });
  [...pieces].sort((a, b) => a.done - b.done).forEach((p, k) => { p.check = 12.3 + (k / pieces.length) * 2.2; });
  return { agents, pieces };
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
    const packet = (p: P, col: number[], r = 16) => { glow(p[0], p[1], r * 1.8, col, 0.9); ctx.fillStyle = `rgb(${col})`; ctx.beginPath(); ctx.arc(p[0], p[1], r / 4, 0, Math.PI * 2); ctx.fill(); };
    const tile = (x: number, y: number, s: number, col: number[], a = 1) => { ctx.fillStyle = `rgba(${col},${a})`; rr(x - s / 2, y - s / 2, s, s, 2); ctx.fill(); };
    const cellPos = (ti: number, cell: number, total: number): P => {
      const cols = 6, rows = Math.ceil(total / cols), s = 8; const [bx, by] = L.block[ti];
      const r = Math.floor(cell / cols), c = cell % cols;
      return [bx - ((cols - 1) * s) / 2 + c * s, by - ((rows - 1) * s) / 2 + r * s];
    };

    const draw = () => {
      const t = tRef.current; const { agents, pieces } = built;
      ctx.clearRect(0, 0, L.W, L.H);
      const stage = STEPS.reduce((s, st, i) => (t >= st.t ? i : s), 0);
      const blockCtrl = (i: number): P => (L.vert ? [L.block[i][0], L.milo[1] + 40] : [L.milo[0] + 70, L.block[i][1]]);
      const audCtrl = (a: Agent): P => (L.vert ? [a.x, L.aud[1] - 20] : [L.aud[0] - 80, a.y]);

      // ---- tree lines
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = `rgba(255,255,255,${t > 1.3 && t < 2.6 ? 0.3 : 0.1})`; ctx.beginPath(); ctx.moveTo(...L.you); ctx.lineTo(...L.milo); ctx.stroke();
      TASKS.forEach((_, i) => {
        const a = ease((t - 2.7 - i * 0.3) / 0.6);
        if (a > 0) { ctx.strokeStyle = `rgba(255,255,255,${0.1 * a})`; ctx.beginPath(); ctx.moveTo(...L.milo); const cc = blockCtrl(i); ctx.quadraticCurveTo(cc[0], cc[1], L.main[i][0], L.main[i][1]); ctx.stroke(); }
      });
      agents.forEach((ag, i) => {
        const u = ease((t - 4.6 - (i % 12) * 0.03) / 0.5); if (u <= 0) return;
        const m = L.main[ag.task]; const fade = t > 14.8 ? 0.06 : 0.16;
        ctx.strokeStyle = `rgba(${TASKS[ag.task].c},${fade * u})`; ctx.beginPath(); ctx.moveTo(m[0], m[1]); ctx.lineTo(lerp(m[0], ag.x, u), lerp(m[1], ag.y, u)); ctx.stroke();
      });
      if (t > 14.6) { ctx.strokeStyle = `rgba(251,191,36,${stage === 5 ? 0.45 : 0.14})`; ctx.setLineDash([5, 6]); ctx.beginPath(); L.ret.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); ctx.setLineDash([]); }

      // ---- you
      {
        const done = t > 17.5; const [x, y] = L.you; const w = L.youW, h = 58;
        rr(x - w / 2, y - h / 2, w, h, 14); ctx.fillStyle = done ? "#4ade80" : "#fff"; ctx.fill();
        if (done) text("✓ Store ready", x, y, 15, 700, "#04220f");
        else {
          const msg = "Launch my online store"; const n = Math.floor(msg.length * clamp(t / 1.2));
          text(`${msg.slice(0, n)}${n < msg.length && Math.floor(t * 3) % 2 ? "|" : ""}`, x, y, 13.5, 600, "#0d1016");
        }
      }

      // ---- task blocks (shrink cell by cell as pieces go out)
      TASKS.forEach((tk, i) => {
        const fly = ease((t - 2.7 - i * 0.3) / 0.7); if (fly <= 0) return;
        const mine = pieces.filter((p) => p.task === i); const left = mine.filter((p) => t < p.send);
        if (!left.length) return;
        const from = L.milo, to = L.block[i]; const [ox, oy] = qpt(from, blockCtrl(i), to, fly);
        ctx.save(); ctx.translate(ox - to[0], oy - to[1]);
        const shake = t > 4.9 && t < 5.4 ? Math.sin(t * 60) * 1.2 : 0;
        for (const p of left) { const [x, y] = cellPos(i, p.cell, mine.length); tile(x + shake, y, 6.5 * (0.5 + 0.5 * fly), tk.c, 0.9); }
        if (!L.vert) { ctx.globalAlpha = fly; text(tk.word, to[0], to[1] - 38, 12.5, 700, `rgb(${tk.c})`); ctx.globalAlpha = 1; }
        ctx.restore();
      });

      // ---- swarm agents
      const working = new Map<number, Piece>(), holding = new Set<number>();
      for (const p of pieces) { if (t >= p.send + 0.45 && t < p.done) working.set(p.agent, p); else if (t >= p.done && t < p.check) holding.add(p.agent); }
      agents.forEach((ag, i) => {
        const tk = TASKS[ag.task]; const m = L.main[ag.task];
        const u = ease((t - 4.6 - (i % 12) * 0.03) / 0.5); if (u <= 0) return;
        const x = lerp(m[0], ag.x, u), y = lerp(m[1], ag.y, u);
        const wp = working.get(i);
        if (wp) {
          glow(x, y, 18, tk.c, 0.5);
          const k = clamp((t - wp.send - 0.45) / (wp.done - wp.send - 0.45));
          ctx.strokeStyle = `rgb(${tk.c})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 10, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke();
        }
        ctx.fillStyle = wp ? `rgb(${tk.c})` : `rgba(${tk.c},${t > 14.8 ? 0.25 : 0.45})`;
        ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
        if (holding.has(i)) tile(x + 10, y - 10, 5, [255, 255, 255], 0.85);
      });

      // ---- main agents
      TASKS.forEach((tk, i) => {
        const a = ease((t - 3.2 - i * 0.3) / 0.5); if (a <= 0) return;
        const [x, y] = L.main[i]; const busy = t > 4.6 && t < 11.8;
        ctx.globalAlpha = a;
        if (busy) glow(x, y, 40, tk.c, 0.3 + 0.12 * Math.sin(t * 5 + i));
        ctx.fillStyle = "#12141c"; ctx.beginPath(); ctx.arc(x, y, 19, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgb(${tk.c})`; ctx.lineWidth = 2.5; ctx.stroke();
        text(tk.ini, x, y + 1, 14, 800, `rgb(${tk.c})`);
        text(tk.main, x, y + (L.vert ? -32 : 34), 11.5, 600, "#9aa0b4");
        ctx.globalAlpha = 1;
      });
      if (L.vert) TASKS.forEach((tk, i) => { /* phones: block sits above its main agent; label the main agent with the task instead */
        if (t > 3) { ctx.globalAlpha = ease((t - 3) / 0.5); text(tk.word, L.main[i][0], L.main[i][1] + 32, 11.5, 700, `rgb(${tk.c})`); ctx.globalAlpha = 1; }
      });

      // ---- moving pieces
      for (const p of pieces) {
        const ag = agents[p.agent], tk = TASKS[p.task];
        if (t >= p.send && t < p.send + 0.45) {
          const u = ease((t - p.send) / 0.45); const [sx, sy] = cellPos(p.task, p.cell, pieces.filter((q) => q.task === p.task).length);
          tile(lerp(sx, ag.x, u), lerp(sy, ag.y, u), 6, tk.c);
        }
        if (t >= p.check && t < p.check + 0.55) { const q = qpt([ag.x, ag.y], audCtrl(ag), L.aud, ease((t - p.check) / 0.55)); glow(q[0], q[1], 10, tk.c, 0.85); tile(q[0], q[1], 4.5, [255, 255, 255]); }
      }
      if (t > 1.3 && t < 2.4) packet(along([L.you, L.milo], ease((t - 1.3) / 1.1)), [255, 255, 255], 18);
      if (t > 15 && t < 16.7) packet(along(L.ret, ease((t - 15) / 1.7)), [251, 191, 36], 20);
      if (t > 16.8 && t < 17.5) packet(along([L.milo, L.you], ease((t - 16.8) / 0.7)), [74, 222, 128], 20);

      // ---- Milo + top AI
      const mBusy = stage === 1 || stage === 5;
      orb(L.milo[0], L.milo[1], 30 * (mBusy ? 1 + 0.07 * Math.sin(t * 7) : 1), "#a5b4fc", "#4461ff", [99, 120, 255], mBusy ? 0.6 : 0.4);
      if (L.vert) text("Milo", L.milo[0] - 44, L.milo[1], 15, 700, "#fff", "right"); else text("Milo", L.milo[0], L.milo[1] + 48, 15, 700, "#fff");
      const checking = stage === 4;
      orb(L.aud[0], L.aud[1], 28 * (checking ? 1 + 0.08 * Math.sin(t * 8) : 1), "#fde68a", "#f59e0b", [251, 191, 36], checking ? 0.65 : 0.35);
      if (L.vert) text("Opus checks", L.aud[0] - 42, L.aud[1], 13, 700, "#fbbf24", "right"); else text("Opus checks", L.aud[0], L.aud[1] + 46, 13, 700, "#fbbf24");
      if (t > 16.2 && t < 17.2) { const u = (t - 16.2) / 1; ctx.strokeStyle = `rgba(165,180,252,${1 - u})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(L.milo[0], L.milo[1], 30 + u * 60, 0, Math.PI * 2); ctx.stroke(); }

      const VT = pieces.length;
      const doneV = pieces.filter((p) => t >= p.done).length, checkV = pieces.filter((p) => t >= p.check + 0.55).length;
      return { stage, agents: working.size, done: Math.round((TOTAL * doneV) / VT), checked: Math.round((TOTAL * checkV) / VT) };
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
          Milo hands each task to a main agent. Each main agent spins up its own swarm, breaks the task into small pieces and gives every agent one. A top AI checks it all.
        </Reveal>
      </div>

      <Reveal effect="fade-up" className="orch-stage">
        <div className="orch-top">
          <div className="orch-steps">
            {STEPS.map((s, i) => (
              <button key={s.name} type="button" aria-label={s.name} className={cx("orch-step", i === ui.stage && "on", i < ui.stage && "past")} onClick={() => { tRef.current = s.t + 0.01; }}>
                <span>{i + 1}</span><em>{s.name}</em>
              </button>
            ))}
          </div>
          <span className="orch-mode">◎ {AGENTS} agents max · $5 cap</span>
        </div>
        <p className="orch-say">{STEPS[ui.stage].say}</p>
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
          ["Main agents", "Milo gives each task to the AI best at it."],
          ["Their swarms", "Each main agent spins up its own swarm and breaks the task into small pieces. Every agent gets its own piece."],
          ["One check", "A top AI checks every piece before anything comes back to you."],
        ].map(([t, d], i) => (
          <Reveal effect="fade-up" delay={i * 110} className="orch-point" key={t}><span>{i + 1}</span><b>{t}</b><p>{d}</p></Reveal>
        ))}
      </div>
    </section>
  );
}
