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
  Minis: "M12 12m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M9 10h.01M15 10h.01M9 15c1.5 1.3 4.5 1.3 6 0",
  Hardware: "M7 7h10v10H7zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4",
  Workflows: "M6 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M18 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 7l3 9M16 7l-3 9",
  "Think Tank": "M12 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM6 14a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM18 14a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 10v2M9 16l2-3M15 16l-2-3",
  Workers: "M5 7h14M5 12h14M5 17h9",
  Reports: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  Usage: "M5 20V10M10 20V4M15 20v-7M20 20H4",
  Suggestions: "M4 5h16v11h-7l-5 4v-4H4zM9 9h6M9 12h4",
  Playbook: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z",
  Settings: "M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1",
};

function NavIcon({ name, d }: { name?: string; d?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d ?? NAV_ICONS[name ?? "Home"]} />
    </svg>
  );
}

type SideItem = { id: string; t: string; kind: "chat" | "project"; pinned: boolean; eng: [string, number, string][] };
const START_ITEMS: SideItem[] = [
  { id: "p1", t: "Online store", kind: "project", pinned: true, eng: [["Claude Code", 58, "96 runs · 4.1 h"], ["Free local AI", 24, "40 runs · free"], ["Codex", 18, "30 runs · 1.2 h"]] },
  { id: "c1", t: "Launch plan for the store", kind: "chat", pinned: true, eng: [["Claude Code", 100, "12 messages · 41k tokens"]] },
  { id: "c2", t: "Fix the booking form", kind: "chat", pinned: false, eng: [["Codex", 80, "6 runs · 18 min"], ["Claude Code", 20, "1 run · 3 min"]] },
  { id: "c3", t: "Shorts ideas for this week", kind: "chat", pinned: false, eng: [["Gemini CLI", 100, "4 messages · free tier"]] },
  { id: "c4", t: "Price check on competitors", kind: "chat", pinned: false, eng: [["Grok", 70, "3 runs · $0.21"], ["Gemini CLI", 30, "1 run · free"]] },
  { id: "c5", t: "Roof quote app idea", kind: "chat", pinned: false, eng: [["Claude Code", 50, "8 messages"], ["Grok", 25, "2 runs · $0.09"], ["Gemini CLI", 25, "2 runs · free"]] },
];
const MENU_ICONS = {
  usage: "M5 20V10M10 20V4M15 20v-7M20 20H4",
  pin: "M12 17v5M8 3h8l-1 6 3 4H6l3-4z",
  project: "M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z",
  rename: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  del: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
};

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
  const [collapsed, setCollapsed] = useState(false);
  const [items, setItems] = useState<SideItem[]>(START_ITEMS);
  const [menu, setMenu] = useState<string | null>(null);
  const [report, setReport] = useState<SideItem | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const flash = (t: string) => {
    setNote(t);
    setTimeout(() => setNote(""), 1800);
  };
  const act = (id: string, a: string) => {
    const it = items.find((x) => x.id === id);
    setMenu(null);
    if (!it) return;
    if (a === "usage") setReport(it);
    if (a === "pin") {
      setItems((l) => l.map((x) => (x.id === id ? { ...x, pinned: !x.pinned } : x)));
      flash(it.pinned ? "Unpinned" : "Pinned to the top");
    }
    if (a === "project") flash(`Added “${it.t}” to Online store`);
    if (a === "rename") setRenaming(id);
    if (a === "del") {
      setItems((l) => l.filter((x) => x.id !== id));
      flash(it.kind === "project" ? "Project archived" : "Chat deleted");
    }
  };
  const row = (x: SideItem) => (
    <div key={x.id} className={`${styles.sItem} ${menu === x.id ? styles.sOpen : ""}`}>
      {renaming === x.id ? (
        <input
          className={styles.sRename}
          defaultValue={x.t}
          autoFocus
          aria-label="New name"
          onBlur={(e) => {
            const v = e.currentTarget.value.trim();
            setItems((l) => l.map((y) => (y.id === x.id && v ? { ...y, t: v } : y)));
            setRenaming(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setRenaming(null);
          }}
        />
      ) : (
        <button type="button" className={styles.sLink} onClick={() => setPage(x.kind === "project" ? "Workflow" : "Chats")} title={x.t}>
          {x.kind === "project" && <NavIcon d={MENU_ICONS.project} />}
          <span>{x.t}</span>
        </button>
      )}
      <button type="button" className={styles.sDots} aria-label={`More options for ${x.t}`} aria-expanded={menu === x.id} onClick={() => setMenu(menu === x.id ? null : x.id)}>
        ⋯
      </button>
      {menu === x.id && (
        <div className={styles.sMenu} role="menu">
          {(
            [
              ["usage", "Usage report"],
              ["pin", x.pinned ? "Unpin" : "Pin"],
              ["project", x.kind === "chat" ? "Add to project" : "Open project"],
              ["rename", "Rename"],
              ["del", x.kind === "chat" ? "Delete" : "Archive"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" role="menuitem" className={k === "del" ? styles.sDanger : undefined} onClick={() => (k === "project" && x.kind === "project" ? (setMenu(null), setPage("Workflow")) : act(x.id, k))}>
              <NavIcon d={MENU_ICONS[k]} />
              {l}
            </button>
          ))}
        </div>
      )}
    </div>
  );
  const tip: Record<string, [string, string]> = {
    Home: ["What needs me today?", "Just one thing: approve the launch post for your store. Everything else is running. The listings swarm is about halfway done."],
    Chats: ["Turn this chat into a project", "Done. I made “Candle store launch” with 5 steps, and put a swarm of 6 on the product listings."],
    Projects: ["Which project is closest to done?", "Online store: 3 of 5 steps done. It’s waiting on your OK for the launch post."],
    Workflow: ["Add a step that checks every listing", "Added “Check every listing” after the listings swarm, run by Codex. Want me to start it?"],
    "Think Tank": ["Is the roof quote app worth building?", "The panel scored it 8.1 out of 10: build a 3-week test with 5 roofers first. Want me to turn the game plan into a project?"],
    Suggestions: ["Can I ask for a feature?", "Yes. Write it here and press Send. It goes straight to the people who make Milo."],
    Workers: ["What’s running right now?", "4 helpers on your listings, 1 on customer emails and Codex on the booking page."],
    Reports: ["Summarize today’s report", "14 orders, 2 candles running low, 6 listings updated and 9 replies ready to send."],
    Usage: ["What did I spend this month?", "$6.40 on API keys and $9.80 on the cloud GPU, which is switched off now. Claude Code and Codex ran on your plans, and local AI is free."],
    Playbook: ["Who should answer customer emails?", "Your free local AI. It gets them right first time 93% of the time, almost as often as Claude Code, and costs nothing. Press Apply."],
    Settings: ["Why did the booking page fail?", "Codex hit your plan’s usage limit. It resets in about 2 hours, or I can switch that step to Claude Code now."],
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
      <aside className={collapsed ? `${styles.sb} ${styles.sbCol}` : styles.sb}>
        <div className={styles.brand}>
          <span className={styles.orbSm} />
          <span className={styles.brandTx}>
            <b>MILO</b>
            <small>{look.style === "classic" ? "" : "ADMIN"}</small>
          </span>
          <button type="button" className={styles.sbTog} onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? "Expand the sidebar" : "Hide the sidebar"} title={collapsed ? "Expand" : "Hide sidebar"}>
            <NavIcon d={collapsed ? "M4 4h16v16H4zM9 4v16M13 9l3 3-3 3" : "M4 4h16v16H4zM9 4v16M16 9l-3 3 3 3"} />
          </button>
        </div>
        <button type="button" className={styles.newBtn} onClick={() => setPage("Chats")} title="New chat">
          <NavIcon d="M12 5v14M5 12h14" />
          <span>New chat</span>
        </button>
        <nav className={styles.nav}>
          {BOARD.nav.map((label, i) => (
            <button type="button" key={label} className={label === navOn ? `${styles.item} ${styles.on}` : styles.item} onClick={() => setPage(label)} data-i={i} title={label}>
              <NavIcon name={label} />
              <span>{label}</span>
              {label === "Settings" && <i className={styles.badge}>1</i>}
            </button>
          ))}
        </nav>
        <div className={styles.sList} onMouseLeave={() => setMenu(null)}>
          {items.some((x) => x.pinned) && <em className={styles.lb}>PINNED</em>}
          {items.filter((x) => x.pinned).map(row)}
          <em className={styles.lb}>RECENT CHATS</em>
          {items.filter((x) => !x.pinned).map(row)}
        </div>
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
      {report && (
        <div className={styles.repWrap} onClick={() => setReport(null)}>
          <div className={styles.rep} role="dialog" aria-label={`Usage report for ${report.t}`} onClick={(e) => e.stopPropagation()}>
            <em className={styles.lb}>USAGE REPORT · {report.kind === "chat" ? "CHAT" : "PROJECT"}</em>
            <b className={styles.repT}>{report.t}</b>
            {report.eng.map(([n, v, m]) => (
              <div key={n} className={styles.repRow}>
                <span>
                  <b>{n}</b>
                  <small>{m}</small>
                </span>
                <i>
                  <i style={{ width: `${v}%` }} />
                </i>
                <small>{v}%</small>
              </div>
            ))}
            <button type="button" className={styles.btn2} onClick={() => setReport(null)}>
              Close
            </button>
          </div>
        </div>
      )}
      {note && <div className={styles.note}>{note}</div>}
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
