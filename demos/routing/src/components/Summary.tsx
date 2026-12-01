import { useRef } from "react";
import { COPY } from "../content";
import { useFrame } from "../lib/clock";
import { setStyle } from "../lib/dom";
import { CENTER } from "../lib/layout";
import styles from "./Summary.module.css";

// "3 tasks routed": rises in at the centre after the last task and holds until the loop starts again.
export function Summary() {
  const summary = useRef<HTMLDivElement>(null);

  useFrame((f) => {
    setStyle(summary.current, "opacity", f.summary.opacity);
    setStyle(summary.current, "transform", `translateY(calc(-50% + ${f.summary.rise}px))`);
  });

  return (
    <div ref={summary} className={styles.summary} style={{ left: CENTER, top: CENTER }}>
      <div className={styles.title}>{COPY.summary}</div>
      <div className={styles.note}>{COPY.summaryNote}</div>
    </div>
  );
}
