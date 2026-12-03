import { type RefObject, useEffect, useRef, useState } from "react";
import { DOWNLOADS, detect, type Dl } from "../lib/download";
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
  const [dl, setDl] = useState<Dl>(DOWNLOADS.other);
  useEffect(() => setDl(detect()), []);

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
        <ButtonLink tone="black" href={dl.href}>
          {dl.os === "other" ? JOIN.demo.label : dl.label}
        </ButtonLink>
      </div>
      <div className={styles.dlNote}>
        <p>{dl.steps}</p>
        <p className={styles.dlAlt}>
          Also for <a href={DOWNLOADS.windows.href}>Windows</a> · <a href={DOWNLOADS.mac.href}>Mac</a> · <a href={DOWNLOADS.other.href}>other computers (zip)</a>
        </p>
      </div>
    </section>
  );
}
