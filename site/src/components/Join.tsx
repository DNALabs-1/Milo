import { type RefObject, useEffect, useState } from "react";
import { DOWNLOADS, detect, type Dl } from "../lib/download";
import { JOIN } from "../content";
import { ButtonLink } from "./Button";
import { Orb } from "./Orb";
import styles from "./Join.module.css";

/** "Join" with the orb over it and a soft still glow rising from the bottom */
export function Join(_props: { footer: RefObject<HTMLElement | null> }) {
  const [dl, setDl] = useState<Dl>(DOWNLOADS.other);
  useEffect(() => setDl(detect()), []);

  return (
    <section className={styles.join} id="join">
      <div className={styles.field} aria-hidden="true" />
      <div className={`wrap ${styles.art}`}>
        <h2 className={styles.giant}>
          {JOIN.lines.map((l) => (
            <span key={l} className={styles.ln}>
              <span className={styles.tx}>{l}</span>
            </span>
          ))}
        </h2>
        <Orb className={styles.logo} label={JOIN.logoLabel} />
      </div>
      <div className={styles.cta}>
        <ButtonLink tone="light" href={JOIN.login.href}>
          {JOIN.login.label}
        </ButtonLink>
        <ButtonLink tone="black" href={dl.href}>
          {dl.os === "other" ? JOIN.demo.label : dl.label}
        </ButtonLink>
      </div>
      <div className={styles.dlNote}>
        <p>{dl.steps}</p>
        <p className={styles.dlAlt}>
          Also for <a href={DOWNLOADS.windows.href}>Windows</a> · <a href={DOWNLOADS.mac.href}>Mac</a> · <a href={DOWNLOADS.linux.href}>Linux</a>
        </p>
      </div>
    </section>
  );
}
