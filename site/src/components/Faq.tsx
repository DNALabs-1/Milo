import { useState } from "react";
import { START } from "../content";
import styles from "./Faq.module.css";
import { SectionHead } from "./SectionHead";

/** questions 1–5 in the left column, 6–10 in the right; any number can be open */
const COLUMNS = [START.items.slice(0, 5), START.items.slice(5)];

function Question({ n, q, a }: { n: number; q: string; a: string }) {
  const [open, setOpen] = useState(false);
  const id = `faq${n}`;
  return (
    <div className={styles.q} data-open={open ? "" : undefined} data-glow>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <span className={styles.num}>{String(n).padStart(2, "0")}</span>
        <span>{q}</span>
        <span className={styles.pm} aria-hidden="true" />
      </button>
      <div className={styles.ans} id={id} role="region" inert={!open}>
        <div>
          <p>{a}</p>
        </div>
      </div>
    </div>
  );
}

export function Faq() {
  return (
    <section className={styles.faq} id="start">
      <div className="wrap">
        <SectionHead lines={[START.title[0]]} sub={START.title[1]} />
        <div className={styles.grid}>
          {COLUMNS.map((col, c) => (
            <div key={c} className={styles.col}>
              {col.map(([q, a], i) => (
                <Question key={q} n={c * 5 + i + 1} q={q} a={a} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
