import { type Ref, useState } from "react";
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
  const navOn = page === "Workflow" ? "Projects" : page;
  return (
    <div className={styles.board} ref={ref} role="group" aria-label={BOARD.label}>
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
            <small>ADMIN</small>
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
          <div>
            <em className={styles.lb}>BRIEFING</em>
            <h3>{BOARD.brief}</h3>
            <p>{BOARD.briefSub}</p>
            <span className={styles.btns}>
              <button type="button" className={styles.btn} onClick={() => setPage("Projects")}>New project</button>
              <button type="button" className={styles.btn2} onClick={() => setPage("Chats")}>Start a chat</button>
            </span>
          </div>
        </div>
        <div className={styles.projects}>
          {BOARD.projects.map((p) => (
            <div key={p.name} className={styles.proj}>
              <b>{p.name}</b>
              <em>{p.done} TASKS DONE</em>
            </div>
          ))}
        </div>
        <div className={styles.list}>
          <em className={styles.lb}>RUNNING NOW</em>
          <ol className={styles.rows}>
            {BOARD.rows.map((r, i) => (
              <li key={r.name} className={styles.row} ref={(el) => collect("row", i, el)}>
                <span className={styles.dot} ref={(el) => collect("dot", i, el)} />
                <span className={styles.co}>
                  <strong>{r.name}</strong>
                  <span>{r.meta}</span>
                </span>
                <span className={styles.chips}>
                  <span className={`${styles.chip} ${styles[r.tone]}`}>{r.status}</span>
                </span>
                {/* counts up from 0 as the rows appear */}
                <span className={styles.score} ref={(el) => collect("score", i, el)}>
                  0<small>%</small>
                </span>
              </li>
            ))}
          </ol>
        </div>
        </div>
      </div>
    </div>
  );
}
