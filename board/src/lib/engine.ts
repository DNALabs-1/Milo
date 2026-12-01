/**
 * Runs the board. One state object is stepped forward in time (the demo cursor, the springs, the panel, the counts),
 * and draw() writes the state to the DOM the component rendered, touching a style only when its value changes.
 *
 * Autoplay: a 30-s demo on the real clock, looping. Move the pointer (or click) to take over: hover a node to light its
 * branch, click an agent to open its panel, drag the before/after, click Ines to send a new grade request, pick a grade
 * and approve it; Esc closes a panel, R restarts the demo.
 * Recorder hooks: ?rec (or window.__MANUAL = true) stops the real clock; window.__render(t) draws moment t of the demo
 * by stepping the state from 0 at 1/60 s (so a moment is always the same), window.__ready resolves when the fonts are
 * in and the photos decoded, window.__LOOP = 30. Reduced motion: one still of the demo (STILL_AT) until the visitor takes over.
 */
import { tx } from "../content";
import { AGENT_IDS, GRADES, KPI, LOG, LOOKS, PRODUCT, QUEUE_DOING, SCORES, type LogLine } from "../content";
import { ASK_GROW, BRANCH, EDGES, LOOP, NODE_IDS, NODE_W, NODES, OPENS, PANEL_TYPES, STAGE_H, STAGE_W, panelBox, type NodeId, type PanelType } from "./board";
import { assetsIn } from "./assets";
import { clamp as cl, cssEase, easeInOut as eio, easeOut as eo, easeOut5 as eo5, lin, mix, mixHex, spring, stepSpring, type Spring } from "./math";
import { C, ICON, TINT } from "./theme";
import { CUES, PATH, START, TOTAL, counts, type Act, type Counts } from "./timeline";

declare global {
  interface Window {
    __render?: (t: number) => void;
    __ready?: Promise<boolean>;
    __LOOP?: number;
    /** Set to true to stop the real-clock loop (a recorder driving __render) */
    __MANUAL?: boolean;
  }
}

export type Engine = { dispose: () => void };

/** The real clock's longest step (a hidden tab coming back doesn't jump) */
const MAX_DT = 0.05;
/** __render steps the state at this rate */
const STEP = 1 / 60;
/** Reduced motion shows this moment: the grade picked, about to be approved */
export const STILL_AT = 10.1;
/** The run clock in the header runs 14 × real time, and the loop starts 2.6 s after the last drop */
const RUN_CLOCK = 14;
const DROP_AT = 27.4;
/** Social schedules one post per 16 looks live */
const LIVE_PER_POST = 16;
/** The approve label is half way (eased) this long after the click */
const APPROVE_TURN = 0.3 * (1 - Math.pow(0.5, 0.25));

type State = {
  time: number;
  askT: number;
  apprT: number;
  pick: number;
  open: PanelType | null;
  last: { type: PanelType; from: NodeId } | null;
  openT: number;
  closeT: number;
  hover: NodeId | null;
  press: Record<string, number>;
  click: number;
  clickXY: [number, number];
  cur: { x: number; y: number };
  hov: Spring;
  ask: Spring;
  sel: Spring;
  cmp: Spring;
  dropT: number;
  drag: boolean;
};
const fresh = (): State => ({
  time: 0, askT: -9, apprT: -9, pick: 0, open: null, last: null, openT: -99, closeT: -99, hover: null, press: {},
  click: -9, clickXY: [0, 0], cur: { x: 1500, y: 1100 },
  hov: spring(0, 150, 26), ask: spring(0, 200, 26), sel: spring(0, 240, 31), cmp: spring(0.5, 260, 32), dropT: -9, drag: false,
});

