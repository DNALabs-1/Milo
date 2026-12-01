import { PILLARS } from "../content";
import styles from "./Pillars.module.css";
import { SectionHead } from "./SectionHead";

/* one small living picture per pillar, in the live theme colours */
function Pic({ k }: { k: string }) {
  if (k === "brain")
    return (
      <svg viewBox="0 0 120 70" className={styles.pic} aria-hidden="true">
        <path d="M10 35H40M40 35L70 15M40 35L70 55M70 15H105M70 55H105" className={styles.wire} />
        {[
          [10, 35],
          [40, 35],
          [70, 15],
          [70, 55],
          [105, 15],
          [105, 55],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="5" className={styles.node} style={{ animationDelay: `${i * 0.35}s` }} />
        ))}
      </svg>
    );
  if (k === "team")
    return (
      <svg viewBox="0 0 120 70" className={styles.pic} aria-hidden="true">
        <circle cx="60" cy="35" r="9" className={styles.core} />
        <g className={styles.spin}>
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (i / 5) * Math.PI * 2;
            return <circle key={i} cx={60 + Math.cos(a) * 26} cy={35 + Math.sin(a) * 26} r="4.5" className={styles.node} style={{ animationDelay: `${i * 0.3}s` }} />;
          })}
        </g>
        <circle cx="60" cy="35" r="26" className={styles.ring} />
      </svg>
    );
  if (k === "agent")
    return (
      <svg viewBox="0 0 120 70" className={styles.pic} aria-hidden="true">
        <rect x="44" y="6" width="32" height="58" rx="7" className={styles.ring} />
        <circle cx="60" cy="30" r="7" className={styles.core} />
        <circle cx="60" cy="30" r="7" className={styles.ping} />
        <path d="M52 48h16M55 54h10" className={styles.wire} />
      </svg>
    );
  return (
    <svg viewBox="0 0 120 70" className={styles.pic} aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={30 + i * 3} y={48 - i * 12} width={60 - i * 6} height="9" rx="3" className={styles.layer} style={{ animationDelay: `${i * 0.4}s` }} />
      ))}
    </svg>
  );
}

/** Why it's worth the setup: workflow brain, multi-agent coordinator, personal agent, one-stop program */
export function Pillars() {
  return (
    <section className={styles.pillars} id="why">
      <div className="wrap">
        <SectionHead lines={[PILLARS.title]} sub={PILLARS.sub} />
        <div className={styles.grid}>
          {PILLARS.items.map((p, i) => (
            <article key={p.k} className={styles.card} data-glow>
              <span className={styles.n}>{String(i + 1).padStart(2, "0")}</span>
              <Pic k={p.k} />
              <h3>{p.t}</h3>
              <p>{p.d}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
