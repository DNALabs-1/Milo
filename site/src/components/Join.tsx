import { type RefObject, useEffect, useRef } from "react";
import { JOIN } from "../content";
import { createCodeField } from "../lib/codeField";
import { fontsLoaded } from "../lib/fonts";
import { reducedMotion } from "../lib/math";
import { ButtonLink } from "./Button";
import { Orb } from "./Orb";
import styles from "./Join.module.css";

/** "Join Glowfly" with the spinning metal mark over it and the ASCII field rising from the bottom */
export function Join({ footer }: { footer: RefObject<HTMLElement | null> }) {
  const field = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const reduce = reducedMotion();
    const f = createCodeField(field.current!, footer.current!, reduce);
    let live = true;
    fontsLoaded().then(() => {
      if (live) f.redraw();
    });
    return () => {
      live = false;
      f.dispose();
    };
  }, [footer]);

  return (
    <section className={styles.join} id="join">
      <canvas className={styles.field} ref={field} aria-hidden="true" />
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
        <ButtonLink tone="black" href={JOIN.demo.href}>
          {JOIN.demo.label}
        </ButtonLink>
      </div>
    </section>
  );
}
