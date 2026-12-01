import { useRef } from "react";
import { PHOTOS, TEAM } from "../content";
import { useFrame } from "../lib/clock";
import { setAttr, setStyle, setText } from "../lib/dom";
import { PLACES } from "../lib/layout";
import styles from "./Member.module.css";

// One person on the circle: their photo with its load ring, their name and role · load, and their fit-score chip
// (three siblings, positioned on the stage). The load ring is a circle (r 54 in the 120 px box) turned to start at
// the top; with pathLength 1, stroke-dashoffset 1 − load shows the load clockwise.
export function Member({ index }: { index: number }) {
  const m = TEAM[index];
  const p = PLACES[index];
  const avatar = useRef<HTMLDivElement>(null);
  const arc = useRef<SVGCircleElement>(null);
  const glow = useRef<SVGCircleElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const load = useRef<HTMLSpanElement>(null);
  const chip = useRef<HTMLDivElement>(null);

  useFrame((f) => {
    const s = f.members[index];
    setAttr(arc.current, "stroke-dashoffset", s.arc);
    setAttr(glow.current, "stroke-dashoffset", s.arc);
    setAttr(glow.current, "opacity", s.glow);
    setText(load.current, s.load);
    setStyle(label.current, "opacity", s.nameOpacity);
    setStyle(avatar.current, "opacity", s.opacity);
    setStyle(avatar.current, "transform", `scale(${s.scale})`);
    const c = s.chip;
    setStyle(chip.current, "opacity", c ? c.opacity : 0);
    if (c) {
      setText(chip.current, c.text);
      setStyle(chip.current, "background", c.fill);
      setStyle(chip.current, "color", c.dark ? "var(--ink)" : "var(--text)");
      setStyle(chip.current, "box-shadow", c.ring ? "var(--chip-ring)" : "none");
      setStyle(chip.current, "transform", `scale(${c.scale})`);
    }
  });

  return (
    <>
      <div ref={avatar} className={styles.avatar} style={{ left: p.x, top: p.y }}>
        <svg className={styles.rings} viewBox="0 0 120 120" width={120} height={120} aria-hidden="true">
          <circle className={styles.track} cx={60} cy={60} r={54} />
          <circle ref={arc} className={styles.load} cx={60} cy={60} r={54} transform="rotate(-90 60 60)" pathLength={1} strokeDasharray={1} strokeDashoffset={1} />
          <circle ref={glow} className={styles.glow} cx={60} cy={60} r={54} transform="rotate(-90 60 60)" pathLength={1} strokeDasharray={1} strokeDashoffset={1} />
        </svg>
        <img className={styles.photo} src={PHOTOS + m.photo} alt={m.name} />
      </div>
      <div ref={label} className={styles.label} style={{ left: p.labelX, top: p.labelY }}>
        <span className={styles.name}>{m.name}</span>
        <span className={styles.role}>
          {`${m.role} · `}
          <span ref={load} className={styles.percent}>
            {Math.round(m.load * 100)}%
          </span>
        </span>
      </div>
      <div ref={chip} className={styles.chip} style={{ left: p.chipX, top: p.chipY }}>
        0%
      </div>
    </>
  );
}
