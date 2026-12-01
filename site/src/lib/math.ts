export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** smoothstep from a to b */
export const sstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** cubic ease-in-out */
export const easeIO = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Seconds since the first call, with a per-call delta (what THREE.Clock did before it was deprecated). */
export function createClock() {
  let old = 0;
  let running = false;
  const clock = {
    elapsed: 0,
    delta() {
      const now = performance.now();
      if (!running) {
        running = true;
        old = now;
        return 0;
      }
      const d = (now - old) / 1000;
      old = now;
      clock.elapsed += d;
      return d;
    },
  };
  return clock;
}
