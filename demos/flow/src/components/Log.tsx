import { useCallback, useRef } from "react";
import { useFrame } from "../lib/clock";
import { LOG, LOG_META, LOG_TITLE } from "../lib/content";
import { seg } from "../lib/motion";
import { LOG_IN, LOG_LINE, LOG_LINE_IN, LOG_OUT, LOG_STAGGER } from "../lib/timeline";
import styles from "./Log.module.css";

/** The execution log: slides up after the run, one line per step, each result in full white */
export function Log() {
  const el = useRef<HTMLDivElement>(null);
  const lines = useRef<(HTMLDivElement | null)[]>([]);

  useFrame(
    useCallback(({ t }) => {
      const lg = seg(t, LOG_IN[0], LOG_IN[1]) * (1 - seg(t, LOG_OUT[0], LOG_OUT[1]));
      el.current!.style.opacity = String(lg);
      el.current!.style.transform = `translateX(-50%) translateY(${(1 - lg) * 16}px)`;
      lines.current.forEach((line, i) => {
        const u = seg(t, LOG_LINE + i * LOG_STAGGER, LOG_LINE + LOG_LINE_IN + i * LOG_STAGGER);
        line!.style.opacity = String(u);
        line!.style.transform = `translateY(${(1 - u) * 6}px)`;
      });
    }, []),
  );

  return (
    <div ref={el} className={styles.log}>
      <div className={styles.head}>
        <span className={styles.dot} />
        {LOG_TITLE}
        <span className={styles.meta}>{LOG_META}</span>
      </div>
      <div className={styles.lines}>
        {LOG.map((line, i) => (
          <div
            key={line.at}
            ref={(r) => {
              lines.current[i] = r;
            }}
          >
            {`${line.at} ${line.step} → `}
            <span className={styles.result}>{line.result}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
