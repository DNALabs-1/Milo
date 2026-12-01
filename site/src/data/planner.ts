// Turns whatever someone types in the hero field into the team Milo would suggest.
// It's a simple keyword match (the real app asks an AI), but it means the demo always
// answers the request you actually typed.

export interface Step { title: string; ai: string; doing?: string; out?: string }
export interface Plan { project: string; steps: Step[]; done: string; helpers: number }

const FREE = "free AI on your PC";

const KINDS: Array<{ test: RegExp; project: string; done: string; steps: Step[] }> = [
  {
    test: /youtube|video|shorts?\b|tiktok|reels?\b|clip|vlog|edit(ing)? (my|a|the) (video|footage)/i,
    project: "Video project",
    done: "videos ready for you",
    steps: [
      { title: "Pick the best moments", ai: "Claude", doing: "Watching the footage…", out: "12 best moments" },
      { title: "Write titles & script", ai: "Claude", doing: "Writing title 3 of 5…", out: "5 titles + scripts" },
      { title: "Add captions", ai: FREE, doing: "Timing captions…", out: "Captions for 5 Shorts" },
      { title: "Make thumbnails", ai: "Higgsfield", doing: "Drawing thumbnail 2 of 5…", out: "5 thumbnails" },
    ],
  },
  {
    test: /store|shop|order|stock|inventory|product|shopify|etsy|amazon|ecommerce|e-commerce/i,
    project: "Online store",
    done: "store updated",
    steps: [
      { title: "Read new orders", ai: "ChatGPT", doing: "Reading order 14 of 23…", out: "Today’s orders" },
      { title: "Check stock levels", ai: FREE, doing: "Counting what’s left…", out: "Low-stock list" },
      { title: "Write product listings", ai: "Claude", doing: "Writing listing 4 of 6…", out: "6 new listings" },
      { title: "Answer customers", ai: "Claude", doing: "Replying to Sarah…", out: "9 replies ready" },
    ],
  },
  {
    test: /e-?mail|inbox|lead|follow[- ]?up|client|customer|crm|reply|replies|outreach|sales/i,
    project: "Customers",
    done: "replies ready to send",
    steps: [
      { title: "Read the inbox", ai: FREE, doing: "Reading 48 emails…", out: "Inbox sorted" },
      { title: "Sort the important ones", ai: "ChatGPT", doing: "Flagging hot leads…", out: "7 hot leads" },
      { title: "Research each person", ai: "Grok", doing: "Looking up Acme Co…", out: "Lead notes" },
      { title: "Draft friendly replies", ai: "Claude", doing: "Writing reply 3 of 7…", out: "7 replies to send" },
    ],
  },
  {
    test: /game|level|unreal|unity|godot|3d|character|world/i,
    project: "Game",
    done: "first playable ready",
    steps: [
      { title: "Plan the world", ai: "Claude", doing: "Mapping the island…", out: "World map" },
      { title: "Make 3D art", ai: "Tripo", doing: "Shaping the castle…", out: "14 3D models" },
      { title: "Write the game code", ai: "Codex", doing: "Coding the jump…", out: "Playable build" },
      { title: "Play-test it", ai: "ChatGPT", doing: "Playing level 2…", out: "Bug list" },
    ],
  },
  {
    test: /web ?site|landing|web ?page|\bapp\b|dashboard|portfolio|blog/i,
    project: "Website",
    done: "site ready to preview",
    steps: [
      { title: "Plan the pages", ai: "Claude", doing: "Sketching 5 pages…", out: "Site map" },
      { title: "Write the words", ai: "Claude", doing: "Writing the home page…", out: "All the words" },
      { title: "Design & build it", ai: "Codex", doing: "Building the booking form…", out: "Working website" },
      { title: "Test on phone & desktop", ai: "ChatGPT", doing: "Testing on iPhone…", out: "Test report" },
    ],
  },
  {
    test: /social|post|instagram|twitter|\bx\b|linkedin|facebook|marketing|\bads?\b|campaign|content|newsletter/i,
    project: "Marketing",
    done: "posts scheduled",
    steps: [
      { title: "Find what’s trending", ai: "Grok", doing: "Scanning this week…", out: "10 trending ideas" },
      { title: "Write the posts", ai: "Claude", doing: "Writing post 4 of 10…", out: "10 posts" },
      { title: "Make the images", ai: "Higgsfield", doing: "Making image 3 of 10…", out: "10 images" },
      { title: "Plan the schedule", ai: FREE, doing: "Picking the best times…", out: "2-week schedule" },
    ],
  },
  {
    test: /image|logo|photo|picture|design|art|poster|flyer|thumbnail/i,
    project: "Design",
    done: "designs ready to pick",
    steps: [
      { title: "Write the creative brief", ai: "Claude", doing: "Writing the brief…", out: "Creative brief" },
      { title: "Make 6 options", ai: "Higgsfield", doing: "Making option 4 of 6…", out: "6 designs" },
      { title: "Clean them up", ai: FREE, doing: "Sharpening edges…", out: "Print-ready files" },
      { title: "Pick the best 2", ai: "ChatGPT", doing: "Comparing options…", out: "Top 2 picks" },
    ],
  },
  {
    test: /research|report|market|competitor|analy[sz]|compare|study|find out|summar/i,
    project: "Research",
    done: "report ready for you",
    steps: [
      { title: "Search the web", ai: "Grok", doing: "Reading 30 sources…", out: "Source list" },
      { title: "Read & take notes", ai: FREE, doing: "Taking notes…", out: "Research notes" },
      { title: "Compare the options", ai: "Claude", doing: "Weighing pros and cons…", out: "Comparison table" },
      { title: "Write the report", ai: "ChatGPT", doing: "Writing the summary…", out: "Final report" },
    ],
  },
];

const GENERIC: Step[] = [
  { title: "Understand the goal", ai: "Claude", doing: "Reading your request…", out: "Clear plan" },
  { title: "Research what’s needed", ai: "Grok", doing: "Looking things up…", out: "Research notes" },
  { title: "Do the work", ai: "ChatGPT", doing: "Working on it…", out: "The finished work" },
  { title: "Tidy it up", ai: FREE, doing: "Polishing…", out: "Final version" },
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
  return { project: kind ? kind.project : nameFrom(p, "Your project"), steps, done: kind ? kind.done : "ready for you", helpers };
}
