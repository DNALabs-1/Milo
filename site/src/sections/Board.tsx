import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Agent, BoardData } from "../data/boards";
import { cx, reducedMotion, useInView } from "../motion/index";

/*
 * A live agent board (same idea as the online-store board): something comes in, a lead AI plans,
 * two AIs work side by side, you approve, the last AI finishes, and the work goes out.
 * It's drawn on a fixed 1200 × 660 stage and scaled to fit, and loops every 16 seconds.
 */
const W = 1200, H = 660, LOOP = 16;
const AI: Record<string, { mark: string; c1: string; c2: string }> = {
  Claude: { mark: "C", c1: "#ff9a62", c2: "#d9603b" },
  ChatGPT: { mark: "G", c1: "#5ee0a8", c2: "#10a37f" },
  Codex: { mark: "</>", c1: "#5ee0a8", c2: "#10a37f" },
  Gemini: { mark: "✦", c1: "#8ab4ff", c2: "#4b6bff" },
  Grok: { mark: "X", c1: "#cfd3dc", c2: "#5d6270" },
  Tripo: { mark: "T", c1: "#fde68a", c2: "#f59e0b" },
  free: { mark: "★", c1: "#c4b5fd", c2: "#7c3aed" },
};
type Box = { x: number; y: number; w: number; h: number };
const N: Record<string, Box> = {
  trig: { x: 16, y: 178, w: 196, h: 118 },
  a: { x: 252, y: 196, w: 214, h: 86 },
  b1: { x: 506, y: 96, w: 214, h: 86 },
  b2: { x: 506, y: 300, w: 214, h: 86 },
  person: { x: 760, y: 8, w: 214, h: 60 },
  c: { x: 760, y: 196, w: 214, h: 86 },
  o1: { x: 1012, y: 110, w: 172, h: 86 },
  o2: { x: 1012, y: 286, w: 172, h: 86 },
};
const R = (k: string) => ({ x: N[k].x + N[k].w, y: N[k].y + N[k].h / 2 });
const L = (k: string) => ({ x: N[k].x, y: N[k].y + N[k].h / 2 });
const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => { const d = Math.max(30, (b.x - a.x) / 2); return `M${a.x},${a.y} C${a.x + d},${a.y} ${b.x - d},${b.y} ${b.x},${b.y}`; };
const EDGES: Array<[string, string, string]> = [["trig", "a", ""], ["a", "b1", ""], ["a", "b2", ""], ["b1", "c", ""], ["b2", "c", ""], ["c", "o1", ""], ["c", "o2", ""]];
const SPAN: Record<string, [number, number]> = { a: [0.6, 3.2], b1: [3.2, 7.6], b2: [3.2, 6.8], c: [9.6, 12.6] };
const ASK: [number, number] = [7.8, 9.6];
const OUT = 12.8;

