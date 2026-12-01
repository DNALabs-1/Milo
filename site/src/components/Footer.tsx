import type { Ref } from "react";
import { BRAND, FOOTER } from "../content";
import { Brand } from "./Brand";
import { ButtonLink } from "./Button";
import styles from "./Footer.module.css";
import { homeHref } from "../lib/href";

export function Footer({ ref }: { ref: Ref<HTMLElement> }) {
  return (
    <footer className={styles.foot} ref={ref}>
      <div className={`wrap ${styles.inner}`}>
        <div className={styles.left}>
          <Brand />
          <h2>
            {FOOTER.title[0]}
            <br />
            {FOOTER.title[1]}
          </h2>
          <p>{FOOTER.text}</p>
          <ButtonLink tone="white" href={FOOTER.cta.href}>
            {FOOTER.cta.label}
          </ButtonLink>
          <small>{FOOTER.copyright}</small>
          <span className={styles.built}>{FOOTER.built}</span>
        </div>
        <div className={styles.cols}>
          {FOOTER.columns.map((col) => (
            <div key={col.title}>
              <h3>{col.title}</h3>
              <ul>
                {col.links.map(([label, href]) => (
                  <li key={label}>
                    <a href={homeHref(href)}>{label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className={styles.wordmark} aria-hidden="true">
        {BRAND}
        {FOOTER.fireflies.map(([left, top, delay], i) => (
          <i key={i} className={styles.ff} style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${delay}s` }} />
        ))}
      </div>
    </footer>
  );
}
