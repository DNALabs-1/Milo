import { useEffect, useRef, useState } from "react";
import { Reveal, cx, useInView } from "../motion/index";

/*
 * One dial per project: fastest, best quality or cheapest. Turn it and the team below changes to match —
 * real AI names, how many of each, and what that means for time, quality and cost in plain words.
 */
type Chip = { name: string; mark: string; c1: string; c2: string; n?: number; role?: string };
const OPUS: Chip = { name: "Claude Opus", mark: "C", c1: "#ffb48a", c2: "#d9603b" };
const GPT5: Chip = { name: "GPT-5", mark: "G", c1: "#7cf0bf", c2: "#10a37f" };
const GEM: Chip = { name: "Gemini Pro", mark: "✦", c1: "#a9c6ff", c2: "#4b6bff" };
const HAIKU: Chip = { name: "Claude Haiku", mark: "C", c1: "#ffd1b5", c2: "#e98a63" };
const MINI: Chip = { name: "GPT-5 mini", mark: "G", c1: "#b6f5da", c2: "#3dbb8f" };
const LOCAL: Chip = { name: "Free local AI", mark: "★", c1: "#d8ccff", c2: "#7c3aed" };

const MODES = [
  { k: "fast", icon: "⚡", name: "Fastest", sub: "Big launch, needs to be great by tomorrow",
    team: [{ ...OPUS, n: 3 }, { ...GPT5, n: 2 }, { ...GEM, n: 1 }], check: null as Chip | null,
    says: "6 top AIs work on it at the same time.", time: "About 10 min", quality: 5, cost: "$$$" },
  { k: "best", icon: "◆", name: "Best quality", sub: "Has to be right, but there’s no rush",
    team: [{ ...OPUS, n: 1, role: "makes it" }, { ...GPT5, n: 1, role: "checks it" }], check: null,
    says: "2 top AIs take turns and check each other’s work.", time: "About 40 min", quality: 5, cost: "$$" },
  { k: "cheap", icon: "$", name: "Cheapest", sub: "Lots of simple work, done fast",
    team: [{ ...HAIKU, n: 6 }, { ...MINI, n: 4 }, { ...LOCAL, n: 4 }], check: { ...OPUS, role: "checks it all" },
    says: "A swarm of light, cheap AIs does the work. One top AI checks everything.", time: "About 15 min", quality: 4, cost: "¢" },
] as const;

export default function Modes() {
  const [i, setI] = useState(2);
  const [auto, setAuto] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { once: false, threshold: 0.3 });
  useEffect(() => {
    if (!auto || !seen) return;
    const id = setInterval(() => setI((x) => (x + 1) % 3), 4200);
    return () => clearInterval(id);
  }, [auto, seen]);
  const m = MODES[i];

  return (
    <section className="section modes" id="modes">
      <div className="section-head">
        <Reveal as="p" effect="fade-up" className="t-tab eyebrow">[You’re in control]</Reveal>
        <h2 className="t-h1"><Reveal as="span" effect="mask" delay={80}><span>Fastest, best or cheapest — you pick</span></Reveal></h2>
        <Reveal as="p" effect="fade-up" delay={220} className="t-body2 muted">
          Every project has one simple setting. Pick one, and Milo builds the team to match.
        </Reveal>
      </div>

      <Reveal effect="fade-up" className="mx">
        <div ref={box} className="mx-dial" role="tablist" aria-label="How Milo should work">
          <span className="mx-knob" style={{ transform: `translateX(${i * 100}%)` }} />
          {MODES.map((x, k) => (
            <button key={x.k} role="tab" aria-selected={i === k} className={cx("mx-opt", i === k && "on")} onClick={() => { setAuto(false); setI(k); }}>
              <span className="mx-ico">{x.icon}</span>
              <span className="mx-txt"><b>{x.name}</b><small>{x.sub}</small></span>
            </button>
          ))}
        </div>

        <div className="mx-stage" key={m.k}>
          <p className="mx-says">{m.says}</p>
          <div className="mx-team">
            {m.team.map((c, k) => (<>
              {m.k === "best" && k === 1 && <span className="mx-swap" key="swap">⇄</span>}
              <div className="mx-chip" key={c.name + k} style={{ "--c1": c.c1, "--c2": c.c2, "--d": `${k * 90}ms` }}>
                <span className="mx-mark">{c.mark}</span>
                <span className="mx-name"><b>{c.name}</b>{"role" in c && c.role ? <small>{c.role}</small> : <small>{c.n! > 1 ? `${c.n} at once` : "1 helper"}</small>}</span>
                {c.n! > 1 && <span className="mx-x">×{c.n}</span>}
              </div>
            </>))}
          </div>
          {m.check && (
            <div className="mx-check" style={{ "--c1": m.check.c1, "--c2": m.check.c2 }}>
              <span className="mx-line" />
              <div className="mx-chip big"><span className="mx-mark">{m.check.mark}</span><span className="mx-name"><b>{m.check.name}</b><small>{m.check.role}</small></span><span className="mx-badge">✓</span></div>
            </div>
          )}
          <div className="mx-facts">
            <div><small>Time</small><b>{m.time}</b></div>
            <div><small>Quality</small><b className="stars">{"★".repeat(m.quality)}<i>{"★".repeat(5 - m.quality)}</i></b></div>
            <div><small>Cost</small><b>{m.cost}</b></div>
          </div>
        </div>

        <div className="mx-limits">
          <span className="mx-lim">Most helpers at once: <b>12</b></span>
          <span className="mx-lim">Most it can spend per job: <b>$5</b></span>
          <span className="mx-note">Set your own limits. Milo stops and asks before going over.</span>
        </div>
      </Reveal>
    </section>
  );
}
