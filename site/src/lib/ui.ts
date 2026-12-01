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
  return () => {
    removeEventListener("scroll", onScroll);
    removeEventListener("pointermove", onMove);
    bar.remove();
  };
}
