import { useEffect, useRef, useState } from "react";
import { Reveal, cx, reducedMotion, useInView } from "../motion/index";

/*
 * The Milo story, told calmly, top to bottom:
 * 1 your idea → 2 plan it with Milo (Think Tank optional) → 3 outline the project into tasks →
 * 4 a main agent per task → 5 each task breaks into small jobs → 6 a small swarm works each job while
 * the main agent checks every piece and sends back anything that isn't right → 7 main agents report up
 * to Milo, Milo reports to you. 24-second loop. Same story on phones, just narrower.
 */
const LOOP = 24;
const STEPS = [
  { t: 0, name: "Your idea", say: "Start with an idea. Plain words are fine." },
  { t: 2.5, name: "Plan with Milo", say: "You and Milo shape the game plan together. Want more brains on it? Send it to the Think Tank." },
  { t: 6, name: "Outline", say: "Milo turns the plan into a project with clear tasks." },
  { t: 8, name: "Assign agents", say: "Each task gets its own main agent." },
  { t: 9.8, name: "Break it down", say: "Each main agent breaks its task into small, bite-size jobs." },
  { t: 11.6, name: "Swarms + checks", say: "A small swarm works each job. The main agent checks every piece and sends back anything that isn't right." },
  { t: 19, name: "Report back", say: "Main agents report up to Milo. Milo reports to you." },
];
type RGB = [number, number, number];
type P = [number, number];
const TASKS: { word: string; subs: string[]; c: RGB }[] = [
  { word: "Listings", subs: ["Shirts", "Hats", "Mugs"], c: [255, 172, 132] },
  { word: "Photos", subs: ["Shoot", "Edit", "Resize"], c: [120, 222, 182] },
  { word: "Emails", subs: ["Sort", "Reply", "Follow up"], c: [172, 162, 250] },
];
const WORKERS = 3, PER = 4; // helpers per small job, pieces per small job

type Lay = {
  W: number; H: number; vert: boolean; fs: number;
  you: P; youW: number; milo: P; tank: P; tankW: number;
  card: P; cardW: number; pill: P[]; pillW: number;
  main: P[]; chip: (i: number, j: number) => P; chipW: number; worker: (i: number, j: number, k: number) => P;
};
const HOR: Lay = {
  W: 1200, H: 560, vert: false, fs: 1,
  you: [330, 70], youW: 230, milo: [600, 70], tank: [860, 70], tankW: 130,
  card: [600, 200], cardW: 620, pill: [[400, 210], [600, 210], [800, 210]], pillW: 160,
  main: [[230, 320], [600, 320], [970, 320]],
  chip: (i, j) => [[230, 600, 970][i] + (j - 1) * 118, 418], chipW: 104,
  worker: (i, j, k) => [[230, 600, 970][i] + (j - 1) * 118 + (k - 1) * 22, 492],
};
const VER: Lay = {
  W: 420, H: 600, vert: true, fs: 1.15,
  you: [210, 40], youW: 260, milo: [170, 122], tank: [330, 122], tankW: 120,
  card: [210, 214], cardW: 404, pill: [[75, 222], [210, 222], [345, 222]], pillW: 124,
  main: [[56, 310], [191, 310], [326, 310]],
  chip: (i, j) => [[75, 210, 345][i], 386 + j * 70], chipW: 124,
  worker: (i, j, k) => [[75, 210, 345][i] + (k - 1) * 22, 386 + j * 70 + 30],
};

const ease = (u: number) => (u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u));
const clamp = (u: number) => (u < 0 ? 0 : u > 1 ? 1 : u);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const mix = (a: P, b: P, u: number): P => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];

type Piece = { i: number; j: number; k: number; s: number; a: number; redo: boolean; fin: number };
function schedule() {
  const ps: Piece[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let n = 0; n < PER; n++) {
    const s = 12.2 + n * 1.3 + j * 0.18 + i * 0.1;
    const a = s + 1.0 + 0.7;
    const redo = n < 3 && (i * 3 + j + n) % 5 === 2;
    ps.push({ i, j, k: n % WORKERS, s, a, redo, fin: redo ? a + 1.6 : a });
  }
  return ps;
}
const PIECES = schedule();
const REDOS = PIECES.filter((p) => p.redo).length;