export function createEngine(stage: HTMLElement, opts: { rec: boolean; reduced: boolean }): Engine {
  /* ---------- the DOM ---------- */
  const byId = new Map<string, HTMLElement>();
  const $ = (id: string): HTMLElement => {
    let e = byId.get(id);
    if (!e) {
      e = stage.querySelector<HTMLElement>(`#${id}`)!;
      byId.set(id, e);
    }
    return e;
  };
  /** Style, text and attribute caches: only touch the DOM when a value really changes */
  const styles = new WeakMap<Element, Record<string, string>>();
  const sty = (el: HTMLElement | SVGElement, prop: string, v: string) => {
    let c = styles.get(el);
    if (!c) styles.set(el, (c = {}));
    if (c[prop] !== v) {
      c[prop] = v;
      el.style.setProperty(prop, v);
    }
  };
  const texts = new WeakMap<Node, string>();
  const txt = (el: Node, v: string) => {
    v = tx(v);
    if (texts.get(el) !== v) {
      texts.set(el, v);
      el.textContent = v;
    }
  };
  const attrs = new WeakMap<Element, Record<string, string>>();
  const att = (el: Element, a: string, v: string) => {
    let c = attrs.get(el);
    if (!c) attrs.set(el, (c = {}));
    if (c[a] !== v) {
      c[a] = v;
      el.setAttribute(a, v);
    }
  };
  const keys = new WeakMap<Element, string>();
  /** A status pill: class (w working, a amber, d done, '' idle) and label */
  const setStatus = (e: HTMLElement, cls: string, label: string) => {
    const k = cls + label;
    if (keys.get(e) === k) return;
    keys.set(e, k);
    e.className = "stt " + cls;
    e.lastChild!.textContent = label;
  };

  const node = Object.fromEntries(NODE_IDS.map((k) => [k, { ...NODES[k], el: $("n_" + k) }])) as Record<NodeId, (typeof NODES)[NodeId] & { el: HTMLElement }>;
  const panels = Object.fromEntries(
    PANEL_TYPES.map((k) => {
      const el = $("pc_" + k);
      return [k, { el, items: [...el.querySelectorAll<HTMLElement>(".r")], spark: el.querySelector<SVGPathElement>(".spk path.l")! }];
    }),
  ) as Record<PanelType, { el: HTMLElement; items: HTMLElement[]; spark: SVGPathElement }>;

  /* Edges: each path sampled once into 65 points; three dots ride along it */
  const edgeGroups = [...$("edges").children] as SVGGElement[];
  const edges = EDGES.map(([a, b, m], i) => {
    const g = edgeGroups[i];
    const base = g.firstElementChild as SVGPathElement;
    const dots = [...g.querySelectorAll("circle")];
    const len = base.getTotalLength(), lut: [number, number][] = [];
    for (let j = 0; j <= 64; j++) {
      const p = base.getPointAtLength((len * j) / 64);
      lut.push([p.x, p.y]);
    }
    return { a, b, m, base, dots, lut };
  });
  const at = (lut: [number, number][], q: number): [number, number] => {
    const x = q * 64, i = Math.min(63, Math.floor(x)), k = x - i;
    return [mix(lut[i][0], lut[i + 1][0], k), mix(lut[i][1], lut[i + 1][1], k)];
  };
  const askEdge = edges.find((e) => e.b === "ines")!;

  /* ---------- state ---------- */
  let st = fresh();
  let demo = true;
  let cue = 0;
  let logShown = -1;
  let logRows: HTMLElement[] = [];

  const act = (a: Act) => {
    switch (a.do) {
      case "open": {
        const ty = OPENS[a.id];
        if (st.open || !ty) return;
        if (a.id === "ines" && !(st.askT > 0 && st.apprT < 0)) return;
        st.open = ty;
        st.openT = st.time;
        st.last = { type: ty, from: a.id };
        if (ty === "ret") st.cmp.x = st.cmp.v = 0.5;
        return;
      }
      case "close":
        if (st.open) {
          st.open = null;
          st.closeT = st.time;
        }
        return;
      case "pick":
        st.pick = a.i;
        return;
      case "approve":
        if (st.apprT < 0) st.apprT = st.time;
        return;
      case "ask":
        st.askT = st.time;
        return;
      case "drag":
        st.drag = a.on;
        return;
      case "drop":
        st.dropT = st.time;
        return;
    }
  };
  const press = (id: string) => {
    st.press[id] = st.time;
  };

  /* ---------- the demo ---------- */
  const retBox = panelBox("ret");
  function demoStep() {
    while (cue < CUES.length && st.time >= CUES[cue].t) {
      const c = CUES[cue++];
      if (c.press) press(c.press);
      if (c.click) {
        press(c.click);
        st.click = st.time;
        st.clickXY = [st.cur.x, st.cur.y];
      }
      if (c.act) act(c.act);
      if (c.hover !== undefined) st.hover = c.hover;
    }
    let i = 0;
    while (i < PATH.length - 2 && st.time >= PATH[i + 1][0]) i++;
    const [t0, a] = PATH[i], [t1, b] = PATH[i + 1];
    const u = eio(lin(t0, t1, st.time));
    /* a slight arc, except while dragging the knob */
    const s = st.drag ? 0 : Math.sin(Math.PI * u);
    st.cur.x = mix(a[0], b[0], u) + (b[1] - a[1]) * 0.06 * s;
    st.cur.y = mix(a[1], b[1], u) - (b[0] - a[0]) * 0.04 * s;
    if (st.drag && st.open === "ret") st.cmp.v = cl((st.cur.x - 4 - retBox.x - 24) / 512);
  }
  function step(dt: number) {
    st.time += dt;
    if (demo) demoStep();
    st.hov.v = st.hover && !st.open ? 1 : 0;
    stepSpring(st.hov, dt);
    st.ask.v = st.askT > 0 && (st.apprT < 0 || st.time < st.apprT + 1.2) ? 1 : 0;
    stepSpring(st.ask, dt);
    st.sel.v = st.pick;
    stepSpring(st.sel, dt);
    stepSpring(st.cmp, dt);
  }

  /* ---------- draw ---------- */
  /** A clicked element dips 4% over 0.26 s */
  const pressK = (id: string) => {
    const t = st.press[id];
    if (t == null) return 1;
    const u = st.time - t;
    return u < 0.26 ? 1 - 0.04 * Math.sin((Math.PI * u) / 0.26) : 1;
  };
  const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  /** The panel's timeline: opening, the shape grows over 0.6 s; closing, the content goes in 0.16 s, the shape in 0.46 s */
  const panelK = (t: number) => {
    if (st.open) {
      const u = t - st.openT;
      return { shape: eo5(lin(0, 0.6, u)), content: u, closing: false };
    }
    const u = t - st.closeT;
    return { shape: 1 - eio(lin(0.1, 0.56, u)), content: u, closing: true };
  };
  const rows = $("rows");
  /** A fresh log row (the log is rebuilt whenever a line arrives, so each row is rasterised where it starts) */
  const makeRow = (l: LogLine) => {
    const [t, icon, text, bold, after] = l;
    const r = document.createElement("div");
    r.className = "lr";
    r.dataset.t = String(t);
    const time = document.createElement("div");
    time.className = "tm";
    const dot = document.createElement("div");
    dot.className = "dt";
    dot.style.background = TINT[icon][0];
    dot.style.color = TINT[icon][1];
    dot.innerHTML = `<svg class="ico" viewBox="0 0 24 24" style="width:12px;height:12px">${ICON[icon]}</svg>`;
    const tx = document.createElement("div");
    tx.className = "tx";
    const b = document.createElement("b");
    b.textContent = bold;
    tx.append(text, b, ...(after ? [after] : []));
    r.append(time, dot, tx);
    return r;
  };
  const kpi = KPI.map((_, i) => $("k" + (i + 1)).firstChild!);

  function draw() {
    const t = st.time, c = counts(t, st.askT, st.apprT), hv = cl(st.hov.x);
    /* after the drop every count rolls back to its start */
    const rs = st.dropT > 0 ? eio(lin(0, 1.6, t - st.dropT)) : 0;
    const R = (k: keyof Counts) => mix(c[k], START[k], rs);
    const waiting = st.askT > 0 && (st.apprT < 0 || t < st.apprT + 0.8);
    for (const k of AGENT_IDS) {
      const v = R(k), bar = $("pb_" + k);
      sty(bar, "transform", `scaleX(${(v / TOTAL).toFixed(4)})`);
      txt($("ct_" + k), Math.floor(v) + "/" + TOTAL);
      const wait = k === "ret" && waiting, done = v >= TOTAL - 0.01 && rs < 0.5;
      setStatus($("st_" + k), wait ? "a" : done ? "d" : "w", wait ? "Needs review" : done ? "Done" : "Working");
      sty(bar, "background", wait ? C.amber : done ? C.mint : C.t1);
    }
    const live = Math.floor(R("pub")), sch = Math.floor(live / LIVE_PER_POST);
    txt($("ct_store"), live + " live");
    setStatus($("st_store"), live >= TOTAL ? "d" : "w", live >= TOTAL ? "All live" : "Publishing");
    txt($("ct_social"), sch + " scheduled");
    setStatus($("st_social"), sch >= 3 ? "d" : sch > 0 ? "w" : "", sch >= 3 ? "Done" : sch > 0 ? "Scheduling" : "Waiting");
    [...$("th_store").children].forEach((d, i) => sty(d as HTMLElement, "opacity", (0.12 + 0.88 * cl(live / 9.6 - i)).toFixed(2)));
    [...$("th_social").children].forEach((d, i) => sty(d as HTMLElement, "opacity", (0.12 + 0.88 * cl(live / 16 - i)).toFixed(2)));

    /* Ines's card grows to show the ask; the dashed edge to it follows */
    const ak = st.ask.x, ih = Math.round((NODES.ines.h + ASK_GROW * ak) * 2) / 2;
    if (node.ines.h !== ih) {
      node.ines.h = ih;
      node.ines.el.style.height = ih + "px";
      const x = node.ret.x + NODE_W / 2;
      askEdge.base.setAttribute("d", `M${x} ${node.ret.y} L${x} ${node.ines.y + ih}`);
      askEdge.lut = Array.from({ length: 65 }, (_, i) => [x, mix(node.ret.y, node.ines.y + ih, i / 64)] as [number, number]);
    }
    sty($("ask"), "opacity", cl(ak * 1.4 - 0.3).toFixed(3));
    sty($("ask"), "transform", `translateY(${(-6 * (1 - cl(ak))).toFixed(1)}px)`);
    sty($("rg_ines"), "opacity", cl(ak).toFixed(3));
    sty($("rg_ret"), "opacity", st.askT > 0 && st.apprT < 0 ? "1" : st.apprT > 0 ? (1 - cl((t - st.apprT) / 0.6)).toFixed(3) : "0");
    const need = st.askT > 0 && st.apprT < 0 ? eo(lin(0, 0.4, t - st.askT - 0.7)) : st.apprT > 0 ? 1 - eo(lin(0, 0.35, t - st.apprT)) : 0;
    sty($("need"), "opacity", need.toFixed(3));
    sty($("need"), "transform", `scale(${(0.9 + 0.1 * need).toFixed(3)})`);
    const elapsed = st.dropT > 0 && t > st.dropT ? t - st.dropT : t + (LOOP - DROP_AT);
    txt($("livet"), (live >= TOTAL && rs < 0.3 ? "Published · " : "Running · ") + clock(elapsed * RUN_CLOCK));

    /* nodes: hover lights a branch and dims the rest; an open panel dims all; the opened node hides under the shell */
    const K = st.last ? panelK(t) : { shape: 0, content: 0, closing: true };
    const pk = K.shape;
    const foc = st.hover ? (BRANCH[st.hover] ?? null) : null;
    for (const k of NODE_IDS) {
      const inF = foc ? foc.includes(k) : true;
      let o = mix(1, inF ? 1 : 0.3, hv) * mix(1, 0.36, pk);
      if (st.last && k === st.last.from) o *= K.closing ? eo(lin(0.46, 0.64, K.content)) : 1 - cl(K.content / 0.12);
      sty(node[k].el, "opacity", o.toFixed(3));
      sty(node[k].el, "transform", `scale(${pressK("n_" + k).toFixed(4)})`);
    }
    sty($("dim"), "opacity", (pk * 0.92).toFixed(3));

    /* edges: three dots run along every working edge; the ask edge carries one amber dot up and one white dot back */
    for (const e of edges) {
      const inF = foc ? foc.includes(e.a) && foc.includes(e.b) : false;
      let active = e.m !== "ask";
      if (e.a === "ret" && e.b === "pub") active = !waiting;
      let stroke = C.edge((mix(0.12, inF ? 0.42 : 0.05, hv) * mix(1, 0.4, pk)).toFixed(2));
      let dots: [number, string][] = [];
      if (active) for (let j = 0; j < 3; j++) dots.push([(t * 0.42 + j / 3 + e.a.length * 0.13) % 1, C.t1]);
      if (e === askEdge) {
        const u = t - st.askT;
        if (st.askT > 0 && u < 0.9) dots = [[eio(lin(0, 0.8, u)), C.amber]];
        const v = t - st.apprT - 0.5;
        if (st.apprT > 0 && v > 0 && v < 0.9) dots = [[1 - eio(lin(0, 0.8, v)), C.t1]];
        if (st.askT > 0 && (st.apprT < 0 || t < st.apprT + 0.5)) stroke = C.amberEdge((0.55 * cl(ak) * mix(1, 0.5, pk)).toFixed(2));
      }
      att(e.base, "stroke", stroke);
      const dm = mix(1, foc && !inF ? 0.3 : 1, hv) * mix(1, 0.4, pk);
      e.dots.forEach((d, j) => {
        const p = dots[j];
        if (!p) {
          att(d, "opacity", "0");
          return;
        }
        const [x, y] = at(e.lut, p[0]);
        d.setAttribute("cx", x.toFixed(1));
        d.setAttribute("cy", y.toFixed(1));
        att(d, "fill", p[1]);
        att(d, "opacity", (Math.sin(Math.PI * p[0]) * dm * 0.9).toFixed(2));
      });
    }

    /* the panel: a shell grows from the node to the panel's box, then the rows rise in one after another */
    const sh = $("shell");
    if (st.last && pk > 0.001) {
      const ty = st.last.type, F = node[st.last.from], g = panelBox(ty), P = panels[ty];
      sty(sh, "visibility", "visible");
      sty(sh, "left", mix(F.x, g.x, pk).toFixed(1) + "px");
      sty(sh, "top", mix(F.y, g.y, pk).toFixed(1) + "px");
      sty(sh, "width", mix(NODE_W, g.w, pk).toFixed(1) + "px");
      sty(sh, "height", mix(F.h, g.h, pk).toFixed(1) + "px");
      sty(sh, "border-radius", mix(16, 24, pk).toFixed(1) + "px");
      for (const k of PANEL_TYPES) sty(panels[k].el, "visibility", k === ty ? "visible" : "hidden");
      sty(P.el, "left", g.x + "px");
      sty(P.el, "top", g.y + "px");
      const u = K.content;
      P.items.forEach((el, j) => {
        const kk = !K.closing ? eo(lin(0.16 + j * 0.03, 0.56 + j * 0.03, u)) : 1 - eo(lin(0, 0.16, u));
        sty(el, "opacity", kk.toFixed(3));
        sty(el, "transform", `translate3d(0,${(10 * (1 - kk)).toFixed(1)}px,0)`);
      });
      sty(P.spark, "stroke-dashoffset", (400 * (1 - eo(lin(0.5, 1.4, K.closing ? 2 : u)))).toFixed(0));
      drawPanel(ty, K.closing ? 99 : u, t);
    } else {
      sty(sh, "visibility", "hidden");
      for (const k of PANEL_TYPES) sty(panels[k].el, "visibility", "hidden");
      if (!st.open && st.last && t - st.closeT > 0.7) st.last = null;
    }

    /* the activity log: the newest four, newest on top; a new line drops in and pushes the others down */
    const shown = LOG.filter((l) => l[0] <= t);
    if (logShown !== shown.length) {
      logShown = shown.length;
      logRows = shown.slice(-4).reverse().map(makeRow);
      rows.replaceChildren(...logRows);
    }
    const newest = shown.length ? shown[shown.length - 1][0] : -99, lk = eo(lin(0, 0.5, t - newest));
    logRows.forEach((r, i) => {
      const y = i === 0 ? -12 * (1 - lk) : i * 34 - 34 * (1 - lk);
      sty(r, "transform", `translate3d(0,${y.toFixed(1)}px,0)`);
      sty(r, "opacity", (i === 0 ? lk : Math.max(0, 1 - i * 0.25)).toFixed(3));
      const age = t - Number(r.dataset.t);
      txt(r.firstChild!, age < 3 ? "now" : Math.round(age) + "s ago");
    });

    /* KPIs */
    txt(kpi[0], String(live));
    txt(kpi[1], st.apprT > 0 && t > st.apprT && rs < 0.5 ? "2" : "0");
    txt(kpi[2], (live * 0.135).toFixed(1));

    /* the demo cursor and its click ring */
    sty($("cur"), "transform", `translate3d(${st.cur.x.toFixed(1)}px,${st.cur.y.toFixed(1)}px,0) scale(${(1 - 0.08 * Math.sin(Math.PI * lin(0, 0.2, t - st.click))).toFixed(3)})`);
    const rc = lin(0, 0.5, t - st.click), ring = $("ring");
    sty(ring, "opacity", (rc > 0 && rc < 1 ? (1 - rc) * 0.6 : 0).toFixed(3));
    sty(ring, "transform", `translate3d(${(st.clickXY[0] + 4).toFixed(1)}px,${(st.clickXY[1] + 4).toFixed(1)}px,0) scale(${(0.4 + 0.8 * eo(rc)).toFixed(3)})`);
  }

  const gradeEl = panels.grade.el;
  const options = [0, 1, 2].map((i) => $("op" + i));
  const gradeStrips = [...gradeEl.querySelectorAll<HTMLElement>(".sp")];
  const gradeStatus = gradeEl.querySelector<HTMLElement>(".phs .stt")!;
  const typed = $("typed");
  function drawPanel(ty: PanelType, u: number, t: number) {
    if (ty === "cur") {
      /* scores count up one after another; picks get a badge, the rest darken; the hero gets a ring */
      LOOKS.forEach((_, i) => {
        const kk = eo(lin(0.6 + i * 0.12, 1.4 + i * 0.12, u)), s = SCORES[i] * kk;
        txt($("cs" + i), s.toFixed(1));
        sty($("cb" + i), "transform", `scaleX(${(s / 10).toFixed(3)})`);
        const picked = SCORES[i] >= 8.4, pkk = eo(lin(2.3 + i * 0.08, 2.7 + i * 0.08, u));
        sty($("cbd" + i), "opacity", (picked ? pkk : 0).toFixed(3));
        sty($("cbd" + i), "transform", `scale(${(0.8 + 0.2 * pkk).toFixed(3)})`);
        sty($("crg" + i), "opacity", (i === 0 ? eo(lin(2.7, 3.1, u)) : 0).toFixed(3));
        sty($("cdk" + i), "opacity", (picked ? 0 : 0.55 * pkk).toFixed(3));
      });
      txt($("curnote"), u < 2.3 ? "Scoring looks…" : "4 of 6 picked · look 21 is the hero");
      txt($("curnow"), u < 2.3 ? "Scoring look " + (18 + Math.floor(cl(u / 2.3) * 4)) : "Hero chosen · look 21");
    }
    if (ty === "grade") {
      /* the selection springs between the three options; the preview strip crossfades to the grade under it */
      const sel = st.sel.x;
      options.forEach((o, i) => {
        const nr = cl(1 - Math.abs(sel - i));
        const [og, ring, chk] = o.children as unknown as HTMLElement[];
        sty(ring, "opacity", nr.toFixed(3));
        sty(chk, "opacity", nr.toFixed(3));
        sty(chk, "transform", `scale(${eo(nr).toFixed(3)})`);
        sty(og, "transform", `scale(${(1 - 0.03 * (1 - nr)).toFixed(4)})`);
      });
      for (const s of gradeStrips) for (let g = 0; g < GRADES.length; g++) sty(s.children[g] as HTMLElement, "opacity", cl(1 - Math.abs(sel - g)).toFixed(3));
      txt($("prevcap"), `Preview · grade ${"ABC"[Math.round(sel)]} on six more looks`);
      txt($("apv0"), "Approve " + "ABC"[st.pick]);
      const a2 = st.apprT > 0 ? eo(lin(0, 0.3, t - st.apprT)) : 0;
      sty($("apv0"), "transform", `translateY(${(-44 * a2).toFixed(1)}px)`);
      sty($("apv1"), "transform", `translateY(${(44 * (1 - a2)).toFixed(1)}px)`);
      /* the button turns mint over 0.3 s (CSS ease) from the moment the label is half way */
      const turn = st.apprT > 0 ? lin(0, 0.3, t - st.apprT - APPROVE_TURN) : 0;
      sty($("apv"), "background", turn <= 0 ? C.t1 : turn >= 1 ? C.mint : mixHex(C.t1, C.mint, cssEase(turn)));
      sty($("apv"), "transform", `scale(${pressK("apv").toFixed(4)})`);
      setStatus(gradeStatus, a2 > 0.5 ? "d" : "a", a2 > 0.5 ? "Approved" : "Waiting");
    }
    if (ty === "ret") {
      const k = st.cmp.x;
      sty($("cmpA"), "clip-path", `inset(0 0 0 ${(k * 100).toFixed(2)}%)`);
      sty($("knob"), "left", (k * 100).toFixed(2) + "%");
      sty($("knob").firstElementChild as HTMLElement, "transform", `scale(${st.drag ? 1.12 : 1})`);
      for (let i = 0; i < 3; i++) {
        const b = $("aj" + i);
        sty(b, "transform", `scaleX(${(Number(b.dataset.w) * eo(lin(0.7 + i * 0.15, 1.5 + i * 0.15, u))).toFixed(3)})`);
      }
    }
    if (ty === "copy") {
      /* the description types in over 2.8 s; the four languages light up, then turn mint, one after another */
      const desc = PRODUCT.desc, n = Math.floor(cl((u - 0.8) / 2.8) * desc.length);
      txt(typed.firstChild!, desc.slice(0, n));
      sty(typed.lastChild as HTMLElement, "display", n < desc.length ? "" : "none");
      for (let i = 0; i < 4; i++) {
        const e = $("lc" + i), on = u > 1.4 + i * 0.6, dn = u > 2.0 + i * 0.6;
        sty(e.firstChild as HTMLElement, "color", dn ? C.mintText : on ? C.t1 : "");
        sty(e, "box-shadow", dn ? "inset 0 0 0 1px rgba(127,227,181,.3)" : on ? "inset 0 0 0 1px rgba(255,255,255,.25)" : "");
        sty(e.lastChild as HTMLElement, "opacity", dn ? "1" : on ? ".5" : ".2");
      }
      txt($("gen"), n < desc.length ? "Writing… " + Math.round((n / desc.length) * 100) + "%" : "Generated in 2.8 s · 4 languages");
      txt($("cpnow"), n < desc.length ? "Writing look 12" : "Look 12 ready");
    }
    if (ty === "pub") {
      /* six products × four steps fill one after another */
      let now = "";
      for (let i = 0; i < 6; i++)
        for (let k = 0; k < 4; k++) {
          const s0 = 0.7 + i * 0.42 + k * 0.38, p = eo(lin(s0, s0 + 0.34, u)), e = $(`qs${i}_${k}`);
          sty(e.firstChild as HTMLElement, "transform", `scaleX(${p.toFixed(3)})`);
          sty(e, "color", p >= 1 ? C.mintText : p > 0 ? C.t1 : "");
          if (p > 0 && p < 1 && !now) now = `Look ${31 + i} · ${QUEUE_DOING[k]}`;
        }
      txt($("pbnow"), now || "Batch of 6 is live");
    }
  }

  /* ---------- fit, input, clocks ---------- */
  const fit = () => {
    const k = Math.min(innerWidth / STAGE_W, innerHeight / STAGE_H);
    stage.style.transform = `translate(-50%,-50%) scale(${k})`;
  };
  addEventListener("resize", fit);
  fit();

  const restart = () => {
    st = fresh();
    cue = 0;
    logShown = -1;
    demo = true;
    stage.classList.remove("manual");
  };
  const goManual = () => {
    if (!demo) return;
    demo = false;
    stage.classList.add("manual");
    if (opts.reduced) startLoop();
  };
  const toStage = (e: PointerEvent): [number, number] => {
    const r = stage.getBoundingClientRect(), k = r.width / STAGE_W;
    return [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
  };
  const dragTo = (e: PointerEvent) => {
    st.cmp.v = cl((toStage(e)[0] - retBox.x - 24) / 512);
  };
  const onMove = (e: PointerEvent) => {
    if (!e.isTrusted) return;
    /* a still pointer doesn't take over (a page can fire a move on load) */
    if (demo && Math.abs(e.movementX) + Math.abs(e.movementY) < 2) return;
    goManual();
    if (st.drag && st.open === "ret") dragTo(e);
    if (!st.open) {
      const n = (e.target as Element).closest(".node");
      const id = n ? (n.id.slice(2) as NodeId) : null;
      st.hover = id && BRANCH[id] ? id : null;
    }
  };
  let approveTimer = 0;
  const onDown = (e: PointerEvent) => {
    goManual();
    const target = e.target as Element, a = target.closest<HTMLElement>("[data-act]");
    if (!a) {
      if (st.open && !target.closest(".pc")) act({ do: "close" });
      return;
    }
    const what = a.dataset.act, arg = a.dataset.arg ?? "";
    if (what === "drag") {
      st.drag = true;
      dragTo(e);
      return;
    }
    if (what === "open" && st.open) return;
    /* Ines with no ask pending: send her a new grade request */
    if (what === "open" && arg === "ines" && !(st.askT > 0 && st.apprT < 0)) {
      st.askT = st.time;
      st.apprT = -9;
      st.pick = 0;
      return;
    }
    press(a.id);
    if (what === "open") act({ do: "open", id: arg as NodeId });
    else if (what === "close") act({ do: "close" });
    else if (what === "pick") act({ do: "pick", i: Number(arg) });
    else if (what === "approve") {
      act({ do: "approve" });
      approveTimer = window.setTimeout(() => act({ do: "close" }), 700);
    }
  };
  const onUp = () => {
    st.drag = false;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      goManual();
      act({ do: "close" });
    }
    if (e.key === "r" || e.key === "R") restart();
  };

  let raf = 0, last: number | null = null, looping = false, disposed = false;
  const frame = (now: number) => {
    if (disposed) return;
    if (!window.__MANUAL) {
      if (last == null) last = now;
      const dt = Math.max(0, Math.min(MAX_DT, (now - last) / 1000));
      if (demo && st.time + dt >= LOOP) {
        st = fresh();
        cue = 0;
        logShown = -1;
      }
      step(dt);
      draw();
    }
    last = now;
    raf = requestAnimationFrame(frame);
  };
  function startLoop() {
    if (looping || disposed) return;
    looping = true;
    last = null;
    raf = requestAnimationFrame(frame);
  }

  /** Moment t of the demo: steps the state from 0 at 1/60 s (from where it is when t moves forward) */
  let simT = 0;
  const render = (t: number) => {
    t = t % LOOP;
    if (t < simT - 1e-6 || simT === 0) {
      st = fresh();
      cue = 0;
      demo = true;
      simT = 0;
      logShown = -1;
    }
    while (simT < t - 1e-6) {
      step(STEP);
      simT += STEP;
    }
    draw();
  };

  draw();
  window.__LOOP = LOOP;
  window.__render = render;
  window.__ready = assetsIn().then(() => !disposed);
  if (opts.rec) window.__MANUAL = true;
  else if (opts.reduced) render(STILL_AT);
  if (!opts.rec) {
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerdown", onDown);
    addEventListener("pointerup", onUp);
    addEventListener("keydown", onKey);
    if (!opts.reduced) startLoop();
  }

  return {
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      clearTimeout(approveTimer);
      removeEventListener("resize", fit);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerdown", onDown);
      removeEventListener("pointerup", onUp);
      removeEventListener("keydown", onKey);
    },
  };
}

