import { CONNECT_ROWS } from "../data/content";
import { Reveal } from "../motion/index";

/* Connections: two rows of the AIs and tools Milo plugs into, drifting in opposite directions. */
export default function Connect() {
  return (
    <section className="section connect" id="connections">
      <div className="section-head">
        <Reveal as="p" effect="fade-up" className="t-tab eyebrow">[Connections]</Reveal>
        <h2 className="t-h1">
          <Reveal as="span" effect="mask" delay={80}><span>Plugs into the tools you already use</span></Reveal>
        </h2>
        <Reveal as="p" effect="fade-up" delay={220} className="t-body2 muted">
          Connect Higgsfield for video, Tripo for 3D, Notion for docs — or any tool with an MCP server. One click, and every AI on your team can use it.
        </Reveal>
      </div>
      <Reveal effect="fade-up" className="cn-rows">
        {CONNECT_ROWS.map((row, r) => (
          <div className={`cn-row ${r ? "rev" : ""}`} key={r}>
            <div className="cn-track">
              {[0, 1].map((copy) => row.map((x) => (
                <div className="cn-tile" key={copy + x.name} aria-hidden={copy === 1 || undefined} style={{ "--c1": x.c1, "--c2": x.c2 }}>
                  <span className="cn-ico">{x.mark}</span>
                  <span className="cn-txt"><b>{x.name}</b><small>{x.what}</small></span>
                  <span className="cn-ok">Connected</span>
                </div>
              )))}
            </div>
          </div>
        ))}
      </Reveal>
    </section>
  );
}
