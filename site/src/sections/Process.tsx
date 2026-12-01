import { useEffect, useMemo, useRef, useState } from "react";
import { Lock, WindowDots } from "../icons";
import { useSwarm } from "../effects/SwarmProvider";
import { Reveal, cx, reducedMotion, useInView, useScrollProgress } from "../motion/index";
import { PROMPTS } from "../data/content";
import { planFor, type Step } from "../data/planner";

/*
 * How it works, as a friendly little film that loops while it's on screen:
 *   you ask (your own words, typed into the hero) → Milo suggests a team → "Use this team" →
 *   each helper card picks up its job, shows what it's doing and fills its bar → results land
 *   on the right → "All done". Everything comes from one clock, so nothing drifts.
 */

const BRAND: Record<string, { mark: string; c1: string; c2: string; label: string }> = {
  Claude: { mark: "C", c1: "#ff9a62", c2: "#d9603b", label: "Claude" },
  ChatGPT: { mark: "G", c1: "#5ee0a8", c2: "#10a37f", label: "ChatGPT" },
  Codex: { mark: "</>", c1: "#5ee0a8", c2: "#10a37f", label: "Codex" },
  Gemini: { mark: "✦", c1: "#8ab4ff", c2: "#4b6bff", label: "Gemini" },
  Grok: { mark: "X", c1: "#cfd3dc", c2: "#5d6270", label: "Grok" },
  free: { mark: "★", c1: "#c4b5fd", c2: "#7c3aed", label: "Free AI on your PC" },
};
const brand = (ai: string) => BRAND[ai] || (/free/i.test(ai) ? BRAND.free : BRAND.Claude);
const HELPERS = [3, 2, 4, 3, 2];

function timeline(prompt: string) {
  const plan = planFor(prompt);
  const steps: Step[] = [...plan.steps, { title: "Check the work", ai: "ChatGPT", doing: "Double-checking everything…", out: "Quality check ✓" }];
  const TYPE = Math.min(1800, prompt.length * 26);
  const THINK = TYPE + 900;
  const REPLY = THINK + 300;
  const PICK = REPLY + 1300;
  const CARD = PICK + 400;
  const jobs = steps.map((_, i) => {
    if (i < 4) { const start = CARD + 500 + i * 450; return { show: CARD + i * 220, start, end: start + 2600 + i * 500 }; }
    return { show: CARD + 4 * 220, start: 0, end: 0 };
  });
  const lastEnd = Math.max(...jobs.slice(0, 4).map((j) => j.end));
  jobs[4].start = lastEnd + 200; jobs[4].end = lastEnd + 1700;
  const DONE = jobs[4].end + 300;
  const TOTAL = DONE + 6500;
  return { plan, steps, TYPE, THINK, REPLY, PICK, jobs, DONE, TOTAL, helpers: plan.helpers };
}

