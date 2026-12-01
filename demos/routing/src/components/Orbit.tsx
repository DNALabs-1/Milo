import { useRef } from "react";
import { useFrame } from "../lib/clock";
import { setAttr } from "../lib/dom";
import { CENTER, INNER_RING, RADIUS, TICKS } from "../lib/layout";
import styles from "./Orbit.module.css";

// The still circle the team sits on: a hairline ring, a dashed inner ring and 72 ticks outside, fading in at the
// start of the loop.
export function Orbit() {
  const ring = useRef<SVGCircleElement>(null);
  const inner = useRef<SVGCircleElement>(null);
  const ticks = useRef<SVGGElement>(null);

  useFrame((f) => {
    setAttr(ring.current, "opacity", f.ring);
    setAttr(inner.current, "opacity", f.innerRing);
    setAttr(ticks.current, "opacity", f.ticks);
  });

  return (
    <svg className={styles.layer} aria-hidden="true">
      <circle ref={ring} className={styles.ring} cx={CENTER} cy={CENTER} r={RADIUS} />
      <circle ref={inner} className={styles.inner} cx={CENTER} cy={CENTER} r={INNER_RING} />
      <g ref={ticks}>
        {TICKS.map((k, i) => (
          <line key={i} className={k.major ? styles.major : styles.tick} x1={k.x1} y1={k.y1} x2={k.x2} y2={k.y2} />
        ))}
      </g>
    </svg>
  );
}