export default function Board({ data }: { data: BoardData }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const on = useInView(wrap, { once: false, margin: "0px", threshold: 0.1 });
  const [t, setT] = useState(reducedMotion() ? 14 : 0);

  useLayoutEffect(() => {
    const el = wrap.current!; const fit = () => setScale(el.clientWidth / W); fit();
    const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, []);
  useEffect(() => { setT(reducedMotion() ? 14 : 0); }, [data.key]);
  useEffect(() => {
    if (!on || reducedMotion()) return;
    let raf = 0, last = performance.now(), acc = 0;
    const tick = (now: number) => { acc += Math.min(250, now - last) / 1000; last = now; if (acc > LOOP) acc = 0; setT(acc); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [on, data.key]);

  const prog = (k: string) => { const [s, e] = SPAN[k]; return t <= s ? 0 : t >= e ? 1 : (t - s) / (e - s); };
  const state = (k: string) => (prog(k) >= 1 ? "done" : prog(k) > 0 ? "work" : "wait");
  const asking = t >= ASK[0] && t < ASK[1], approved = t >= ASK[1];
  const live = t >= OUT;
  const sec = Math.floor(t);
  const flowInto = (b: string) => (b === "o1" || b === "o2" ? live && t < OUT + 1.6 : b === "a" ? t < 1 : SPAN[b] ? state(b) === "work" : false);

  const agent = (k: "a" | "b1" | "b2" | "c", g: Agent) => {
    const ai = AI[g.ai] || AI.Claude; const p = prog(k); const st = state(k);
    return (
      <div className={cx("bd-node", `is-${st}`)} style={{ left: N[k].x, top: N[k].y, width: N[k].w, height: N[k].h, "--c1": ai.c1, "--c2": ai.c2 }}>
        <div className="bd-head"><span className="bd-ai">{ai.mark}</span><div className="bd-txt"><b>{g.name}</b><small>{g.role}</small></div></div>
        <div className="bd-foot"><div className="bd-bar"><i style={{ width: `${p * 100}%` }} /></div><span className="bd-cnt">{Math.round(p * g.total)}/{g.total}</span><span className={cx("bd-pill", st)}>{st === "done" ? "Done" : st === "work" ? "Working" : "Waiting"}</span></div>
      </div>
    );
  };
  const out = (k: "o1" | "o2", o: BoardData["out1"]) => (
    <div className={cx("bd-node bd-out", live && "is-done")} style={{ left: N[k].x, top: N[k].y, width: N[k].w, height: N[k].h }}>
      <div className="bd-txt"><b>{o.name}</b><small>{o.sub}</small></div>
      <span className={cx("bd-pill", live ? "done" : "wait")}>{live ? o.foot : "Waiting"}</span>
    </div>
  );
  const lines = data.log.filter(([at]) => at <= t).slice(-4).reverse();
  const kpi = (i: number) => Math.round(data.kpis[i].to * Math.min(1, t / OUT));

  return (
    <div className="bd-wrap" ref={wrap} style={{ height: H * scale }}>
      <div className="bd-stage" style={{ width: W, height: H, transform: `scale(${scale})` }}>
        <div className="bd-top"><b>Milo</b><span>/</span>{data.run}<em className={cx(t < OUT && "on")}>{t < OUT ? `● Running · 00:${String(sec).padStart(2, "0")}` : "✓ Finished"}</em></div>
        <svg className="bd-edges" width={W} height={H}>
          {EDGES.map(([a, b]) => { const d = curve(R(a), L(b)); const on2 = flowInto(b); return (
            <g key={a + b} className={cx(on2 && "on")}><path d={d} />{on2 && [0, 1, 2].map((i) => <circle key={i} r="3"><animateMotion dur="1.4s" begin={`${i * 0.45}s`} repeatCount="indefinite" path={d} /></circle>)}</g>
          ); })}
          <g className={cx("dash", asking && "on")}><path d={`M${N.person.x + N.person.w / 2},${N.person.y + N.person.h} L${N.c.x + N.c.w / 2},${N.c.y}`} /></g>
        </svg>
        <div className={cx("bd-node bd-trig", t < 1 && "is-work", t >= 1 && "is-done")} style={{ left: N.trig.x, top: N.trig.y, width: N.trig.w, height: N.trig.h }}>
          <div className="bd-txt"><b>{data.trigger.name}</b><small>{data.trigger.sub}</small></div>
          <div className="bd-stack"><i /><i /><i /><i /></div>
          <span className={cx("bd-pill", t >= 1 ? "done" : "work")}>{data.trigger.foot}</span>
        </div>
        {agent("a", data.a)}{agent("b1", data.b1)}{agent("b2", data.b2)}{agent("c", data.c)}
        <div className={cx("bd-node bd-person", asking && "is-ask", approved && "is-done")} style={{ left: N.person.x, top: N.person.y, width: N.person.w, height: asking ? 96 : N.person.h }}>
          <div className="bd-head"><span className="bd-you">You</span><div className="bd-txt"><b>{data.person.name}</b><small>{data.person.role}</small></div></div>
          {asking && <div className="bd-ask"><span>{data.person.ask}</span><button tabIndex={-1}>Approve</button></div>}
        </div>
        {out("o1", data.out1)}{out("o2", data.out2)}
        <div className="bd-log"><p className="bd-lh">Activity</p>{lines.map(([at, txt, b]) => <p key={at} className="bd-row"><span>{Math.max(0, Math.round(t - at))}s ago</span>{txt}<b>{b}</b></p>)}</div>
        {data.kpis.map((k, i) => (
          <div className="bd-kpi" key={k.label} style={{ left: 668 + i * 177 }}><p>{k.label}</p><b>{kpi(i)}<small>{k.unit}</small></b></div>
        ))}
      </div>
    </div>
  );
}
