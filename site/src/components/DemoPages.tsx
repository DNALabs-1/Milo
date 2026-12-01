import { useEffect, useState } from "react";
import s from "./DemoPages.module.css";

/* The other screens of the Milo showcase: each mirrors the real app's page of the same name. */
type Go = (p: string) => void;

const Pill = ({ t, tone = "done" }: { t: string; tone?: "run" | "chk" | "done" | "q" | "bad" }) => <span className={`${s.pill} ${s[tone]}`}>{t}</span>;
const Lb = ({ children }: { children: string }) => <em className={s.lb}>{children}</em>;

function Chats() {
  const chats = [
    ["Launch plan for the store", "Claude Code · 2 min ago"],
    ["Fix the booking form", "Codex · 1 h ago"],
    ["Shorts ideas for this week", "Gemini · yesterday"],
    ["Price check on competitors", "Grok · 2 days ago"],
  ];
  const [sel, setSel] = useState(0);
  const convo: [string, string][][] = [
    [["you", "Help me plan the launch of my candle store. I want it live in two weeks."], ["ai", "Here’s a two-week plan:\n1. Week 1: photos, 40 product listings, shipping setup\n2. Week 2: launch posts, email list, soft launch to friends\n\nWant me to turn this into a project with a workflow? I can put a swarm on the listings."], ["you", "Yes, make it a project."]],
    [["you", "The booking form won’t send on iPhone."], ["ai", "Found it: the date field uses a format Safari rejects. I fixed it in booking.js and tested it on a phone-sized screen. Want me to push the fix?"]],
    [["you", "Give me 10 Shorts ideas from this week’s long video."], ["ai", "Here are 10, ranked by how strong the first 3 seconds are. The top 3 are ready to script."]],
    [["you", "How do my prices compare to the top 5 competitors?"], ["ai", "You’re 8% under on average. Your two best sellers have room to go up $4."]],
  ];
  return (
    <div className={s.split}>
      <div className={s.listPane}>
        <span className={s.btnFull}>New chat</span>
        <Lb>CHATS</Lb>
        {chats.map(([t, m], i) => (
          <button type="button" key={t} className={i === sel ? `${s.chatItem} ${s.on}` : s.chatItem} onClick={() => setSel(i)}>
            <b>{t}</b>
            <small>{m}</small>
          </button>
        ))}
      </div>
      <div className={s.convo}>
        <div className={s.msgs}>
          {convo[sel].map(([who, text], i) => (
            <div key={i} className={who === "you" ? s.you : s.ai}>
              {text}
            </div>
          ))}
        </div>
        <div className={s.compose}>
          <span>Message {chats[sel][1].split(" · ")[0]}</span>
          <i>Send</i>
        </div>
      </div>
    </div>
  );
}

function Projects({ go }: { go: Go }) {
  const list = [
    ["Online store", "3/5", "1 NEEDS A LOOK"],
    ["YouTube channel", "2/4", ""],
    ["Booking site", "1/3", ""],
    ["New game", "0/6", "THINK TANK DONE"],
  ];
  return (
    <div className={s.col}>
      <div className={s.head}>
        <h3>Projects</h3>
        <span className={s.btn}>New project</span>
      </div>
      <div className={s.cards}>
        {list.map(([n, d, x]) => (
          <button type="button" key={n} className={s.card} onClick={() => go("Workflow")}>
            <b>{n}</b>
            <small>
              {d} TASKS DONE{x && <em> · {x}</em>}
            </small>
            <span className={s.bar}>
              <i style={{ width: `${(Number(d[0]) / Number(d[2])) * 100}%` }} />
            </span>
          </button>
        ))}
      </div>
      <p className={s.hint}>Click a project to open its workflow.</p>
    </div>
  );
}

function Workflow({ go }: { go: Go }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT((x) => (x + 1) % 12), 700);
    return () => clearInterval(id);
  }, []);
  const pieces = [0, 1, 2, 3, 4, 5].map((i) => (t > i + 2 ? "pass" : t > i ? "run" : "idle"));
  return (
    <div className={s.col}>
      <div className={s.head}>
        <button type="button" className={s.back} onClick={() => go("Projects")}>
          ← All projects
        </button>
        <h3>Online store</h3>
      </div>
      <div className={s.tabs}>
        {["Workflow", "Steps list", "Routines", "Handoffs", "Runs", "GitHub", "Sync"].map((x, i) => (
          <span key={x} className={i === 0 ? `${s.tab} ${s.on}` : s.tab}>
            {x}
          </span>
        ))}
      </div>
      <div className={s.flow}>
        <svg className={s.wires} viewBox="0 0 600 220" preserveAspectRatio="none" aria-hidden="true">
          <path d="M150 110 C 175 110, 175 60, 200 60" />
          <path d="M150 110 C 175 110, 175 160, 200 160" />
          <path d="M350 60 C 375 60, 375 110, 400 110" />
          <path d="M350 160 C 375 160, 375 110, 400 110" />
        </svg>
        <div className={s.node} style={{ left: "2%", top: "38%" }}>
          <b>Read new orders</b>
          <small>Claude Code</small>
          <Pill t="DONE" />
        </div>
        <div className={`${s.node} ${s.swarm}`} style={{ left: "34%", top: "8%" }}>
          <b>Write product listings</b>
          <small>Swarm · 6 helpers</small>
          <span className={s.dots}>
            {pieces.map((p, i) => (
              <i key={i} className={s[p]} />
            ))}
          </span>
          <Pill t={t < 8 ? "HELPERS WORKING" : t < 10 ? "CHECKING" : "DONE"} tone={t < 10 ? "run" : "done"} />
        </div>
        <div className={s.node} style={{ left: "34%", top: "60%" }}>
          <b>Answer customers</b>
          <small>Free local AI</small>
          <Pill t="RUNNING" tone="run" />
        </div>
        <div className={`${s.node} ${s.you}`} style={{ left: "67%", top: "38%" }}>
          <b>You approve</b>
          <small>Waits for your OK</small>
          <Pill t="NEEDS YOUR OK" tone="chk" />
        </div>
      </div>
    </div>
  );
}

