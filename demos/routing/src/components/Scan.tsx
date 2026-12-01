import { useRef } from "react";
import { useFrame } from "../lib/clock";
import { setAttr } from "../lib/dom";
import { CENTER, RADIUS } from "../lib/layout";
import styles from "./Scan.module.css";

const BEAM = "task-routing-beam";

// The moving lines over the circle: the scan beam (a line from the centre with a dot at its tip, its gradient
// across its own bounding box, as in the original), the curved link to the picked person, and the landing ripple.
export function Scan() {
  const beam = useRef<SVGGElement>(null);
  const line = useRef<SVGLineElement>(null);
  const tip = useRef<SVGCircleElement>(null);
  const link = useRef<SVGPathElement>(null);
  const ripple = useRef<SVGCircleElement>(null);

  useFrame((f) => {
    setAttr(beam.current, "opacity", f.beam);
    if (f.beamTip) {
      const [x, y] = f.beamTip;
      setAttr(line.current, "x2", x);
      setAttr(line.current, "y2", y);
      setAttr(tip.current, "cx", x);
      setAttr(tip.current, "cy", y);
    }
    if (f.link) {
      setAttr(link.current, "d", f.link.d);
      setAttr(link.current, "stroke-dashoffset", f.link.offset);
    }
    setAttr(link.current, "opacity", f.link ? f.link.opacity : 0);
    if (f.ripple) {
      setAttr(ripple.current, "cx", f.ripple.x);
      setAttr(ripple.current, "cy", f.ripple.y);
      setAttr(ripple.current, "r", f.ripple.r);
    }
    setAttr(ripple.current, "opacity", f.ripple ? f.ripple.opacity : 0);
  });

  return (
    <svg className={styles.layer} aria-hidden="true">
      <defs>
        <linearGradient id={BEAM} x1={0} y1={0} x2={1} y2={0}>
          <stop className={styles.beamFrom} offset={0} />
          <stop className={styles.beamTo} offset={1} />
        </linearGradient>
      </defs>
      <g ref={beam} opacity={0}>
        <line ref={line} className={styles.beam} stroke={`url(#${BEAM})`} x1={CENTER} y1={CENTER} x2={CENTER + RADIUS} y2={CENTER} />
        <circle ref={tip} className={styles.tip} r={3} />
      </g>
      <path ref={link} className={styles.link} pathLength={1} strokeDasharray={1} strokeDashoffset={1} opacity={0} />
      <circle ref={ripple} className={styles.ripple} r={56} opacity={0} />
    </svg>
  );
}
