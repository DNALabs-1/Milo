import { useCallback, useRef } from "react";
import { useFrame } from "../lib/clock";
import { pointerAt } from "../lib/timeline";
import styles from "./Cursor.module.css";

/** The pointer: an arrow that glides between its keys and presses at 88% */
export function Cursor() {
  const el = useRef<SVGSVGElement>(null);

  useFrame(
    useCallback(({ t }) => {
      const [x, y, down] = pointerAt(t);
      el.current!.style.left = `${x}px`;
      el.current!.style.top = `${y}px`;
      el.current!.style.transform = `scale(${down ? 0.88 : 1})`;
    }, []),
  );

  return (
    <svg ref={el} className={styles.cursor} width="22" height="22" viewBox="0 0 22 22">
      <path className={styles.arrow} d="M2 1.5 L2 17.5 L6.4 13.4 L9.3 20 L12.1 18.8 L9.3 12.4 L15.3 12.2 Z" />
    </svg>
  );
}
