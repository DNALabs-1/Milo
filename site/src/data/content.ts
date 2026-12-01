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

export type Tab = "AIs" | "Projects" | "Repos" | "Your tabs";

/** Seven tiles per tab (the small fifth tile gets the shortest text). */
export const CAROUSEL: Record<Tab, TileData[]> = {
  AIs: [
    { kicker: "Anthropic", title: "Claude Opus 5.5", tag: "Deep work", hue: 24 },
    { kicker: "OpenAI", title: "GPT-5", tag: "All-rounder", hue: 160 },
    { kicker: "Google", title: "Gemini Pro", tag: "Images & video", hue: 220 },
    { kicker: "Local · Ollama", title: "Qwen3", tag: "Free · on your PC", hue: 280, free: true },
    { kicker: "xAI", title: "Grok 4", hue: 0 },
    { kicker: "Anthropic", title: "Claude Haiku 5.5", tag: "Fast & cheap", hue: 36 },
    { kicker: "OpenAI", title: "Codex", tag: "Writes code", hue: 140 },
  ],
  Projects: [
    { kicker: "YouTube channel", title: "5 Shorts a week", tag: "12 agents", hue: 0, live: true },
    { kicker: "Your business", title: "Leads & follow-ups", tag: "9 agents", hue: 200, live: true },
    { kicker: "Online store", title: "Orders & stock", tag: "8 agents", hue: 150, live: true },
    { kicker: "Game world", title: "Levels & art", tag: "7 agents", hue: 270, live: true },
    { kicker: "Podcast", title: "Ep. 42", hue: 30 },
    { kicker: "Client site", title: "Launch on Friday", tag: "5 agents", hue: 230, live: true },
    { kicker: "Morning", title: "Daily report", tag: "Every day · 7:00", hue: 50 },
  ],
  Repos: [
    { kicker: "remotion-dev", title: "Remotion", tag: "Make videos with code", hue: 220 },
    { kicker: "comfyanonymous", title: "ComfyUI", tag: "Image gen workflows", hue: 300 },
    { kicker: "rtk-ai", title: "rtk", tag: "Save tokens", hue: 120, free: true },
    { kicker: "chongdashu", title: "Unreal MCP", tag: "Build game worlds", hue: 260 },
    { kicker: "yt-dlp", title: "yt-dlp", hue: 0 },
    { kicker: "n8n-io", title: "n8n", tag: "Automations", hue: 20 },
    { kicker: "Your GitHub", title: "Your own repos", tag: "Edit or build your own", hue: 190 },
  ],
  "Your tabs": [
    { kicker: "Dashboard", title: "Channel views", tag: "+18% this week", hue: 0 },
    { kicker: "Daily report", title: "What got done", tag: "Every morning", hue: 45 },
    { kicker: "Chart", title: "Revenue", tag: "Store · 30 days", hue: 150 },
    { kicker: "Checklist", title: "Launch list", tag: "7 of 9 done", hue: 210 },
    { kicker: "Notes", title: "Ideas", hue: 280 },
    { kicker: "Stats", title: "Orders today", tag: "34 orders", hue: 130 },
    { kicker: "Links", title: "Everything I use", tag: "Built in Milo", hue: 240 },
  ],
};
export const DEFAULT_TAB: Tab = "AIs";

/** Closing section: tile, width, height, parallax depth. */
export const CTA_TILES: Array<{ tile: TileData; w: number; h: number; depth: number }> = [
  { tile: { kicker: "Anthropic", title: "Claude Sonnet 5.5", tag: "Writing", hue: 24 }, w: 280, h: 166, depth: 46 },
  { tile: { kicker: "Local · free", title: "gpt-oss", tag: "On your PC", hue: 280, free: true }, w: 210, h: 210, depth: -34 },
  { tile: { kicker: "Google", title: "Gemini Flash", hue: 220 }, w: 139, h: 139, depth: 70 },
  { tile: { kicker: "Online store", title: "Orders", tag: "8 agents", hue: 150, live: true }, w: 210, h: 126, depth: -52 },
];

/* ---------- Links ---------- */
export const DOWNLOAD_URL = "/download/milo.zip";
export const WEB_APP_URL = "/app/";
export const NODE_URL = "https://nodejs.org/en/download";
export const GITHUB_URL = "https://github.com/DNALabs-1/Milo";

/* ---------- Copy ---------- */
export const NAV: Array<{ label: string; href: string }> = [
  { label: "How it works", href: "#product" },
  { label: "Swarms", href: "#swarms" },
  { label: "Features", href: "#features" },
  { label: "Download", href: "#download" },
];

/** Prompt field: language the microphone listens for, and how many images can be attached. */
export const VOICE_LANG = "en-US";
export const MAX_IMAGES = 6;

export const PROMPTS = [
  "Cut this week's video into 5 Shorts and write the titles…",
  "Reply to every new lead and book the calls…",
  "Restock anything under 10 units and update the store…",
];

