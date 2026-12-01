export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** 0 → 1 as x goes a → b, clamped */
export const lin = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);
export const easeOut5 = (t: number) => 1 - Math.pow(1 - t, 5);
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** A critically-damped-ish spring: x chases v */
export type Spring = { v: number; x: number; vel: number; k: number; d: number };
export const spring = (v: number, k = 170, d = 26): Spring => ({ v, x: v, vel: 0, k, d });
export function stepSpring(s: Spring, dt: number) {
  const a = s.k * (s.v - s.x) - s.d * s.vel;
  s.vel += a * dt;
  s.x += s.vel * dt;
}

/** CSS "ease" (cubic-bezier(.25, .1, .25, 1)) at x in 0..1 */
export function cssEase(x: number) {
  const [x1, y1, x2, y2] = [0.25, 0.1, 0.25, 1];
  const bx = (u: number) => 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
  const by = (u: number) => 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (bx(m) < x) lo = m;
    else hi = m;
  }
  return by((lo + hi) / 2);
}
/** Mixes two #rrggbb colours */
export function mixHex(a: string, b: string, k: number) {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(mix(ch(a, i), ch(b, i), k))).join(", ")})`;
}
