import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { HOW, type PlanMark } from "../content";
import { fontsLoaded } from "../lib/fonts";
import { reducedMotion } from "../lib/math";
import { ButtonLink } from "./Button";
import { Icon } from "./Icon";
import { MarkGlyph, MarkOrange, MarkWhite } from "./Mark";
import styles from "./Pricing.module.css";
import { SectionHead } from "./SectionHead";

/** reveal timing: tops rise 0.12 s apart; body lines follow from 0.75 s, 0.06 s apart; starts once 35% of the cards
 *  are on screen (or 65% of the screen is cards, where the stacked cards are too tall for 35% to fit) */
const REVEAL = { cardStep: 0.12, bodyStart: 0.75, lineStep: 0.06, threshold: 0.35, screenCap: 0.65 } as const;

const MARKS: Record<PlanMark, typeof MarkGlyph> = { glyph: MarkGlyph, white: MarkWhite, orange: MarkOrange };

type Vars = CSSProperties & Record<`--${string}`, string>;

export function Pricing() {
  const plans = useRef<HTMLDivElement>(null);
  const [armed] = useState(() => !reducedMotion());
  const [inView, setInView] = useState(false);

  // each top waits just below its card: the card's height minus the top's offset (+2 px)
  useLayoutEffect(() => {
    if (!armed || inView) return;
    const measure = () => {
      for (const card of Array.from(plans.current!.children)) {
        const c = card as HTMLElement;
        const top = c.firstElementChild as HTMLElement;
        c.style.setProperty("--dy", c.clientHeight - top.offsetTop + 2 + "px");
      }
    };
    measure();
    let live = true;
    fontsLoaded().then(() => {
      if (live) measure();
    });
    addEventListener("resize", measure);
    return () => {
      live = false;
      removeEventListener("resize", measure);
    };
  }, [armed, inView]);

  useEffect(() => {
    if (!armed) return;
    const io = new IntersectionObserver(
      (es) => {
        const e = es[0];
        const need = Math.min(REVEAL.threshold * e.boundingClientRect.height, REVEAL.screenCap * innerHeight);
        if (e.isIntersecting && e.intersectionRect.height >= need - 1) {
          setInView(true);
          io.disconnect();
        }
      },
      // checked every 5% of the cards
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
    );
    io.observe(plans.current!);
    return () => io.disconnect();
  }, [armed]);

  return (
    <section className={styles.pricing} id="how">
      <div className="wrap">
        <SectionHead lines={[HOW.title]} sub={HOW.sub} />
        <div className={styles.plans} ref={plans} data-armed={armed ? "" : undefined} data-in={inView ? "" : undefined}>
          {HOW.steps.map((plan, i) => {
            const Mark = MARKS[plan.mark];
            const d1 = (j: number): Vars => ({ "--d1": `${REVEAL.bodyStart + i * REVEAL.cardStep + j * REVEAL.lineStep}s` });
            return (
              <article key={plan.name} className={plan.dark ? `${styles.plan} ${styles.dark}` : styles.plan} data-glow>
                <div className={styles.top} style={{ "--d0": `${i * REVEAL.cardStep}s` } as Vars}>
                  <Mark className={styles.mark} />
                  <h3><small className={styles.stepN}>{i + 1}</small>{plan.name}</h3>
                  <p>{plan.blurb}</p>
                </div>
                <div className={styles.body}>
                  <div className={styles.price} style={d1(0)}>
                    <b>{plan.big}</b>
                    <span>{plan.per}</span>
                  </div>
                  <ButtonLink tone={plan.dark ? "white" : "black"} className={styles.cta} style={d1(1)} href={plan.cta.href}>
                    {plan.cta.label}
                  </ButtonLink>
                  <hr className={styles.rule} style={d1(2)} />
                  <span className={styles.inc} style={d1(3)}>
                    {plan.inc}
                  </span>
                  <ul className={styles.feat} style={d1(4)}>
                    {plan.features.map((f) => (
                      <li key={f}>
                        <Icon name="feature" stroke={1.6} />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
