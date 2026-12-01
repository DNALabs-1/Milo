import { useEffect, useRef, useState } from "react";
import { CheckSmall, Lock, Ring, WindowDots } from "../icons";
import { useSwarm } from "../effects/SwarmProvider";
import { Reveal, cx, reducedMotion, useInView, useScrollProgress } from "../motion/index";

/*
 * The product window is a small scripted "build" that loops while on screen:
 *   log ticks through its steps → the file is typed out → the app assembles as
 *   the matching lines land → the preview is published → cards start moving.
 * The moment the preview goes live, a butterfly is released from the address bar:
 * shipping is what the butterflies on this page stand for.
 * Everything is derived from one clock (ms since the run started), so the three
 * panels can never drift apart. Timings live in DUR and CHAR_MS.
 *
 * Motion: mask reveal (headline), perspective tilt on scroll (window),
 * typing + arc spinner + drag-and-drop inside it.
 */

const STEPS = [
  "Reading your request",
  "Splitting it into jobs",
  "Picking a model for each job",
  "Agents working",
  "Audit agent checking",
  "Handing it back to you",
];

// tone: dim | hi | accent — the three line colours in the design
const CODE = [
  { text: "milo › Cut this week’s video into 5 Shorts", tone: "hi" },
  { text: "", tone: "dim" },
  { text: "plan  YouTube channel · 5 jobs", tone: "dim" },
  { text: "  clip picker      → Claude Opus 5.5", tone: "hi" },
  { text: "  script & titles  → Claude Sonnet 5.5", tone: "hi" },
  { text: "  captions         → Claude Haiku 5.5", tone: "hi" },
  { text: "  thumbnails       → Gemini Pro", tone: "hi" },
  { text: "swarm start  · 12 agents", tone: "accent" },
  { text: "  voice-over       → Qwen3 · local · free", tone: "dim" },
  { text: "  audit agent      → GPT-5", tone: "dim" },
  { text: "  ...", tone: "dim" },
];

const URL = "5 Shorts ready · handed off";

type TaskId = "system" | "research" | "landing" | "setup";

const TASKS: Record<TaskId, { title: string; note: string }> = {
  system: { title: "Thumbnails", note: "Gemini Pro" },
  research: { title: "Captions", note: "Claude Haiku 5.5" },
  landing: { title: "Titles & script", note: "Working now" },
  setup: { title: "Clip picks", note: "Done" },
};

const CHAR_MS = 15; // typing speed
const LINE_PAUSE = 5; // extra "characters" of pause at each line break

const LINE_START: number[] = [];
let CODE_LENGTH = 0;
for (const line of CODE) {
  LINE_START.push(CODE_LENGTH);
  CODE_LENGTH += line.text.length + LINE_PAUSE;
}

// How long each log step stays "in progress". Step 3 lasts as long as the typing.
const DUR = [900, 800, CODE_LENGTH * CHAR_MS, 800, 800, 1500];
const START = DUR.map((_, i) => DUR.slice(0, i).reduce((a, b) => a + b, 0));
const PUBLISHED = START[5] + DUR[5];
const LIVE = 7200; // time the finished app stays on screen
const TOTAL = PUBLISHED + LIVE;
const FADE = 450;

const LINE_GRID = 7; // the "swarm start" line — columns appear when it is typed
const LINE_CARDS = 9; // the audit line — cards appear when it is typed

