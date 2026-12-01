import { useEffect, useRef, useState } from "react";
import { CHAPTERS, HOOD_INTRO, type Chapter } from "../hood-content";
import { Diagram } from "./HoodDiagrams";
import { Nav } from "./Nav";
import styles from "./Hood.module.css";

/** fades each block up the first time it scrolls into view */
function useReveal() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const els = root.current!.querySelectorAll<HTMLElement>("[data-rv]");
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      els.forEach((e) => e.setAttribute("data-in", ""));
      return;
    }
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && (e.target.setAttribute("data-in", ""), io.unobserve(e.target))),
      { rootMargin: "0px 0px -12% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return root;
}

function ChapterBlock({ c, n }: { c: Chapter; n: number }) {
  return (
    <section className={styles.ch} id={c.id}>
      <div className={styles.side}>
        <div className={styles.sideIn} data-rv>
          <span className={styles.kicker}>
            {String(n).padStart(2, "0")} · {c.kicker}
          </span>
          <h2>{c.title}</h2>
          <p>{c.lead}</p>
        </div>
      </div>
      <div className={styles.body}>
        {c.diagram && (
          <div className={styles.diagram} data-rv>
            <Diagram kind={c.diagram} />
          </div>
        )}
        <div className={styles.cards}>
          {c.cards.map((k, i) => (
            <article key={k.t} className={styles.card} data-glow data-rv style={{ transitionDelay: `${(i % 2) * 80}ms` }}>
              <h3>
                {k.t}
                {k.soon && <em className={styles.soon}>Coming soon</em>}
              </h3>
              <p>{k.d}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Hood() {
  const root = useReveal();
  const [active, setActive] = useState(CHAPTERS[0].id);
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: "-45% 0px -50% 0px" });
    CHAPTERS.forEach((c) => io.observe(document.getElementById(c.id)!));
    return () => io.disconnect();
  }, []);
  return (
    <div ref={root}>
      <header className={styles.top} id="stage">
        <Nav />
        <div className={`wrap ${styles.topIn}`}>
          <span className={styles.eyebrow}>[ how Milo works ]</span>
          <h1>{HOOD_INTRO.title}</h1>
          <p>{HOOD_INTRO.lead}</p>
          <div className={styles.grille} aria-hidden="true">
            {Array.from({ length: 28 }, (_, i) => (
              <i key={i} style={{ animationDelay: `${(i % 7) * -0.35}s` }} />
            ))}
          </div>
        </div>
      </header>

      <nav className={styles.rail} aria-label="Chapters">
        <div className={`wrap ${styles.railIn}`}>
          {CHAPTERS.map((c, i) => (
            <a key={c.id} href={`#${c.id}`} className={active === c.id ? styles.on : undefined}>
              <b>{String(i + 1).padStart(2, "0")}</b>
              {c.kicker}
            </a>
          ))}
        </div>
      </nav>

      <main className="wrap">
        {CHAPTERS.map((c, i) => (
          <ChapterBlock key={c.id} c={c} n={i + 1} />
        ))}
        <section className={styles.end} data-rv>
          <h2>Ready when you are.</h2>
          <a className={styles.dl} href="/download/milo.zip">
            Download Milo, free for now
          </a>
        </section>
      </main>
    </div>
  );
}
