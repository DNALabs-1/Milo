import { useState } from "react";
import { FEATURES, LANGUAGES } from "../content";
import styles from "./Features.module.css";
import { SectionHead } from "./SectionHead";

/** Everything inside Milo, in four groups you can flip between, then the languages it speaks */
export function Features() {
  const [g, setG] = useState(0);
  const group = FEATURES.groups[g];
  return (
    <section className={styles.features} id="features">
      <div className="wrap">
        <SectionHead lines={[FEATURES.title]} sub={FEATURES.sub} />
        <div className={styles.tabs} role="tablist" aria-label="Feature groups">
          {FEATURES.groups.map((x, i) => (
            <button key={x.k} type="button" role="tab" aria-selected={i === g} aria-controls="feat-panel" id={`feat-${i}`} className={i === g ? `${styles.tab} ${styles.on}` : styles.tab} onClick={() => setG(i)}>
              <span className={styles.tn}>{String(i + 1).padStart(2, "0")}</span>
              {x.k}
            </button>
          ))}
        </div>
        <div className={styles.grid} role="tabpanel" id="feat-panel" aria-labelledby={`feat-${g}`} key={g}>
          {group.items.map(([t, d], i) => (
            <article key={t} className={styles.card} data-glow style={{ animationDelay: `${i * 60}ms` }}>
              <i className={styles.dot} aria-hidden="true" />
              <h3>{t}</h3>
              <p>{d}</p>
            </article>
          ))}
        </div>
        <div className={styles.langs} id="languages">
          <div className={styles.langHead}>
            <h3>Speaks your language.</h3>
            <p>Milo answers, talks, listens and shows every screen in {LANGUAGES.length} languages. Pick yours on the first screen or in Settings.</p>
          </div>
          <ul className={styles.langList} aria-label={`${LANGUAGES.length} languages`}>
            {LANGUAGES.map((l) => (
              <li key={l}>
                {l}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
