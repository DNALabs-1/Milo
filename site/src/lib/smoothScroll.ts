/** Scrolling is the browser's own: it follows the trackpad or wheel exactly, with no glide to wait for.
 *  (An eased "smooth scroll" library used to sit here; it made the whole site feel a beat behind on every computer.)
 *  In-page links still glide, using the browser's built-in smooth scroll. */
export function startSmoothScroll(): () => void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const onClick = (e: MouseEvent) => {
    const a = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    const id = a.getAttribute("href") ?? "";
    const el = id.length > 1 ? document.querySelector<HTMLElement>(id) : null;
    if (el) {
      e.preventDefault();
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      history.replaceState(null, "", id);
    }
  };
  document.addEventListener("click", onClick);
  return () => document.removeEventListener("click", onClick);
}
/** The stage's "Watch Demo" drives the scroll itself; native scrolling needs nothing paused. */
export function pauseSmoothScroll() {}
export function resumeSmoothScroll() {}
