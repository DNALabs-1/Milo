/*
 * Pixel Swarm — a pixel-butterfly background for canvas 2D.
 * © Ubernatural. Written from scratch; no third-party code.
 *
 * Usage:
 *   const swarm = new PixelSwarm(canvas, { count: 16 });
 *   swarm.start();
 *   swarm.attract(x, y);   // butterflies gather and circle a point
 *   swarm.release();       // let them go
 *   swarm.burst(x, y);     // scatter everything near a point
 *   swarm.hatch(x, y, { glyphs: "any text" }); // a new butterfly is born from that text
 *   swarm.watchQuiet("[data-swarm-quiet]"); // dim behind text blocks
 *
 * Reveal mode: pass { reveal: 380 } and, a few seconds after they spread out, the butterflies
 * dim away; the pointer then lights up whatever is within 380 px of it.
 *
 * Intro (for a preloader): pass { intro: true } and the swarm starts as a single
 * butterfly resting in the middle of the screen.
 *   swarm.flutter();       // it beats its wings a couple of times
 *   swarm.takeoff();       // it flies off, the others appear, normal flight begins
 */

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
// eases past 1 and settles back: used for butterflies popping into existence
const overshoot = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
const wrapAngle = (a: number) => {
  a = (a + Math.PI) % TAU;
  return (a < 0 ? a + TAU : a) - Math.PI;
};

/** Small seeded generator so a given seed always produces the same swarm. */
function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** Stable 0..1 value per grid cell — gives each pixel its own tint. */
function cellTint(i: number, j: number, k: number) {
  let h = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/* ------------------------------------------------------------------ */
/* Butterfly anatomy                                                   */
/* Local space: +x is forward, y is sideways, 1 unit = 1 grid cell at  */
/* scale 1. Each wing is a petal drawn in polar coordinates around the */
/* wing root, so the outline is one formula instead of a bitmap.       */
/* ------------------------------------------------------------------ */

interface Petal {
  from: number;
  to: number;
  reach: number;
  round: number;
}

const FORE: Petal = { from: 10 * DEG, to: 102 * DEG, reach: 12.5, round: 0.5 };
const HIND: Petal = { from: 94 * DEG, to: 166 * DEG, reach: 9.2, round: 0.66 };
const SPOT_AT = 54 * DEG;

function petal(P: Petal, ang: number) {
  if (ang <= P.from || ang >= P.to) return 0;
  return P.reach * Math.pow(Math.sin((Math.PI * (ang - P.from)) / (P.to - P.from)), P.round);
}

// Zones returned by anatomy(): 0 nothing, then the ids below.
const Z_BODY = 1, Z_HEAD = 2, Z_FEELER = 3, Z_EDGE = 4, Z_WING = 5, Z_CORE = 6, Z_SPOT = 7, Z_VEIN = 8;

function anatomy(x: number, y: number, open: number) {
  const side = Math.abs(y);

  if (side < 0.62 && x > -5.4 && x < 4.2) return Z_BODY;
  if (x >= 4.2 && x < 5.6 && side < 0.95) return Z_HEAD;
  if (x > 5.9 && x < 8.9) {
    const lean = 0.5 + (x - 5.9) * 0.62;
    if (Math.abs(side - lean) < 0.48) return Z_FEELER;
  }
  if (side < 0.62) return 0;

  // Flapping: a closing wing is the same wing squeezed toward the body.
  const wide = (side - 0.62) / open;
  const r = Math.hypot(x, wide);
  const ang = Math.atan2(wide, x);

  const f = petal(FORE, ang);
  const h = petal(HIND, ang);
  const df = f > 0 ? r / f : 9;
  const dh = h > 0 ? r / h : 9;
  if (df >= 1 && dh >= 1) return 0;

  if (df < dh) {
    if (df > 0.8) return Z_EDGE;
    if (df > 0.5 && df < 0.68 && Math.abs(ang - SPOT_AT) < 8 * DEG) return Z_SPOT;
    if (df > 0.3 && Math.abs(((ang - FORE.from) / DEG) % 23 - 11.5) > 10.3) return Z_VEIN;
    return df < 0.42 ? Z_CORE : Z_WING;
  }
  if (dh > 0.78) return Z_EDGE;
  return dh < 0.5 ? Z_CORE : Z_WING;
}

/* ------------------------------------------------------------------ */
/* Defaults                                                            */
/* ------------------------------------------------------------------ */

// One flutter = two full wing beats.
const FLUTTER_TIME = 0.62;
const FLUTTER_RATE = (4 * Math.PI) / FLUTTER_TIME;

export type RGB = [number, number, number];
export interface Palette {
  edge: RGB;
  wing: RGB;
  core: RGB;
  vein: RGB;
}

export interface SwarmOptions {
  count: number;
  cell: number;
  gap: number;
  size: number;
  speed: number;
  wind: number;
  meander: number;
  shy: number;
  burstOnClick: boolean;
  dust: boolean;
  glyphs: string;
  font: string;
  quietLevel: number;
  quietFeather: number;
  resolution: "pixel" | "device";
  adaptive: boolean;
  reveal: number;
  hidden: number;
  hiddenTouch: number;
  revealAfter: number;
  spare: number;
  intro: boolean;
  introSize: number;
  seed: number;
  width: number;
  height: number;
  palettes: Palette[];
  body: RGB;
  spot: RGB;
  dustColor: RGB;
}

/** One butterfly. The intro's resting butterfly also carries lead/held/flutter/away. */
interface Agent {
  x: number;
  y: number;
  grow: number;
  wait: number;
  depth: number;
  heading: number;
  phase: number;
  beat: number;
  pace: number;
  spin: number;
  look: number;
  id: number;
  key: number;
  rush: number;
  kickX: number;
  kickY: number;
  shed: number;
  open: number;
  lead?: boolean;
  held?: boolean;
  flutter?: number;
  away?: number;
  leaving?: boolean;
  fresh?: number;
}

/** A speck of dust or a glyph left behind a butterfly. */
interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  glyph: string;
  level: number;
  loud?: boolean;
}