function ThinkTank() {
  const panel = [
    ["Claude", "Worth exploring", "done", "Strong demand in Tampa. Start with one van and mobile booking."],
    ["ChatGPT", "Interesting", "run", "Margins are good, but rain days hurt. Add a covered option."],
    ["Gemini", "Worth exploring", "done", "Partner with 2 apartment complexes for steady weekly work."],
  ] as const;
  return (
    <div className={s.col}>
      <div className={s.head}>
        <h3>Think Tank</h3>
        <span className={s.btn2}>New idea</span>
      </div>
      <div className={s.report}>
        <Lb>BOTTOM LINE</Lb>
        <p className={s.big}>Mobile car detailing in Tampa: worth a small test. Run one van for 30 days before buying a second.</p>
        <Lb>WHAT EACH AI SAID DIFFERENTLY</Lb>
        <div className={s.three}>
          {panel.map(([n, v, tone, d]) => (
            <div key={n} className={s.mini}>
              <b>{n}</b>
              <Pill t={v.toUpperCase()} tone={tone} />
              <small>{d}</small>
            </div>
          ))}
        </div>
        <Lb>WHAT THEY ALL AGREED ON</Lb>
        <ul className={s.agreed}>
          <li>Start small: one van, one neighbourhood</li>
          <li>Online booking from day one</li>
          <li>Track cost per job for the first month</li>
        </ul>
      </div>
    </div>
  );
}

function Workers() {
  const lines = ["Reading 01_tasks/cards/T3.md", "Writing out/p4.md", "Checking the size chart", "Saved out/p4.md"];
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((x) => (x + 1) % (lines.length + 2)), 900);
    return () => clearInterval(id);
  }, [lines.length]);
  const runs = [
    ["Online store · T3 helper p4: Listing 4", "Claude Haiku", "run"],
    ["Online store · T3 helper p5: Listing 5", "Claude Haiku", "run"],
    ["Online store · T4 Answer customers", "Free local AI", "run"],
    ["Booking site · T2 Build the booking page", "Codex", "run"],
    ["YouTube channel · T1 Find trending topics", "Grok", "done"],
  ] as const;
  return (
    <div className={s.col}>
      <div className={s.head}>
        <h3>Workers</h3>
        <small className={s.sub}>4 running · 1 queued</small>
      </div>
      <div className={s.table}>
        {runs.map(([t, e, tone]) => (
          <div key={t} className={s.tr}>
            <span>{t}</span>
            <small>{e}</small>
            <Pill t={tone === "run" ? "RUNNING" : "DONE"} tone={tone} />
          </div>
        ))}
      </div>
      <div className={s.log}>
        {lines.slice(0, n).map((l) => (
          <div key={l}>› {l}</div>
        ))}
        <span className={s.caret}>▍</span>
      </div>
    </div>
  );
}

function Reports() {
  const list = [
    ["Daily store report", "Online store · today 7:31 AM", "14 orders, 2 low-stock items, 6 listings updated, 9 replies sent."],
    ["THINK-TANK.md", "New game · yesterday", "Verdict: worth exploring. Game plan in 4 steps, 3 risks."],
    ["Weekly Shorts summary", "YouTube channel · Monday", "5 Shorts posted. Best one: 41k views. Next week’s 3 ideas are ready."],
  ];
  const [sel, setSel] = useState(0);
  return (
    <div className={s.split}>
      <div className={s.listPane}>
        <Lb>REPORTS</Lb>
        {list.map(([t, m], i) => (
          <button type="button" key={t} className={i === sel ? `${s.chatItem} ${s.on}` : s.chatItem} onClick={() => setSel(i)}>
            <b>{t}</b>
            <small>{m}</small>
          </button>
        ))}
      </div>
      <div className={s.convo}>
        <div className={s.report}>
          <Lb>{list[sel][1].toUpperCase()}</Lb>
          <p className={s.big}>{list[sel][0]}</p>
          <p>{list[sel][2]}</p>
          <Pill t="CHECKED BY A TOP AI" />
        </div>
      </div>
    </div>
  );
}

