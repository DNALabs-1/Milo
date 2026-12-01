import { useRef, useState } from "react";
import { SWARMS } from "../data/content";
import { Reveal, useInView } from "../motion/index";

/*
 * Swarms: a live agent board (the Atelier Agents board, re-skinned as a Milo online-store
 * project, served from /board/) and, under it, four projects with the roles Milo hands out
 * and the model on each role. No cards — just type on the dark page.
 */
export default function Swarms() {
  const wrap = useRef<HTMLDivElement>(null);
  const near = useInView(wrap, { once: true, margin: "400px", threshold: 0 });
  const [loaded, setLoaded] = useState(false);

  const total = SWARMS.reduce((a, p) => a + p.roles.reduce((b, r) => b + r.n, 0), 0);
  const jobs = SWARMS.reduce((a, p) => a + p.roles.length, 0);

  return (
    <section className="section swarms" id="swarms">
      <div className="section-head" data-swarm-quiet>
        <Reveal as="p" effect="fade-up" className="t-tab eyebrow">[Swarms]</Reveal>
        <h2 className="t-h1">
          <Reveal as="span" effect="mask" delay={80}><span>A swarm on every project</span></Reveal>
        </h2>
        <Reveal as="p" effect="fade-up" delay={220} className="t-body2 muted">
          Each project gets its own team. Every job has a role, a model and as many agents as it needs — and a person only steps in when it matters.
        </Reveal>
      </div>

      <Reveal effect="fade-up" className="board-embed">
        <div ref={wrap} className={loaded ? "board-frame is-loaded" : "board-frame"}>
          {near && (
            <iframe
              src="/board/"
              title="A Milo swarm running an online store"
              loading="lazy"
              onLoad={() => setLoaded(true)}
            />
          )}
        </div>
      </Reveal>

      <Reveal as="p" effect="fade-up" className="t-tab swarm-total" data-swarm-quiet>
        <i /> {SWARMS.length} projects · {jobs} jobs · {total} agents working
        <a className="swarm-full" href="/board/" target="_blank" rel="noreferrer">Full screen ↗</a>
      </Reveal>

      <div className="swarm-cols" data-swarm-quiet>
        {SWARMS.map((p, i) => (
          <Reveal effect="fade-up" delay={i * 110} className="swarm-col" key={p.name}>
            <p className="swarm-name">{p.name}</p>
            <p className="t-tab swarm-status">{p.status}</p>
            <ul className="swarm-roles">
              {p.roles.map((r, k) => (
                <li key={r.role} style={{ "--k": k }}>
                  <span className="swarm-role">{r.role}</span>
                  <span className="swarm-model">
                    {r.model}
                    {r.free && <em> · free</em>}
                    <b>×{r.n}</b>
                  </span>
                </li>
              ))}
            </ul>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
