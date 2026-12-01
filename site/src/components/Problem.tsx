import { Fragment, useEffect, useRef, useState } from "react";
import { PROBLEM } from "../content";
import { reducedMotion } from "../lib/math";
import { MarkOrange, MarkWhite } from "./Mark";
import styles from "./Problem.module.css";

const LIGHTABLE = PROBLEM.lit.length + PROBLEM.ready.length;
/** the headline lights from when its top passes 85% of the screen, over its height + 35% of the screen */
const LIGHT = { start: 0.85, extra: 0.35 } as const;

export function Problem() {
  const big = useRef<HTMLHeadingElement>(null);
  const [on, setOn] = useState(0);

  useEffect(() => {
    const reduce = reducedMotion();
    const light = () => {
      const r = big.current!.getBoundingClientRect();
      const k = reduce ? 1 : Math.min(1, Math.max(0, (innerHeight * LIGHT.start - r.top) / (r.height + innerHeight * LIGHT.extra)));
      setOn(Math.round(k * LIGHTABLE));
    };
    addEventListener("scroll", light, { passive: true });
    light();
    return () => removeEventListener("scroll", light);
  }, []);

  const words = [
    ...PROBLEM.lit.map((w) => ({ w, kind: "lit" as const })),
    ...PROBLEM.ready.map((w) => ({ w, kind: "ready" as const })),
    ...PROBLEM.asleep.map((w) => ({ w, kind: "asleep" as const })),
  ];
  return (
    <section className={styles.problem} id="problem" aria-label="The problem">
      <div className="wrap">
        <h2 className={styles.big} ref={big}>
          {words.map(({ w, kind }, i) => (
            <Fragment key={i}>
              {i > 0 && " "}
              <span
                className={`${styles.w}${kind === "ready" ? ` ${styles.ready}` : kind === "asleep" ? ` ${styles.asleep}` : ""}`}
                data-on={kind !== "asleep" && i < on ? "" : undefined}
              >
                {w}
                {i === PROBLEM.lit.length - 1 && <MarkOrange className={styles.tileOn} />}
                {i === LIGHTABLE && <MarkWhite className={styles.tileOff} />}
              </span>
            </Fragment>
          ))}
        </h2>
      </div>
    </section>
  );
}