interface Goal {
  x: number;
  y: number;
  strength: number;
  ring: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What trace() needs to draw one butterfly, in grid units. */
export interface TraceInput {
  x: number;
  y: number;
  heading: number;
  open: number;
  scale: number;
  look: number;
  id: number;
}

export type PixelPaint = (i: number, j: number, r: number, g: number, b: number, a: number) => void;

export interface AttractOptions {
  strength?: number;
  ring?: number;
}
export interface BurstOptions {
  radius?: number;
  force?: number;
}
export interface HatchOptions {
  glyphs?: string;
  depth?: number;
  lift?: number;
  spread?: number;
  puff?: number;
  look?: number;
}

const DEFAULTS: SwarmOptions = {
  count: 16,           // butterflies on a 1440×900 screen; scales with area
  cell: 7,             // grid cell size in CSS px
  gap: 1,              // px gap between cells
  size: 1,             // overall butterfly scale
  speed: 44,           // px per second
  wind: -28,           // general drift direction in degrees (0 = right, -90 = up)
  meander: 0.9,        // how much paths curve
  shy: 150,            // px radius in which they avoid the pointer (0 = off)
  burstOnClick: true,
  dust: true,          // fading pixel dust behind each butterfly
  glyphs: "{}<>/=;",   // code characters mixed into the dust ("" = off)
  font: '"Geist Mono Variable", "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  quietLevel: 0.22,    // brightness inside quiet zones
  quietFeather: 70,    // px falloff around quiet zones
  resolution: "pixel", // "pixel": draw at 1× and let the browser scale it up crisply (4× less work on
                       // retina screens, identical look for square pixels); "device": draw at full resolution
  adaptive: true,      // on a device that cannot keep up, draw every other frame instead of stuttering
  reveal: 0,           // px. 0 = butterflies are always visible. Above 0: once they have spread out they dim
                       // to `hidden`, and the pointer lights up everything within this radius
  hidden: 0.07,        // brightness of the dimmed swarm (0 = invisible until hovered)
  hiddenTouch: 0.4,    // the same on devices without a hovering pointer, where nothing could reveal them
  revealAfter: 3.4,    // seconds of open flight before they dim
  spare: 3,            // how many hatch()-ed butterflies may fly on top of `count` before far ones retire
  intro: false,        // start as one resting butterfly and wait for takeoff()
  introSize: 0.62,     // its scale while it rests (it grows to its normal size as it flies off)
  seed: 0,             // 0 = random each load
  width: 0,            // only for headless use (no canvas)
  height: 0,
  // Each palette: edge, wing, core, vein. Derived from brand blue #3A57FB.
  palettes: [
    { edge: [26, 40, 138], wing: [58, 87, 251], core: [124, 148, 255], vein: [38, 58, 190] },
    { edge: [36, 62, 170], wing: [94, 138, 255], core: [172, 198, 255], vein: [62, 100, 224] },
    { edge: [20, 30, 112], wing: [40, 60, 204], core: [86, 112, 250], vein: [26, 40, 150] },
  ],
  body: [46, 56, 98],
  spot: [250, 249, 246],
  dustColor: [120, 146, 255],
};

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

export class PixelSwarm {
  o: SwarmOptions;
  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  rand: () => number;
  t: number;
  w: number;
  h: number;
  agents: Agent[];
  motes: Mote[];
  pointer: { x: number; y: number; on: boolean };
  goal: Goal | null;
  quiet: Rect[];
  quietEls: string | null;
  running: boolean;
  calm: boolean;
  holding: boolean;
  lite: boolean;
  strained: boolean;
  veil: number;
  spot: number;
  touch: boolean;
  private _air: number;
  private _frame: number;
  private _avg: number;
  private _strikes: number;
  private _born: number;
  private _scrolledAt: number;
  private _tones: Map<number, string>;
  private _raf: number;
  private _last: number;
  private _cleanup: Array<() => void>;

