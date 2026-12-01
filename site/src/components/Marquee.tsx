import { ENGINES } from "../content";
import styles from "./Marquee.module.css";

/** Everything Milo works with, drifting past in two rows */
export function Marquee() {
  const half = Math.ceil(ENGINES.length / 2);
  const rows = [ENGINES.slice(0, half), ENGINES.slice(half)];
  return (
    <section className={styles.mq} aria-label="Works with">
      <span className={styles.lb}>WORKS WITH</span>
      {rows.map((row, r) => (
        <div key={r} className={styles.row} data-rev={r ? "" : undefined}>
          <div className={styles.track}>
            {[0, 1].map((copy) =>
              row.map((e) => (
                <span key={`${copy}${e}`} className={styles.chip} aria-hidden={copy ? true : undefined}>
                  <i />
                  {e}
                </span>
              )),
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
