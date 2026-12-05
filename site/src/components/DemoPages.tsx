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

function ThinkPanel() {
  const panel = [
    { n: "Claude", sc: 8.5, v: "Strong", tone: "done", r1: "Roofers lose hours on quotes. A 60-second quote from photos is a clear win.", r2: "Grok is right about blurry photos. The app should guide 3 angles before quoting." },
    { n: "ChatGPT", sc: 7.8, v: "Promising", tone: "done", r1: "$49 a month is easy to justify if it wins 1 extra job.", r2: "Agrees with Gemini: start with repair quotes, not full roofs." },
    { n: "Gemini", sc: 8.4, v: "Strong", tone: "done", r1: "Insurance work is the big market. Export a PDF adjusters accept.", r2: "Pricing data is the moat. Learn from every accepted quote." },
    { n: "Grok", sc: 7.6, v: "Risky", tone: "chk", r1: "Phone photos of roofs are often blurry or at bad angles.", r2: "With guided photos and a human check, the risk is fine. Upgraded to Promising." },
  ] as const;
  const [ph, setPh] = useState(0);
  useEffect(() => {
    if (ph >= 3) return;
    const id = setTimeout(() => setPh((x) => x + 1), ph === 0 ? 1400 : 2000);
    return () => clearTimeout(id);
  }, [ph]);
  const rounds = ["Each AI reviews it", "They challenge each other", "They agree on a plan"];
  const [made, setMade] = useState(false);
  return (
    <div className={s.col}>
      <div className={s.head}>
        <h3>Think Tank</h3>
        <button type="button" className={s.btn2} onClick={() => { setPh(0); setMade(false); }}>
          Run it again
        </button>
      </div>
      <div className={s.ttIdea}>
        <Lb>THE IDEA</Lb>
        <p>An app that turns 3 phone photos of a roof into a repair quote in 60 seconds, for roofing contractors. $49 a month.</p>
      </div>
      <div className={s.ttRounds}>
        {rounds.map((r, i) => (
          <span key={r} className={ph > i ? `${s.ttR} ${s.ttDone}` : ph === i ? `${s.ttR} ${s.ttNow}` : s.ttR}>
            <b>{ph > i ? "✓" : i + 1}</b>
            {r}
          </span>
        ))}
      </div>
      <div className={s.ttBody}>
        <div className={s.ttPanel}>
          {panel.map((x) => (
            <div key={x.n} className={s.ttAi}>
              <div className={s.ttTop}>
                <b>{x.n}</b>
                {ph >= 1 ? <Pill t={ph >= 2 && x.n === "Grok" ? "PROMISING" : x.v.toUpperCase()} tone={ph >= 2 && x.n === "Grok" ? "done" : x.tone} /> : <Pill t="READING" tone="run" />}
                <em className={s.ttSc}>{ph >= 1 ? x.sc.toFixed(1) : "–"}</em>
              </div>
              <small>{ph === 0 ? "Reading the idea…" : ph === 1 ? x.r1 : x.r2}</small>
            </div>
          ))}
        </div>
        <div className={ph >= 3 ? `${s.ttOut} ${s.ttShow}` : s.ttOut}>
          <Lb>BOTTOM LINE</Lb>
          <div className={s.ttScore}>
            <b>8.1</b>
            <span>
              <strong>Build a small test</strong>
              <small>4 of 4 AIs agree · high confidence</small>
            </span>
          </div>
          <Lb>GAME PLAN</Lb>
          <ol className={s.ttPlan}>
            <li>Guided photo capture: 3 angles, blur check</li>
            <li>Quote engine for repairs only, from local prices</li>
            <li>PDF quote insurers accept</li>
            <li>3-week test with 5 roofers, then price it</li>
          </ol>
          <Lb>BIGGEST RISK</Lb>
          <p className={s.ttRisk}>Bad photos. Fix: guide the shot, and let the roofer edit every quote.</p>
          <button type="button" className={s.btnFull} onClick={() => setMade(true)}>
            {made ? "✓ Project made: 6 steps, 1 swarm" : "Turn this into a project"}
          </button>
        </div>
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
    ["Online store · T3 helper p4: Listing 4", "Claude Code", "run"],
    ["Online store · T3 helper p5: Listing 5", "Claude Code", "run"],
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

type Pay = "plan" | "free" | "local" | "paid" | "cloud";
const PAYT: Record<Pay, string> = { plan: "YOUR PLAN", free: "FREE TIER", local: "FREE · LOCAL", paid: "PAY PER USE", cloud: "CLOUD GPU" };
const PayTag = ({ p }: { p: Pay }) => <span className={`${s.payTag} ${s["pay_" + p]}`}>{PAYT[p]}</span>;

function Usage() {
  const rows: [string, Pay, number, string, string][] = [
    ["Claude Code", "plan", 168, "Included in your Claude plan", "#5cffe0"],
    ["Codex", "plan", 74, "Included in your ChatGPT plan", "#4cc9f0"],
    ["Local · Qwen 3.5", "local", 61, "Free, no limits", "#b6ff5c"],
    ["Gemini CLI", "free", 52, "Free with Google", "#c3a6ff"],
    ["Groq · Llama", "free", 31, "Free tier", "#ffc46b"],
    ["Grok", "paid", 14, "$3.10", "#ff8a7a"],
    ["DeepSeek", "paid", 7, "$0.42", "#7ce0ff"],
    ["Kimi K2", "paid", 5, "$2.88", "#ff7ac6"],
  ];
  const total = rows.reduce((n, r) => n + r[2], 0);
  const [stopped, setStopped] = useState(true);
  return (
    <div className={`${s.col} ${s.scroll}`} data-lenis-prevent>
      <div className={s.head}>
        <h3>Usage</h3>
        <small className={s.sub}>Last 30 days</small>
      </div>
      <div className={s.four}>
        {[
          ["Runs", String(total)],
          ["Time worked", "31 h"],
          ["Spent on API keys", "$6.40"],
          ["Cloud GPU", "$9.80"],
        ].map(([k, v]) => (
          <div key={k} className={s.mini}>
            <small>{k}</small>
            <b className={s.num}>{v}</b>
          </div>
        ))}
      </div>
      <div className={s.report}>
        <Lb>WHO DID THE WORK</Lb>
        <span className={s.stack}>
          {rows.map(([n, , r, , c]) => (
            <i key={n} style={{ width: `${(r / total) * 100}%`, background: c }} title={n} />
          ))}
        </span>
        <small className={s.note2}>Each colour is one AI’s share of the runs. It’s not a limit or a battery.</small>
        <div className={s.uTable}>
          {rows.map(([n, p, r, cost, c]) => (
            <div key={n} className={s.uRow}>
              <span>
                <i style={{ background: c }} />
                {n}
              </span>
              <PayTag p={p} />
              <small>{r} runs</small>
              <small className={p === "local" || p === "free" ? s.okc : undefined}>{cost}</small>
            </div>
          ))}
        </div>
      </div>
      <div className={s.report}>
        <div className={s.uHead}>
          <Lb>CLOUD GPU</Lb>
          <PayTag p="cloud" />
        </div>
        <div className={s.gpu}>
          <span>
            <b>RunPod · RTX 4090</b>
            {stopped ? <em className={s.okc}> ✓ STOPPED</em> : <em className={s.amber}> ● IN USE</em>}
            <small>$0.69 an hour · 14.2 h this month · used for Kimi K2 swarms</small>
          </span>
          <span className={s.gpuR}>
            <b className={s.num}>$9.80</b>
            <small>TOTAL SPENT</small>
          </span>
          <button type="button" className={s.btn2} onClick={() => setStopped((x) => !x)}>
            {stopped ? "Start it again" : "I stopped it"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Playbook() {
  const jobs: [string, string, number, string, string][] = [
    ["Building & code", "Codex", 94, "6 min", "—"],
    ["Writing", "Claude Code", 96, "2 min", "Local · Qwen 3.5 · 93%"],
    ["Research", "Gemini CLI", 91, "3 min", "It is free"],
    ["Design & media", "Claude Code + Higgsfield", 88, "9 min", "—"],
    ["Numbers & reports", "Local · gpt-oss", 92, "1 min", "It is free"],
    ["Planning", "Claude Code", 97, "2 min", "Groq · Llama · 90%"],
  ];
  const tips = [
    ["Online store · Answer customers", "Claude Code → Local · Qwen 3.5", "About as good at writing (93% vs 96%) and it’s free."],
    ["Booking site · Build the payment page", "Gemini CLI → Codex", "Codex gets code right first time 94% of the time, Gemini 71%."],
  ];
  const [done, setDone] = useState<number[]>([]);
  return (
    <div className={`${s.col} ${s.scroll}`} data-lenis-prevent>
      <div className={s.head}>
        <h3>Playbook</h3>
        <small className={s.sub}>Learned from 412 steps</small>
      </div>
      <div className={s.pbWhat}>
        <b>Milo’s report card on your AIs.</b> It watches every step, sorts it by kind of job, and learns which of your AIs finishes each kind first time, fastest and cheapest. Then it suggests who should do the next one.
      </div>
      <div className={s.report}>
        <Lb>SUGGESTIONS</Lb>
        {tips.map(([where, sw, why], i) => (
          <div key={where} className={s.tip}>
            <span>
              <b>{where}</b>
              <small>
                Switch {sw}. {why}
              </small>
            </span>
            <button type="button" className={done.includes(i) ? s.btn2 : s.btn} onClick={() => setDone((d) => (d.includes(i) ? d : [...d, i]))}>
              {done.includes(i) ? "✓ Applied" : "Apply"}
            </button>
          </div>
        ))}
      </div>
      <div className={s.report}>
        <Lb>BEST AI FOR EACH KIND OF JOB</Lb>
        <div className={`${s.pbRow} ${s.pbH}`}>
          <span>JOB</span>
          <span>BEST AT IT</span>
          <span>FIRST TIME</span>
          <span>AVG</span>
          <span>FREE PICK</span>
        </div>
        {jobs.map(([j, best, r, t, f]) => (
          <div key={j} className={s.pbRow}>
            <span>{j}</span>
            <b>{best}</b>
            <span className={s.pbBar}>
              <i style={{ width: `${r}%` }} />
              <small>{r}%</small>
            </span>
            <small>{t}</small>
            <small className={f === "—" ? undefined : s.okc}>{f}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

function Suggestions() {
  const [kind, setKind] = useState(0);
  const [sent, setSent] = useState<string[]>(["Let me drag files from my desktop straight onto the orb."]);
  const [text, setText] = useState("");
  return (
    <div className={`${s.col} ${s.scroll}`} data-lenis-prevent>
      <div className={s.head}>
        <h3>Suggestions</h3>
        <small className={s.sub}>Straight to the people who make Milo</small>
      </div>
      <div className={s.report}>
        <Lb>SEND A SUGGESTION</Lb>
        <div className={s.tabs}>
          {["Idea", "Something’s wrong", "Something I love", "Other"].map((k, i) => (
            <button key={k} type="button" className={i === kind ? `${s.tab} ${s.on}` : s.tab} onClick={() => setKind(i)}>
              {k}
            </button>
          ))}
        </div>
        <textarea className={s.ta} value={text} onChange={(e) => setText(e.target.value)} placeholder="What would make Milo better for you?" rows={4} aria-label="Your suggestion" />
        <div className={s.uHead}>
          <small className={s.sub}>You can send it without your name. Nothing else from your computer is sent.</small>
          <button
            type="button"
            className={s.btn}
            onClick={() => {
              if (text.trim().length < 3) return;
              setSent((l) => [text.trim(), ...l]);
              setText("");
            }}
          >
            Send
          </button>
        </div>
      </div>
      <div className={s.report}>
        <Lb>YOU SENT</Lb>
        {sent.map((t, i) => (
          <div key={t + i} className={s.tr}>
            <span>{t}</span>
            <small>{i === 0 && sent.length > 1 ? "just now" : "2 days ago"}</small>
            <Pill t={i === sent.length - 1 ? "PLANNED" : "SENT"} tone={i === sent.length - 1 ? "done" : "q"} />
          </div>
        ))}
      </div>
    </div>
  );
}

const LANGS = ["English", "Español", "Français", "Deutsch", "Português", "Italiano", "Nederlands", "Polski", "Türkçe", "Русский", "Українська", "العربية", "हिन्दी", "বাংলা", "中文", "日本語", "한국어", "Tiếng Việt", "Bahasa Indonesia", "Tagalog", "ไทย", "עברית", "Kiswahili"];

const NAV: [string, string[]][] = [
  ["", ["Account", "Appearance", "Orb", "Milo’s voice", "Notifications", "Memory"]],
  ["AI", ["Engines", "Local models", "Cloud GPU", "Connectors", "GitHub repos"]],
  ["THIS COMPUTER", ["Permissions", "Files & folders", "Computer control", "Guardrails"]],
  ["DEVICES", ["Sync & devices", "Phone", "Connections"]],
  ["HELP & DATA", ["Problems", "Language", "Your data", "Updates & system"]],
];
const PAGE_TAB: Record<string, number> = { Engines: 0, Connectors: 1, "GitHub repos": 2, Permissions: 3, "Sync & devices": 4, Problems: 5, Language: 6, Appearance: 7 };
const BLURB: Record<string, string> = {
  Account: "Your name, email and password, your main AI and how short or detailed Milo’s answers are.",
  Orb: "The floating orb: its look, which AI answers when you talk to it, and whether it can look at your screen.",
  "Milo’s voice": "How Milo sounds, how fast it talks and how much it says. Press Hear it to try a voice.",
  Notifications: "Which news pops up on this computer and your phone: done, needs you, problems.",
  Memory: "What Milo remembers about you and your projects. See every line, change it, or have Milo tidy it.",
  "Local models": "Milo’s own AIs that run on this computer. Each says whether it fits your memory, graphics card and disk.",
  "Cloud GPU": "Rent a powerful graphics card by the minute for big AIs or video, only when you ask.",
  "Files & folders": "The folders Milo may use, read only or read & write. Your Milo folder is always here.",
  "Computer control": "Let Milo click and type in other apps, only when you ask, and always with a Stop button.",
  Guardrails: "Limits for every AI: never touch these folders, ask before deleting, how many jobs at once.",
  Phone: "Use Milo from your phone through your own sealed relay. Scan a code and you’re in.",
  Connections: "Everything Milo is signed in to, in one list, with a button to disconnect each.",
  "Your data": "Download everything, back it up, or remove Milo from this computer.",
  "Updates & system": "Milo updates itself. See the version, what’s new and the release notes.",
};
function Settings() {
  const [page, setPage] = useState("Engines");
  const tab = page in PAGE_TAB ? PAGE_TAB[page] : -1;
  const [lang, setLang] = useState(0);
  const [fixed, setFixed] = useState(false);
  const [repoTab, setRepoTab] = useState(0);
  const [repos, setRepos] = useState<[string, string, boolean | null][]>([
    ["remotion-dev/remotion", "Make videos with code", true],
    ["openai/whisper", "Turn speech into text", true],
    ["you/booking-widget", "Added by you", false],
  ]);
  const ais: [string, Pay, boolean][] = [
    ["Claude Code", "plan", true], ["Codex", "plan", true], ["Gemini CLI", "free", true], ["Antigravity", "free", true], ["Local · Qwen 3.5", "local", true], ["Groq", "free", true],
    ["Grok", "paid", true], ["Kimi K2", "paid", true], ["DeepSeek", "paid", true], ["Cerebras", "free", false], ["Mistral", "free", false], ["OpenRouter", "free", false],
    ["Meta Muse", "paid", false], ["Perplexity", "paid", false], ["RunPod GPU", "cloud", true],
  ];
  return (
    <div className={s.setLay}>
      {/* the same menu as the app: groups down the left, the page on the right */}
      <nav className={s.setNav} data-lenis-prevent>
        <h3>Settings</h3>
        {NAV.map(([grp, items]) => (
          <div key={grp || "top"} className={s.setGrp}>
            {grp && <em>{grp}</em>}
            {items.map((x) => (
              <button type="button" key={x} className={x === page ? `${s.setItem} ${s.on}` : s.setItem} onClick={() => setPage(x)}>
                {x === "Problems" && !fixed ? "Problems (1)" : x}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className={`${s.col} ${s.scroll} ${s.setBody}`} data-lenis-prevent>
        <div className={s.head}><h3>{page}</h3></div>
      {tab === 0 && (
        <div className={s.aiGrid}>
          {ais.map(([n, p, on]) => (
            <div key={n} className={on ? `${s.aiCard} ${s.aiOn}` : s.aiCard}>
              <b>
                {n} {on && <span className={s.okc}>✓</span>}
              </b>
              <PayTag p={p} />
              {!on && <span className={s.addSm}>+ Add</span>}
            </div>
          ))}
        </div>
      )}
      {tab === 1 && (
        <div className={s.aiGrid}>
          {(
            [
              ["GitHub", "✓ stephen", "Repos and backups"],
              ["Google Drive", "✓ SYNCING", "Backups and other computers"],
              ["Vercel", "✓ CONNECTED", "Deploy your sites"],
              ["Supabase", "✓ CONNECTED", "Databases and sign-ins"],
              ["Stripe", "✓ READ-ONLY", "Sales in Live numbers"],
              ["Higgsfield", "✓ CONNECTED", "Images and video"],
              ["Figma", "CONNECT", "Build from designs"],
              ["Notion", "CONNECT", "Your docs"],
              ["Linear", "CONNECT", "Your issues"],
            ] as const
          ).map(([n, st, w]) => (
            <div key={n} className={st.startsWith("✓") ? `${s.aiCard} ${s.aiOn}` : s.aiCard}>
              <b>{n}</b>
              <small className={s.sub}>{w}</small>
              <span className={st.startsWith("✓") ? `${s.payTag} ${s.pay_local}` : s.addSm}>{st}</span>
            </div>
          ))}
        </div>
      )}
      {tab === 2 && (
        <div className={s.report}>
          <div className={s.tabs}>
            {["Our repos", "Downloaded repos"].map((x, i) => (
              <button key={x} type="button" className={i === repoTab ? `${s.tab} ${s.on}` : s.tab} onClick={() => setRepoTab(i)}>
                {x}
              </button>
            ))}
          </div>
          {repoTab === 0 ? (
            <div className={s.aiGrid}>
              {(
                [
                  ["remotion-dev/remotion", "Make videos with code", true],
                  ["openai/whisper", "Turn speech into text", true],
                  ["ollama/ollama", "Run AI on your computer", false],
                  ["microsoft/markitdown", "Read any document", false],
                  ["browser-use/browser-use", "Let AI use websites", false],
                  ["ComfyUI", "Make images on your GPU", false],
                ] as const
              ).map(([n, w, got]) => (
                <div key={n} className={got ? `${s.aiCard} ${s.aiOn}` : s.aiCard}>
                  <b>{n}</b>
                  <small className={s.sub}>{w}</small>
                  <span className={got ? `${s.payTag} ${s.pay_local}` : s.addSm}>{got ? "✓ DOWNLOADED" : "Download"}</span>
                </div>
              ))}
            </div>
          ) : (
            repos.map(([n, w, on], i) => (
              <div key={n} className={s.tr}>
                <span>
                  {n} <small className={s.sub}>{w}</small>
                </span>
                <span className={s.row2}>
                  <button type="button" className={s.btn2} onClick={() => setRepos((l) => l.map((x, j) => (j === i ? [x[0], x[1], !x[2]] : x)))}>
                    {on ? "On" : "Off"}
                  </button>
                  <span className={s.btn2}>Improve</span>
                  <span className={s.btn2}>Update</span>
                </span>
                <button type="button" className={s.btn2} onClick={() => setRepos((l) => l.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
      )}
      {tab === 3 && (
        <div className={s.report}>
          {(
            [
              ["Search and read the web", "ASKS EACH TIME", "ok"],
              ["Your folders", "3 CAN CHANGE · 1 READ ONLY", "ok"],
              ["See your screen", "ONLY WHEN YOU SHARE", "ok"],
              ["Hear you", "ONLY WHEN YOU TALK", "ok"],
              ["Mouse and keyboard", "OFF", "off"],
              ["Your phone", "ON · 2 DEVICES", "ok"],
              ["Delete or overwrite files", "ALWAYS ASKS FIRST", "warn"],
              ["Spend past your caps", "ALWAYS ASKS FIRST", "warn"],
              ["Go live or publish", "ALWAYS ASKS FIRST", "warn"],
              ["Message anyone as you", "ALWAYS ASKS FIRST", "warn"],
            ] as const
          ).map(([n, st, t]) => (
            <div key={n} className={s.tr}>
              <span>{n}</span>
              <small />
              <span className={`${s.payTag} ${t === "ok" ? s.pay_local : t === "warn" ? s.pay_paid : s.pay_off}`}>{st}</span>
            </div>
          ))}
        </div>
      )}
      {tab === 4 && (
        <div className={s.report}>
          <Lb>YOUR MILO · M-4F2A9C01 · SAME MILO ON EVERY DEVICE</Lb>
          {(
            [
              ["M3 5h18v11H3zM8 20h8M12 16v4", "Studio PC", "Windows · this computer", "Your AIs run here", "THIS COMPUTER"],
              ["M5 5h14v10H5zM2 18h20", "MacBook Pro", "Mac · online", "Driving “Booking site”", "● ONLINE"],
              ["M4 10h16v6H4zM7 13h2", "Mac mini", "Always-on hub", "Running tonight’s routines", "● ONLINE"],
              ["M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2", "iPhone 16", "Phone · remote", "Talk mode, approvals", "● CONNECTED"],
              ["M5 3h14a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2", "iPad", "Tablet · remote", "Last used yesterday", "PAIRED"],
            ] as const
          ).map(([d, n, k, what, st]) => (
            <div key={n} className={s.dev}>
              <span className={s.devIco}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={d} />
                </svg>
              </span>
              <span>
                <b>{n}</b> <small>{k}</small>
                <br />
                <small>{what}</small>
              </span>
              <Pill t={st} tone={st === "PAIRED" ? "q" : "done"} />
            </div>
          ))}
          <p className={s.mono}>✓ SYNCING TO My Drive/Milo Sync · one computer drives each project</p>
        </div>
      )}
      {tab === 5 && (
        <div className={s.report}>
          <div className={fixed ? s.prob : `${s.prob} ${s.probOpen}`}>
            <div className={s.uHead}>
              <b>Build the booking page failed</b>
              <Pill t={fixed ? "✓ FIXED" : "OPEN"} tone={fixed ? "done" : "bad"} />
            </div>
            <small className={s.sub}>CODEX · 12 MIN AGO</small>
            <p>
              <em className={s.lbIn}>WHY</em> Codex hit your ChatGPT plan’s usage limit.
            </p>
            <p>
              <em className={s.lbIn}>FIX</em> It resets in about 2 hours. Or switch this step to Claude Code and run it now.
            </p>
            {!fixed && (
              <span className={s.row2}>
                <button type="button" className={s.btn} onClick={() => setFixed(true)}>
                  Fix it with Milo
                </button>
                <span className={s.btn2}>Try again</span>
                <span className={s.btn2}>Open the log</span>
              </span>
            )}
          </div>
          <div className={s.prob}>
            <div className={s.uHead}>
              <b>Milo’s voice didn’t download</b>
              <Pill t="✓ FIXED" />
            </div>
            <small className={s.sub}>YESTERDAY · The internet dropped. Pressing Install again fixed it.</small>
          </div>
        </div>
      )}
      {tab === 6 && (
        <div className={s.report}>
          <Lb>MILO TALKS, LISTENS AND SHOWS ITS SCREENS IN</Lb>
          <div className={s.langs}>
            {LANGS.map((l, i) => (
              <button key={l} type="button" className={i === lang ? `${s.tab} ${s.on}` : s.tab} onClick={() => setLang(i)}>
                {l}
              </button>
            ))}
          </div>
        </div>
      )}
      {tab === -1 && (
        <div className={s.report}>
          <Lb>{page.toUpperCase()}</Lb>
          <p>{BLURB[page] || "Everything here is set up the way most people like it. Change anything, any time."}</p>
        </div>
      )}
      {tab === 7 && (
        <div className={s.report}>
          <Lb>STYLE</Lb>
          <p>Milo (the operator look) or Classic (clean, like ChatGPT and Claude), with Day and Night mode.</p>
          <Lb>COLOR THEME</Lb>
          <p>Use the theme dots at the top of this window to try them.</p>
        </div>
      )}
    </div>
    </div>
  );
}


function Workflows() {
  const [tab, setTab] = useState(0);
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT((x) => (x + 1) % 10), 800);
    return () => clearInterval(id);
  }, []);
  const mine = [["Research team", "Research · 6 steps", "#4C8DF6"], ["Game character", "Studio · 7 steps", "#FF6FB5"], ["Weekly numbers", "Data · 4 steps", "#34E3C4"]];
  const kinds = [["Studio", "#FF6FB5", 9], ["Research", "#4C8DF6", 2], ["Build", "#3DD68C", 2], ["Business", "#FFCC3D", 2], ["Content", "#FF9A3C", 3], ["Think & decide", "#9B6BFF", 1]];
  const st = (i: number) => (t > i * 2 + 1 ? "DONE" : t > i * 2 - 1 ? "RUNNING" : "WAITING");
  const tone = (x: string) => (x === "DONE" ? "done" : x === "RUNNING" ? "run" : "q") as "done" | "run" | "q";
  return (
    <div className={s.col}>
      <div className={s.head}><h3>Workflows</h3></div>
      <div className={s.tabs}>
        {["My workflows · 3", "Presets"].map((x, i) => (
          <button type="button" key={x} className={i === tab ? `${s.tab} ${s.on}` : s.tab} onClick={() => setTab(i)}>{x}</button>
        ))}
      </div>
      {tab === 1 ? (
        <div className={s.col}>
          {kinds.map(([k, c, n]) => (
            <div key={k as string} className={s.chatItem} style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <i style={{ width: 14, height: 14, borderRadius: 4, background: c as string, display: "inline-block" }} />
              <b>{k}</b>
              <small>{n} presets · open to make your own</small>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {mine.map(([n, m, c]) => (
              <div key={n} className={s.chatItem} style={{ borderLeft: `3px solid ${c}` }}>
                <b>{n}</b>
                <small>{m}</small>
              </div>
            ))}
          </div>
          <div className={s.flow}>
            <svg className={s.wires} viewBox="0 0 600 220" preserveAspectRatio="none" aria-hidden="true">
              <path d="M140 110 C 170 110, 170 40, 200 40" />
              <path d="M140 110 C 170 110, 170 110, 200 110" />
              <path d="M140 110 C 170 110, 170 180, 200 180" />
              <path d="M340 40 C 370 40, 370 110, 400 110" />
              <path d="M340 110 C 370 110, 370 110, 400 110" />
              <path d="M340 180 C 370 180, 370 110, 400 110" />
            </svg>
            <div className={s.node} style={{ left: "1%", top: "38%" }}><b>Lead: split the question</b><small>Claude Code</small><Pill t={st(0)} tone={tone(st(0))} /></div>
            <div className={s.node} style={{ left: "34%", top: "2%" }}><b>Researcher 1</b><small>Codex on Mac mini</small><Pill t={st(1)} tone={tone(st(1))} /></div>
            <div className={s.node} style={{ left: "34%", top: "38%" }}><b>Researcher 2</b><small>Gemini on MacBook</small><Pill t={st(1)} tone={tone(st(1))} /></div>
            <div className={s.node} style={{ left: "34%", top: "74%" }}><b>Researcher 3</b><small>Free local AI</small><Pill t={st(1)} tone={tone(st(1))} /></div>
            <div className={`${s.node} ${s.you}`} style={{ left: "67%", top: "38%" }}><b>Fact-checker</b><small>Claude Code · checks the rest</small><Pill t={st(3)} tone={tone(st(3))} /></div>
          </div>
        </>
      )}
    </div>
  );
}

function ThinkTank() {
  const [sent, setSent] = useState(false);
  useEffect(() => { if (sent) return; const id = setTimeout(() => setSent(true), 7000); return () => clearTimeout(id); }, [sent]);
  if (sent) return <ThinkPanel />;
  const msgs: [string, string][] = [
    ["you", "I want to sell a roof-quote app to roofers. Snap photos, get a quote in a minute."],
    ["ai", "Good problem. Two questions first: who checks the quote before it goes out, and what do roofers use today?"],
    ["you", "They do it by hand at night. The owner checks it."],
    ["ai", "Then the win is time, not accuracy. Start with repair quotes, keep the owner's OK step. Ready to pressure-test it?"],
  ];
  return (
    <div className={s.col}>
      <div className={s.head}><h3>Think Tank</h3></div>
      <div className={s.convo}>
        <div className={s.msgs}>{msgs.map(([w, t], i) => <div key={i} className={w === "you" ? s.you : s.ai}>{t}</div>)}</div>
        <div className={s.compose}><span>Thinking it through with Claude</span><button type="button" className={s.tab} onClick={() => setSent(true)}>Send to Think Tank →</button></div>
      </div>
      <small style={{ opacity: 0.7 }}>Pick your panel (2 or more AIs). Small local AIs come with a warning.</small>
    </div>
  );
}

function Hardware() {
  const devs = [
    { n: "PC (this one)", cpu: 94, mem: 71, gpu: 97, warn: true, d: "RTX 5070 · 63 GB · Ryzen 9" },
    { n: "Mac mini 1", cpu: 12, mem: 38, gpu: 5, warn: false, d: "M4 Pro · 48 GB" },
    { n: "Mac mini 2", cpu: 64, mem: 55, gpu: 40, warn: false, d: "M4 · 24 GB · running “Rig it” for you" },
    { n: "MacBook", cpu: 8, mem: 30, gpu: 3, warn: false, d: "M3 · 18 GB" },
    { n: "Office PC (Crew)", cpu: 0, mem: 0, gpu: 0, warn: false, d: "Shared by Anthony · available" },
  ];
  const [sel, setSel] = useState(0); const [moved, setMoved] = useState(false); const d = devs[sel];
  const Bar = ({ v }: { v: number }) => <span style={{ display: "block", height: 6, borderRadius: 9, background: "rgba(255,255,255,.08)" }}><i style={{ display: "block", height: 6, width: `${v}%`, borderRadius: 9, background: v >= 90 ? "#FFC46B" : "var(--acc, #5CFFE0)" }} /></span>;
  return (
    <div className={s.col}>
      <div className={s.head}><h3>Hardware</h3></div>
      <div className={s.tabs}>{devs.map((x, i) => <button type="button" key={x.n} className={i === sel ? `${s.tab} ${s.on}` : s.tab} onClick={() => setSel(i)}>{x.warn ? "⚠ " : ""}{x.n}</button>)}</div>
      {d.warn && <div className={s.chatItem} style={{ borderColor: "#FFC46B" }}><b>Close to its limits</b><small>Processor {d.cpu}% · Graphics {d.gpu}%. Send a step to Mac mini 1, or pause a workflow.</small></div>}
      {sel === 4 ? <div className={s.chatItem}><b>Available</b><small>Anthony shares this computer with your Crew. You see if it's free, not what it's doing.</small></div> : (
        <div className={s.col}>
          <small>{d.d}</small>
          <small>Processor {d.cpu}%</small><Bar v={d.cpu} />
          <small>Memory {d.mem}%</small><Bar v={d.mem} />
          <small>Graphics {d.gpu}%</small><Bar v={d.gpu} />
          {sel === 0 && <div className={s.chatItem} style={{ borderColor: "#FFC46B" }}><b>Idea: run Qwen 9B on the RTX 3060</b><small>Unreal is busy on the RTX 5070. Your AI moves to the second card so Unreal stays smooth.</small>
            <div className={s.tabs}><button type="button" className={`${s.tab} ${s.on}`} onClick={() => setMoved(true)}>{moved ? "✓ Moved" : "Do it"}</button><button type="button" className={s.tab}>Ask the orb why</button><button type="button" className={s.tab}>Not now</button></div></div>}
          {sel === 0 && <small>Qwen 9B · {moved ? "C: drive · RTX 3060" : "C: drive · Any graphics card"}</small>}
        </div>)}
    </div>
  );
}

function Minis() {
  const minis = [["Quote writer", "#34E3C4", "Runs its workflow every weekday 8:00"], ["Instagram helper", "#FF6FB5", "Writes a week of posts"], ["Market watcher", "#FFCC3D", "Taps you when gold moves"]];
  return (
    <div className={s.col}>
      <div className={s.head}><h3>Milo Minis</h3></div>
      <div className={s.tabs}>{["My Minis · 3", "Presets"].map((x, i) => <span key={x} className={i === 0 ? `${s.tab} ${s.on}` : s.tab}>{x}</span>)}</div>
      {minis.map(([n, c, m]) => (
        <div key={n} className={s.chatItem} style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <i style={{ width: 26, height: 26, borderRadius: 9, background: c, display: "inline-block", boxShadow: `0 0 12px ${c}` }} />
          <span><b>{n}</b><br /><small>{m}</small></span>
        </div>
      ))}
    </div>
  );
}

export function DemoPage({ page, go }: { page: string; go: Go }) {
  return (
    <div className={s.page} key={page}>
      {page === "Chats" && <Chats />}
      {page === "Projects" && <Projects go={go} />}
      {page === "Workflow" && <Workflow go={go} />}
      {page === "Workflows" && <Workflows />}
      {page === "Think Tank" && <ThinkTank />}
      {page === "Workers" && <Workers />}
      {page === "Hardware" && <Hardware />}
      {page === "Minis" && <Minis />}
      {page === "Reports" && <Reports />}
      {page === "Usage" && <Usage />}
      {page === "Playbook" && <Playbook />}
      {page === "Suggestions" && <Suggestions />}
      {page === "Settings" && <Settings />}
    </div>
  );
}
