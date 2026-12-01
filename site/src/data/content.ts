// All copy in one place — edit here to change what the Milo site says.

/* ---------- Tiles ----------
 * The hero carousel and the closing section show tiles instead of video clips.
 * Each tile is a small card: a kicker (who makes it / what kind), a title, a tag,
 * and a hue for its glow.
 */
export interface TileData {
  kicker: string;
  title: string;
  tag?: string;
  hue: number;
  free?: boolean;
  live?: boolean;
}

/** Tile sizes of the hero carousel, left to right, as drawn in Figma. */
export const CAROUSEL_SHAPES: Array<[number, number]> = [
  [210, 126],
  [210, 210],
  [280, 166],
  [210, 210],
  [139, 139],
  [210, 210],
  [280, 166],
];

export type Tab = "AIs" | "Projects" | "Add-ons" | "Dashboards";

/** Seven tiles per tab (the small fifth tile gets the shortest text). */
export const CAROUSEL: Record<Tab, TileData[]> = {
  AIs: [
    { kicker: "Claude", title: "Claude Opus 5.5", tag: "Best for big jobs", hue: 24 },
    { kicker: "ChatGPT", title: "GPT-5", tag: "Great all-rounder", hue: 160 },
    { kicker: "Google", title: "Gemini Pro", tag: "Pictures & video", hue: 220 },
    { kicker: "Runs on your PC", title: "Qwen3", tag: "Free to use", hue: 280, free: true },
    { kicker: "xAI", title: "Grok 4", hue: 0 },
    { kicker: "Claude", title: "Claude Haiku 5.5", tag: "Fast & cheap", hue: 36 },
    { kicker: "ChatGPT", title: "Codex", tag: "Writes code", hue: 140 },
  ],
  Projects: [
    { kicker: "YouTube channel", title: "Videos on autopilot", tag: "12 helpers working", hue: 0, live: true },
    { kicker: "My business", title: "Never miss a lead", tag: "9 helpers working", hue: 200, live: true },
    { kicker: "Online store", title: "Orders handled", tag: "8 helpers working", hue: 150, live: true },
    { kicker: "My game", title: "Build your world", tag: "7 helpers working", hue: 270, live: true },
    { kicker: "Podcast", title: "Ep. 42", hue: 30 },
    { kicker: "Website", title: "Live by Friday", tag: "5 helpers working", hue: 230, live: true },
    { kicker: "Every morning", title: "Daily report", tag: "Ready at 7:00", hue: 50 },
  ],
  "Add-ons": [
    { kicker: "Video", title: "Remotion", tag: "Make videos", hue: 220 },
    { kicker: "Images", title: "ComfyUI", tag: "Create images", hue: 300 },
    { kicker: "Save money", title: "rtk", tag: "Spend less on AI", hue: 120, free: true },
    { kicker: "Games", title: "Unreal helper", tag: "Build game worlds", hue: 260 },
    { kicker: "Video", title: "yt-dlp", hue: 0 },
    { kicker: "Busy work", title: "n8n", tag: "Automate the boring stuff", hue: 20 },
    { kicker: "Yours", title: "Your own add-ons", tag: "Bring or build your own", hue: 190 },
  ],
  Dashboards: [
    { kicker: "Dashboard", title: "Channel views", tag: "+18% this week", hue: 0 },
    { kicker: "Daily report", title: "What got done", tag: "Every morning", hue: 45 },
    { kicker: "Chart", title: "Sales", tag: "Last 30 days", hue: 150 },
    { kicker: "To-do list", title: "Launch list", tag: "7 of 9 done", hue: 210 },
    { kicker: "Notes", title: "Ideas", hue: 280 },
    { kicker: "Numbers", title: "Orders today", tag: "34 orders", hue: 130 },
    { kicker: "Links", title: "My favorites", tag: "Made in Milo", hue: 240 },
  ],
};
export const DEFAULT_TAB: Tab = "AIs";

/** Closing section: tile, width, height, parallax depth. */
export const CTA_TILES: Array<{ tile: TileData; w: number; h: number; depth: number }> = [
  { tile: { kicker: "Claude", title: "Claude Sonnet 5.5", tag: "Great writer", hue: 24 }, w: 280, h: 166, depth: 46 },
  { tile: { kicker: "Runs on your PC", title: "gpt-oss", tag: "Free to use", hue: 280, free: true }, w: 210, h: 210, depth: -34 },
  { tile: { kicker: "Google", title: "Gemini Flash", hue: 220 }, w: 139, h: 139, depth: 70 },
  { tile: { kicker: "Online store", title: "Orders", tag: "8 helpers", hue: 150, live: true }, w: 210, h: 126, depth: -52 },
];

