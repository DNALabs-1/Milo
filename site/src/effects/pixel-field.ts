/*
 * Pixel Field — a living halftone made of the same square pixels as Pixel Swarm.
 * © Ubernatural. Written from scratch; no third-party code.
 *
 * Pixels are sparse and tiny at the top of the canvas and grow dense toward
 * the bottom; a slow noise drifts through them and the pointer leaves a glow.
 *
 *   const field = new PixelField(canvas);   // canvas sized by CSS
 *   field.start();
 */

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const ease = (t: number) => t * t * (3 - 2 * t);

function grain(i: number, j: number, k: number) {
  let h = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 2D noise, 0..1. */
function cloud(x: number, y: number, k: number) {
  const i = Math.floor(x), j = Math.floor(y);
  const u = ease(x - i), v = ease(y - j);
  const a = grain(i, j, k), b = grain(i + 1, j, k);
  const c = grain(i, j + 1, k), d = grain(i + 1, j + 1, k);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

type RGB = [number, number, number];

export interface FieldOptions {
  cell: number;
  gap: number;
  speed: number;
  start: number;
  full: number;
  ragged: number;
  glow: number;
  fps: number;
  resolution: "pixel" | "device";
  edge: number;
  seed: number;
  width: number;
  height: number;
  ramp: RGB[];
}

/** paint(col, row, sidePx, rampIndex) */
export type FieldPaint = (i: number, j: number, px: number, tone: number) => void;

const DEFAULTS: FieldOptions = {
  cell: 7,            // same grid as the butterflies
  gap: 1,
  speed: 1,           // drift speed multiplier
  start: 0.02,        // where pixels begin to appear (0 = top, 1 = bottom)
  full: 0.72,         // where the field reaches full density
  ragged: 0.14,       // how uneven the top edge is, column to column
  glow: 190,          // pointer glow radius in px (0 = off)
  fps: 30,            // the field drifts slowly; redrawing it more often only burns battery
  resolution: "pixel", // "pixel": draw at 1× and scale up crisply; "device": full resolution
  edge: 170,          // px over which pixels dissolve toward the top of the canvas, so it never ends in a line
  seed: 11,
  width: 0,           // only for headless use (no canvas)
  height: 0,
  // Colour by pixel size, small → large. Same blues as the butterflies.
  ramp: [
    [22, 32, 112],
    [38, 58, 190],
    [58, 87, 251],
    [124, 148, 255],
    [214, 224, 255],
  ],
};

export class PixelField {
  o: FieldOptions;
  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  w: number;
  h: number;
  t: number;
  pointer: { x: number; y: number; heat: number };
  running: boolean;
  visible: boolean;
  calm: boolean;
  private _raf: number;
  private _last: number;
  private _cleanup: Array<() => void>;
  _ratio = 1; // the canvas scale chosen by fit()
  private _image!: ImageData;
  private _pixels!: Uint32Array;
  private _stage: HTMLCanvasElement | null = null;
  private _inks: number[] = [];
  private _cols = 0;
  private _rows = 0;
  private _stipple = new Float32Array(0);
  private _twinkle = new Float32Array(0);
  private _skyline = new Float32Array(0);
  private _lift = new Float32Array(0);
  private _roll = new Float32Array(0);
  private _cw = 0;
  private _ch = 0;

  constructor(canvas: HTMLCanvasElement | null, options: Partial<FieldOptions> = {}) {
    this.o = { ...DEFAULTS, ...options };
    this.canvas = canvas || null;
    this.ctx = canvas ? canvas.getContext("2d") : null;
    this.w = this.o.width;
    this.h = this.o.height;
    this.t = 0;
    this.pointer = { x: -1e4, y: -1e4, heat: 0 };
    this.running = false;
    this.visible = true;
    this.calm = false;
    this._raf = 0;
    this._last = 0;
    this._cleanup = [];
    if (canvas) this._bind();
  }

  start() {
    if (this.running || !this.canvas) return this;
    this.running = true;
    this._last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const since = now - this._last;
      // skip frames until enough time has passed for the chosen frame rate
      if (this.visible && since >= 1000 / this.o.fps - 2) {
        this._last = now;
        this.step((this.calm ? 0.25 : 1) * Math.min(0.1, since / 1000));
        this.draw();
      } else if (!this.visible) {
        this._last = now;
      }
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

  step(dt: number) {
    this.t += dt * this.o.speed;
    this.pointer.heat *= Math.exp(-dt * 1.6);
  }

  private _bind() {
    const c = this.canvas!;
    const ctx = this.ctx!;
    const fit = () => {
      const r = c.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const whole = Math.abs(dpr - Math.round(dpr)) < 0.01;
      const ratio = this.o.resolution === "pixel" && whole ? 1 : Math.min(2, dpr);
      c.style.imageRendering = ratio === 1 && dpr > 1 ? "pixelated" : "";
      this.w = r.width;
      this.h = r.height;
      c.width = Math.round(r.width * ratio);
      c.height = Math.round(r.height * ratio);
      this._ratio = ratio;
      // Every frame is written straight into a pixel buffer (see draw) — one upload instead of
      // tens of thousands of canvas calls, which is what keeps Safari smooth.
      const W = Math.max(1, Math.round(r.width));
      const H = Math.max(1, Math.round(r.height));
      this._image = ctx.createImageData(W, H);
      this._pixels = new Uint32Array(this._image.data.buffer);
      this._stage = null;
      if (ratio !== 1) {
        // full-resolution canvas: the buffer goes through a 1× canvas and is enlarged without smoothing
        this._stage = document.createElement("canvas");
        this._stage.width = W;
        this._stage.height = H;
      }
      const little = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
      this._inks = this.o.ramp.map(([cr, cg, cb]) =>
        little ? ((255 << 24) | (cb << 16) | (cg << 8) | cr) >>> 0 : ((cr << 24) | (cg << 16) | (cb << 8) | 255) >>> 0
      );
    };
    fit();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(fit);
      ro.observe(c);
      this._cleanup.push(() => ro.disconnect());
    }
    if (typeof IntersectionObserver !== "undefined") {
      const io = new IntersectionObserver(([e]) => (this.visible = e.isIntersecting));
      io.observe(c);
      this._cleanup.push(() => io.disconnect());
    }
    const move = (ev: PointerEvent) => {
      const r = c.getBoundingClientRect();
      this.pointer.x = ev.clientX - r.left;
      this.pointer.y = ev.clientY - r.top;
      this.pointer.heat = 1;
    };
    window.addEventListener("pointermove", move, { passive: true });
    this._cleanup.push(() => window.removeEventListener("pointermove", move));
    if (window.matchMedia) this.calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /*
   * How big each pixel is right now (0..1). Written for speed, because it runs for tens of
   * thousands of cells per frame:
   *   - the per-cell randomness never changes, so it is computed once per canvas size;
   *   - the column skyline is computed once per column;
   *   - the rolling noise is smooth, so it is sampled on every second cell and interpolated.
   */
  private _prepare(cols: number, rows: number) {
    if (this._cols === cols && this._rows === rows) return;
    const o = this.o;
    this._cols = cols;
    this._rows = rows;
    this._stipple = new Float32Array(cols * rows);
    this._twinkle = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        this._stipple[j * cols + i] = grain(i, j, o.seed + 3) - 0.5;
        this._twinkle[j * cols + i] = grain(i, j, o.seed + 4) * 6.283;
      }
    }
    this._skyline = new Float32Array(cols);
    for (let i = 0; i < cols; i++) this._skyline[i] = (grain(i, 0, o.seed) - 0.5) * o.ragged * 0.6;
    this._lift = new Float32Array(cols);
    this._cw = Math.ceil(cols / 2) + 2;
    this._ch = Math.ceil(rows / 2) + 2;
    this._roll = new Float32Array(this._cw * this._ch);
  }

  /** paint(col, row, sidePx, rampIndex) for every visible pixel of the current frame. */
  eachPixel(paint: FieldPaint) {
    const o = this.o;
    const t = this.t;
    const side = o.cell - o.gap;
    const cols = Math.ceil(this.w / o.cell);
    const rows = Math.ceil(this.h / o.cell);
    if (cols < 1 || rows < 1) return;
    this._prepare(cols, rows);
    const { _stipple: stipple, _twinkle: twinkle, _skyline: skyline, _lift: lift, _roll: roll, _cw: cw, _ch: ch } = this;
    const top = o.ramp.length - 1;

    // Uneven skyline: each column starts at its own height, and that height breathes.
    for (let i = 0; i < cols; i++) {
      lift[i] = skyline[i] + (cloud(i * 0.08 + t * 0.03, 3.7, o.seed) - 0.5) * o.ragged * 1.4;
    }
    // Two noise layers drifting in different directions make the surface roll (half resolution).
    for (let b = 0; b < ch; b++) {
      for (let a = 0; a < cw; a++) {
        const i = a * 2, j = b * 2;
        roll[b * cw + a] =
          0.62 * cloud(i * 0.035 + t * 0.045, j * 0.035 - t * 0.1, o.seed + 1) +
          0.38 * cloud(i * 0.1 - t * 0.07, j * 0.1 + t * 0.035, o.seed + 2);
      }
    }

    const span = o.full - o.start;
    const glowOn = o.glow > 0 && this.pointer.heat > 0.01;
    const reach = o.glow * 1.6; // beyond this the glow adds nothing visible
    const falloff = 1 / (o.glow * o.glow * 0.45);
    const px0 = this.pointer.x, py0 = this.pointer.y, heat = 0.55 * this.pointer.heat;
    const edge = o.edge > 0 ? o.edge : 0;

    for (let j = 0; j < rows; j++) {
      const y = (j + 0.5) * o.cell;
      const row = j * cols;
      const b0 = j >> 1, fy = (j & 1) * 0.5;
      // Soft top: whatever lights up near the upper edge thins out to nothing.
      const fade = edge ? ease(clamp(y / edge, 0, 1)) : 1;
      if (fade <= 0) continue;
      const dy = y - py0;
      const rowGlows = glowOn && Math.abs(dy) < reach;

      for (let i = 0; i < cols; i++) {
        const body = ease(clamp((j / rows + lift[i] - o.start) / span, 0, 1));

        const a0 = i >> 1, fx = (i & 1) * 0.5;
        const k = b0 * cw + a0;
        const r0 = roll[k] + (roll[k + 1] - roll[k]) * fx;
        const r1 = roll[k + cw] + (roll[k + cw + 1] - roll[k + cw]) * fx;
        const wave = r0 + (r1 - r0) * fy;

        let size = body * (0.26 + 0.74 * wave * wave * 1.5);
        // Stipple the sparse zone so it dissolves instead of fading evenly.
        size += stipple[row + i] * 0.3 * (1 - body * 0.55);
        size += 0.05 * Math.sin(t * 1.3 + twinkle[row + i]);

        if (rowGlows) {
          const dx = (i + 0.5) * o.cell - px0;
          if (dx < reach && dx > -reach) size += heat * Math.exp(-(dx * dx + dy * dy) * falloff);
        }
        size *= fade;
        if (size < 0.16) continue;
        if (size > 1) size = 1;
        const px = Math.max(1, Math.round(side * Math.min(1, size * 1.25)));
        paint(i, j, px, size > 0.965 ? top : Math.min(top - 1, Math.floor(((size - 0.16) / 0.74) * top)));
      }
    }
  }

  draw() {
    const o = this.o;
    const side = o.cell - o.gap;
    const image = this._image;
    const pixels = this._pixels;
    const inks = this._inks;
    const W = image.width;
    const H = image.height;
    pixels.fill(0);
    this.eachPixel((i, j, px, tone) => {
      const inset = (side - px) >> 1; // whole pixels, so squares stay sharp
      const x = i * o.cell + inset;
      const y = j * o.cell + inset;
      const x1 = Math.min(W, x + px);
      const y1 = Math.min(H, y + px);
      if (x >= x1) return;
      const ink = inks[tone];
      for (let row = y; row < y1; row++) pixels.fill(ink, row * W + x, row * W + x1);
    });

    const ctx = this.ctx!;
    if (!this._stage) {
      ctx.putImageData(image, 0, 0);
      return;
    }
    this._stage.getContext("2d")!.putImageData(image, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas!.width, this.canvas!.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this._stage, 0, 0, this.canvas!.width, this.canvas!.height);
  }
}

export default PixelField;
