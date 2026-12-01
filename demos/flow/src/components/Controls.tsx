import { useCallback, useRef } from "react";
import { useFrame } from "../lib/clock";
import { RUN, RUNNING as RUNNING_LABEL } from "../lib/content";
import { RUNNING, RUN_PRESS } from "../lib/timeline";
import { Icon } from "./icons";
import styles from "./Controls.module.css";

/** Bottom centre: the add button and Test workflow, which is pressed and reads "Running…" while the flow runs */
export function Controls() {
  const run = useRef<HTMLSpanElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  useFrame(
    useCallback(({ t }) => {
      run.current!.style.transform = `scale(${t > RUN_PRESS[0] && t < RUN_PRESS[1] ? 0.96 : 1})`;
      const r = t > RUNNING[0] && t < RUNNING[1] ? RUNNING_LABEL : RUN;
      if (label.current!.textContent !== r) label.current!.textContent = r;
    }, []),
  );

  return (
    <div className={styles.controls}>
      <span className={styles.add}>
        <Icon name="plus" size={18} />
      </span>
      <span ref={run} className={styles.run}>
        <Icon name="play" size={14} stroke={2} />
        <span ref={label} />
      </span>
    </div>
  );
}
