import { useRef } from "react";
import { COPY } from "../content";
import { useFrame } from "../lib/clock";
import { setStyle, setText } from "../lib/dom";
import styles from "./Toast.module.css";

// "✓ Assigned · due Fri": rises in next to the person a task lands on, 112 px towards the centre.
export function Toast() {
  const toast = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);

  useFrame((f) => {
    const t = f.toast;
    setStyle(toast.current, "opacity", t ? t.opacity : 0);
    if (!t) return;
    setStyle(toast.current, "left", `${t.x}px`);
    setStyle(toast.current, "top", `${t.y}px`);
    setStyle(toast.current, "transform", `translateY(${t.lift}px)`);
    setText(text.current, t.text);
  });

  return (
    <div ref={toast} className={styles.toast}>
      <svg className={styles.check} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
      <span ref={text}>{COPY.assigned}</span>
    </div>
  );
}
