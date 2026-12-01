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
  Higgsfield: { mark: "H", c1: "#f5f5f5", c2: "#6b6b75", label: "Higgsfield plug-in" },
  Tripo: { mark: "T", c1: "#fde68a", c2: "#f59e0b", label: "Tripo 3D plug-in" },
};
const brand = (ai: string) => BRAND[ai] || (/free/i.test(ai) ? BRAND.free : BRAND.Claude);
const HELPERS = [3, 2, 4, 3, 2];

type Variant = 0 | 1 | 2; // 0 use Milo's team · 1 pick my own AIs · 2 Think Tank first
const CHOICES = ["Use Milo’s team", "Pick my own AIs", "Think Tank first"];
const ALT: Record<string, string> = { Claude: "ChatGPT", ChatGPT: "Claude", Gemini: "Higgsfield", Higgsfield: "Gemini", Grok: "Claude", Codex: "Claude", Tripo: "Gemini" };

function timeline(prompt: string, variant: Variant) {
  const plan = planFor(prompt);
  const steps: Step[] = [...plan.steps, { title: "Check the work", ai: "ChatGPT", doing: "Double-checking everything…", out: "Quality check ✓" }];
  const TYPE = Math.min(1800, prompt.length * 26);
  const THINK = TYPE + 900;
  const REPLY = THINK + 300;
  const PICK = REPLY + 1300;
  const TANK = variant === 2 ? 4200 : 0; // the panel reviews the plan before anyone starts
  const OWN = variant === 1 ? 1700 : 0; // you swap one AI before the team starts
  const CARD = PICK + 400 + TANK;
  const jobs = steps.map((_, i) => {
    if (i < 4) { const start = CARD + 500 + OWN + i * 450; return { show: CARD + i * 220, start, end: start + 2600 + i * 500 }; }
    return { show: CARD + 4 * 220, start: 0, end: 0 };
  });
  const lastEnd = Math.max(...jobs.slice(0, 4).map((j) => j.end));
  jobs[4].start = lastEnd + 200; jobs[4].end = lastEnd + 1700;
  const DONE = jobs[4].end + 300;
  const TOTAL = DONE + 6500;
  if (variant === 1) steps[3] = { ...steps[3], ai: ALT[steps[3].ai] || "Claude", mine: true } as Step & { mine?: boolean };
  return { plan, steps, TYPE, THINK, REPLY, PICK, CARD, TANK, OWN, jobs, DONE, TOTAL, helpers: plan.helpers, variant, was: plan.steps[3].ai };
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

const MODES = [
  { k: "ask", n: "1", t: "Say what you want", d: "Milo suggests a team", url: "" },
  { k: "pick", n: "2", t: "Milo builds it for you", d: "Best AI for every step", url: "Milo · building your workflow", src: "/demos/flow/?auto=1", secs: 22.9 },
  { k: "build", n: "3", t: "Or build your own", d: "Drag, drop, connect", url: "Milo · your workflow", src: "/demos/flow/", secs: 22.9 },
] as const;
type Mode = (typeof MODES)[number]["k"];

export default function Process({ runKey, prompt }: { runKey: number; prompt?: string }) {
  const [mode, setMode] = useState<Mode>("ask");
  const [auto, setAuto] = useState(true);
  useEffect(() => { if (runKey) setMode("ask"); }, [runKey]);
  const swarm = useSwarm();
  const ask = (prompt || PROMPTS[0]).replace(/…$/, "");
  const [variant, setVariant] = useState<Variant>(() => (Number(new URLSearchParams(location.search).get("film")) % 3) as Variant);
  const [loopKey, setLoopKey] = useState(0);
  const tl = useMemo(() => timeline(ask, variant), [ask, variant]);
  const stage = useRef<HTMLDivElement>(null);
  useScrollProgress(stage, { start: 1, end: 0.42 });
  const onScreen = useInView(stage, { once: false, margin: "0px", threshold: 0.2 });
  const t = useClock(onScreen && mode === "ask", runKey * 100 + loopKey, tl.TOTAL, tl.DONE + 1000);
  // Auto-play the three steps in turn while on screen, until the visitor picks one themselves.
  useEffect(() => {
    if (!auto || !onScreen || mode === "ask") return;
    const m = MODES.find((x) => x.k === mode)!;
    const id = setTimeout(() => { if (mode === "build") { setVariant((v) => ((v + 1) % 3) as Variant); setLoopKey((k) => k + 1); } setMode(mode === "pick" ? "build" : "ask"); }, ("secs" in m ? m.secs : 14) * 1000);
    return () => clearTimeout(id);
  }, [auto, onScreen, mode]);
  useEffect(() => { if (auto && mode === "ask" && t > tl.TOTAL - 700) setMode("pick"); }, [auto, mode, t, tl.TOTAL]);
  const cur = MODES.find((x) => x.k === mode)!;
  const done = t >= tl.DONE;
  const lastT = useRef(0);
  useEffect(() => { lastT.current = 0; }, [loopKey]);
  useEffect(() => { if (t < lastT.current - 1000) setVariant((v) => ((v + 1) % 3) as Variant); lastT.current = t; }, [t]);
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

      <div className="hw-steps" role="tablist" aria-label="How Milo works">
        {MODES.map((m) => (
          <button key={m.k} role="tab" aria-selected={mode === m.k} className={cx("hw-step", mode === m.k && "on")} onClick={() => { setAuto(false); setMode(m.k); }}>
            <span className="hw-n">{m.n}</span>
            <span className="hw-t"><b>{m.t}</b><small>{m.d}</small></span>
            {auto && mode === m.k && <i className="hw-prog" style={{ animationDuration: `${"secs" in m ? m.secs : tl.TOTAL / 1000}s` }} />}
          </button>
        ))}
      </div>

      <div className={cx("product-stage", mode !== "ask" && "is-demo")} ref={stage}>
        {mode !== "ask" && "src" in cur ? (
          <div className="product glass pw">
            <div className="product-bar"><WindowDots /><div className="product-url is-live"><Lock /><span>{cur.url}</span></div><span className="product-bar-spacer" /></div>
            <div className="hw-demo"><iframe key={cur.k} src={cur.src} title={cur.t} loading="lazy" /></div>
          </div>
        ) : (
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
                    Here’s the team I’d suggest — {tl.steps.length} jobs, {tl.helpers} helpers. How do you want to go?
                    <div className="pw-modeline">◎ Fast &amp; cheap · up to 12 helpers · $5 cap</div>
                    <div className="pw-choice">
                      {CHOICES.map((c, i) => (
                        <span key={c} className={cx("pw-pill", i === 0 && "on", i === 2 && "tank", t >= tl.PICK - 500 && i === variant && "aim", t >= tl.PICK && i === variant && "pressed")}>
                          {t >= tl.PICK && i === variant ? "✓ " + c : c}
                        </span>
                      ))}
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
              {tl.variant === 2 && t >= tl.PICK && t < tl.CARD && (
                <div className="pw-tank">
                  <p className="pw-tank-head"><b>Think Tank</b> · 3 AIs pressure-test the plan first</p>
                  {[["Claude", "Strong", "Good plan. Add Spanish captions too."], ["ChatGPT", "Promising", "Post at 6 pm for the most views."], ["Gemini", "Risky", "Thumbnails need a face to get clicks."]].map(([who, v, note], i) => t >= tl.PICK + 500 + i * 650 && (
                    <div className={cx("pw-verdict", `v${i}`)} key={who} style={{ "--c1": brand(who).c1, "--c2": brand(who).c2 }}>
                      <span className="pw-ai">{brand(who).mark}</span>
                      <div><b>{who}</b><small>{note}</small></div>
                      <em>{v}</em>
                    </div>
                  ))}
                  {t >= tl.PICK + 2700 && <p className="pw-agree">✓ The panel agrees — Milo updated the team with 2 changes</p>}
                </div>
              )}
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
                      {tl.variant === 1 && i === 3 && t >= tl.CARD + 200 && t < tl.CARD + tl.OWN && (
                        <div className="pw-picker">
                          <small>Pick the AI for this job</small>
                          {[tl.was, s.ai, "Free AI on your PC"].map((o, k) => <span key={o} className={cx(k === 1 && t >= tl.CARD + 900 && "on")}>{k === 0 ? `${o} · Milo’s pick` : o}</span>)}
                        </div>
                      )}
                      {"mine" in s && t >= tl.CARD + tl.OWN && <span className="pw-mine">Your pick</span>}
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
        )}
        <div className="product-fade" aria-hidden="true" />
      </div>
    </section>
  );
}
