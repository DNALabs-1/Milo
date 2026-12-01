// All the page copy for the Milo site.

export const BRAND = "Milo";
export const TAGLINE = ["One place where all your AIs live and work.", "Stop juggling tabs. Every project and chat lives here."] as const;
/** what Milo is, in three words each: shown under the hero buttons */
export const ROLES = ["Workflow brain", "Multi-agent coordinator", "Personal agent"] as const;

export const DOWNLOAD = "/download/milo.zip";
export const PHONE_APP = "/app/";

export const NAV_LINKS = [
  { label: "What is Milo", href: "#problem" },
  { label: "How it works", href: "#how" },
  { label: "Start a project", href: "#start" },
  { label: "Under the Hood", href: "/under-the-hood/" },
];

export const HERO = {
  acronym: ["Multi-engine", "Intelligence", "Launchpad", "Operator"],
  cta: { label: "Download free", href: "#join" },
  demo: "Watch it work",
  cue: "Scroll to explore",
};

export const BOARD = {
  title: "Every AI. One launch pad.",
  label: "The Milo app: a briefing, your projects, and the tasks your AI agents are working on",
  nav: ["Home", "Chats", "Projects", "Think Tank", "Workers", "Reports", "Usage", "Playbook", "Settings"],
  ask: "Talk to Milo: ask anything, or start a chat",
  brief: "Afternoon. Here’s where things stand.",
  chips: [
    ["3", "projects"],
    ["4", "agents working"],
    ["1", "needs you"],
  ],
  needs: { title: "Approve the launch post", meta: "Online store · written by Claude Code, checked by Codex" },
  routine: { title: "Daily store report", meta: "Every weekday · 7:30 AM", next: "next in 16 h" },
  projects: [
    { name: "Online store", done: 3, total: 5 },
    { name: "YouTube channel", done: 2, total: 4 },
    { name: "Booking site", done: 1, total: 3 },
  ],
  // one row per lead firefly, top to bottom. Status pills use the app's own task states.
  rows: [
    { name: "Write product listings", meta: "Online store · swarm of 6", status: "RUNNING", tone: "run", score: 60 },
    { name: "Cut 5 Shorts", meta: "YouTube · Claude Code + Higgsfield", status: "NEEDS CHECK", tone: "chk", score: 50 },
    { name: "Build the booking page", meta: "Booking site · Codex", status: "RUNNING", tone: "run", score: 33 },
    { name: "Approve the launch post", meta: "Online store · Your OK", status: "WAITING ON YOU", tone: "chk", score: 80 },
    { name: "Pressure-test the game idea", meta: "New game · Think Tank", status: "DONE", tone: "done", score: 100 },
    { name: "Answer customer emails", meta: "Online store · Free local AI", status: "QUEUED", tone: "q", score: 0 },
  ],
} as const;

/** the problem headline: lit words, then glowing words, then the dim line */
export const PROBLEM = {
  lit: ["Nine", "tabs.", "Four", "AIs.", "Three", "chats", "about", "one", "idea."],
  ready: ["Milo", "puts", "them", "in", "one", "place."],
  asleep: ["Close", "the", "tabs."],
};

export const PILLARS = {
  title: "Worth the setup.",
  sub: "Milo isn't one more app to check. It's the one that runs the others, and it gets more useful with every project you give it.",
  items: [
    { k: "brain", t: "Workflow brain", d: "Remembers every project, turns ideas into game plans and runs the steps in order, so nothing falls through the cracks." },
    { k: "team", t: "Multi-agent coordinator", d: "Puts Claude, ChatGPT, Gemini, Codex and more on one team. Each gets the job it's best at, and every piece gets checked." },
    { k: "agent", t: "Personal agent", d: "Works while you're away, asks before anything risky and reports to your phone. Like a chief of staff for your ideas." },
    { k: "stack", t: "Your one-stop program", d: "Every AI, tool and project you add makes Milo better at how you work. Set it up once and stop starting from zero." },
  ],
};

export const ENGINES = ["Claude Code", "Codex", "Gemini", "Antigravity", "ChatGPT", "Grok", "Free local AI", "Higgsfield", "Tripo 3D", "Blender", "Notion", "Web browser", "GitHub", "Google Drive", "Any MCP tool"];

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
      features: ["Mac and Windows", "Installs the AIs you pick", "Then pair your phone: scan one code and use Milo from anywhere"],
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
  login: { label: "Under the Hood", href: "/under-the-hood/" },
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
        ["Under the Hood", "/under-the-hood/"],
      ],
    },
    {
      title: "Get it",
      links: [
        ["Download", DOWNLOAD],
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
