// All the page copy for the Milo site.

export const BRAND = "Milo";
export const TAGLINE = ["One place where all your AIs live and work.", "Stop juggling tabs. Every project and chat lives here."] as const;

export const DOWNLOAD = "/download/milo.zip";
export const PHONE_APP = "/app/";

export const NAV_LINKS = [
  { label: "What is Milo", href: "#problem" },
  { label: "How it works", href: "#how" },
  { label: "Start a project", href: "#start" },
];

export const HERO = {
  lit: 24, // "24 agents working right now": drifts while you watch
  litLabel: "agents working right now",
  cta: { label: "Download free", href: "#join" },
  demo: "Watch it work",
  cue: "Scroll to explore",
};

export const BOARD = {
  title: "Every AI. One launch pad.",
  label: "The Milo app: your projects, the AI agents on each one, and how far along each task is",
  nav: ["Projects", "Chats", "Think Tank", "Workflows", "Connections"],
  newSignal: { label: "Audit report", text: "Store launch · step 3 checked" },
  account: { initial: "M", name: "Your computer", email: "Online · phone connected" },
  footerNav: ["Help", "Settings"],
  heading: "Your projects",
  sub: "24 agents working · updated just now",
  search: "Ask Milo anything",
  segments: ["Active", "Review", "All"],
  stats: [
    { label: "AIs connected", value: "9", note: "+ any MCP tool", tone: "up" },
    { label: "Agents working", value: "24", note: "3 swarms", tone: "up" },
    { label: "Checks passed", value: "118", note: "2 need you", tone: "hot" },
  ],
  columns: ["Task", "Team", "Progress"],
  // one row per lead firefly, top to bottom
  rows: [
    { name: "Write 120 listings", meta: "Online store · Claude", chips: ["Swarm ×12", "Audited"], score: 91 },
    { name: "Edit 5 Shorts", meta: "YouTube · Higgsfield", chips: ["Swarm ×6", "Your review"], score: 86 },
    { name: "Build the booking page", meta: "Website · Codex", chips: ["3 agents"], score: 79 },
    { name: "Plan level 2", meta: "Game · Claude + Tripo", chips: ["Think Tank"], score: 74 },
    { name: "Answer 60 emails", meta: "Business · Free local AI", chips: ["Swarm ×8"], score: 67 },
    { name: "Weekly report", meta: "Automation · Gemini", chips: ["Every Monday"], score: 58 },
  ],
} as const;

/** the problem headline: lit words, then glowing words, then the dim line */
export const PROBLEM = {
  lit: ["Nine", "tabs.", "Four", "AIs.", "Three", "chats", "about", "one", "idea."],
  ready: ["Milo", "puts", "them", "in", "one", "place."],
  asleep: ["Close", "the", "tabs."],
};

export type PlanMark = "glyph" | "white" | "orange";
export const HOW = {
  title: "How it works",
  sub: "Set it up once. Then just tell Milo what you want.",
  steps: [
    {
      name: "Download",
      mark: "glyph" as PlanMark,
      blurb: "Milo lives on your main computer, right next to your files.",
      big: "Free",
      per: "for now",
      dark: false,
      inc: "You get:",
      features: ["Mac and Windows", "Installs the AIs you pick", "Ready in a few minutes"],
      cta: { label: "Download Milo", href: "#join" },
    },
    {
      name: "Connect",
      mark: "white" as PlanMark,
      blurb: "Plug in your AIs and apps. Integrate whatever you use.",
      big: "1 click",
      per: "each",
      dark: true,
      inc: "Works with:",
      features: ["Claude, ChatGPT, Gemini, Codex, Antigravity", "Higgsfield, Tripo, Notion, Blender", "Any MCP tool, plus free local AI"],
      cta: { label: "See connections", href: "#start" },
    },
    {
      name: "Onboard",
      mark: "orange" as PlanMark,
      blurb: "Bring in your projects and follow Milo's setup tips.",
      big: "Yours",
      per: "your way",
      dark: false,
      inc: "Start with:",
      features: ["Your own project folders", "Any GitHub repo you want", "Or one from our curated list", "Settings you can tune"],
      cta: { label: "Start a project", href: "#start" },
    },
  ],
};

export const START = {
  title: ["Start a project", "From idea to launch, with you in charge"],
  items: [
    ["Give Milo the idea", "Type it or say it, in plain words. Milo asks a few questions so it really gets it."],
    ["Run it through the Think Tank", "Optional. Several AIs pressure-test the idea, check each other's thinking and agree on one easy report."],
    ["Build the game plan", "You and Milo turn the idea into a plan with clear tasks."],
    ["Put agents to work", "Each task gets its own AI agent. Big tasks get a whole swarm of helpers."],
    ["Pick a workflow", "Use Milo's suggested workflow, edit it, or design your own on the board."],
    ["Let Milo work", "Milo runs the plan and brings back audit reports at each step."],
    ["Review and steer", "Look over the work and give direction where you want: as little or as much as you like."],
    ["Publish", "When it's done, Milo publishes everything on your behalf."],
    ["Get walked through the rest", "Anything Milo can't do for you, it walks you through, step by step."],
    ["What next? Automate it", "Have Milo run your day-to-day workflows for every project or business, from a one-time idea to a huge project."],
  ] as [string, string][],
};

export const REMOTE = {
  title: ["Lives on your computer.", "Answers on your phone."],
  cards: [
    { k: "Your main computer", t: "Milo runs here, next to all your files. Your projects, keys and chats never leave it.", dark: true },
    { k: "Your phone", t: "Talk to Milo from anywhere through the encrypted phone connector. Check reports, approve work, give direction.", dark: false },
  ],
};

export const JOIN = {
  lines: ["Get", "Milo"],
  logoLabel: "Rotating 3D metal Milo mark",
  login: { label: "Use on your phone", href: PHONE_APP },
  demo: { label: "Download free", href: DOWNLOAD },
};

export const FOOTER = {
  title: ["Every AI.", "One launch pad."],
  text: "Milo is a multi-engine AI launch pad. It runs on your own computer, plugs into every AI and app you use, and turns your ideas into finished work with teams of agents that check their own work.",
  cta: { label: "Download free", href: DOWNLOAD },
  copyright: "© 2026 Milo. All rights reserved.",
  built: "Your data stays on your devices.",
  columns: [
    {
      title: "Milo",
      links: [
        ["What is Milo", "#problem"],
        ["How it works", "#how"],
        ["Start a project", "#start"],
        ["Your phone", "#remote"],
      ],
    },
    {
      title: "Get it",
      links: [
        ["Download", DOWNLOAD],
        ["Use on your phone", PHONE_APP],
        ["Get Node.js", "https://nodejs.org/en/download"],
      ],
    },
  ] as { title: string; links: [string, string][] }[],
  // drifting fireflies over the wordmark: left %, top %, animation delay (s)
  fireflies: [
    [18, 20, -1],
    [34, 48, -4],
    [52, 12, -2.5],
    [67, 40, -6],
    [81, 22, -3.2],
    [90, 55, -7.5],
  ] as [number, number, number][],
};