  constructor(canvas: HTMLCanvasElement | null, options: Partial<SwarmOptions> = {}) {
    this.o = { ...DEFAULTS, ...options };
    this.canvas = canvas || null;
    this.ctx = canvas ? canvas.getContext("2d") : null;
    this.rand = seeded(this.o.seed || (Math.random() * 2 ** 32) | 0);
    this.t = 0;
    this.w = this.o.width || 0;
    this.h = this.o.height || 0;
    this.agents = [];
    this.motes = [];
    this.pointer = { x: 0, y: 0, on: false };
    this.goal = null;
    this.quiet = [];
    this.quietEls = null;
    this.running = false;
    this.calm = false;
    this.holding = !!this.o.intro; // true until takeoff()
    this.lite = false; // set by the adaptive check when frames are consistently slow
    this.strained = false; // second step of the adaptive check
    this.veil = 0; // 0 = swarm fully visible, 1 = dimmed down to `hidden` (reveal mode)
    this.spot = 0; // 0..1, how strongly the pointer is lighting things up right now
    this.touch = false;
    this._air = 0; // seconds of free flight
    this._frame = 0;
    this._avg = 16;
    this._strikes = 0;
    this._born = 0;
    this._scrolledAt = 0;
    this._tones = new Map(); // colour → css string, so drawing does not build strings every frame
    this._raf = 0;
    this._last = 0;
    this._cleanup = [];

    if (canvas) this._bind();
    else this._populate();
  }

  /* ---------- public API ---------- */

  start() {
    if (this.running || !this.canvas) return this;
    this.running = true;
    this._last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const gap = now - this._last;
      const dt = Math.min(0.05, gap / 1000);
      this._last = now;
      this._frame++;
      if (!this._born) this._born = now;
      this._watchPace(now, gap);

      // Text blocks move only when the page scrolls or re-lays out, so their positions are
      // re-read every other frame while scrolling and a few times a second otherwise.
      if (this.quietEls && this._frame % (now - this._scrolledAt < 250 ? 2 : 12) === 0) this._readQuiet();

      this.step(this.calm ? dt * 0.3 : dt);
      if (!this.lite || this._frame % 2 === 0) this.draw();
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
    return this;
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this._raf);
    return this;
  }

  destroy() {
    this.stop();
    this._cleanup.forEach((off) => off());
    this._cleanup = [];
  }

  /** Butterflies drift toward (x, y) and circle it. Coordinates are canvas-relative px. */
  attract(x: number, y: number, { strength = 1.6, ring = 150 }: AttractOptions = {}) {
    this.goal = { x, y, strength, ring };
  }

  release() {
    this.goal = null;
  }

