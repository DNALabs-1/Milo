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
  { label: "Features", href: "#features" },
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
  nav: ["Home", "Chats", "Projects", "Think Tank", "Workers", "Reports", "Usage", "Playbook", "Suggestions", "Settings"],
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

export const ENGINES = ["Claude Code", "Codex", "Gemini", "Antigravity", "ChatGPT", "Grok", "Kimi", "DeepSeek", "Meta Muse", "Mistral", "Groq", "Cerebras", "OpenRouter", "Perplexity", "Free local AI", "RunPod GPUs", "Higgsfield", "Tripo 3D", "Blender", "Figma", "Notion", "Linear", "Vercel", "Supabase", "Stripe", "GitHub", "Google Drive", "Web browser", "Any MCP tool"];

/** everything inside, grouped: the feature tour on the home page */
export const FEATURES = {
  title: "Everything inside.",
  sub: "Talk to it like Jarvis. Let it run the work. Plug in any AI on any hardware. Keep it all on your own devices.",
  groups: [
    {
      k: "Talk to it",
      items: [
        ["Morning briefings", "“Hello Milo, what do you have today?” or “how far did we get last night?” gets a real rundown of every project."],
        ["The desktop orb", "A little Milo that floats over every app. Ask “what am I looking at?” and it takes a screenshot to answer."],
        ["Watch and explain", "Say “watch this” on a video. Milo looks twice a second, then turns it into steps you can follow."],
        ["“OK, let’s do this”", "Talk an idea through, then say the word. Milo saves the talk, writes the plan and starts the work."],
        ["Milo’s own voice", "10 natural voices made on your computer, free and offline. Your phone hears it too."],
        ["Talks at your level", "7 levels, from caveman to advanced engineer. Level 4 is regular."],
      ],
    },
    {
      k: "Runs the work",
      items: [
        ["Think Tank", "Four AIs debate your idea, challenge each other, score it and hand back one game plan."],
        ["Swarms", "One big step split across up to 8 helpers at once, with a lead AI checking every piece."],
        ["Playbook", "A report card on your AIs. It learns which one is best at code, writing, research or design, and suggests who gets each step."],
        ["Routines", "Run any project on a schedule: hourly, daily, weekdays or weekly. Even overnight."],
        ["Problems, fixed", "Anything that fails is written down with exactly why and how to fix it. Milo tells you right away and fixes it with you."],
        ["Live numbers", "Apps Milo builds report visitors, sign-ups, orders and sales to your Milo only. Ask “how were sales this week?”"],
      ],
    },
    {
      k: "Any AI, any hardware",
      items: [
        ["20+ AIs, many free", "Claude, ChatGPT, Gemini, Grok, Kimi, DeepSeek, Mistral, Groq and more. Green tags mean a free tier."],
        ["Free starter brain", "No AI yet? Milo scans your computer and installs a small free AI that runs offline, in one click."],
        ["High-end local models", "One-click downloads up to workstation class. Free, private, no limits."],
        ["Local swarms", "A big local model leading a team of small ones, all on your own graphics card."],
        ["Cloud GPUs", "Rent a graphics card by the hour on RunPod or Vast.ai. Milo tracks the cost and nudges you to switch it off."],
        ["Web search for local AI", "Your own AI can search and read the web, with your permission, and keeps its sources."],
      ],
    },
    {
      k: "Your stuff, your devices",
      items: [
        ["Bring projects in", "Move projects from your other AI chats into Milo, one at a time, with a folder, a GitHub repo and a Drive backup each."],
        ["Connectors", "GitHub, Google Drive, Vercel, Supabase, Stripe, Figma, Notion, Linear and any MCP tool, each with its own sign-in."],
        ["All your devices", "Your PC, MacBook, a Mac mini as an always-on hub, plus iPhone, Android and iPad as remotes."],
        ["Milo on your phone", "Install it on your home screen. Share any link to Milo and it reads it for you."],
        ["Updates itself", "New versions are checked, installed with a backup first, and can be rolled back."],
        ["Suggestions", "Tell us what to build next, straight from your Milo."],
      ],
    },
  ] as { k: string; items: [string, string][] }[],
};

/** the 23 languages Milo talks, listens and shows its screens in */
export const LANGUAGES = ["English", "Español", "Français", "Deutsch", "Português", "Italiano", "Nederlands", "Polski", "Türkçe", "Русский", "Українська", "العربية", "हिन्दी", "বাংলা", "中文", "日本語", "한국어", "Tiếng Việt", "Bahasa Indonesia", "Tagalog", "ไทย", "עברית", "Kiswahili"];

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
        ["Features", "#features"],
        ["Languages", "#languages"],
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
