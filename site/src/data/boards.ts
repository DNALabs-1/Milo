// The live boards in the "Teams" section: one per kind of business. Each is the same shape —
// something comes in → a lead AI → two AIs side by side → a final AI (after your OK) → where it goes out.
export interface Agent { name: string; ai: string; role: string; total: number }
export interface BoardData {
  key: string; label: string; run: string;
  trigger: { name: string; sub: string; foot: string };
  a: Agent; b1: Agent; b2: Agent; c: Agent;
  person: { name: string; role: string; ask: string };
  out1: { name: string; sub: string; foot: string }; out2: { name: string; sub: string; foot: string };
  kpis: Array<{ label: string; unit: string; to: number }>;
  log: Array<[number, string, string]>; // seconds into the loop, text, bold part
}

export const BOARDS: BoardData[] = [
  {
    key: "app", label: "App launch", run: "Habit tracker · v1.2",
    trigger: { name: "Feature idea", sub: "From your notes", foot: "3 new requests" },
    a: { name: "Product planner", ai: "Claude", role: "Claude Opus 5.5 · specs", total: 6 },
    b1: { name: "Designer", ai: "Gemini", role: "Gemini Pro · screens", total: 12 },
    b2: { name: "Coder", ai: "Codex", role: "Codex · writes the app", total: 18 },
    c: { name: "Tester", ai: "ChatGPT", role: "GPT-5 · finds bugs", total: 40 },
    person: { name: "You", role: "Owner · approves releases", ask: "Approve the new screens?" },
    out1: { name: "App Store", sub: "Release 1.2", foot: "Submitted" },
    out2: { name: "Email & changelog", sub: "To 2,400 users", foot: "Scheduled" },
    kpis: [{ label: "Screens built", unit: "/ 12", to: 12 }, { label: "Bugs fixed", unit: "", to: 17 }, { label: "Hours saved", unit: "h", to: 22 }],
    log: [[0.4, "Feature idea came in: ", "dark mode + streaks"], [1.2, "Planner wrote the ", "spec"], [4, "Designer made ", "12 screens"], [5.5, "Coder finished ", "streaks"], [8, "Waiting for ", "your OK"], [9.6, "You approved ", "the screens"], [12.8, "Tester passed ", "40 checks"], [13.4, "Release 1.2 ", "submitted"]],
  },
  {
    key: "game", label: "Game studio", run: "Island Quest · level 3",
    trigger: { name: "Design doc", sub: "Level 3 · the caves", foot: "1 new level" },
    a: { name: "World builder", ai: "Claude", role: "Claude Opus 5.5 · layout", total: 8 },
    b1: { name: "3D artist", ai: "Tripo", role: "Tripo 3D · models", total: 24 },
    b2: { name: "Sound & music", ai: "free", role: "Free AI on your PC", total: 10 },
    c: { name: "Gameplay coder", ai: "Codex", role: "Codex · Unreal", total: 30 },
    person: { name: "You", role: "Director · signs off art", ask: "Do these caves look right?" },
    out1: { name: "Playable build", sub: "Windows · Steam", foot: "Uploaded" },
    out2: { name: "Devlog", sub: "YouTube + Discord", foot: "Drafted" },
    kpis: [{ label: "3D models", unit: "/ 24", to: 24 }, { label: "Sounds", unit: "", to: 10 }, { label: "Hours saved", unit: "h", to: 31 }],
    log: [[0.4, "New level: ", "the caves"], [1.4, "World builder laid out ", "8 rooms"], [4.2, "3D artist made ", "the crystal cave"], [6, "Sound made ", "cave ambience"], [8, "Waiting for ", "your OK"], [9.6, "You approved ", "the art"], [12.6, "Coder finished ", "level 3"], [13.4, "Build uploaded to ", "Steam"]],
  },
  {
    key: "biz", label: "Local business", run: "Leads & follow-ups · today",
    trigger: { name: "New leads", sub: "Inbox · website · calls", foot: "14 today" },
    a: { name: "Lead sorter", ai: "Claude", role: "Claude Haiku 5.5 · fast", total: 14 },
    b1: { name: "Researcher", ai: "Grok", role: "Grok 4 · looks people up", total: 9 },
    b2: { name: "Writer", ai: "Claude", role: "Claude Sonnet 5.5 · replies", total: 9 },
    c: { name: "Follow-up sender", ai: "ChatGPT", role: "GPT-5 · sends & books", total: 9 },
    person: { name: "You", role: "Owner · OKs every message", ask: "Send these 9 replies?" },
    out1: { name: "Your inbox", sub: "Replies sent", foot: "9 sent" },
    out2: { name: "Calendar", sub: "Calls booked", foot: "4 booked" },
    kpis: [{ label: "Leads handled", unit: "/ 14", to: 14 }, { label: "Calls booked", unit: "", to: 4 }, { label: "Hours saved", unit: "h", to: 6 }],
    log: [[0.4, "14 new leads from ", "inbox + calls"], [1.6, "Sorter found ", "9 worth a reply"], [4.4, "Researcher looked up ", "Acme Roofing"], [6.2, "Writer drafted ", "9 replies"], [8, "Waiting for ", "your OK"], [9.6, "You approved ", "9 replies"], [12.6, "Booked ", "4 calls"], [13.4, "Daily summary ", "sent to you"]],
  },
];
