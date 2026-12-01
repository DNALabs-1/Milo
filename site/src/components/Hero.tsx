import type { Ref } from "react";
import { BRAND, HERO, ROLES, TAGLINE } from "../content";
import { Button, ButtonLink } from "./Button";
import styles from "./Hero.module.css";
import { MarkOrange } from "./Mark";

type Props = {
  ref: Ref<HTMLDivElement>;
  /** the "608" counter: the meadow loop ticks it up */
  litRef: Ref<HTMLElement>;
  onDemo: () => void;
};

export function Hero({ ref, litRef, onDemo }: Props) {
  return (
    <div className={styles.hero} ref={ref}>
      <span className={styles.pill}>
        <i aria-hidden="true" />
        <b ref={litRef} hidden />
        <span className={styles.acro}>
          {HERO.acronym.map((w) => (
            <span key={w}>
              <b>{w[0]}</b>
              {w.slice(1)}
            </span>
          ))}
        </span>
      </span>
      <h1 className={styles.title}>
        <span>Meet</span>
        <MarkOrange className={styles.icon} />
        <span>{BRAND}</span>
      </h1>
      <p className={styles.lead}>
        {TAGLINE[0]}
        <br />
        {TAGLINE[1]}
      </p>
      <div className={styles.ctas}>
        <ButtonLink tone="white" href={HERO.cta.href}>
          {HERO.cta.label}
        </ButtonLink>
        <Button tone="dark" onClick={onDemo}>
          {HERO.demo}
        </Button>
      </div>
      <ul className={styles.roles}>
        {ROLES.map((r, i) => (
          <li key={r} style={{ animationDelay: `${i * 1.2}s` }}>
            <i />
            {r}
          </li>
        ))}
      </ul>
    </div>
  );
}
