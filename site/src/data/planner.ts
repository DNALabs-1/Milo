// Turns whatever someone types in the hero field into the team Milo would suggest.
// It's a simple keyword match (the real app asks an AI), but it means the demo always
// answers the request you actually typed.

export interface Step { title: string; ai: string }
export interface Plan { project: string; steps: Step[]; done: string; helpers: number }

const FREE = "free AI on your PC";

const KINDS: Array<{ test: RegExp; project: string; done: string; steps: Step[] }> = [
  {
    test: /youtube|video|shorts?\b|tiktok|reels?\b|clip|vlog|edit(ing)? (my|a|the) (video|footage)/i,
    project: "Video project",
    done: "videos ready for you",
    steps: [
      { title: "Pick the best moments", ai: "Claude" },
      { title: "Write titles & script", ai: "Claude" },
      { title: "Add captions", ai: FREE },
      { title: "Make thumbnails", ai: "Gemini" },
    ],
  },
  {
    test: /store|shop|order|stock|inventory|product|shopify|etsy|amazon|ecommerce|e-commerce/i,
    project: "Online store",
    done: "store updated",
    steps: [
      { title: "Read new orders", ai: "ChatGPT" },
      { title: "Check stock levels", ai: FREE },
      { title: "Write product listings", ai: "Claude" },
      { title: "Answer customers", ai: "Claude" },
    ],
  },
  {
    test: /e-?mail|inbox|lead|follow[- ]?up|client|customer|crm|reply|replies|outreach|sales/i,
    project: "Customers",
    done: "replies ready to send",
    steps: [
      { title: "Read the inbox", ai: FREE },
      { title: "Sort the important ones", ai: "ChatGPT" },
      { title: "Research each person", ai: "Grok" },
      { title: "Draft friendly replies", ai: "Claude" },
    ],
  },
  {
    test: /game|level|unreal|unity|godot|3d|character|world/i,
    project: "Game",
    done: "first playable ready",
    steps: [
      { title: "Plan the world", ai: "Claude" },
      { title: "Make 3D art", ai: "Gemini" },
      { title: "Write the game code", ai: "Codex" },
      { title: "Play-test it", ai: "ChatGPT" },
    ],
  },
  {
    test: /web ?site|landing|web ?page|\bapp\b|dashboard|portfolio|blog/i,
    project: "Website",
    done: "site ready to preview",
    steps: [
      { title: "Plan the pages", ai: "Claude" },
      { title: "Write the words", ai: "Claude" },
      { title: "Design & build it", ai: "Codex" },
      { title: "Test on phone & desktop", ai: "ChatGPT" },
    ],
  },
  {
    test: /social|post|instagram|twitter|\bx\b|linkedin|facebook|marketing|\bads?\b|campaign|content|newsletter/i,
    project: "Marketing",
    done: "posts scheduled",
    steps: [
      { title: "Find what’s trending", ai: "Grok" },
      { title: "Write the posts", ai: "Claude" },
      { title: "Make the images", ai: "Gemini" },
      { title: "Plan the schedule", ai: FREE },
    ],
  },
  {
    test: /image|logo|photo|picture|design|art|poster|flyer|thumbnail/i,
    project: "Design",
    done: "designs ready to pick",
    steps: [
      { title: "Write the creative brief", ai: "Claude" },
      { title: "Make 6 options", ai: "Gemini" },
      { title: "Clean them up", ai: FREE },
      { title: "Pick the best 2", ai: "ChatGPT" },
    ],
  },
  {
    test: /research|report|market|competitor|analy[sz]|compare|study|find out|summar/i,
    project: "Research",
    done: "report ready for you",
    steps: [
      { title: "Search the web", ai: "Grok" },
      { title: "Read & take notes", ai: FREE },
      { title: "Compare the options", ai: "Claude" },
      { title: "Write the report", ai: "ChatGPT" },
    ],
  },
];

const GENERIC: Step[] = [
  { title: "Understand the goal", ai: "Claude" },
  { title: "Research what’s needed", ai: "Grok" },
  { title: "Do the work", ai: "ChatGPT" },
  { title: "Tidy it up", ai: FREE },
];

/** A short name for the project, taken from the request itself. */
function nameFrom(prompt: string, fallback: string) {
  const words = prompt
    .replace(/[^\w\s'’-]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !/^(a|an|the|my|me|for|to|of|and|please|can|you|i|want|need|make|build|create|help|with|this|that|some|new|our|your|it)$/i.test(w));
  const two = words.slice(0, 2).join(" ");
  if (!two) return fallback;
  return two.charAt(0).toUpperCase() + two.slice(1);
}

export function planFor(prompt: string): Plan {
  const p = prompt.trim();
  // the kind of work named first in the request wins ("a website for my shop" is a website)
  let kind: (typeof KINDS)[number] | undefined, at = Infinity;
  for (const k of KINDS) { const m = k.test.exec(p); if (m && m.index < at) { at = m.index; kind = k; } }
  const steps = kind ? kind.steps : GENERIC;
  const helpers = 6 + ((p.length * 7) % 9); // a believable team size that changes with the request
  return { project: nameFrom(p, kind ? kind.project : "Your project"), steps, done: kind ? kind.done : "ready for you", helpers };
}
