import { useRef } from "react";
import { CTA, CTA_TILES, FOOTER_LINKS, GITHUB_URL } from "../data/content";
import { PixelFieldCanvas } from "../effects/PixelFieldCanvas";
import { Reveal, Scramble, useScrollProgress } from "../motion/index";
import { InfoTile } from "./VideoTile";

/*
 * Closing call to action + footer share one pixel field that rises behind them.
 * Motion: text scramble (headline), parallax (clips), underline draw (link), staggered footer.
 */
export default function Closing() {
  const tiles = useRef(null);
  useScrollProgress(tiles, { start: 1.1, end: -0.2, name: "--scroll" });

  return (
    <div className="closing">
      <PixelFieldCanvas className="closing-field" />

      <section className="cta">
        <div className="cta-copy" data-swarm-quiet>
          {/* Three pieces so the text never re-wraps while it scrambles:
              the first is its own line, the other two share a line when there is room. */}
          <h2 className="t-large cta-title" aria-label={CTA.title.join(" ")}>
            <Scramble className="cta-line" text={CTA.title[0]} />
            <Scramble text={CTA.title[1]} delay={220} /> <Scramble text={CTA.title[2]} delay={420} />
          </h2>
          <Reveal as="p" effect="fade-up" delay={200} className="t-body1 muted">
            {CTA.line}
          </Reveal>
        </div>

        <div className="cta-tiles" ref={tiles}>
          {CTA_TILES.map((tile, i) => (
            <Reveal effect="pop" delay={i * 110} key={tile.tile.title} className="cta-tile" style={{ "--depth": tile.depth }}>
              <InfoTile tile={tile.tile} w={tile.w} h={tile.h} />
            </Reveal>
          ))}
        </div>

        <Reveal effect="underline" className="cta-link-wrap">
          <a className="t-large cta-link" href="#download">{CTA.link}</a>
        </Reveal>
      </section>

      <footer className="footer">
        <Reveal effect="fade-up" className="footer-card">
          <div className="footer-top">
            <p className="logo">MILO</p>
            <div className="footer-main">
              <div className="footer-about">
                <p className="t-foot">
                  Where all your projects live. One place for all your AIs, running on your own computer — we
                  never have any of your info.
                </p>
                <div className="footer-social">
                  <a href={GITHUB_URL} target="_blank" rel="noreferrer">GitHub ↗</a>
                </div>
              </div>
              <nav className="footer-links" aria-label="Footer">
                {FOOTER_LINKS.map((group, g) => (
                  <ul key={group.title} style={{ "--g": g }}>
                    <li className="footer-heading">{group.title}</li>
                    {group.links.map((link, k) => (
                      <li key={link.label} style={{ "--i": k + 1 }}>
                        <a href={link.href}>{link.label}</a>
                      </li>
                    ))}
                  </ul>
                ))}
              </nav>
            </div>
          </div>
          <div className="footer-bottom t-foot">
            <p>© 2026 Milo · DNA Labs</p>
            <p>Your data stays on your devices</p>
          </div>
        </Reveal>
      </footer>
    </div>
  );
}