function useClock(active: boolean, runKey: number, total: number, rest: number) {
  const [t, setT] = useState(reducedMotion() ? rest : 0);
  const clock = useRef(0);
  useEffect(() => { if (reducedMotion()) return; clock.current = 0; setT(0); }, [runKey]);
  useEffect(() => {
    if (!active || reducedMotion()) return;
    let raf = 0, last = performance.now(), painted = 0;
    const tick = (now: number) => {
      clock.current += Math.min(250, now - last); last = now;
      if (clock.current >= total) clock.current = 0;
      if (now - painted >= 33) { painted = now; setT(clock.current); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, total]);
  return t;
}

export default function Process({ runKey, prompt }: { runKey: number; prompt?: string }) {
  const swarm = useSwarm();
  const ask = (prompt || PROMPTS[0]).replace(/…$/, "");
  const tl = useMemo(() => timeline(ask), [ask]);
  const stage = useRef<HTMLDivElement>(null);
  useScrollProgress(stage, { start: 1, end: 0.42 });
  const onScreen = useInView(stage, { once: false, margin: "0px", threshold: 0.2 });
  const t = useClock(onScreen, runKey, tl.TOTAL, tl.DONE + 1000);
  const done = t >= tl.DONE;
  useEffect(() => { if (done) swarm.hatch(0, 0); }, [done, swarm]);

  const typed = ask.slice(0, Math.floor((t / Math.max(1, tl.TYPE)) * ask.length));
  const progress = (i: number) => { const j = tl.jobs[i]; return t <= j.start ? 0 : t >= j.end ? 1 : (t - j.start) / (j.end - j.start); };
  const working = tl.jobs.filter((_, i) => progress(i) > 0 && progress(i) < 1).length;
  const finished = tl.jobs.filter((_, i) => progress(i) >= 1).length;
  const helpersNow = tl.jobs.reduce((a, _, i) => a + (progress(i) > 0 && progress(i) < 1 ? HELPERS[i] : 0), 0);
  const fade = t > tl.TOTAL - 450;

  return (
    <section className="section process" id="product">
      <div className="section-head">
        <Reveal as="p" effect="fade-up" className="t-tab eyebrow">[How it works]</Reveal>
        <h2 className="t-h1">
          <Reveal as="span" effect="mask" delay={80}><span>Say what you want. Milo builds the team.</span></Reveal>
        </h2>
        <Reveal as="p" effect="fade-up" delay={220} className="t-body2 muted">
          Milo suggests a team of AIs for the job — or design your own. Every project and every task is yours to change.
        </Reveal>
      </div>

      <div className="product-stage" ref={stage}>
        <div className={cx("product glass pw", fade && "is-resetting")}>
          <div className="product-bar">
            <WindowDots />
            <div className={cx("product-url", done && "is-live")}>
              <Lock />
              <span>{done ? `${tl.plan.project} · ${tl.plan.done}` : `Milo · ${tl.plan.project}`}</span>
            </div>
            <span className="product-bar-spacer" />
          </div>

          <div className="pw-panels">
            {/* 1 — the conversation */}
            <div className="pw-chat">
              <p className="pw-label">Chat</p>
              <div className="pw-bubble me">{typed || <i className="caret" />}{t < tl.TYPE && typed && <i className="caret" />}</div>
              {t >= tl.TYPE && t < tl.THINK && <div className="pw-bubble milo"><span className="pw-orb" /> <span className="pw-dots"><i /><i /><i /></span></div>}
              {t >= tl.REPLY && (
                <div className="pw-bubble milo in">
                  <span className="pw-orb" />
                  <div>
                    Here’s the team I’d use — {tl.steps.length} jobs, {tl.helpers} helpers. Want to change anyone?
                    <div className="pw-choice">
                      <span className={cx("pw-pill on", t >= tl.PICK && "pressed")}>{t >= tl.PICK ? "✓ Team picked" : "Use this team"}</span>
                      <span className="pw-pill">Customize</span>
                    </div>
                  </div>
                </div>
              )}
              {done && (
                <div className="pw-bubble milo in done">
                  <span className="pw-orb" />
                  <div><b>All done.</b> {tl.plan.done.charAt(0).toUpperCase() + tl.plan.done.slice(1)} — it’s all in your project folder.</div>
                </div>
              )}
            </div>

            {/* 2 — the team at work */}
            <div className="pw-team">
              <div className="pw-team-head">
                <p className="pw-label">Your team</p>
                <span className={cx("pw-live", working > 0 && "on")}>{working > 0 ? `● ${helpersNow} helpers working` : finished === tl.steps.length ? "✓ Finished" : "Ready"}</span>
              </div>
              {t < tl.REPLY && <p className="pw-empty">Milo is picking the right AI for each job…</p>}
              <div className="pw-cards">
                {tl.steps.map((s, i) => {
                  if (t < tl.jobs[i].show) return null;
                  const p = progress(i);
                  const b = brand(s.ai);
                  const st = p >= 1 ? "done" : p > 0 ? "work" : "wait";
                  return (
                    <div className={cx("pw-card", `is-${st}`, i === 4 && "wide")} key={s.title} style={{ "--c1": b.c1, "--c2": b.c2 }}>
                      <div className="pw-card-top">
                        <span className="pw-ai">{b.mark}</span>
                        <div className="pw-card-txt">
                          <b>{s.title}</b>
                          <small>{b.label} · {HELPERS[i]} helper{HELPERS[i] > 1 ? "s" : ""}</small>
                        </div>
                        <span className={cx("pw-state", st)}>{st === "done" ? "Done" : st === "work" ? "Working" : "Up next"}</span>
                      </div>
                      <div className="pw-bar"><i style={{ width: `${Math.round(p * 100)}%` }} /></div>
                      <p className="pw-doing">{st === "done" ? `Made: ${s.out}` : st === "work" ? s.doing : "Waiting for its turn"}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3 — what came back */}
            <div className="pw-results">
              <p className="pw-label">Results</p>
              {finished === 0 && <p className="pw-empty">Results show up here as each helper finishes.</p>}
              <div className="pw-files">
                {tl.steps.map((s, i) => progress(i) >= 1 && (
                  <div className="pw-file" key={s.title} style={{ "--c1": brand(s.ai).c1, "--c2": brand(s.ai).c2 }}>
                    <span className="pw-file-ico" />
                    <div><b>{s.out}</b><small>from {brand(s.ai).label}</small></div>
                  </div>
                ))}
              </div>
              {done && <div className="pw-celebrate">✓ {tl.plan.done}</div>}
            </div>
          </div>
        </div>
        <div className="product-fade" aria-hidden="true" />
      </div>
    </section>
  );
}
