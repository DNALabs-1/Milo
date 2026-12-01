import { useEffect, useLayoutEffect } from "react";
import { draw } from "./clock";
import { STILL_AT } from "./timeline";

declare global {
  interface Window {
    /** Draws any moment: __render(s), s in seconds since the loop started. Always available, for frame-exact export. */
    __render: (seconds: number) => void;
    /** Set it before the page loads to turn the live loop off and call __render(s) yourself. */
    __RENDERING__?: boolean;
  }
}

const FACES = ['400 1em "Geist"', '500 1em "Geist"', '600 1em "Geist"', '400 1em "Geist Mono"', '500 1em "Geist Mono"'];
const SAMPLE = "Knotwire AI Agent → 09:41:02.104 · score > 70 Running…"; // loads the subsets the piece's text needs
const FONT_TIMEOUT = 2500; // start anyway if the fonts haven't come in by then (offline)

/**
 * Plays the 22.9-second loop from the start once the fonts have loaded. With reduced motion it draws one still;
 * with window.__RENDERING__ set it draws nothing on its own.
 */
export function useLoop() {
  // First frame before paint: the start of the loop, the stage still black
  useLayoutEffect(() => {
    window.__render = draw;
    draw(0);
  }, []);

  useEffect(() => {
    if (window.__RENDERING__) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let cancelled = false;

    const start = () => {
      cancelAnimationFrame(raf);
      if (reduce.matches) {
        draw(STILL_AT);
        return;
      }
      const t0 = performance.now();
      const tick = (now: number) => {
        draw((now - t0) / 1000);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };

    const fonts = Promise.all(FACES.map((face) => document.fonts.load(face, SAMPLE))).catch(() => undefined);
    const timeout = new Promise((resolve) => setTimeout(resolve, FONT_TIMEOUT));
    Promise.race([fonts, timeout]).then(() => {
      if (!cancelled) start();
    });
    reduce.addEventListener("change", start);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      reduce.removeEventListener("change", start);
    };
  }, []);
}
