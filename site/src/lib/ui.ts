/** Small page-wide touches: the reading-progress line and the pointer glow on [data-glow] cards. */
export function startUi(): () => void {
  const bar = document.createElement("div");
  bar.className = "progress";
  bar.style.transform = "scaleX(0)";
  document.body.appendChild(bar);
  let raf = 0;
  const onScroll = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
    });
  };
  const onMove = (e: PointerEvent) => {
    const el = e.target instanceof Element ? (e.target.closest("[data-glow]") as HTMLElement | null) : null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("pointermove", onMove, { passive: true });
  onScroll();
  // Animations in a part of the page you can't see are paused (global.css: [data-offscreen]), so the browser only
  // works on what's in front of you. Watched again a little before each part scrolls into view.
  const io = new IntersectionObserver((es) => { for (const e of es) e.target.toggleAttribute("data-offscreen", !e.isIntersecting); }, { rootMargin: "300px 0px" });
  const watch = () => document.querySelectorAll("main > *, body > #root > * > section, footer, section").forEach((el) => io.observe(el));
  watch();
  let mt = 0;
  const mo = new MutationObserver(() => { clearTimeout(mt); mt = window.setTimeout(watch, 300); }); // new parts of the page (it fills in after load)
  mo.observe(document.getElementById("root") || document.body, { childList: true, subtree: true });
  return () => {
    io.disconnect();
    mo.disconnect();
    clearTimeout(mt);
    removeEventListener("scroll", onScroll);
    removeEventListener("pointermove", onMove);
    bar.remove();
  };
}
