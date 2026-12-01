import { RAIL } from "../lib/content";
import { Icon } from "./icons";
import styles from "./Rail.module.css";

/** The left rail: five sections, Workflows current */
export function Rail() {
  return (
    <div className={styles.rail}>
      {RAIL.map((name, i) => (
        <span key={name} className={i === 0 ? `${styles.item} ${styles.current}` : styles.item}>
          <Icon name={name} size={19} />
        </span>
      ))}
    </div>
  );
}
