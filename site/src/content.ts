// All the page copy for the Milo site.

export const BRAND = "Milo";
export const TAGLINE = ["One place where all your AIs live and work.", "Stop juggling tabs. Every project and chat lives here."] as const;
/** what Milo is, in three words each: shown under the hero buttons */
export const ROLES = ["Workflow brain", "Multi-agent coordinator", "Personal agent"] as const;

export const DOWNLOAD = "/#join";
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
  nav: ["Home", "Chats", "Projects", "Workflows", "Minis", "Think Tank", "Hardware", "Workers", "Reports", "Usage", "Playbook", "Suggestions", "Settings"],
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
    { k: "brain", t: "Workflow brain", d: "Remembers every project, turns ideas into plans and runs them start to finish." },
    { k: "team", t: "Multi-agent coordinator", d: "Claude, ChatGPT, Gemini, Codex and more on one team. Each on the job it does best, every piece checked." },
    { k: "agent", t: "Personal agent", d: "Works while you're away. Asks before anything risky. Reports to your phone." },
    { k: "stack", t: "Your one-stop program", d: "Every AI, tool and project in one place. Set it up once, stop starting from zero." },
  ],
};

export const ENGINES = ["Claude Code", "Codex", "Gemini", "Antigravity", "ChatGPT", "Grok", "Kimi", "DeepSeek", "Meta Muse", "Mistral", "Groq", "Cerebras", "OpenRouter", "Perplexity", "Free local AI", "RunPod GPUs", "Higgsfield", "Tripo 3D", "Blender", "Figma", "Notion", "Linear", "Vercel", "Supabase", "Stripe", "Gmail", "Google Calendar", "Slack", "Outlook", "Teams", "Zoom", "HubSpot", "Salesforce", "Shopify", "QuickBooks", "Canva", "Asana", "Dropbox", "Resend", "Zapier", "GitHub", "Google Drive", "Web browser", "Any MCP tool"];

/** everything inside, grouped: the feature tour on the home page */
export const FEATURES = {
  title: "Everything inside.",
  sub: "Talk to it. Let it run the work. Use any AI on any hardware. Keep it all yours.",
  groups: [
    {
      k: "Talk to it",
      items: [
        ["Daily briefings", "Ask what’s on today or how far you got last night."],
        ["Milo helper", "Milo on your desktop, over every app. It points at what to click on any website."],
        ["Watch and explain", "Milo watches the video and turns it into steps."],
        ["“OK, let’s do this”", "Talk an idea through. Say the word and Milo starts building."],
        ["Its own voice", "10 natural voices. Free and private."],
        ["Talks at your level", "From simple to expert. You choose."],
      ],
    },
    {
      k: "Gets things done",
      items: [
        ["Deep research", "A real question in, a sourced report out."],
        ["Hand-off tasks", "Give Milo a job in a folder and walk away. It reports back."],
        ["Its own browser", "Milo goes to websites for you. It asks before buying or sending."],
        ["Photo finder", "“Every coffee photo, and where I took it.” Done."],
        ["Meeting notes", "Record a call. Get the summary, decisions and action items."],
        ["Make me a tool", "Describe a calculator or tracker. It shows up as a tab."],
      ],
    },
    {
      k: "Knows you",
      items: [
        ["Milo memory", "Remembers you, your businesses and your people, across every AI."],
        ["Milo Minis", "Little Milos for one job each: quotes, posts, emails, markets."],
        ["Morning briefing", "Your day, pushed to your phone before you ask."],
        ["Watchers", "Prices, competitors, news, posts on X. Told the moment it matters."],
        ["Listen mode", "Any project or report as a short spoken briefing."],
        ["Show it with your camera", "Point your phone at something and ask."],
      ],
    },
    {
      k: "Runs the work",
      items: [
        ["Workflows", "Design a team of AI steps for anything. Branch it, save it, reuse it, add it to any project."],
        ["Think Tank", "Think it through with one AI, then send it to a panel of AIs you pick to pressure-test it."],
        ["Swarms", "Big jobs split across a team of AIs. Every piece checked."],
        ["Playbook", "Learns which AI is best at each job and puts it there."],
        ["Routines", "Your workflows run on schedule, even overnight."],
        ["Project memory", "Every AI reads how it’s built and what went wrong before. Switch AIs mid-project and it carries on."],
        ["Fixes itself", "If something breaks, Milo tells you why and fixes it with you."],
        ["Live numbers", "Sales, sign-ups and traffic from everything Milo builds. Just ask."],
      ],
    },
    {
      k: "Any AI, any hardware",
      items: [
        ["20+ AIs", "Claude, ChatGPT, Gemini, Grok, Kimi, DeepSeek and more. Free ones marked."],
        ["Every AI’s superpowers", "Posts on X, Google Maps, Google Search, sourced answers, images. Each from the AI that does it best."],
        ["Works from day one", "No AI yet? A free starter brain is one click away."],
        ["High-end local AI", "Powerful models on your own computer. Free, private, no limits."],
        ["Local swarms", "A whole team of AIs on your own graphics card."],
        ["Cloud GPUs", "Rent power by the hour. Every dollar tracked."],
        ["Put each AI in the right spot", "Keep an AI on your external SSD or give it your second graphics card. Milo suggests when, you decide."],
        ["Share power with your Crew", "Friends in your Crew can lend each other spare computers. You see if it's free, not what it's doing."],
        ["Your computers, together", "Send a step to your other computer. It works in the background and steps aside when you need it."],
        ["Studio", "Images, video, 3D and voice: Higgsfield, Tripo, Blender and more, as steps in a workflow."],
        ["Researches the web", "Looks things up for you, with your OK."],
      ],
    },
    {
      k: "Yours, everywhere",
      items: [
        ["One Milo, every device", "Your computers, phone and tablet. The same Milo on all of them."],
        ["Move in a minute", "New computer? Bring your whole Milo over with one code."],
        ["Bring projects in", "Move your projects from other AI chats into Milo."],
        ["120+ connectors", "Gmail, Outlook, Slack, Zoom, HubSpot, Shopify, QuickBooks, Canva and many more."],
        ["Locked to you", "Your data stays on your devices. Milo checks itself and updates only from us."],
        ["Always improving", "New features arrive on their own. Tell us what to build next."],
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
      features: ["A normal installer for Windows, Mac and Linux", "Installs the AIs you pick", "Then add your phone and other computers"],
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
    ["Give Milo the idea", "Type it or say it, in plain words."],
    ["Run it through the Think Tank", "Optional. Several AIs pressure-test it and agree on one plan."],
    ["Build the game plan", "You and Milo turn it into clear steps."],
    ["Put agents to work", "Every step gets an AI. Big steps get a whole team."],
    ["Pick a workflow", "Use Milo's, change it, or draw your own."],
    ["Let Milo work", "Milo runs the plan and reports back at every step."],
    ["Review and steer", "Step in as much or as little as you like."],
    ["Publish", "Milo puts it live for you, with your OK."],
    ["Get walked through the rest", "Anything Milo can't do, it walks you through."],
    ["What next? Automate it", "Turn it into a routine that runs every day."],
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
  cta: { label: "Download free", href: "#join" },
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
        ["Download for Windows", "/download/Milo-Setup.exe"],
        ["Download for Mac", "/download/Milo.dmg"],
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
