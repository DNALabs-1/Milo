import Lenis from "lenis";

/** Lenis settings: 1.15 s glide on the wheel, 1.4 s for in-page links */
export const SMOOTH = {
  duration: 1.15,
  easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
  anchorDuration: 1.4,
} as const;

let lenis: Lenis | null = null;

/** Smooth scroll for the whole page (skipped under reduced motion). Returns its cleanup. */
export function startSmoothScroll(): () => void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const l = new Lenis({ duration: SMOOTH.duration, easing: SMOOTH.easing, smoothWheel: true });
  lenis = l;
  let raf = 0;
  const loop = (time: number) => {
    l.raf(time);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  // in-page links glide to their section
  const onClick = (e: MouseEvent) => {
    const a = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    const id = a.getAttribute("href") ?? "";
    const el = id.length > 1 ? document.querySelector<HTMLElement>(id) : null;
    if (el) {
      e.preventDefault();
      l.scrollTo(el, { duration: SMOOTH.anchorDuration });
    }
  };
  document.addEventListener("click", onClick);
  return () => {
    cancelAnimationFrame(raf);
    document.removeEventListener("click", onClick);
    l.destroy();
    if (lenis === l) lenis = null;
  };
}

/** Hand scrolling to code (the stage's "Watch Demo") */
export function pauseSmoothScroll() {
  lenis?.stop();
}

/** Take scrolling back from code, from wherever the page is now */
export function resumeSmoothScroll() {
  if (!lenis) return;
  lenis.start();
  lenis.scrollTo(scrollY, { immediate: true });
}
