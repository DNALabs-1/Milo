import type { ReactNode } from "react";
import { useStageScale } from "../lib/stage";
import styles from "./Stage.module.css";

// The 1080 × 1080 design stage, centred in the window and scaled as a whole to fit its shorter side. The scene
// inside (the "world") sits 34 px below centre.
export function Stage({ label, children }: { label: string; children: ReactNode }) {
  const scale = useStageScale();
  return (
    <main className={styles.stage} aria-label={label} style={{ transform: `translate(-50%,-50%) scale(${scale})` }}>
      <div className={styles.world}>{children}</div>
    </main>
  );
}
