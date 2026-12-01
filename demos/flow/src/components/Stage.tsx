import { useCallback, useLayoutEffect, useRef, type ReactNode } from "react";
import { useFrame } from "../lib/clock";
import { STAGE_H, STAGE_W } from "../lib/layout";
import { seg } from "../lib/motion";
import { FADE_IN, FADE_OUT } from "../lib/timeline";
import styles from "./Stage.module.css";

/**
 * The 1920 × 1080 stage, centred in the window and scaled as a whole to fit it: two soft mists, the dot-grid canvas,
 * then the piece, with film grain over the canvas layers. It fades in from black at the start of the loop and out
 * at the end.
 */
export function Stage({ label, children }: { label: string; children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () =>
      el.style.setProperty("--s", String(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H)));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useFrame(
    useCallback(({ t }) => {
      stage.current!.style.opacity = String(seg(t, FADE_IN[0], FADE_IN[1]) * (1 - seg(t, FADE_OUT[0], FADE_OUT[1])));
    }, []),
  );

  return (
    <div ref={stage} className={styles.stage} role="img" aria-label={label}>
      <div className={`${styles.mist} ${styles.mistLow}`} />
      <div className={`${styles.mist} ${styles.mistHigh}`} />
      <div className={styles.canvas} />
      {children}
      <div className={styles.grain} />
    </div>
  );
}