function useBuildClock(active: boolean, runKey: number) {
  const [elapsed, setElapsed] = useState(reducedMotion() ? PUBLISHED + 5000 : 0);
  const clock = useRef(0);

  useEffect(() => {
    if (reducedMotion()) return;
    clock.current = 0;
    setElapsed(0);
  }, [runKey]);

  useEffect(() => {
    if (!active || reducedMotion()) return;
    let raf = 0;
    let last = performance.now();
    let painted = 0;
    const tick = (now: number) => {
      clock.current += Math.min(64, now - last);
      last = now;
      if (clock.current >= TOTAL) clock.current = 0;
      // the clock runs every frame, but the panels re-render ~30 times a second: plenty for typing
      if (now - painted >= 32) {
        painted = now;
        setElapsed(clock.current);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  return elapsed;
}

export default function Process({ runKey }: { runKey: number }) {
  const swarm = useSwarm();
  const stage = useRef<HTMLDivElement>(null);
  const address = useRef<HTMLDivElement>(null);
  useScrollProgress(stage, { start: 1, end: 0.42 });
  const onScreen = useInView(stage, { once: false, margin: "0px", threshold: 0.2 });
  const t = useBuildClock(onScreen, runKey);

  // ---- everything below is derived from t ----
  const step = t >= PUBLISHED ? 6 : START.filter((s) => t >= s).length - 1;
  const typed = Math.max(0, Math.min(CODE_LENGTH, Math.floor((t - START[2]) / CHAR_MS)));
  const lineDone = (i: number) => typed >= LINE_START[i] + CODE[i].text.length;
  const live = t - PUBLISHED;
  const published = live >= 0;

  // Release = flight: one butterfly leaves the window each time a build is published.
  useEffect(() => {
    if (!published || reducedMotion()) return;
    const bar = address.current!.getBoundingClientRect();
    const top = address.current!.closest(".product")!.getBoundingClientRect().top; // the window's top edge
    if (top < 100 || top > window.innerHeight - 60) return; // that edge is off screen or under the header
    swarm.hatch(bar.left + bar.width / 2, top, { glyphs: URL, puff: 12 });
  }, [published, swarm]);

  const hasApp = t >= START[2];
  const hasColumns = lineDone(LINE_GRID);
  const hasCards = lineDone(LINE_CARDS);
  const hasCounts = t >= START[4];
  const hasTeam = t >= START[5];
  const url = live > 0 ? URL.slice(0, Math.floor(live / 22)) : "";
  const moved1 = live > 2200; // "User research" picked up
  const moved2 = live > 4300; // "Landing page" shipped

  const columns: Array<{ name: string; ids: TaskId[] }> = [
    { name: "Queued", ids: moved1 ? ["system"] : ["system", "research"] },
    { name: "Working", ids: moved2 ? ["research"] : moved1 ? ["landing", "research"] : ["landing"] },
    { name: "Done", ids: moved2 ? ["setup", "landing"] : ["setup"] },
  ];
  const noteFor = (id: TaskId, col: number) => (col === 1 ? "Working now" : col === 2 ? "Done" : TASKS[id].note);
  const justMoved = (id: TaskId, col: number) => (id === "research" && col === 1) || (id === "landing" && col === 2);

  const caretLine = typed >= CODE_LENGTH ? CODE.length - 1 : LINE_START.filter((s) => typed >= s).length - 1;

  return (
    <section className="section process" id="product">
      <div className="section-head" data-swarm-quiet>
        <Reveal as="p" effect="fade-up" className="t-tab eyebrow">[How it works]</Reveal>
        <h2 className="t-h1">
          <Reveal as="span" effect="mask" delay={80}><span>Tell Milo once. It hands out the work.</span></Reveal>
        </h2>
        <Reveal as="p" effect="fade-up" delay={220} className="t-body2 muted">
          Milo splits the job, picks the best model for each part, and sends a swarm at it — while you do something else.
        </Reveal>
      </div>

      <div className="product-stage" ref={stage}>
        <div className={cx("product glass", t > TOTAL - FADE && "is-resetting")}>
          <div className="product-bar">
            <WindowDots />
            <div ref={address} className={cx("product-url", url && "is-live")}>
              <Lock />
              <span>{url || "milo · YouTube channel"}</span>
            </div>
            <span className="product-bar-spacer" />
          </div>

          <div className="product-panels">
            {/* 1 — build log */}
            <div className="panel panel-log">
              <div className="log">
                <p className="panel-label">Milo is working</p>
                <ul className="log-list">
                  {STEPS.map((label, i) => {
                    const state = i < step ? "done" : i === step ? "active" : "todo";
                    return (
                      <li key={label} className={`log-item is-${state}`}>
                        <span className="log-icon">
                          {state === "done" ? <CheckSmall /> : <Ring spinning={state === "active"} />}
                        </span>
                        <span>{label}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="deploy">
                <p className="panel-label">Handoff</p>
                <p className={cx("deploy-url", !url && "is-waiting")}>
                  {url ? `✓ ${url}` : "Waiting for the agents…"}
                </p>
              </div>
            </div>

            {/* 2 — code being written */}
            <div className="panel panel-code">
              <div className="code-head">
                <span className="code-file">plan.md</span>
                <span className="code-lang">6 models</span>
              </div>
              <pre className="code" aria-label="The plan Milo writes">
                {CODE.map((line, i) => {
                  if (typed < LINE_START[i] && t < PUBLISHED) return null;
                  const shown = line.text.slice(0, Math.max(0, typed - LINE_START[i]));
                  return (
                    <span className={`code-line is-${line.tone}`} key={i}>
                      <span className="code-num">{i + 1}</span>
                      {shown}
                      {i === caretLine && step >= 2 && step < 6 && <i className="caret caret-code" />}
                    </span>
                  );
                })}
              </pre>
            </div>

            {/* 3 — the app assembling itself */}
            <div className="panel panel-app">
              <div className="app-head">
                <p className={cx("app-title", hasApp && "is-in")}>YouTube channel</p>
                <span className={cx("app-team", hasTeam && "is-in")}><i /><i /></span>
              </div>
              {!hasApp && <p className="app-empty">Waiting for the plan…</p>}
              <div className="board">
                {hasColumns &&
                  columns.map((col, c) => (
                    <div className="board-col" style={{ "--i": c }} key={col.name}>
                      <p className="board-name">
                        {col.name} {hasCounts && <b>({col.ids.length})</b>}
                      </p>
                      {hasCards &&
                        col.ids.map((id, k) => (
                          <div
                            className={cx("task", justMoved(id, c) && "is-moved")}
                            style={{ "--i": c + k }}
                            key={`${id}-${c}`}
                          >
                            <p className="task-title">{TASKS[id].title}</p>
                            <p className={cx("task-note", c === 1 && "is-active")}>{noteFor(id, c)}</p>
                          </div>
                        ))}
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
        <div className="product-fade" aria-hidden="true" />
      </div>
    </section>
  );
}
