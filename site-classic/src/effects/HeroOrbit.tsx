import { useEffect, useRef } from "react";
import { ORBIT } from "../data/content";
import { reducedMotion } from "../motion/index";

/*
 * The hero's picture of what Milo is: every AI and tool you use, circling one place.
 * Chips ride a tilted ellipse around the prompt field; the ones at the back pass behind it.
 * Thin beams run from each chip into the field, and light pulses travel along them —
 * faster while you type, all at once when you press Send.
 */
export default function HeroOrbit({ anchor }: { anchor: React.RefObject<HTMLElement | null> }) {
  const stage = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const chips = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const st = stage.current!, sv = svg.current!;
    const n = ORBIT.length;
    let raf = 0, t0 = performance.now(), speed = 1, target = 1, burst = 0;
    const paths: SVGPathElement[] = [], dots: SVGCircleElement[] = [];
    sv.innerHTML = "";
    const NS = "http://www.w3.org/2000/svg";
    const defs = document.createElementNS(NS, "defs");
    defs.innerHTML = `<radialGradient id="pulse"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#8aa2ff" stop-opacity="0"/></radialGradient>`;
    sv.appendChild(defs);
    for (let i = 0; i < n; i++) {
      const p = document.createElementNS(NS, "path"); p.setAttribute("class", "beam"); sv.appendChild(p); paths.push(p);
      const c = document.createElementNS(NS, "circle"); c.setAttribute("r", "3.2"); c.setAttribute("class", "beam-dot"); sv.appendChild(c); dots.push(c);
    }
    const onSignal = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d === "focus") target = 2.4;
      else if (d === "idle") target = 1;
      else if (d === "send") { burst = 1; target = 4; setTimeout(() => (target = 1), 1400); }
    };
    window.addEventListener("milo:signal", onSignal);
    const still = reducedMotion();

    const frame = (now: number) => {
      const r = st.getBoundingClientRect();
      const a = anchor.current?.getBoundingClientRect();
      const cx = a ? a.left - r.left + a.width / 2 : r.width / 2;
      const cy = a ? a.top - r.top + a.height / 2 : r.height / 2;
      const narrow = r.width < 700;
      const rx = Math.min(r.width / 2 - (narrow ? 44 : 70), 640), ry = narrow ? 175 : Math.min(210, rx * 0.36);
      speed += (target - speed) * 0.05;
      burst *= 0.96;
      const t = still ? 0 : (now - t0) / 1000;
      const spin = t * 0.055 * (still ? 0 : 1);
      t0 -= (speed - 1) * 16; // speeding up advances the clock
      sv.setAttribute("viewBox", `0 0 ${r.width} ${r.height}`);
      for (let i = 0; i < n; i++) {
        const ang = spin + (i / n) * Math.PI * 2;
        const x = cx + Math.cos(ang) * rx, y = cy + Math.sin(ang) * ry;
        const depth = (Math.sin(ang) + 1) / 2; // 0 = back, 1 = front
        const el = chips.current[i];
        if (el) {
          const s = 0.78 + depth * 0.3;
          el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;
          el.style.opacity = String(0.38 + depth * 0.62);
          el.style.zIndex = !narrow && depth > 0.5 ? "3" : "1";
          el.style.filter = depth < 0.35 ? `blur(${(0.35 - depth) * 4}px)` : "none";
        }
        const mx = (x + cx) / 2, my = (y + cy) / 2 - 40;
        const d = `M${x},${y} Q${mx},${my} ${cx},${cy}`;
        paths[i].setAttribute("d", d);
        paths[i].style.opacity = String((0.1 + depth * 0.25) * (1 + burst * 2));
        // a light pulse travelling from the chip into the field
        const ph = ((t * 0.35 * speed + i * 0.37) % 1);
        const k = ph, u = 1 - k;
        const px = u * u * x + 2 * u * k * mx + k * k * cx, py = u * u * y + 2 * u * k * my + k * k * cy;
        dots[i].setAttribute("cx", String(px)); dots[i].setAttribute("cy", String(py));
        dots[i].style.opacity = String(Math.sin(k * Math.PI) * (0.35 + depth * 0.65) * Math.min(1, 0.6 + speed * 0.2));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("milo:signal", onSignal); };
  }, [anchor]);

  return (
    <div className="orbit" ref={stage} aria-hidden="true">
      <svg ref={svg} className="orbit-beams" />
      {ORBIT.map((c, i) => (
        <div className="orbit-chip" key={c.name} ref={(el) => { chips.current[i] = el; }} style={{ "--c1": c.c1, "--c2": c.c2 }}>
          <span className="orbit-ico">{c.mark}</span>
          <span className="orbit-txt"><b>{c.name}</b><small>{c.sub}</small></span>
        </div>
      ))}
    </div>
  );
}
