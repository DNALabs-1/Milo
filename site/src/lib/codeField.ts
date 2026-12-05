import { accent } from "./theme";
/**
 * The Join section's animated ASCII field: orange glyphs that thicken toward the bottom and run on under the
 * footer's rounded corners. Redrawn at most every 90 ms while on screen.
 */

// glyph sets from faint to dense
const RAMP = [["·", "."], [":", '"'], ["/", "\\", "'"], ["|", "!"], ["*", "+"], ["#", "="], ["B", "8", "#"]];
/** cell size (px) and the glyph font */
const CW = 12.6;
const CH = 21;
const FONT = '500 18px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
/** the visible band: 19vw, between 170 and 270 px */
const BAND = { vw: 0.19, min: 170, max: 270 } as const;
const FRAME_MS = 90;

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const sm = (v: number) => v * v * (3 - 2 * v);
function vnoise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = sm(xf);
  const v = sm(yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** `footer`: the element whose top corner radius the field runs under. */
export function createCodeField(cv: HTMLCanvasElement, footer: HTMLElement, reduce: boolean) {
  const ctx = cv.getContext("2d")!;
  let cols = 0;
  let rows = 0;
  let dpr = 1;
  let visible = false;
  let lastDraw = 0;
  let visH = 200;

  function place() {
    // the band's height, plus the footer's corner radius so glyphs run under the rounded corners
    const rad = parseFloat(getComputedStyle(footer).borderTopLeftRadius) || 0;
    const vis = Math.min(BAND.max, Math.max(BAND.min, innerWidth * BAND.vw));
    cv.style.bottom = -(rad + 2) + "px";
    cv.style.height = vis + rad + 2 + "px";
    visH = vis;
  }
  function size() {
    place();
    const r = cv.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    cv.width = Math.round(r.width * dpr);
    cv.height = Math.round(r.height * dpr);
    cols = Math.ceil(r.width / CW);
    rows = Math.ceil(r.height / CH);
  }
  function draw(t: number) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.font = FONT;
    ctx.textBaseline = "top";
    const cg = ctx.createLinearGradient(0, 0, 0, cv.height / dpr);
    const [ca, cb] = accent();
    cg.addColorStop(0, ca);
    cg.addColorStop(0.55, cb);
    cg.addColorStop(1, cb);
    ctx.fillStyle = cg;
    for (let y = 0; y < rows; y++) {
      const yn = Math.min(1, ((y + 1) * CH) / visH);
      const base = Math.pow(yn, 2.3);
      for (let x = 0; x < cols; x++) {
        let v = base * 1.05 + (vnoise(x * 0.085 + t * 0.12, y * 0.32 + t * 0.55) - 0.5) * 0.9 - 0.22 + (Math.random() - 0.5) * 0.14;
        if (Math.random() < 0.0025 * (1 - yn)) v = 0.2 + Math.random() * 0.2; // stray sparks higher up
        if (v < 0.12) continue;
        const lvl = Math.min(RAMP.length - 1, Math.floor((v - 0.12) / 0.13));
        const set = RAMP[lvl];
        ctx.globalAlpha = Math.min(0.9, 0.3 + v * 0.55);
        ctx.fillText(set[(Math.random() * set.length) | 0], x * CW, y * CH);
      }
    }
    ctx.globalAlpha = 1;
  }
  const redraw = () => {
    size();
    draw(performance.now() / 1000);
  };

  size();
  draw(0);
  addEventListener("resize", redraw);
  let raf = 0;
  let io: IntersectionObserver | null = null;
  if (!reduce) {
    io = new IntersectionObserver((es) => {
      visible = es[0].isIntersecting;
    });
    io.observe(cv);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || now - lastDraw < FRAME_MS) return;
      lastDraw = now;
      draw(now / 1000);
    };
    raf = requestAnimationFrame(loop);
  }
  return {
    /** call once the page fonts are in: the footer's layout (and so the field's height) may have moved */
    redraw,
    dispose() {
      cancelAnimationFrame(raf);
      io?.disconnect();
      removeEventListener("resize", redraw);
    },
  };
}
