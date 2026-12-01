import { useEffect, useState } from "react";
import { useSwarm } from "../effects/SwarmProvider";
import { cx } from "../motion/index";

/*
 * Preloader. The page is not on screen yet — only the swarm canvas, which starts as a
 * single butterfly resting in the middle (see `intro` in pixel-swarm.js).
 *
 *   count 000 → 100 while the butterfly flutters twice
 *   → it takes off and the other butterflies pop in around it
 *   → onDone() mounts the page; the butterflies simply carry on flying behind the hero
 *
 * The count is a timed sequence, not a measure of real loading. It does wait for the
 * fonts, so the hero never appears in a fallback typeface.
 */
const COUNT_MS = 2600; // how long 000 → 100 takes
const FLUTTER_AT = [0.2, 0.62]; // moments (0..1 of the count) when the wings beat
const HANDOVER_MS = 950; // from takeoff to the page appearing

export default function Preloader({ onDone }: { onDone: () => void }) {
  const swarm = useSwarm();
  const [count, setCount] = useState(0);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const fluttered = FLUTTER_AT.map(() => false);

    const run = () => {
      if (cancelled) return;
      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / COUNT_MS);
        // quick start, a breath in the middle, quick finish — reads as loading, not as a timer
        const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        setCount(Math.round(eased * 100));
        FLUTTER_AT.forEach((at, i) => {
          if (!fluttered[i] && p >= at) {
            fluttered[i] = true;
            swarm.flutter();
          }
        });
        if (p < 1) {
          raf = requestAnimationFrame(tick);
          return;
        }
        swarm.takeoff();
        setLeaving(true);
        timer = setTimeout(onDone, HANDOVER_MS);
      };
      raf = requestAnimationFrame(tick);
    };

    // start once the fonts are in (or after a short grace period if they are slow)
    const fonts = document.fonts?.ready ?? Promise.resolve();
    Promise.race([fonts, new Promise((r) => setTimeout(r, 1200))]).then(run);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <p className={cx("preloader-count t-tab", leaving && "is-leaving")} role="status" aria-label="Loading">
      [{String(count).padStart(3, "0")}]
    </p>
  );
}