/* ---------- Links ---------- */
export const DOWNLOAD_URL = "/download/milo.zip";
export const WEB_APP_URL = "/app/";
export const NODE_URL = "https://nodejs.org/en/download";

/* ---------- Copy ---------- */
export const NAV: Array<{ label: string; href: string }> = [
  { label: "How it works", href: "#product" },
  { label: "Swarms", href: "#swarms-power" },
  { label: "Teams", href: "#swarms" },
  { label: "Features", href: "#features" },
  { label: "Connections", href: "#connections" },
  { label: "Download", href: "#download" },
];

/** Prompt field: language the microphone listens for, and how many images can be attached. */
export const VOICE_LANG = "en-US";
export const MAX_IMAGES = 6;

export const PROMPTS = [
  "Make 5 short videos from my latest YouTube video…",
  "Reply to every new customer email for me…",
  "Tell me what sold best in my store this week…",
];

export const CAPABILITIES = [
  {
    title: "Every AI, one app",
    text: "Use ChatGPT, Claude, Gemini, Grok — or free AI that runs on your own computer. Switch with one click. Not sure which? Milo suggests one.",
    cta: "See how it works",
    href: "#product",
  },
  {
    title: "One-click add-ons",
    text: "Want Milo to edit video, make images or help run your store? Pick an add-on and press Install. Remove it just as easily.",
    cta: "Get Milo",
    href: "#download",
  },
  {
    title: "Make it yours",
    text: "Build your own workflows by connecting steps like a flow chart — as big or small as you want. Add dashboards and daily reports too. No coding needed.",
    cta: "Get Milo",
    href: "#download",
  },
];

export const QUOTE = {
  text: "Milo runs on your own computer. Your projects, passwords and chats stay with you — we never see any of it.",
  name: "Private by design",
  role: "No sign-up with us. Nothing on our servers.",
};

export interface Stat {
  value: number;
  decimals?: number;
  suffix: string;
  label: string;
}

export const STATS: Stat[] = [
  { value: 0, suffix: "", label: "Sign-ups needed" },
  { value: 100, suffix: "%", label: "Stays on your computer" },
  { value: 10, suffix: "+", label: "AIs to choose from" },
  { value: 160, suffix: "+", label: "Add-ons" },
];

export interface Plan {
  title: string;
  price: string;
  per: string;
  note: string;
  features: string[];
  cta: string;
  href: string;
  featured?: boolean;
}

export const PLANS: Plan[] = [
  {
    title: "Milo for Mac",
    price: "$0",
    per: "free for now",
    note: "Download → open the folder → double-click Start Milo.",
    features: ["Works on any recent Mac", "Use any AI you like", "One-click add-ons", "Use it from your phone too"],
    cta: "Download for Mac",
    href: DOWNLOAD_URL,
  },
  {
    title: "Milo for Windows",
    price: "$0",
    per: "free for now",
    note: "Download → open the folder → double-click Start Milo.",
    features: ["Works on Windows 10 & 11", "Use any AI you like", "One-click add-ons", "Use it from your phone too"],
    cta: "Download for Windows",
    href: DOWNLOAD_URL,
    featured: true,
  },
];

/** Closing section. */
export const CTA = {
  title: ["Every project.", "Every AI.", "One Milo."],
  line: "Just say what you want.",
  link: "Download Milo",
};

export const FOOTER_LINKS = [
  { title: "Milo", links: [{ label: "How it works", href: "#product" }, { label: "Teams", href: "#swarms" }, { label: "Features", href: "#features" }] },
  { title: "Get it", links: [{ label: "Download", href: "#download" }, { label: "Use on your phone", href: WEB_APP_URL }, { label: "Get Node.js", href: NODE_URL }] },
];

/* ---------- Swarms ---------- */
export interface Role { role: string; model: string; n: number; free?: boolean }
export interface SwarmProject { name: string; status: string; roles: Role[] }

