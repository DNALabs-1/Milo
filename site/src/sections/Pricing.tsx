import { NODE_URL, PLANS, WEB_APP_URL } from "../data/content";
import { Check } from "../icons";
import { GlyphRoll, Reveal, cx } from "../motion/index";

/*
 * Motion: mask reveal (headline), split slide — the two plans arrive from
 * opposite sides, rolling digits (prices), drawn checks, light sweep (paid plan).
 */
export default function Pricing() {
  return (
    <section className="section pricing" id="download">
      <div className="section-head" data-swarm-quiet>
        <Reveal as="p" effect="fade-up" className="t-tab eyebrow">[Download]</Reveal>
        <h2 className="t-h1">
          <Reveal as="span" effect="mask" delay={80}><span>Free for now</span></Reveal>
        </h2>
        <Reveal as="p" effect="fade-up" delay={260} className="t-body2 muted">
          Milo is free while we’re getting started. Download, open, done — no sign-up, no credit card.
        </Reveal>
      </div>

      <div className="plans">
        {PLANS.map((plan, i) => (
          <Reveal
            effect={i === 0 ? "from-left" : "from-right"}
            className={cx("card plan", plan.featured ? "plan-featured" : "glass")}
            key={plan.title}
          >
            <h3 className="t-h2">{plan.title}</h3>
            <div className="plan-body">
              <div className="plan-price">
                <p className="plan-amount">
                  <GlyphRoll className="t-large" text={plan.price} />
                  <span className="t-h2 plan-per">{plan.per}</span>
                </p>
                <a className="btn btn-light" href={plan.href} download>{plan.cta}</a>
              </div>
              <div className="plan-details">
                <p className="t-body2">{plan.note}</p>
                <ul className="plan-list">
                  {plan.features.map((feature, k) => (
                    <li className="t-body2" style={{ "--i": k }} key={feature}>
                      <span className="plan-check"><Check /></span>
                      {feature}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            {plan.featured && <span className="sweep" aria-hidden="true" />}
          </Reveal>
        ))}
      </div>

      <Reveal effect="fade-up" className="node-note t-body2" data-swarm-quiet>
        <p>
          Milo needs one free helper program called <b>Node.js</b>. Don’t have it? <a href={NODE_URL} target="_blank" rel="noreferrer">Download it free here</a> — it takes 2 minutes. On Windows, Milo can install it for you.
        </p>
        <p className="muted">
          On your phone? <a href={WEB_APP_URL}>Open the phone app</a> and scan the code shown on your computer.
        </p>
      </Reveal>
    </section>
  );
}
