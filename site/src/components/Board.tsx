import { type Ref, useEffect, useState } from "react";
import { DemoPage } from "./DemoPages";
import { BOARD } from "../content";
import styles from "./Board.module.css";
import { ThemeBar } from "./ThemeBar";

/** per row: the row, its status dot and its score (whose first child is the number's text node) */
export type RowPart = "row" | "dot" | "score";

type Props = {
  ref: Ref<HTMLDivElement>;
  /** hands each row's elements to the meadow loop */
  collect: (part: RowPart, i: number, el: HTMLElement | null) => void;
};

/* the app's own sidebar icons (line icons, 24 × 24) */
const NAV_ICONS: Record<string, string> = {
  Home: "M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  Chats: "M5 5h14v10H9l-4 4z",
  Projects: "M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z",
  "Think Tank": "M12 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM6 14a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM18 14a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 10v2M9 16l2-3M15 16l-2-3",
  Workers: "M5 7h14M5 12h14M5 17h9",
  Reports: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  Usage: "M5 20V10M10 20V4M15 20v-7M20 20H4",
  Playbook: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z",
  Settings: "M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1",
};

function NavIcon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={NAV_ICONS[name]} />
    </svg>
  );
}

/** The dashboard the swarm builds: a static picture of the real Milo app (role="img") */
export function Board({ ref, collect }: Props) {
  const [page, setPage] = useState("Home");
  const [look, setLook] = useState<{ style: string; mode: string }>({ style: "classic", mode: "night" });
  useEffect(() => {
    const on = (e: Event) => setLook((e as CustomEvent<{ style: string; mode: string }>).detail);
    addEventListener("milo-look", on);
    return () => removeEventListener("milo-look", on);
  }, []);
  const navOn = page === "Workflow" ? "Projects" : page;
  const [helper, setHelper] = useState(false);
  const tip: Record<string, [string, string]> = {
    Home: ["What needs me today?", "Just one thing: approve the launch post for your store. Everything else is running. The listings swarm is about halfway done."],
    Chats: ["Turn this chat into a project", "Done. I made “Candle store launch” with 5 steps, and put a swarm of 6 on the product listings."],
    Projects: ["Which project is closest to done?", "Online store: 3 of 5 steps done. It’s waiting on your OK for the launch post."],
    Workflow: ["Add a step that checks every listing", "Added “Check every listing” after the listings swarm, run by Codex. Want me to start it?"],
    "Think Tank": ["Should I do this idea?", "The panel says yes, start small: one van for 30 days. I can turn the game plan into a project."],
    Workers: ["What’s running right now?", "4 helpers on your listings, 1 on customer emails and Codex on the booking page."],
    Reports: ["Summarize today’s report", "14 orders, 2 candles running low, 6 listings updated and 9 replies ready to send."],
    Usage: ["Which AI did the most work?", "Claude Code did 62% of the runs this month. Free local AI handled the bulk email replies."],
    Playbook: ["Which AI should write listings?", "Claude Code: it hands off 96% of the time. Codex is best for the booking page code."],
    Settings: ["How do I continue on my Mac?", "Turn on Sync for the project, then on your Mac press Continue here in Sync & devices."],
  };
  return (
    <div className={styles.board} ref={ref} role="group" aria-label={BOARD.label} data-look={look.style} data-mode={look.mode}>
      <div className={styles.chrome}>
        <span className={styles.lights}>
          <i />
          <i />
          <i />
        </span>
        <span className={styles.win}>Milo · {page}</span>
        <span className={styles.tryIt}>Click around</span>
        <ThemeBar />
      </div>
      <aside className={styles.sb}>
        <div className={styles.brand}>
          <span className={styles.orbSm} />
          <span>
            <b>MILO</b>
            <small>{look.style === "classic" ? "" : "ADMIN"}</small>
          </span>
        </div>
        <nav className={styles.nav}>
          {BOARD.nav.map((label, i) => (
            <button type="button" key={label} className={label === navOn ? `${styles.item} ${styles.on}` : styles.item} onClick={() => setPage(label)} data-i={i}>
              <NavIcon name={label} />
              {label}
            </button>
          ))}
        </nav>
        <span className={styles.newBtn}>New project</span>
      </aside>
      <div className={styles.mn}>
        <div className={styles.ask}>
          <em>READY</em>
          <span>{BOARD.ask}</span>
          <i className={styles.mic}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          </i>
        </div>
        {page !== "Home" && <DemoPage page={page} go={setPage} />}
        <div className={styles.home} style={page === "Home" ? undefined : { display: "none" }}>
          <div className={styles.brief}>
            <span className={styles.orbWrap}>
              <span className={styles.ring} />
              <span className={styles.orb} />
            </span>
            <div className={styles.briefTx}>
              <em className={styles.lb}>BRIEFING</em>
              <h3>{BOARD.brief}</h3>
              <span className={styles.chipsRow}>
                {BOARD.chips.map(([n, l]) => (
                  <span key={l} className={styles.stat}>
                    <b>{n}</b> {l}
                  </span>
                ))}
              </span>
            </div>
            <span className={styles.btns}>
              <button type="button" className={styles.btn} onClick={() => setPage("Projects")}>
                New project
              </button>
              <button type="button" className={styles.btn2} onClick={() => setPage("Chats")}>
                Start a chat
              </button>
            </span>
          </div>
          <div className={styles.cols}>
            <div className={styles.list}>
              <div className={styles.listHead}>
                <em className={styles.lb}>RUNNING NOW</em>
                <button type="button" className={styles.link} onClick={() => setPage("Workers")}>
                  All workers →
                </button>
              </div>
              <ol className={styles.rows}>
                {BOARD.rows.map((r, i) => (
                  <li key={r.name} className={styles.row} ref={(el) => collect("row", i, el)}>
                    <span className={styles.dot} ref={(el) => collect("dot", i, el)} />
                    <span className={styles.co}>
                      <strong>{r.name}</strong>
                      <span>{r.meta}</span>
                    </span>
                    <span className={`${styles.chip} ${styles[r.tone]}`}>{r.status}</span>
                    {/* counts up from 0 as the rows appear */}
                    <span className={styles.score} ref={(el) => collect("score", i, el)}>
                      0<small>%</small>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <div className={styles.side}>
              <div className={`${styles.panel} ${styles.needs}`}>
                <em className={styles.lb}>NEEDS YOU</em>
                <b>{BOARD.needs.title}</b>
                <small>{BOARD.needs.meta}</small>
                <span className={styles.btns}>
                  <button type="button" className={styles.btn} onClick={() => setPage("Workflow")}>
                    Review
                  </button>
                </span>
              </div>
              <div className={styles.panel}>
                <div className={styles.listHead}>
                  <em className={styles.lb}>PROJECTS</em>
                  <button type="button" className={styles.link} onClick={() => setPage("Projects")}>
                    All →
                  </button>
                </div>
                {BOARD.projects.map((p) => (
                  <button type="button" key={p.name} className={styles.proj} onClick={() => setPage("Workflow")}>
                    <span>
                      <b>{p.name}</b>
                      <small>
                        {p.done}/{p.total}
                      </small>
                    </span>
                    <i>
                      <i style={{ width: `${(p.done / p.total) * 100}%` }} />
                    </i>
                  </button>
                ))}
              </div>
              <div className={`${styles.panel} ${styles.routine}`}>
                <em className={styles.lb}>NEXT ROUTINE</em>
                <b>{BOARD.routine.title}</b>
                <small>
                  {BOARD.routine.meta} · {BOARD.routine.next}
                </small>
              </div>
            </div>
          </div>
        </div>
      </div>
      <button type="button" className={styles.miloBtn} onClick={() => setHelper((x) => !x)} aria-label="Ask Milo about this page" aria-expanded={helper}>
        <span className={styles.orb} />
      </button>
      {helper && (
        <div className={styles.helper} role="dialog" aria-label="Milo">
          <em className={styles.lb}>MILO · ON {page.toUpperCase()}</em>
          <span className={styles.hYou}>{(tip[page] || tip.Home)[0]}</span>
          <span className={styles.hMilo}>{(tip[page] || tip.Home)[1]}</span>
          <span className={styles.hIn}>Ask Milo about this page…</span>
        </div>
      )}
    </div>
  );
}