export const SWARMS: SwarmProject[] = [
  {
    name: "YouTube channel",
    status: "Working now",
    roles: [
      { role: "Finds trending topics", model: "Grok 4", n: 3 },
      { role: "Writes scripts", model: "Opus 5.5", n: 4 },
      { role: "Records voice-over", model: "Gemini Flash", n: 2 },
      { role: "Makes images", model: "Gemini Pro", n: 3 },
      { role: "Makes videos", model: "Higgsfield plug-in", n: 5 },
      { role: "Checks the work", model: "Sonnet 5.5", n: 2 },
    ],
  },
  {
    name: "My business",
    status: "Watching 24/7",
    roles: [
      { role: "Catches new leads", model: "Sonnet 5.5", n: 3 },
      { role: "Checks your inbox", model: "Haiku 5.5", n: 3 },
      { role: "Writes call notes", model: "Gemini Flash", n: 2 },
      { role: "Sends follow-ups", model: "Opus 5.5", n: 3 },
      { role: "Watches competitors", model: "Grok 4", n: 2 },
      { role: "Reads your reviews", model: "gpt-oss", n: 2, free: true },
    ],
  },
  {
    name: "Online store",
    status: "3 jobs done",
    roles: [
      { role: "Handles orders", model: "GPT-5 mini", n: 4 },
      { role: "Watches stock", model: "Qwen3", n: 2, free: true },
      { role: "Writes listings", model: "Gemini Pro", n: 3 },
      { role: "Answers customers", model: "Haiku 5.5", n: 3 },
      { role: "Makes ads", model: "Higgsfield plug-in", n: 3 },
      { role: "Checks the work", model: "Sonnet 5.5", n: 2 },
    ],
  },
  {
    name: "My game",
    status: "Building",
    roles: [
      { role: "Builds the world", model: "Opus 5.5", n: 4 },
      { role: "Makes 3D art", model: "Tripo 3D plug-in", n: 4 },
      { role: "Writes game code", model: "Codex", n: 4 },
      { role: "Sound & music", model: "Qwen3", n: 2, free: true },
      { role: "Plays & tests", model: "GPT-5 mini", n: 3 },
      { role: "Checks the work", model: "Sonnet 5.5", n: 2 },
    ],
  },
];

/* ---------- Hero orbit: the AIs and tools circling Milo ---------- */
export const ORBIT: Array<{ name: string; sub: string; mark: string; c1: string; c2: string }> = [
  { name: "Claude", sub: "Opus · Sonnet · Haiku", mark: "C", c1: "#ff9a62", c2: "#d9603b" },
  { name: "ChatGPT", sub: "GPT-5 · Codex", mark: "G", c1: "#5ee0a8", c2: "#10a37f" },
  { name: "Gemini", sub: "Pro · Flash", mark: "✦", c1: "#8ab4ff", c2: "#4b6bff" },
  { name: "Higgsfield", sub: "Video & images", mark: "H", c1: "#f0f0f0", c2: "#8b8b95" },
  { name: "Grok", sub: "xAI", mark: "X", c1: "#cfd3dc", c2: "#5d6270" },
  { name: "Antigravity", sub: "Google", mark: "A", c1: "#7dd3fc", c2: "#6366f1" },
  { name: "Free local AI", sub: "Qwen3 · gpt-oss", mark: "★", c1: "#c4b5fd", c2: "#7c3aed" },
  { name: "Tripo 3D", sub: "3D models", mark: "T", c1: "#fde68a", c2: "#f59e0b" },
  { name: "Notion", sub: "Your docs", mark: "N", c1: "#ffffff", c2: "#b9b9b9" },
  { name: "Any MCP tool", sub: "Plug it in", mark: "+", c1: "#67e8f9", c2: "#0891b2" },
];

/* ---------- Connections section ---------- */
export const CONNECT_ROWS: Array<Array<{ name: string; what: string; mark: string; c1: string; c2: string }>> = [
  [
    { name: "Claude Code", what: "Builds & edits", mark: "C", c1: "#ff9a62", c2: "#d9603b" },
    { name: "Codex", what: "Writes code", mark: "G", c1: "#5ee0a8", c2: "#10a37f" },
    { name: "Antigravity", what: "Google’s agent", mark: "A", c1: "#7dd3fc", c2: "#6366f1" },
    { name: "Gemini", what: "Images & video", mark: "✦", c1: "#8ab4ff", c2: "#4b6bff" },
    { name: "Grok", what: "Live web smarts", mark: "X", c1: "#cfd3dc", c2: "#5d6270" },
    { name: "ChatGPT", what: "All-rounder", mark: "G", c1: "#5ee0a8", c2: "#10a37f" },
    { name: "Local models", what: "Free on your PC", mark: "★", c1: "#c4b5fd", c2: "#7c3aed" },
  ],
  [
    { name: "Higgsfield", what: "AI video & images", mark: "H", c1: "#f0f0f0", c2: "#8b8b95" },
    { name: "Tripo 3D", what: "3D models", mark: "T", c1: "#fde68a", c2: "#f59e0b" },
    { name: "Blender", what: "3D scenes", mark: "B", c1: "#fdba74", c2: "#ea580c" },
    { name: "Notion", what: "Your docs", mark: "N", c1: "#ffffff", c2: "#b9b9b9" },
    { name: "Web browser", what: "Clicks & forms", mark: "◎", c1: "#67e8f9", c2: "#0891b2" },
    { name: "Unreal Engine", what: "Game worlds", mark: "U", c1: "#e5e7eb", c2: "#6b7280" },
    { name: "Any MCP tool", what: "Paste & connect", mark: "+", c1: "#a5b4fc", c2: "#4461ff" },
  ],
];
