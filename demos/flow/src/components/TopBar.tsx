import { useCallback, useRef } from "react";
import { useFrame } from "../lib/clock";
import { ACTIVE_LABEL, CRUMB, HISTORY, SAVE, VERSION, WORKFLOW } from "../lib/content";
import { seg } from "../lib/motion";
import { KNOB_OFF, KNOB_ON, activeTrack } from "../lib/palette";
import { ACTIVE } from "../lib/timeline";
import { Icon, Logo } from "./icons";
import styles from "./TopBar.module.css";

/** The top bar: mark, breadcrumb and version; the Active switch (turned on after the run), History and Save */
export function TopBar() {
  const track = useRef<HTMLSpanElement>(null);
  const knob = useRef<HTMLSpanElement>(null);

  useFrame(
    useCallback(({ t }) => {
      const tg = seg(t, ACTIVE[0], ACTIVE[1]);
      track.current!.style.background = activeTrack(tg);
      knob.current!.style.left = `${2 + 14 * tg}px`;
      knob.current!.style.background = tg > 0.5 ? KNOB_ON : KNOB_OFF;
    }, []),
  );

  return (
    <div className={styles.bar}>
      <Logo size={26} />
      <span className={styles.divider} />
      <span className={styles.crumb}>{CRUMB}</span>
      <Icon name="chevron-right" size={14} className={styles.chevron} />
      <span className={styles.workflow}>{WORKFLOW}</span>
      <span className={styles.version}>{VERSION}</span>
      <div className={styles.right}>
        <span className={styles.active}>
          {ACTIVE_LABEL}
          <span ref={track} className={styles.track}>
            <span ref={knob} className={styles.knob} />
          </span>
        </span>
        <span className={styles.history}>
          <Icon name="history" size={15} />
          {HISTORY}
        </span>
        <span className={styles.save}>{SAVE}</span>
      </div>
    </div>
  );
}
