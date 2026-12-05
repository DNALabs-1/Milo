import { useId } from "react";
import styles from "./Orb.module.css";

type Props = { className?: string; variant?: "full" | "simple" | "mono"; label?: string };

/**
 * Milo's mark: a glowing orb inside a HUD ring (ticks, arcs), the same look as the app's start screen.
 * Coloured by the live theme (--acc / --acc2). "simple" drops the fine ticks for small sizes; "mono" is silver.
 */
export function Orb({ className, variant = "full", label }: Props) {
  const id = "o" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const mono = variant === "mono";
  const a = mono ? "#d9dde3" : "var(--acc)";
  const b = mono ? "#8d949e" : "var(--acc2)";
  // Each moving ring is its own small <svg>, turned as a whole. Spinning a whole element runs on the graphics card;
  // spinning shapes inside one <svg> made the browser redo style and layout on every frame, wherever the orb was.
  const box = { viewBox: "0 0 100 100", "aria-hidden": true as const };
  return (
    <span className={`${styles.orb} ${className ?? ""}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <svg {...box} className={`${styles.layer} ${styles.glow}`}>
        <defs>
          <radialGradient id={`${id}g`}>
            <stop offset="0" style={{ stopColor: a, stopOpacity: 0.5 }} />
            <stop offset="1" style={{ stopColor: a, stopOpacity: 0 }} />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="46" fill={`url(#${id}g)`} />
      </svg>
      {variant === "full" && (
        <svg {...box} className={`${styles.layer} ${styles.ticks}`}>
          <circle cx="50" cy="50" r="46" fill="none" style={{ stroke: a }} strokeWidth="3" strokeDasharray="0.9 3.92" />
        </svg>
      )}
      <svg {...box} className={`${styles.layer} ${styles.arcA}`}>
        <circle cx="50" cy="50" r={variant === "full" ? 37 : 42} fill="none" style={{ stroke: b }} strokeWidth={variant === "full" ? 2 : 4} strokeLinecap="round" strokeDasharray="70 163" />
      </svg>
      {variant === "full" && (
        <svg {...box} className={`${styles.layer} ${styles.arcB}`}>
          <circle cx="50" cy="50" r="31" fill="none" style={{ stroke: a }} strokeOpacity=".55" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="48 147" />
        </svg>
      )}
      <svg {...box} className={styles.layer}>
        <defs>
          <radialGradient id={`${id}s`} cx="38%" cy="32%" r="70%">
            <stop offset="0" style={{ stopColor: "#ffffff" }} />
            <stop offset="0.28" style={{ stopColor: a }} />
            <stop offset="0.75" style={{ stopColor: b, stopOpacity: 0.85 }} />
            <stop offset="1" style={{ stopColor: "#06221f" }} />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r={variant === "full" ? 21 : 26} fill={`url(#${id}s)`} />
      </svg>
    </span>
  );
}