function Usage() {
  const rows = [
    ["Claude Code", 62],
    ["Codex", 21],
    ["Gemini", 9],
    ["Free local AI", 8],
  ] as const;
  return (
    <div className={s.col}>
      <div className={s.head}>
        <h3>Usage</h3>
        <small className={s.sub}>This month</small>
      </div>
      <div className={s.three}>
        {[
          ["Tasks run", "312"],
          ["Hours saved", "~41"],
          ["Spent", "$18.40"],
        ].map(([k, v]) => (
          <div key={k} className={s.mini}>
            <small>{k}</small>
            <b className={s.num}>{v}</b>
          </div>
        ))}
      </div>
      <div className={s.report}>
        <Lb>WHO DID THE WORK</Lb>
        {rows.map(([n, v]) => (
          <div key={n} className={s.usage}>
            <span>{n}</span>
            <span className={s.bar}>
              <i style={{ width: `${v}%` }} />
            </span>
            <small>{v}%</small>
          </div>
        ))}
      </div>
    </div>
  );
}

function Playbook() {
  const e = [
    ["Claude Code", 96, "148 runs · avg 3 min"],
    ["Codex", 91, "66 runs · avg 5 min"],
    ["Gemini", 88, "29 runs · avg 2 min"],
    ["Free local AI", 84, "69 runs · avg 1 min"],
  ] as const;
  return (
    <div className={s.col}>
      <div className={s.head}>
        <h3>Playbook</h3>
        <small className={s.sub}>What’s working</small>
      </div>
      <div className={s.cards}>
        {e.map(([n, r, m]) => (
          <div key={n} className={s.card}>
            <b>{n}</b>
            <b className={s.num}>
              {r}% <small>HANDED OFF</small>
            </b>
            <span className={s.bar}>
              <i style={{ width: `${r}%` }} />
            </span>
            <small>{m}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

function Settings() {
  const [tab, setTab] = useState(1);
  const tabs = ["Engines", "Sync & devices", "Connections", "Appearance"];
  return (
    <div className={s.col}>
      <div className={s.head}>
        <h3>Settings</h3>
      </div>
      <div className={s.tabs}>
        {tabs.map((x, i) => (
          <button type="button" key={x} className={i === tab ? `${s.tab} ${s.on}` : s.tab} onClick={() => setTab(i)}>
            {x}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <div className={s.report}>
          {[
            ["Claude Code", "Signed in"],
            ["Codex", "Signed in"],
            ["Gemini CLI", "Signed in"],
            ["Antigravity", "Signed in"],
            ["Free local AI (Qwen3)", "Running on your graphics card"],
          ].map(([n, v]) => (
            <div key={n} className={s.tr}>
              <span>{n}</span>
              <small>{v}</small>
              <Pill t="✓ READY" />
            </div>
          ))}
        </div>
      )}
      {tab === 1 && (
        <div className={s.report}>
          <Lb>THIS COMPUTER</Lb>
          <p>Studio PC</p>
          <Lb>GOOGLE DRIVE FOLDER</Lb>
          <p className={s.mono}>✓ SYNCING TO My Drive/Milo Sync</p>
          <Lb>CONTINUE A PROJECT HERE</Lb>
          <div className={s.tr}>
            <span>Online store · 3/5 steps done</span>
            <small>Checkpoint 2 min ago from MacBook</small>
            <span className={s.btn}>Continue here</span>
          </div>
        </div>
      )}
      {tab === 2 && (
        <div className={s.report}>
          {[
            ["Higgsfield", "Video & images"],
            ["Tripo 3D", "3D models"],
            ["Notion", "Your docs"],
            ["Any MCP tool", "Paste its address"],
          ].map(([n, v]) => (
            <div key={n} className={s.tr}>
              <span>{n}</span>
              <small>{v}</small>
              <Pill t="CONNECTED" />
            </div>
          ))}
        </div>
      )}
      {tab === 3 && (
        <div className={s.report}>
          <Lb>STYLE</Lb>
          <p>Milo (the operator look) or Classic (clean, like ChatGPT and Claude), with Day and Night mode.</p>
          <Lb>COLOR THEME</Lb>
          <p>Use the theme dots at the top of this window to try them.</p>
        </div>
      )}
    </div>
  );
}

export function DemoPage({ page, go }: { page: string; go: Go }) {
  return (
    <div className={s.page} key={page}>
      {page === "Chats" && <Chats />}
      {page === "Projects" && <Projects go={go} />}
      {page === "Workflow" && <Workflow go={go} />}
      {page === "Think Tank" && <ThinkTank />}
      {page === "Workers" && <Workers />}
      {page === "Reports" && <Reports />}
      {page === "Usage" && <Usage />}
      {page === "Playbook" && <Playbook />}
      {page === "Settings" && <Settings />}
    </div>
  );
}
