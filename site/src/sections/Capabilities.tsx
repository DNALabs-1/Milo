import type { PointerEvent } from "react";
import { CAPABILITIES } from "../data/content";
import { useSwarm } from "../effects/SwarmProvider";
import { Reveal } from "../motion/index";

/*
 * Motion: mask reveal (headline), 3D flip reveal (cards),
 * pointer tilt + light that follows the cursor (hover).
 * Swarm: butterflies circle the card you hover.
 */
export default function Capabilities() {
  const swarm = useSwarm();

  const tilt = (e: PointerEvent<HTMLElement>) => {
    const card = e.currentTarget;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    card.style.setProperty("--rx", `${(0.5 - y) * 9}deg`);
    card.style.setProperty("--ry", `${(x - 0.5) * 11}deg`);
    card.style.setProperty("--mx", `${x * 100}%`);
    card.style.setProperty("--my", `${y * 100}%`);
  };
  const enter = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    swarm.attract(r.left + r.width / 2, r.top + r.height / 2, { ring: 270, strength: 1.3 });
  };
  const leave = (e: PointerEvent<HTMLElement>) => {
    e.currentTarget.style.setProperty("--rx", "0deg");
    e.currentTarget.style.setProperty("--ry", "0deg");
    swarm.release();
  };

  return (
    <section className="section capabilities" id="features">
      <div className="section-head" data-swarm-quiet>
        <Reveal as="p" effect="fade-up" className="t-tab eyebrow">[Inside Milo]</Reveal>
        <h2 className="t-h1">
          <Reveal as="span" effect="mask" delay={80}><span>Everything in one place</span></Reveal>
        </h2>
        <Reveal as="p" effect="fade-up" delay={220} className="t-body2 muted">
          Every AI you use, the repos that power your workflows, and tabs you build yourself.
        </Reveal>
      </div>

      <div className="cards-3">
        {CAPABILITIES.map((item, i) => (
          <Reveal effect="flip" delay={i * 130} className="cap-slot" key={item.title}>
            <article className="card glass cap" onPointerMove={tilt} onPointerEnter={enter} onPointerLeave={leave}>
              <h3 className="t-h2">{item.title}</h3>
              <div className="cap-body">
                <p className="t-body2 muted">{item.text}</p>
                <a className="btn btn-light" href={item.href}>{item.cta}</a>
              </div>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
