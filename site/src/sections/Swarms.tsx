import { useRef, useState } from "react";
import { SWARMS } from "../data/content";
import { Reveal, cx, useInView } from "../motion/index";

/*
 * Teams: a live board you can switch between four kinds of business, then four projects
 * written as cards — each with its team, the AI on every job and how many helpers it runs.
 */
const BRAND = (model: string) =>
  /higgsfield/i.test(model) ? { mark: "H", c1: "#f5f5f5", c2: "#6b6b75", who: "Higgsfield" }
  : /tripo/i.test(model) ? { mark: "T", c1: "#fde68a", c2: "#f59e0b", who: "Tripo" }
  : /opus|sonnet|haiku|claude/i.test(model) ? { mark: "C", c1: "#ff9a62", c2: "#d9603b", who: "Claude" }
  : /gpt|codex|chatgpt/i.test(model) ? { mark: "G", c1: "#5ee0a8", c2: "#10a37f", who: "ChatGPT" }
  : /gemini/i.test(model) ? { mark: "✦", c1: "#8ab4ff", c2: "#4b6bff", who: "Gemini" }
  : /grok/i.test(model) ? { mark: "X", c1: "#cfd3dc", c2: "#5d6270", who: "Grok" }
  : { mark: "★", c1: "#c4b5fd", c2: "#7c3aed", who: "Free AI" };
const ICONS: Record<string, string> = { "YouTube channel": "▶", "My business": "◆", "Online store": "▣", "My game": "◈" };
const HUES: Record<string, [string, string]> = { "YouTube channel": ["#ff6b6b", "#c2185b"], "My business": ["#60a5fa", "#4461ff"], "Online store": ["#4ade80", "#0d9488"], "My game": ["#c084fc", "#7c3aed"] };
const PROGRESS = [72, 100, 64, 38];

export default function Swarms() {
  const wrap = useRef<HTMLDivElement>(null);
  const near = useInView(wrap, { once: true, margin: "400px", threshold: 0 });
  const [loaded, setLoaded] = useState(false);
  const tabs = [{ key: "store", label: "Online store" }, { key: "app", label: "App launch" }, { key: "game", label: "Game studio" }, { key: "biz", label: "Local business" }];
  const [tab, setTab] = useState("store");

  const total = SWARMS.reduce((a, p) => a + p.roles.reduce((b, r) => b + r.n, 0), 0);
  const jobs = SWARMS.reduce((a, p) => a + p.roles.length, 0);

  return (
    <section className="section swarms" id="swarms">
      <div className="section-head">
        <Reveal as="p" effect="fade-up" className="t-tab eyebrow">[Teams]</Reveal>
        <h2 className="t-h1">
          <Reveal as="span" effect="mask" delay={80}><span>A team of AI helpers for every project</span></Reveal>
        </h2>
        <Reveal as="p" effect="fade-up" delay={220} className="t-body2 muted">
          Every project gets its own team — the one Milo suggests, or one you build yourself. Watch every helper work; they only stop to check with you when something needs your OK.
        </Reveal>
      </div>

      <Reveal effect="fade-up" className="board-embed">
        <div className="bd-tabs" role="tablist" aria-label="Example teams">
          {tabs.map((x) => (
            <button key={x.key} role="tab" aria-selected={tab === x.key} className={cx("bd-tab", tab === x.key && "on")} onClick={() => { setLoaded(false); setTab(x.key); }}>{x.label}</button>
          ))}
        </div>
        <div ref={wrap} className="board-shell">
          <div className={loaded ? "board-frame is-loaded" : "board-frame"}>
            {near && <iframe key={tab} src={`/board/?s=${tab}`} title={`A Milo team at work: ${tabs.find((x) => x.key === tab)!.label}`} loading="lazy" onLoad={() => setLoaded(true)} />}
          </div>
        </div>
      </Reveal>

      <Reveal as="p" effect="fade-up" className="t-tab swarm-total">
        <i /> {SWARMS.length} projects · {jobs} jobs · {total} helpers working
      </Reveal>

      <div className="pc-grid">
        {SWARMS.map((p, i) => {
          const [h1, h2] = HUES[p.name] || ["#8aa2ff", "#4461ff"];
          const helpers = p.roles.reduce((a, r) => a + r.n, 0);
          const ais = [...new Map(p.roles.map((r) => { const b = BRAND(r.model); return [b.who, b]; })).values()];
          const pct = PROGRESS[i % PROGRESS.length];
          return (
            <Reveal effect="fade-up" delay={i * 110} className="pc" key={p.name} style={{ "--h1": h1, "--h2": h2 }}>
              <div className="pc-head">
                <span className="pc-ico">{ICONS[p.name] || "●"}</span>
                <div className="pc-title"><b>{p.name}</b><small><i className={pct < 100 ? "on" : ""} />{p.status}</small></div>
                <div className="pc-ring" style={{ "--p": pct }}><span>{pct}%</span></div>
              </div>
              <div className="pc-meta">
                <div className="pc-avs">{ais.map((b) => <span key={b.who} title={b.who} style={{ "--c1": b.c1, "--c2": b.c2 }}>{b.mark}</span>)}</div>
                <span>{p.roles.length} jobs · {helpers} helpers</span>
              </div>
              <ul className="pc-roles">
                {p.roles.map((r) => { const b = BRAND(r.model); return (
                  <li key={r.role} style={{ "--c1": b.c1, "--c2": b.c2 }}>
                    <span className="pc-dot">{b.mark}</span>
                    <span className="pc-role"><b>{r.role}</b><small>{r.model}{r.free ? " · free" : ""}</small></span>
                    <span className="pc-n"><i style={{ width: `${Math.min(100, r.n * 20)}%` }} />×{r.n}</span>
                  </li>
                ); })}
              </ul>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
