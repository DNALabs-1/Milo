import { useRef } from "react";
import { QUOTE, STATS } from "../data/content";
import { CountUp, Reveal, useScrollProgress } from "../motion/index";

/*
 * Motion: mask reveal (headline), word-by-word emphasis tied to scroll (quote),
 * count-up (numbers).
 */
export default function Impact() {
  const quote = useRef(null);
  useScrollProgress(quote, { start: 0.82, end: 0.3 });
  const words = QUOTE.text.split(" ");

  return (
    <section className="section impact" id="privacy">
      <div className="section-head" data-swarm-quiet>
        <Reveal as="p" effect="fade-up" className="t-tab eyebrow">[Privacy]</Reveal>
        <h2 className="t-h1">
          <Reveal as="span" effect="mask" delay={80}><span>It lives on your devices</span></Reveal>
        </h2>
      </div>

      <div className="impact-row">
        <Reveal effect="fade-up" className="card glass quote">
          <blockquote className="t-quote quote-text" ref={quote} style={{ "--n": words.length }} aria-label={QUOTE.text}>
            {words.map((word, i) => (
              <span key={i} style={{ "--i": i }} aria-hidden="true">{word} </span>
            ))}
          </blockquote>
          <div className="quote-author">
            <Reveal effect="pop" delay={300} className="quote-badge"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
              <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
            </svg></Reveal>
            <div>
              <p className="quote-name">{QUOTE.name}</p>
              <p className="t-body2 muted">{QUOTE.role}</p>
            </div>
          </div>
        </Reveal>

        <div className="stats" data-swarm-quiet>
          {STATS.map((stat, i) => (
            <Reveal effect="fade-up" delay={i * 90} className="stat" key={stat.label}>
              <p className="t-large stat-value">
                <CountUp value={stat.value} decimals={stat.decimals} suffix={stat.suffix} />
              </p>
              <p className="t-body1 muted">{stat.label}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
