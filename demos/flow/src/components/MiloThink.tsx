import { useCallback, useRef } from "react";
import { useFrame } from "../lib/clock";
import { NODES, type NodeId } from "../lib/layout";
import styles from "./MiloThink.module.css";

/**
 * Auto mode (?auto=1): nobody clicks anything. Milo's panel thinks out loud while it builds the workflow, and a
 * scan ring sweeps each step as Milo places it and picks its AI.
 */
const LINES: Array<[number, string, string?]> = [
  [0.4, "Reading your request", "“Make Shorts from every new video”"],
  [1.3, "Planning", "5 steps · 1 approval · 2 plug-ins"],
  [2.6, "Script writer → Claude Sonnet 5.5", "best fit · 94%"],
  [3.9, "Giving it memory + trend search", ""],
  [5.4, "Adding your OK", "nothing posts without you"],
  [6.0, "Make the Shorts → Higgsfield", "plug-in · best fit · 96%"],
  [6.6, "Post to YouTube", "plug-in"],
  [7.3, "Test run", "checking every step"],
  [12.0, "✓ It works — switched on", "edit anything, any time"],
];
const RING: Array<[NodeId, number]> = [["trig", 0.6], ["ai", 2.8], ["iff", 5.2], ["crm", 5.8], ["nur", 6.1], ["ntf", 6.5]];

export function MiloThink() {
  const panel = useRef<HTMLDivElement>(null);
  const rows = useRef<Array<HTMLDivElement | null>>([]);
  const rings = useRef<Array<HTMLDivElement | null>>([]);
  const orb = useRef<HTMLDivElement>(null);
  const state = useRef<HTMLSpanElement>(null);

  useFrame(
    useCallback(({ t, T }) => {
      const show = t > 0.2 && t < 15.4;
      panel.current!.style.opacity = String(show ? Math.min(1, (t - 0.2) * 3, (15.4 - t) * 3) : 0);
      let cur = -1;
      LINES.forEach(([at], i) => {
        const el = rows.current[i]!;
        const k = Math.max(0, Math.min(1, (t - at) * 3));
        el.style.opacity = String(k);
        el.style.transform = `translateY(${(1 - k) * 8}px)`;
        if (t >= at) cur = i;
      });
      // only the latest four thoughts stay in the panel
      rows.current.forEach((el, i) => { el!.style.display = i <= cur && i > cur - 4 ? "flex" : i > cur && i <= Math.max(cur, 0) + 0 ? "flex" : "none"; });
      rows.current.forEach((el, i) => el!.classList.toggle(styles.now, i === cur && t < 14));
      const thinking = t < 7.3 || (t > 7.3 && t < 12);
      orb.current!.style.transform = `scale(${1 + (thinking ? 0.08 * Math.sin(T * 5) : 0)})`;
      state.current!.textContent = t < 7.3 ? "Milo is building it for you" : t < 12 ? "Milo is testing it" : "Ready";
      RING.forEach(([, at], i) => {
        const el = rings.current[i]!;
        const u = (t - at) / 1.1;
        el.style.opacity = u > 0 && u < 1 ? String(Math.sin(u * Math.PI)) : "0";
        el.style.transform = `scale(${0.9 + 0.25 * Math.max(0, Math.min(1, u))})`;
      });
    }, []),
  );

  return (
    <>
      {RING.map(([nid], i) => {
        const n = NODES[nid];
        return <div key={nid} ref={(el) => { rings.current[i] = el; }} className={styles.ring} style={{ left: n.x - 14, top: n.y - 14, width: n.w + 28, height: 76 + 28 }} />;
      })}
      <div ref={panel} className={styles.panel}>
        <div className={styles.head}>
          <div ref={orb} className={styles.orb} />
          <div><b>Milo</b><span ref={state} /></div>
        </div>
        {LINES.map(([, a, b], i) => (
          <div key={i} ref={(el) => { rows.current[i] = el; }} className={styles.row}>
            <i />
            <div><span>{a}</span>{b && <small>{b}</small>}</div>
          </div>
        ))}
      </div>
    </>
  );
}
