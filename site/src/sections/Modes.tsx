import { useState } from "react";
import { Reveal, cx } from "../motion/index";

/*
 * Team modes: you decide how hard Milo throws AI at a job. Three presets plus two limits.
 * The picture on the right redraws as you change them: big glowing orbs are top-end AIs
 * (Opus, GPT-5, Gemini Pro), small dots are light, cheap ones (Haiku, GPT-5 mini, free local),
 * and a ringed orb is the one top AI that checks everyone's work.
 */
const MODES = [
  { k: "rush", icon: "⚡", name: "Fast & premium", line: "Lots of top AIs at once", desc: "For the big launch that has to be great by tomorrow. Milo runs several top-end AIs side by side.", big: 6, small: 0, audit: false, speed: 95, quality: 95, cost: 90 },
  { k: "craft", icon: "◆", name: "Best quality, no rush", line: "A few top AIs, careful", desc: "For work that has to be right but not today. Fewer top AIs take turns and review each other.", big: 2, small: 0, audit: true, speed: 35, quality: 98, cost: 45 },
  { k: "swarm", icon: "◎", name: "Fast & cheap", line: "A swarm + one top checker", desc: "For lots of simple work. A swarm of light, cheap AIs does it fast, and one top AI checks everything.", big: 0, small: 14, audit: true, speed: 90, quality: 78, cost: 20 },
] as const;

export default function Modes() {
  const [mode, setMode] = useState<(typeof MODES)[number]["k"]>("swarm");
  const [cap, setCap] = useState(12);
  const [spend, setSpend] = useState(5);
  const m = MODES.find((x) => x.k === mode)!;
  const big = Math.min(m.big, cap), small = Math.max(0, Math.min(m.small, cap - (m.audit ? 1 : 0) - big));
  const workers = [...Array(big).fill("big"), ...Array(small).fill("small")] as string[];

  return (
    <section className="section modes" id="modes">
      <div className="section-head">
        <Reveal as="p" effect="fade-up" className="t-tab eyebrow">[You set the limits]</Reveal>
        <h2 className="t-h1"><Reveal as="span" effect="mask" delay={80}><span>Fast, perfect or cheap — you choose</span></Reveal></h2>
        <Reveal as="p" effect="fade-up" delay={220} className="t-body2 muted">
          Tell Milo how much to throw at each job. Pick a mode, cap how many helpers it can use and how much it can spend. Change it any time, per project or per task.
        </Reveal>
      </div>
      <Reveal effect="fade-up" className="md-wrap">
        <div className="md-left">
          {MODES.map((x) => (
            <button key={x.k} className={cx("md-mode", mode === x.k && "on")} onClick={() => setMode(x.k)}>
              <span className="md-ico">{x.icon}</span>
              <span className="md-txt"><b>{x.name}</b><small>{x.line}</small></span>
            </button>
          ))}
          <div className="md-limits">
            <label><span>Most helpers at once <b>{cap}</b></span><input type="range" min={2} max={20} value={cap} onChange={(e) => setCap(+e.target.value)} /></label>
            <label><span>Most it can spend per job <b>${spend}</b></span><input type="range" min={1} max={50} value={spend} onChange={(e) => setSpend(+e.target.value)} /></label>
            <p className="md-note">Free local AIs cost nothing. Milo stops and asks before going over your limit.</p>
          </div>
        </div>
        <div className="md-right">
          <p className="md-desc">{m.desc}</p>
          <div className={cx("md-viz", `is-${m.k}`)} key={m.k + cap}>
            <div className="md-job">Your job</div>
            <div className="md-team">
              {workers.map((w, i) => <i key={i} className={w} style={{ "--i": i }} />)}
            </div>
            {m.audit && <div className="md-audit"><i /><span>{m.k === "craft" ? "Reviews each other" : "1 top AI checks it all"}</span></div>}
          </div>
          <div className="md-stats">
            {[["Speed", m.speed], ["Quality", m.quality], ["Cost", m.cost]].map(([l, v]) => (
              <div key={l as string}><span>{l}</span><div className="md-bar"><i style={{ width: `${v}%` }} /></div></div>
            ))}
          </div>
          <p className="md-legend"><span><i className="big" /> Top AI (Opus, GPT-5, Gemini Pro)</span><span><i className="small" /> Light AI (Haiku, GPT-5 mini, free local)</span></p>
        </div>
      </Reveal>
    </section>
  );
}