export default function Orchestra() {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const tRef = useRef(reducedMotion() ? 23 : 0);
  const on = useInView(wrap, { once: false, threshold: 0.15 });
  const [ui, setUi] = useState({ stage: 0, working: 0, jobs: 0, passed: 0, fixed: 0 });

  useEffect(() => {
    const c = cv.current!; const ctx = c.getContext("2d")!;
    const FF = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
    let L = HOR;
    let raf = 0, last = performance.now(), painted = 0;
    const fit = () => {
      const dpr = Math.min(2, devicePixelRatio || 1); const w = wrap.current!.clientWidth;
      L = w < 700 ? VER : HOR;
      const k = w / L.W; c.width = w * dpr; c.height = L.H * k * dpr; c.style.height = `${L.H * k}px`;
      ctx.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
    };
    fit(); const ro = new ResizeObserver(() => { fit(); if (!on) draw(); }); ro.observe(wrap.current!);

    const glow = (x: number, y: number, r: number, col: number[], a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };
    const rr = (x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
    const text = (s: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = "center") => {
      ctx.font = `${weight} ${size * L.fs}px ${FF}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(s, x, y);
    };
    const ln = (a: P, b: P, col: string, alpha: number, dash = false, w = 1.2) => {
      if (alpha <= 0) return; ctx.strokeStyle = `rgba(${col},${alpha})`; ctx.lineWidth = w; ctx.setLineDash(dash ? [4, 5] : []);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
    };
    const dot = (p: P, col: number[], r = 3) => { glow(p[0], p[1], r * 3, col, 0.45); ctx.fillStyle = `rgb(${col})`; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill(); };
    const card = (p: P, w: number, h: number, a: number, stroke: string) => {
      ctx.globalAlpha = a; rr(p[0] - w / 2, p[1] - h / 2, w, h, h > 40 ? 16 : 10); ctx.fillStyle = "#11131a"; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = stroke; ctx.stroke(); ctx.globalAlpha = 1;
    };

    const draw = () => {
      const t = tRef.current;
      ctx.clearRect(0, 0, L.W, L.H);
      const stage = STEPS.reduce((s, st, i) => (t >= st.t ? i : s), 0);
      const W = "255,255,255";
      const youEdge: P = L.vert ? [L.you[0], L.you[1] + 24] : [L.you[0] + L.youW / 2, L.you[1]];
      const miloIn: P = L.vert ? [L.milo[0], L.milo[1] - 20] : [L.milo[0] - 22, L.milo[1]];

      // ---- 1 + 2: idea, planning chat, optional Think Tank
      ln(youEdge, miloIn, W, t > 1.4 ? 0.16 : 0.06);
      const tankOn = t > 4.3 && t < 6.2;
      ln([L.milo[0] + 22, L.milo[1]], [L.tank[0] - L.tankW / 2, L.tank[1]], W, t > 4.3 ? 0.2 : 0.08, true);
      const chat: [number, boolean][] = [[1.4, true], [2.7, false], [3.4, true], [4.0, false]];
      for (const [st, up] of chat) if (t > st && t < st + 0.55) dot(mix(up ? youEdge : miloIn, up ? miloIn : youEdge, ease((t - st) / 0.55)), [255, 255, 255], 3);
      if (t > 4.4 && t < 4.9) dot(mix([L.milo[0] + 22, L.milo[1]], [L.tank[0] - L.tankW / 2, L.tank[1]], ease((t - 4.4) / 0.5)), [251, 191, 36], 3);
      if (t > 5.5 && t < 6) dot(mix([L.tank[0] - L.tankW / 2, L.tank[1]], [L.milo[0] + 22, L.milo[1]], ease((t - 5.5) / 0.5)), [251, 191, 36], 3);

      { // you
        const done = t > 21.7; const [x, y] = L.you; const w = L.youW, h = 46;
        rr(x - w / 2, y - h / 2, w, h, 23); ctx.fillStyle = done ? "#4ade80" : "#fff"; ctx.fill();
        if (done) text("✓ Done · report ready", x, y, 14, 700, "#04220f");
        else { const msg = "I want to launch an online store"; const n = Math.floor(msg.length * clamp(t / 1.3)); text(msg.slice(0, n) + (n < msg.length ? "|" : ""), x, y, 13, 600, "#0d1016"); }
      }
      { // Milo
        const talk = (t > 1.4 && t < 4.6) || (t > 20.2 && t < 21.7);
        glow(L.milo[0], L.milo[1], 60, [99, 120, 255], talk ? 0.45 : 0.28);
        const r = 21 * (talk ? 1 + 0.04 * Math.sin(t * 6) : 1);
        const g = ctx.createRadialGradient(L.milo[0] - 7, L.milo[1] - 8, 2, L.milo[0], L.milo[1], r);
        g.addColorStop(0, "#fff"); g.addColorStop(0.35, "#a5b4fc"); g.addColorStop(1, "#4461ff");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(L.milo[0], L.milo[1], r, 0, Math.PI * 2); ctx.fill();
        if (L.vert) text("Milo", L.milo[0] - 32, L.milo[1], 14, 700, "#fff", "right"); else text("Milo", L.milo[0], L.milo[1] + 36, 14, 700, "#fff");
      }
      { // Think Tank (optional)
        const [x, y] = L.tank; const w = L.tankW, h = 34;
        card(L.tank, w, h, 1, tankOn ? "rgba(251,191,36,.8)" : "rgba(255,255,255,.14)");
        text("Think Tank", x + 8, y, 12.5, 700, tankOn ? "#fbbf24" : "#9aa0b4");
        for (let n = 0; n < 3; n++) { const ang = (tankOn ? t * 3 : 0) + n * 2.09; ctx.fillStyle = tankOn ? "#fbbf24" : "rgba(255,255,255,.3)"; ctx.beginPath(); ctx.arc(x - w / 2 + 16 + Math.cos(ang) * 5, y + Math.sin(ang) * 5, 2.4, 0, Math.PI * 2); ctx.fill(); }
        text("optional", x, y + 28, 10.5, 500, "#6b7080");
      }

      // ---- 3: game plan card with tasks
      const cardA = ease((t - 6) / 0.5);
      if (cardA > 0) {
        ln([L.milo[0], L.milo[1] + 22], [L.card[0], L.card[1] - 38], W, 0.12 * cardA);
        card(L.card, L.cardW, 76, cardA, "rgba(255,255,255,.12)");
        ctx.globalAlpha = cardA; text("Game plan · Online store", L.card[0], L.card[1] - 22, 11.5, 600, "#8a8fa3"); ctx.globalAlpha = 1;
        TASKS.forEach((tk, i) => {
          const a = ease((t - 6.4 - i * 0.35) / 0.4); if (a <= 0) return;
          const ok = t > 19.8 + i * 0.15;
          ctx.globalAlpha = a; rr(L.pill[i][0] - L.pillW / 2, L.pill[i][1] - 14, L.pillW, 28, 14);
          ctx.fillStyle = ok ? "rgba(74,222,128,.16)" : `rgba(${tk.c},.12)`; ctx.fill();
          text(`${ok ? "✓" : i + 1}  ${tk.word}`, L.pill[i][0], L.pill[i][1], 12.5, 700, ok ? "#4ade80" : `rgb(${tk.c})`); ctx.globalAlpha = 1;
        });
      }

      // ---- 4 + 5 + 6: main agents, small jobs, swarms with a check loop
      const working = new Set<string>();
      TASKS.forEach((tk, i) => {
        const ma = ease((t - 8 - i * 0.3) / 0.5); if (ma <= 0) return;
        const M = L.main[i];
        ln([L.pill[i][0], L.pill[i][1] + 14], [M[0], M[1] - 18], tk.c.join(","), 0.25 * ma);
        for (let j = 0; j < 3; j++) {
          const ca = ease((t - 9.8 - i * 0.2 - j * 0.12) / 0.5); if (ca <= 0) continue;
          const C = L.chip(i, j), Cp = mix(M, C, ca);
          ln([M[0], M[1] + 18], [Cp[0], Cp[1] - 13], tk.c.join(","), 0.2 * ca);
          for (let k = 0; k < WORKERS; k++) { const wa = ease((t - 11.6 - j * 0.1 - k * 0.05) / 0.5); if (wa > 0) ln([C[0], C[1] + 13], mix(C, L.worker(i, j, k), wa), tk.c.join(","), 0.14 * wa); }
        }
      });
      TASKS.forEach((tk, i) => {
        const ma = ease((t - 8 - i * 0.3) / 0.5); if (ma <= 0) return;
        const M = L.main[i];
        for (let j = 0; j < 3; j++) {
          const ca = ease((t - 9.8 - i * 0.2 - j * 0.12) / 0.5); if (ca <= 0) continue;
          const C = mix(M, L.chip(i, j), ca);
          const mine = PIECES.filter((p) => p.i === i && p.j === j); const okN = mine.filter((p) => t >= p.fin).length;
          const allOk = okN === mine.length;
          card(C, L.chipW, 26, ca, allOk ? "rgba(74,222,128,.75)" : `rgba(${tk.c},.35)`);
          ctx.globalAlpha = ca; text(`${allOk ? "✓ " : ""}${tk.subs[j]}`, C[0], C[1] - 1, 11.5, 600, allOk ? "#4ade80" : "#e6e8f0");
          rr(C[0] - L.chipW / 2 + 10, C[1] + 8, (L.chipW - 20) * (okN / mine.length), 2, 1); ctx.fillStyle = allOk ? "#4ade80" : `rgb(${tk.c})`; ctx.fill(); ctx.globalAlpha = 1;
          // workers
          for (let k = 0; k < WORKERS; k++) {
            const wa = ease((t - 11.6 - j * 0.1 - k * 0.05) / 0.5); if (wa <= 0) continue;
            const Wp = mix(L.chip(i, j), L.worker(i, j, k), wa);
            let prog = -1;
            for (const p of mine) if (p.k === k) {
              if (t >= p.s && t < p.s + 1) prog = (t - p.s) / 1;
              if (p.redo && t >= p.a + 0.4 && t < p.a + 1.1) prog = (t - p.a - 0.4) / 0.7;
            }
            if (prog >= 0) { working.add(`${i}${j}${k}`); ctx.strokeStyle = `rgb(${tk.c})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(Wp[0], Wp[1], 8.5, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke(); }
            ctx.fillStyle = prog >= 0 ? `rgb(${tk.c})` : `rgba(${tk.c},${t > 19 ? 0.25 : 0.4})`;
            ctx.beginPath(); ctx.arc(Wp[0], Wp[1], 4.5, 0, Math.PI * 2); ctx.fill();
          }
        }
        // main agent (it checks the work)
        const checking = PIECES.some((p) => p.i === i && t >= p.a - 0.05 && t < p.a + 0.35);
        ctx.globalAlpha = ma;
        if (checking) glow(M[0], M[1], 34, tk.c, 0.35);
        ctx.fillStyle = "#11131a"; ctx.beginPath(); ctx.arc(M[0], M[1], 18, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgb(${tk.c})`; ctx.lineWidth = 2; ctx.stroke();
        text(String(i + 1), M[0], M[1] + 1, 13, 800, `rgb(${tk.c})`);
        text(`Agent ${i + 1}`, M[0] + 26, M[1], 12, 600, "#c9cdd9", "left");
        const passFlash = PIECES.some((p) => p.i === i && t >= p.fin && t < p.fin + 0.4);
        const redoFlash = PIECES.some((p) => p.i === i && p.redo && t >= p.a && t < p.a + 0.5);
        if (redoFlash) text("↺ fix", M[0] - 24, M[1] - 16, 11, 700, "#fbbf24", "right");
        else if (passFlash) text("✓", M[0] - 22, M[1] - 16, 13, 800, "#4ade80", "right");
        ctx.globalAlpha = 1;
      });

      // pieces moving: worker → job → main agent (check); a few go back to be fixed
      for (const p of PIECES) {
        const tk = TASKS[p.i], Wp = L.worker(p.i, p.j, p.k), C = L.chip(p.i, p.j), M = L.main[p.i];
        const up1 = p.s + 1, up2 = up1 + 0.3;
        if (t >= up1 && t < up2) dot(mix(Wp, C, ease((t - up1) / 0.3)), tk.c);
        if (t >= up2 && t < p.a) dot(mix(C, M, ease((t - up2) / 0.4)), tk.c);
        if (p.redo) {
          if (t >= p.a && t < p.a + 0.4) dot(mix(M, Wp, ease((t - p.a) / 0.4)), [251, 191, 36]);
          if (t >= p.a + 1.1 && t < p.fin) dot(mix(Wp, M, ease((t - p.a - 1.1) / 0.5)), tk.c);
        }
      }

      // ---- 7: report up
      TASKS.forEach((tk, i) => { const st = 19.2 + i * 0.15; if (t >= st && t < st + 0.6) dot(mix([L.main[i][0], L.main[i][1] - 18], [L.pill[i][0], L.pill[i][1] + 14], ease((t - st) / 0.6)), tk.c, 3.5); });
      if (t >= 20.2 && t < 20.9) dot(mix([L.card[0], L.card[1] - 38], [L.milo[0], L.milo[1] + 22], ease((t - 20.2) / 0.7)), [74, 222, 128], 4);
      if (t >= 21 && t < 21.7) dot(mix(miloIn, youEdge, ease((t - 21) / 0.7)), [74, 222, 128], 4);

      const jobs = [0, 1, 2].reduce((a, i) => a + [0, 1, 2].filter((j) => PIECES.filter((p) => p.i === i && p.j === j).every((p) => t >= p.fin)).length, 0);
      return {
        stage, working: working.size, jobs,
        passed: PIECES.filter((p) => t >= p.fin).length,
        fixed: PIECES.filter((p) => p.redo && t >= p.fin).length,
      };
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
        <h2 className="t-large orch-title"><Reveal as="span" effect="mask" delay={80}><span>From idea to done, with a team that checks its work.</span></Reveal></h2>
        <Reveal as="p" effect="fade-up" delay={220} className="t-body1 muted orch-lead">
          Plan it with Milo. Then it runs like a well-run team: clear tasks, a main agent on each, small swarms on the details, and a check at every step.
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
        </div>
        <p className="orch-say">{STEPS[ui.stage].say}</p>
        <div className="orch-canvas" ref={wrap}><canvas ref={cv} /></div>
        <div className="orch-stats">
          <div><b>{ui.working}</b><small>helpers working now</small></div>
          <div><b>{ui.jobs}<i>/9</i></b><small>small jobs done</small></div>
          <div><b>{ui.passed}<i>/{PIECES.length}</i></b><small>pieces checked & passed</small></div>
          <div><b>{ui.fixed}<i>/{REDOS}</i></b><small>sent back & fixed</small></div>
        </div>
      </Reveal>

      <div className="orch-points">
        {[
          ["Plan together", "Talk it through with Milo. Send it to the Think Tank if you want a second opinion."],
          ["Break it down", "Big tasks become small jobs, each handled by a small swarm of helpers."],
          ["Checked at every step", "Main agents check every piece, fix what's off, and report back up to you."],
        ].map(([t, d], i) => (
          <Reveal effect="fade-up" delay={i * 110} className="orch-point" key={t}><span>{i + 1}</span><b>{t}</b><p>{d}</p></Reveal>
        ))}
      </div>
    </section>
  );
}