  /** Scatter every butterfly within `radius` of (x, y). */
  burst(x: number, y: number, { radius = 460, force = 1 }: BurstOptions = {}) {
    for (const b of this.agents) {
      const dx = b.x - x;
      const dy = b.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > radius) continue;
      const k = (1 - d / radius) * force;
      b.kickX += (dx / d) * 620 * k;
      b.kickY += (dy / d) * 620 * k;
      b.rush = Math.max(b.rush, 2.4 * k);
      b.heading += wrapAngle(Math.atan2(dy, dx) - b.heading) * Math.min(1, k * 1.4);
    }
  }

  /**
   * A butterfly is born at (x, y): a puff of characters bursts out, it unfolds from them,
   * hops up, glows white-hot for a moment and joins the swarm.
   * `glyphs` is the text the puff is made of — pass a prompt and its letters become the dust.
   * The swarm keeps its size: beyond `spare` newcomers, the farthest butterflies fade away.
   */
  hatch(
    x: number,
    y: number,
    { glyphs = this.o.glyphs, depth = 0.92, lift = 150, spread = 0.8, puff = 20, look }: HatchOptions = {}
  ): Agent | null {
    if (this.holding || !this.w) return null;
    const r = this.rand;
    const b = this._spawn(true);
    b.x = x;
    b.y = y;
    b.wait = 0;
    b.depth = depth;
    b.heading = -Math.PI / 2 + (r() - 0.5) * spread; // upward, give or take
    b.phase = Math.PI; // wings open, so it reads as a butterfly from the first frame
    b.kickY = -lift;
    b.rush = 0.5; // lively wings, but it lingers where it was born
    b.fresh = 1; // 1 → 0 while the glow cools down
    if (look != null) b.look = look;
    this.agents.push(b);

    const letters = [...String(glyphs || "")].filter((ch) => ch.trim());
    for (let i = 0; i < puff && this.motes.length < 500; i++) {
      const angle = -Math.PI / 2 + (r() - 0.5) * 2.6; // a fan that opens upward
      const speed = mix(30, 150, r());
      this.motes.push({
        x: x + (r() - 0.5) * 6 * this.o.cell,
        y: y + (r() - 0.5) * 2 * this.o.cell,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        life: mix(0.7, 1.5, r()),
        glyph: letters.length && !this.lite && r() < 0.8 ? letters[(r() * letters.length) | 0] : "",
        level: 1,
        loud: true, // not dimmed behind text: this is the moment to look at
      });
    }
    this._retire();
    return b;
  }

  /** Intro only: the resting butterfly beats its wings twice. */
  flutter() {
    const lead = this.agents.find((b) => b.held);
    if (lead) lead.flutter = FLUTTER_TIME;
  }

  /** Intro only: the resting butterfly flies off and the rest of the swarm appears around it. */
  takeoff() {
    if (!this.holding) return;
    this.holding = false;
    const lead = this.agents.find((b) => b.held);
    if (lead) {
      lead.held = false;
      lead.phase = Math.PI;
      lead.rush = 0.9; // a brisk start, but it stays near the middle
      lead.kickX = 0;
      lead.kickY = -130; // a small hop upward before the wind takes it
    }
    this._populate();
  }

  /** Areas (canvas-relative rects {x, y, w, h}) where the swarm dims so text stays readable. */
  setQuietZones(rects: Rect[] | null) {
    this.quietEls = null;
    this.quiet = rects || [];
  }

  /** Same, but tracked live from DOM elements matching a selector. */
  watchQuiet(selector: string) {
    this.quietEls = selector;
  }

  /**
   * Adaptive quality, in two steps, judged after a start-up grace period:
   *   1. below ~35 fps for a couple of seconds → the swarm draws every other frame and
   *      drops the glyph dust (`lite`). Barely noticeable for pixel art.
   *   2. still below ~24 fps after that → it fires "swarm:strained" once, and the page
   *      may lighten its own effects (here: backdrop blur).
   * Neither step is undone — flip-flopping looks worse than either state.
   * Turn the whole thing off with { adaptive: false }.
   */
  private _watchPace(now: number, gap: number) {
    if (!this.o.adaptive || this.strained || gap > 250 || now - this._born < 4000) return;
    this._avg = this._avg * 0.94 + gap * 0.06;
    if (this._avg > (this.lite ? 42 : 28)) this._strikes++;
    else this._strikes = Math.max(0, this._strikes - 2);
    if (this._strikes <= (this.lite ? 110 : 70)) return;
    this._strikes = 0;
    if (!this.lite) {
      this.lite = true;
    } else {
      this.strained = true;
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("swarm:strained"));
    }
  }

  /* ---------- setup ---------- */

  private _bind() {
    const c = this.canvas!;
    const ctx = this.ctx!;
    const on = <E extends Event>(
      target: Window | Document,
      type: string,
      fn: (ev: E) => void,
      opt?: AddEventListenerOptions
    ) => {
      const listener = fn as EventListener;
      target.addEventListener(type, listener, opt);
      this._cleanup.push(() => target.removeEventListener(type, listener, opt));
    };
    const local = (ev: PointerEvent): [number, number] => {
      const r = c.getBoundingClientRect();
      return [ev.clientX - r.left, ev.clientY - r.top];
    };

    const fit = () => {
      const r = c.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const whole = Math.abs(dpr - Math.round(dpr)) < 0.01;
      // Square pixels on an integer grid scale up perfectly, so on 2× and 3× screens the canvas
      // is drawn at 1× and enlarged without smoothing. Fractional ratios keep real resolution.
      const ratio = this.o.resolution === "pixel" && whole ? 1 : Math.min(2, dpr);
      c.style.imageRendering = ratio === 1 && dpr > 1 ? "pixelated" : "";
      this.w = r.width;
      this.h = r.height;
      c.width = Math.round(r.width * ratio);
      c.height = Math.round(r.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      this._populate();
    };
    fit();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(fit);
      ro.observe(c);
      this._cleanup.push(() => ro.disconnect());
    }

    on<PointerEvent>(window, "pointermove", (ev) => {
      [this.pointer.x, this.pointer.y] = local(ev);
      this.pointer.on = ev.pointerType !== "touch";
    }, { passive: true });
    on(document, "pointerleave", () => (this.pointer.on = false));
    on(window, "scroll", () => (this._scrolledAt = performance.now()), { passive: true });
    on<PointerEvent>(window, "pointerdown", (ev) => {
      if (!this.o.burstOnClick) return;
      const target = ev.target as Element | null;
      if (target?.closest && target.closest("a,button,input,textarea,select,[data-swarm-ignore]")) return;
      const [x, y] = local(ev);
      this.burst(x, y);
    }, { passive: true });
    on(document, "visibilitychange", () => {
      if (document.hidden) cancelAnimationFrame(this._raf);
      else if (this.running) { this.running = false; this.start(); }
    });

    if (window.matchMedia) {
      this.touch = window.matchMedia("(hover: none)").matches;
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      this.calm = mq.matches;
      const sync = () => (this.calm = mq.matches);
      mq.addEventListener("change", sync);
      this._cleanup.push(() => mq.removeEventListener("change", sync));
    }
  }

  private _populate() {
    if (!this.w || !this.h) return;
    if (this.holding) {
      if (!this.agents.length) this.agents.push(this._spawnLead());
      return;
    }
    const late = this.agents.some((b) => b.lead); // joining after an intro: pop in one by one
    const want = this._want();
    while (this.agents.length > want + this.o.spare) this.agents.pop();
    while (this.agents.length < want) this.agents.push(this._spawn(late));
  }

  /** How many butterflies this canvas size calls for. */
  private _want() {
    return Math.max(4, Math.round(this.o.count * ((this.w * this.h) / (1440 * 900)) ** 0.75));
  }

  /** After a hatch: if the swarm has outgrown its size, the farthest settled ones fade out. */
  private _retire() {
    const flying = this.agents.filter((b) => !b.leaving);
    const extra = flying.length - this._want() - this.o.spare;
    if (extra <= 0) return;
    flying
      .filter((b) => !b.held && !b.fresh && b.grow >= 1)
      .sort((a, b) => a.depth - b.depth)
      .slice(0, extra)
      .forEach((b) => (b.leaving = true));
  }

  private _spawnLead(): Agent {
    return {
      ...this._spawn(false),
      lead: true,
      held: true,
      depth: 0.78,
      look: 0,
      x: this.w / 2,
      y: this.h / 2,
      heading: -Math.PI / 2,
      phase: Math.PI, // wings open
      flutter: 0,
      away: 0, // 0 while resting, rises to 1 after takeoff
    };
  }

  private _spawn(late = false): Agent {
    const r = this.rand;
    const depth = r() ** 1.15; // more far ones than near ones
    let x = r() * this.w;
    let y = r() * this.h;
    // newcomers keep clear of the middle, where the first butterfly is taking off
    for (let tries = 0; late && tries < 8 && Math.hypot(x - this.w / 2, y - this.h / 2) < 190; tries++) {
      x = r() * this.w;
      y = r() * this.h;
    }
    return {
      x,
      y,
      grow: late ? 0 : 1, // 0..1 while popping in
      wait: late ? r() * 0.75 : 0, // seconds before it starts to appear
      depth,
      heading: this.o.wind * DEG + (r() - 0.5) * 2,
      phase: r() * TAU,
      beat: mix(6.5, 10.5, r()),
      pace: mix(0.75, 1.3, r()),
      spin: r() < 0.5 ? -1 : 1,
      look: (r() * this.o.palettes.length) | 0,
      id: (r() * 1e6) | 0,
      key: r() * 100,
      rush: 0,
      kickX: 0,
      kickY: 0,
      shed: r(),
      open: 1,
    };
  }

  /* ---------- simulation ---------- */

  step(dt: number) {
    const o = this.o;
    this.t += dt;
    const t = this.t;
    const wind = o.wind * DEG;
    const margin = 16 * o.cell;
    let gone = 0;

    // Reveal mode: after a few seconds in the open the swarm dims, and the pointer becomes a lamp.
    if (o.reveal > 0 && !this.holding) {
      this._air += dt;
      const dimmed = this._air > o.revealAfter ? 1 : 0;
      this.veil = clamp(this.veil + (dimmed ? dt : -dt) / 1.8, 0, 1);
      this.spot += ((this.pointer.on ? 1 : 0) - this.spot) * Math.min(1, dt * 5);
    }

    for (const b of this.agents) {
      // Intro: the first butterfly sits in the middle and only moves its wings.
      if (b.held) {
        b.x = this.w / 2;
        b.y = this.h / 2 + Math.sin(t * 1.8) * 2;
        b.heading = -Math.PI / 2;
        if (b.flutter && b.flutter > 0) {
          b.flutter -= dt;
          b.phase += dt * FLUTTER_RATE;
          if (b.flutter <= 0) b.phase = Math.PI;
        }
        const beat = 0.5 - 0.5 * Math.cos(b.phase);
        b.open = (0.15 + 0.85 * smooth(beat)) * (1 - 0.05 * (0.5 + 0.5 * Math.sin(t * 2.6)));
        continue;
      }
      if (b.lead && b.away! < 1) b.away = Math.min(1, b.away! + dt / 1.7);
      if (b.leaving) {
        b.grow -= dt / 0.9;
        if (b.grow <= 0) {
          gone++;
          continue;
        }
      } else if (b.grow < 1) {
        if (b.wait > 0) b.wait -= dt;
        else b.grow = Math.min(1, b.grow + dt / 0.65);
      }
      if (b.fresh && b.fresh > 0) b.fresh = Math.max(0, b.fresh - dt / 2.6);

      // 1. Where it would like to go: wind, bent by slow overlapping waves.
      const bend =
        Math.sin(b.x * 0.0041 + t * 0.23 + b.key) +
        Math.sin(b.y * 0.0056 - t * 0.19 + b.key * 1.7) * 0.8 +
        Math.sin(t * 0.9 + b.key * 4.1) * 0.45;
      let wx = Math.cos(wind + bend * o.meander * 0.62);
      let wy = Math.sin(wind + bend * o.meander * 0.62);

      // 2. A goal point pulls it in, then turns the pull into an orbit.
      if (this.goal) {
        const g = this.goal;
        const dx = g.x - b.x;
        const dy = g.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        const ring = g.ring * mix(0.55, 1.5, b.depth);
        const inward = clamp((d - ring) / ring, -1, 1.6);
        const around = 1 / (1 + Math.abs(d - ring) / ring);
        wx = wx * 0.25 + g.strength * ((dx / d) * inward + (-dy / d) * b.spin * around);
        wy = wy * 0.25 + g.strength * ((dy / d) * inward + (dx / d) * b.spin * around);
      }

      // 3. Keep away from the pointer.
      if (this.pointer.on && o.shy > 0) {
        const dx = b.x - this.pointer.x;
        const dy = b.y - this.pointer.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < o.shy) {
          const push = (1 - d / o.shy) ** 2 * 5;
          wx += (dx / d) * push;
          wy += (dy / d) * push;
          b.rush = Math.max(b.rush, (1 - d / o.shy) * 0.9);
        }
      }

      // 4. Turn toward that direction at a limited rate, then move.
      const turnRate = 2.1 + b.rush * 3;
      b.heading += clamp(wrapAngle(Math.atan2(wy, wx) - b.heading), -turnRate * dt, turnRate * dt);

      const v = o.speed * b.pace * mix(0.55, 1.25, b.depth) * (1 + b.rush * 1.6);
      b.x += (Math.cos(b.heading) * v + b.kickX) * dt;
      b.y += (Math.sin(b.heading) * v + b.kickY) * dt;

      const ease = Math.exp(-dt * 2.4);
      b.kickX *= ease;
      b.kickY *= ease;
      b.rush *= Math.exp(-dt * 1.3);

      // 5. Wings: a smooth open/close cycle, faster when startled.
      b.phase += dt * b.beat * (1 + b.rush * 1.2);
      const s = 0.5 - 0.5 * Math.cos(b.phase);
      b.open = 0.15 + 0.85 * s * s * (3 - 2 * s);

      // 6. Leave the screen on one side, come back on the other.
      if (b.x < -margin) b.x += this.w + margin * 2;
      else if (b.x > this.w + margin) b.x -= this.w + margin * 2;
      if (b.y < -margin) b.y += this.h + margin * 2;
      else if (b.y > this.h + margin) b.y -= this.h + margin * 2;

      if (o.dust) this._shed(b, dt);
    }

    if (gone) this.agents = this.agents.filter((b) => !(b.leaving && b.grow <= 0));

    // Dust fades and drifts.
    let keep = 0;
    for (const m of this.motes) {
      m.age += dt;
      if (m.age >= m.life) continue;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      this.motes[keep++] = m;
    }
    this.motes.length = keep;
  }

  private _shed(b: Agent, dt: number) {
    if (b.depth < 0.25 || this.motes.length > 500) return;
    b.shed -= dt * (3.2 + b.rush * 14);
    if (b.shed > 0) return;
    b.shed = mix(0.6, 1.4, this.rand());
    const r = this.rand;
    const back = 6 * this._scale(b) * this.o.cell;
    const useGlyph = this.o.glyphs && !this.lite && r() < 0.4;
    this.motes.push({
      x: b.x - Math.cos(b.heading) * back + (r() - 0.5) * 3 * this.o.cell,
      y: b.y - Math.sin(b.heading) * back + (r() - 0.5) * 3 * this.o.cell,
      vx: (r() - 0.5) * 10,
      vy: 6 + r() * 10,
      age: 0,
      life: mix(0.9, 1.9, r()),
      glyph: useGlyph ? this.o.glyphs[(r() * this.o.glyphs.length) | 0] : "",
      level: mix(0.35, 0.9, b.depth),
    });
  }

  private _scale(b: Agent) {
    let s = this.o.size * mix(0.58, 1.3, b.depth);
    if (b.lead && b.away! < 1) s = mix(this.o.introSize, s, smooth(b.away!));
    if (b.grow < 1) s *= b.leaving ? smooth(Math.max(0, b.grow)) : overshoot(b.grow);
    return s;
  }

  /* ---------- quiet zones ---------- */

  private _readQuiet() {
    const base = this.canvas!.getBoundingClientRect();
    this.quiet = [];
    for (const el of document.querySelectorAll(this.quietEls!)) {
      const r = el.getBoundingClientRect();
      if (r.bottom < base.top || r.top > base.bottom) continue;
      this.quiet.push({ x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height });
    }
  }

  /** Reveal mode: how visible a point is, 0..1 — full inside the pointer's light, `hidden` elsewhere. */
  private _lamp(px: number, py: number) {
    const o = this.o;
    if (this.veil <= 0) return 1;
    let lit = 0;
    if (this.spot > 0.01) {
      const d = Math.hypot(px - this.pointer.x, py - this.pointer.y);
      if (d < o.reveal) lit = smooth(clamp((1 - d / o.reveal) / 0.62, 0, 1)) * this.spot; // bright core, soft rim
    }
    const floor = this.touch ? o.hiddenTouch : o.hidden;
    return mix(1, floor + (1 - floor) * lit, smooth(this.veil));
  }

  private _dim(px: number, py: number) {
    let level = 1;
    const feather = this.o.quietFeather;
    for (const q of this.quiet) {
      const dx = Math.max(q.x - px, 0, px - (q.x + q.w));
      const dy = Math.max(q.y - py, 0, py - (q.y + q.h));
      const d = Math.hypot(dx, dy);
      if (d >= feather) continue;
      const k = d / feather;
      level = Math.min(level, mix(this.o.quietLevel, 1, k * k));
    }
    return level;
  }

  /* ---------- rendering ---------- */

  /**
   * Walks every lit pixel of the current frame, back to front.
   * paint(col, row, r, g, b, alpha) — grid coordinates, colour 0..255, alpha 0..1.
   */
  eachPixel(paint: PixelPaint) {
    const o = this.o;
    const order = [...this.agents].sort((a, b) => a.depth - b.depth);
    for (const b of order) {
      if (b.grow < 0.03) continue; // not here yet
      let light = mix(0.34, 1, b.depth);
      if (b.lead && b.away! < 1) light = mix(1, light, smooth(b.away!)); // the resting one is fully lit
      if (b.grow < 1) light *= b.grow;
      // A newly hatched one starts white-hot and cools to its own colours.
      const fresh = b.fresh || 0;
      const heat = fresh ? smooth(fresh) * 0.6 : 0;
      const loud = Math.min(1, fresh * 2.5); // a newborn is always seen, lamp or not
      const lamp = o.reveal > 0 && this.veil > 0;
      if (fresh) light = mix(light, 1, loud);
      PixelSwarm.trace(
        { x: b.x / o.cell, y: b.y / o.cell, heading: b.heading, open: b.open, scale: this._scale(b), look: b.look, id: b.id },
        o,
        (i, j, r, g, bl, a) => {
          let dim = this.quiet.length ? this._dim((i + 0.5) * o.cell, (j + 0.5) * o.cell) : 1;
          if (lamp && loud < 1) dim *= mix(this._lamp((i + 0.5) * o.cell, (j + 0.5) * o.cell), 1, loud);
          if (fresh) {
            // behind text it stays brighter than the others, but never bright enough to fight the words
            dim = mix(dim, Math.max(dim, 0.62), loud);
            const glow = heat * dim * dim;
            r = mix(r, 236, glow);
            g = mix(g, 240, glow);
            bl = mix(bl, 255, glow);
          }
          paint(i, j, r, g, bl, a * light * dim);
        }
      );
    }
  }

  /**
   * Rasterises one butterfly onto the grid. Static so single butterflies can
   * be rendered without a running swarm (sprites, exports, tests).
   */
  static trace(b: TraceInput, options: Partial<SwarmOptions>, paint: PixelPaint) {
    const o: SwarmOptions = options.palettes ? (options as SwarmOptions) : { ...DEFAULTS, ...options };
    const pal = o.palettes[b.look % o.palettes.length];
    const reach = 13.5 * b.scale;
    const cos = Math.cos(b.heading) / b.scale;
    const sin = Math.sin(b.heading) / b.scale;
    const i0 = Math.floor(b.x - reach), i1 = Math.ceil(b.x + reach);
    const j0 = Math.floor(b.y - reach), j1 = Math.ceil(b.y + reach);
    const shade = 0.62 + 0.38 * b.open; // closed wings catch less light

    for (let j = j0; j <= j1; j++) {
      const dy = j + 0.5 - b.y;
      for (let i = i0; i <= i1; i++) {
        const dx = i + 0.5 - b.x;
        const zone = anatomy(dx * cos + dy * sin, -dx * sin + dy * cos, b.open);
        if (!zone) continue;

        let c: RGB, a = 1, k = shade;
        if (zone === Z_WING) c = pal.wing;
        else if (zone === Z_CORE) c = pal.core;
        else if (zone === Z_EDGE) c = pal.edge;
        else if (zone === Z_VEIN) c = pal.vein;
        else if (zone === Z_SPOT) { c = o.spot; k = 1; }
        else if (zone === Z_FEELER) { c = o.body; a = 0.7; k = 1; }
        else { c = o.body; k = zone === Z_HEAD ? 1.5 : 1; }

        const tint = k * (0.84 + 0.32 * cellTint(i, j, b.id));
        paint(i, j, Math.min(255, c[0] * tint), Math.min(255, c[1] * tint), Math.min(255, c[2] * tint), a);
      }
    }
  }

  draw() {
    const ctx = this.ctx!;
    const o = this.o;
    const side = o.cell - o.gap;
    ctx.clearRect(0, 0, this.w, this.h);

    const speck = Math.max(1, Math.round(side * 0.5)); // whole pixels keep the dust crisp at 1×
    const speckAt = Math.round((side - speck) / 2);
    const tones = this._tones;

    // Dust first, so butterflies sit on top of it.
    const d = o.dustColor;
    ctx.fillStyle = `rgb(${d[0]},${d[1]},${d[2]})`;
    ctx.font = `${Math.round(o.cell * 1.5)}px ${o.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let big = false;
    for (const m of this.motes) {
      if (!!m.loud !== big) {
        big = !!m.loud; // the puff of a hatch is set a size larger than ordinary dust
        ctx.font = `${Math.round(o.cell * (big ? 2 : 1.5))}px ${o.font}`;
      }
      const fade = 1 - m.age / m.life;
      const gx = Math.floor(m.x / o.cell) * o.cell;
      const gy = Math.floor(m.y / o.cell) * o.cell;
      let dim = this.quiet.length && !m.loud ? this._dim(m.x, m.y) : 1;
      if (o.reveal > 0 && this.veil > 0 && !m.loud) dim *= this._lamp(m.x, m.y);
      ctx.globalAlpha = fade * m.level * dim * (m.loud ? 1 : m.glyph ? 0.75 : 0.42);
      if (m.glyph) ctx.fillText(m.glyph, gx + o.cell / 2, gy + o.cell / 2);
      else ctx.fillRect(gx + speckAt, gy + speckAt, speck, speck);
    }

    let lastAlpha = -1;
    let lastTone = 0;
    this.eachPixel((i, j, r, g, b, a) => {
      if (a < 0.02) return;
      const alpha = Math.round(a * 50) / 50;
      if (alpha !== lastAlpha) ctx.globalAlpha = lastAlpha = alpha;
      // colours are grouped into steps of 4 — invisible, and it lets the css strings be reused
      const tone = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      if (tone !== lastTone) {
        let css = tones.get(tone);
        if (!css) tones.set(tone, (css = `rgb(${(r >> 2) << 2},${(g >> 2) << 2},${(b >> 2) << 2})`));
        ctx.fillStyle = css;
        lastTone = tone;
      }
      ctx.fillRect(i * o.cell, j * o.cell, side, side);
    });
    ctx.globalAlpha = 1;
  }
}

export default PixelSwarm;