export const CAPABILITIES = [
  {
    title: "Every AI",
    text: "Claude Code, Codex, Gemini CLI, API keys for Grok, ChatGPT and Gemini, or free local models. Switch any time — Milo just tells you which fits.",
    cta: "See how it works",
    href: "#product",
  },
  {
    title: "Workflow repos",
    text: "160+ hand-picked GitHub repos for video, marketing, games, stores and saving tokens. One click to install or remove — or edit and build your own.",
    cta: "Get Milo",
    href: "#download",
  },
  {
    title: "Your own tabs",
    text: "Build dashboards, charts, checklists and daily reports right inside Milo, so it's shaped around how you work.",
    cta: "Get Milo",
    href: "#download",
  },
];

export const QUOTE = {
  text: "Your projects, keys and chats stay on your computer. They never touch our servers — we never have any of your info.",
  name: "Private by design",
  role: "No account with us. Your data stays yours.",
};

export interface Stat {
  value: number;
  decimals?: number;
  suffix: string;
  label: string;
}

export const STATS: Stat[] = [
  { value: 0, suffix: "", label: "Accounts with us" },
  { value: 100, suffix: "%", label: "On your devices" },
  { value: 10, suffix: "+", label: "AI engines" },
  { value: 160, suffix: "+", label: "Workflow repos" },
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
    per: "free",
    note: "Unzip, double-click Start Milo.",
    features: ["Runs on your Mac", "Every AI and local model", "Workflow repos & your own tabs", "Phone access through the web app"],
    cta: "Download for Mac",
    href: DOWNLOAD_URL,
  },
  {
    title: "Milo for Windows",
    price: "$0",
    per: "free",
    note: "Unzip, double-click Start Milo.",
    features: ["Runs on your PC", "Every AI and local model", "Workflow repos & your own tabs", "Phone access through the web app"],
    cta: "Download for Windows",
    href: DOWNLOAD_URL,
    featured: true,
  },
];

/** Closing section. The second line is the one place the page says what the butterflies mean. */
export const CTA = {
  title: ["Every project.", "Every AI.", "One Milo."],
  line: "Tell it once. Watch the swarm fly.",
  link: "Download Milo",
};

export const FOOTER_LINKS = [
  { title: "Milo", links: [{ label: "How it works", href: "#product" }, { label: "Swarms", href: "#swarms" }, { label: "Features", href: "#features" }] },
  { title: "Get it", links: [{ label: "Download", href: "#download" }, { label: "Open web app", href: WEB_APP_URL }, { label: "Get Node.js", href: NODE_URL }] },
  { title: "Code", links: [{ label: "GitHub", href: GITHUB_URL }] },
];

/* ---------- Swarms ---------- */
export interface Role { role: string; model: string; n: number; free?: boolean }
export interface SwarmProject { name: string; status: string; roles: Role[] }

export const SWARMS: SwarmProject[] = [
  {
    name: "YouTube channel",
    status: "Swarm running",
    roles: [
      { role: "Trend scout", model: "Grok 4", n: 3 },
      { role: "Script writer", model: "Opus 5.5", n: 4 },
      { role: "Voice-over", model: "Gemini Flash", n: 2 },
      { role: "Image gen", model: "Gemini Pro", n: 3 },
      { role: "Video gen", model: "GPT-5", n: 5 },
      { role: "Audit agent", model: "Sonnet 5.5", n: 2 },
    ],
  },
  {
    name: "Your business",
    status: "On watch 24/7",
    roles: [
      { role: "Lead intake", model: "Sonnet 5.5", n: 3 },
      { role: "Inbox watch", model: "Haiku 5.5", n: 3 },
      { role: "Call recaps", model: "Gemini Flash", n: 2 },
      { role: "Follow-up engine", model: "Opus 5.5", n: 3 },
      { role: "Competitor radar", model: "Grok 4", n: 2 },
      { role: "Review watch", model: "gpt-oss", n: 2, free: true },
    ],
  },
  {
    name: "Online store",
    status: "3 handoffs done",
    roles: [
      { role: "Order desk", model: "GPT-5 mini", n: 4 },
      { role: "Stock watch", model: "Qwen3", n: 2, free: true },
      { role: "Product listings", model: "Gemini Pro", n: 3 },
      { role: "Customer replies", model: "Haiku 5.5", n: 3 },
      { role: "Ad creative", model: "GPT-5", n: 3 },
      { role: "Audit agent", model: "Sonnet 5.5", n: 2 },
    ],
  },
  {
    name: "Game world",
    status: "Building",
    roles: [
      { role: "World builder", model: "Opus 5.5", n: 4 },
      { role: "3D assets", model: "Gemini Pro", n: 4 },
      { role: "Gameplay code", model: "Codex", n: 4 },
      { role: "Sound & music", model: "Qwen3", n: 2, free: true },
      { role: "Playtester", model: "GPT-5 mini", n: 3 },
      { role: "Audit agent", model: "Sonnet 5.5", n: 2 },
    ],
  },
];
