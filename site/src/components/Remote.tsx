import { REMOTE } from "../content";
import styles from "./Remote.module.css";
import { SectionHead } from "./SectionHead";

/** Milo runs on your main computer; your phone talks to it through the encrypted connector. */
export function Remote() {
  return (
    <section className={styles.remote} id="remote">
      <div className="wrap">
        <SectionHead lines={[REMOTE.title[0]]} sub={REMOTE.title[1]} />
        <div className={styles.pair}>
          <article className={`${styles.card} ${styles.dark}`}>
            <svg className={styles.ico} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <rect x="3" y="4" width="18" height="12" rx="2" />
              <path d="M8 20h8M12 16v4" />
            </svg>
            <h3>{REMOTE.cards[0].k}</h3>
            <p>{REMOTE.cards[0].t}</p>
          </article>
          <div className={styles.link} aria-hidden="true">
            <span className={styles.lock}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="5" y="11" width="14" height="9" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              </svg>
            </span>
            <i />
            <i />
            <i />
          </div>
          <article className={styles.card}>
            <svg className={styles.ico} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
              <path d="M11 18.5h2" />
            </svg>
            <h3>{REMOTE.cards[1].k}</h3>
            <p>{REMOTE.cards[1].t}</p>
          </article>
        </div>
      </div>
    </section>
  );
}
