/** Every word on the board: the header, the nodes, the five panels, the activity log and the KPIs */
import type { IconKey } from "./lib/theme";

/** The photos in public/photos: six looks from the shoot, the hero for the before/after, the two people */
const B = import.meta.env.BASE_URL;
/** Which business the board shows: ?s=store (default), app, game or biz */
export type Scenario = "store" | "app" | "game" | "biz";
const raw = new URLSearchParams(location.search).get("s");
export const SCENE: Scenario = raw === "app" || raw === "game" || raw === "biz" ? raw : "store";
const P = B + "photos/" + (SCENE === "store" ? "" : SCENE + "/");
const pick = <T,>(m: Record<Scenario, T>) => m[SCENE];
export const PHOTO = {
  f0: P + "look-1.jpg",
  f1: P + "look-2.jpg",
  f2: P + "look-3.jpg",
  f3: P + "look-4.jpg",
  f4: P + "look-5.jpg",
  f5: P + "lookbook.jpg",
  hero: P + "hero.jpg",
  ines: P + "ines.jpg",
  kai: P + "kai.jpg",
} as const;
export type PhotoKey = keyof typeof PHOTO;
export const url = (k: PhotoKey) => `url(${PHOTO[k]})`;

export const HEADER = {
  brand: "Milo",
  run: pick({ store: "Online store · Spring drop", app: "Habit app · v2.0 launch", game: "Island Quest · art pass", biz: "Bloom Bakery · holiday promo" }),
  needs: "1 needs you",
  meta: "6 agents · 2 people",
  pause: "Pause run",
};

/** The five agents on the board: icon, name, line under it */
export const AGENTS = pick({
  store: {
    cur: { icon: "cur", name: "Photo picker", sub: "Claude · picks the best shots" },
    ret: { icon: "ret", name: "Photo editor", sub: "Gemini · fixes the colors" },
    copy: { icon: "copy", name: "Writer", sub: "Claude · product descriptions" },
    pub: { icon: "pub", name: "Publisher", sub: "ChatGPT · puts it in the store" },
    trans: { icon: "trans", name: "Translator", sub: "Free AI on your PC" },
  },
  app: {
    cur: { icon: "cur", name: "Screen picker", sub: "Claude · picks the best screens" },
    ret: { icon: "ret", name: "Theme designer", sub: "Gemini · colours & dark mode" },
    copy: { icon: "copy", name: "Writer", sub: "Claude · App Store text" },
    pub: { icon: "pub", name: "Publisher", sub: "ChatGPT · ships the release" },
    trans: { icon: "trans", name: "Translator", sub: "Free AI on your PC" },
  },
  game: {
    cur: { icon: "cur", name: "Art director", sub: "Claude · picks the best concepts" },
    ret: { icon: "ret", name: "Lighting artist", sub: "Higgsfield plug-in · mood" },
    copy: { icon: "copy", name: "Writer", sub: "Claude · Steam page" },
    pub: { icon: "pub", name: "Publisher", sub: "ChatGPT · Steam + devlog" },
    trans: { icon: "trans", name: "Translator", sub: "Free AI on your PC" },
  },
  biz: {
    cur: { icon: "cur", name: "Ad picker", sub: "Claude · picks the best ads" },
    ret: { icon: "ret", name: "Designer", sub: "Higgsfield plug-in · polish" },
    copy: { icon: "copy", name: "Writer", sub: "Claude · ad & post text" },
    pub: { icon: "pub", name: "Publisher", sub: "ChatGPT · website + ads" },
    trans: { icon: "trans", name: "Translator", sub: "Free AI on your PC" },
  },
} as const) satisfies Record<string, { icon: IconKey; name: string; sub: string }>;
export type AgentId = keyof typeof AGENTS;
export const AGENT_IDS: AgentId[] = ["cur", "ret", "copy", "pub", "trans"];

export const TRIGGER = pick({
  store: { name: "Shoot upload", sub: "Drive · /spring", more: "+44", count: "48 looks · 2.1 GB", status: "Synced" },
  app: { name: "Design upload", sub: "Figma · /v2", more: "+44", count: "48 screens · 120 MB", status: "Synced" },
  game: { name: "Art drop", sub: "Drive · /concepts", more: "+44", count: "48 concepts · 1.4 GB", status: "Synced" },
  biz: { name: "Ad ideas", sub: "Canva · /holiday", more: "+44", count: "48 ads · 300 MB", status: "Synced" },
});
export const STORE = pick({ store: { name: "Storefront", sub: "Online store · EU" }, app: { name: "App Store", sub: "iOS + Android" }, game: { name: "Steam", sub: "Store page" }, biz: { name: "Website", sub: "bloombakery.com" } });
export const SOCIAL = pick({ store: { name: "Social", sub: "@ateliernord" }, app: { name: "Social", sub: "@habitapp" }, game: { name: "Discord", sub: "Community" }, biz: { name: "Instagram", sub: "@bloombakery" } });
export const PEOPLE = pick({
  store: { ines: { name: "Ines Varga", role: "Art director · grades", ask: "Photo editor asks · pick a look" }, kai: { name: "Kai Moreno", role: "Merch lead · launches" } },
  app: { ines: { name: "You", role: "Founder · approves design", ask: "Theme designer asks · pick a theme" }, kai: { name: "Sam Lee", role: "Marketing · launches" } },
  game: { ines: { name: "You", role: "Director · signs off art", ask: "Lighting artist asks · pick a mood" }, kai: { name: "Riley Jones", role: "Producer · releases" } },
  biz: { ines: { name: "You", role: "Owner · approves ads", ask: "Designer asks · pick a style" }, kai: { name: "Maya Brooks", role: "Manager · posts & offers" } },
});

/** The grades: a CSS filter per option (A, B, C), and the raw look before grading */
export const GRADES = pick({
  store: ["sepia(.3) saturate(1.3) contrast(1.06) brightness(1.02)", "saturate(.72) contrast(.95) brightness(1.07)", "hue-rotate(14deg) saturate(.55) contrast(.9) brightness(.95)"],
  app: ["saturate(1.15) contrast(1.05)", "hue-rotate(160deg) saturate(1.1)", "hue-rotate(-40deg) saturate(1.2) brightness(1.05)"],
  game: ["sepia(.35) saturate(1.4) hue-rotate(-12deg) brightness(1.05)", "hue-rotate(25deg) saturate(.7) brightness(1.05)", "saturate(.6) contrast(1.2) brightness(.85)"],
  biz: ["saturate(1.3) contrast(1.05)", "saturate(.75) brightness(1.06)", "hue-rotate(-25deg) saturate(1.1)"],
});
export const RAW = "saturate(.95) brightness(.86) contrast(.86) sepia(.12)";
export const GRADE_NAMES = pick({ store: ["Warm film", "Soft neutral", "Cool matte"], app: ["Midnight", "Ocean", "Sunset"], game: ["Golden hour", "Moonlight", "Storm"], biz: ["Bold", "Soft", "Warm"] });
export const GRADE_DE = [3.8, 1.2, 2.6];

/** The Curator's six looks and their scores (8.4 and up are picked; look 0 is the hero) */
export const LOOKS: PhotoKey[] = ["f0", "f1", "f2", "f3", "f4", "f5"];
export const SCORES = [9.4, 8.1, 8.8, 9.1, 7.6, 8.4];

/** The Publisher's queue: photo, product, price, colour and sizes */
export const QUEUE: [PhotoKey, string, string, string][] = pick({
  store: [
    ["f0", "Linen wrap dress", "€360", "Ecru · 5 sizes"],
    ["f1", "Tailored linen suit", "€420", "Ecru · 6 sizes"],
    ["f2", "Sheer layer top", "€180", "Chalk · 4 sizes"],
    ["f3", "Field shirt", "€150", "White · 5 sizes"],
    ["f4", "Poplin day dress", "€290", "White · 5 sizes"],
    ["f5", "Printed lookbook", "€60", "Print run 400"],
  ],
  app: [
    ["f0", "Today screen", "v2.0", "iPhone · iPad"],
    ["f1", "Streaks", "v2.0", "Light · dark"],
    ["f2", "Weekly stats", "v2.0", "iPhone · Android"],
    ["f3", "New habit", "v2.0", "All sizes"],
    ["f4", "Reminders", "v2.0", "Light · dark"],
    ["f5", "Welcome", "v2.0", "Store preview"],
  ],
  game: [
    ["f0", "Crystal shore", "Level 3", "Key art"],
    ["f1", "Sky island", "Level 3", "Background"],
    ["f2", "Ember peaks", "Level 4", "Background"],
    ["f3", "Moss valley", "Level 2", "Store shot"],
    ["f4", "Red canyon", "Level 5", "Store shot"],
    ["f5", "Night pass", "Trailer", "Thumbnail"],
  ],
  biz: [
    ["f0", "Fresh at 7am", "$0.80/day", "Instagram"],
    ["f1", "20% off cakes", "$1.20/day", "Facebook"],
    ["f2", "Matcha buns", "$0.80/day", "Instagram"],
    ["f3", "Order online", "$2.00/day", "Google"],
    ["f4", "Holiday boxes", "$1.50/day", "Website"],
    ["f5", "Spring menu", "Free", "Window poster"],
  ],
});
export const QUEUE_STEPS = pick({ store: ["Grade", "Copy", "Price", "Live"], app: ["Theme", "Text", "Check", "Live"], game: ["Light", "Text", "Check", "Live"], biz: ["Style", "Text", "Budget", "Live"] });
export const QUEUE_DOING = pick({ store: ["grading", "writing copy", "checking price", "going live"], app: ["theming", "writing text", "checking", "going live"], game: ["lighting", "writing text", "checking", "going live"], biz: ["styling", "writing text", "setting budget", "going live"] });

/** The Copywriter's product and the text it types */
export const PRODUCT = pick({
  store: {
    title: "Tailored linen suit",
    line: "€420 · Ecru · XS–XL",
    tags: ["Linen 100%", "Relaxed fit", "Made in Porto"],
    desc: "Cut from washed Portuguese linen, the suit sits easy on the shoulder and softens with every wear. Wide lapels, a single button and trousers with a long, relaxed leg. Ecru, unlined, made to be lived in.",
    langs: [["EN", "Tailored linen suit"], ["FR", "Costume en lin"], ["DE", "Leinenanzug"], ["JA", "リネンスーツ"]] as [string, string][],
  },
  app: {
    title: "Habit — streaks that stick",
    line: "Free · iOS & Android · 4.8★",
    tags: ["Streaks", "Reminders", "Dark mode"],
    desc: "Build habits that last, one day at a time. Track anything in a tap, keep your streak alive with gentle reminders, and see your week at a glance. New in 2.0: themes, widgets and a calmer dark mode.",
    langs: [["EN", "Habit — streaks that stick"], ["FR", "Habit — des séries qui durent"], ["DE", "Habit — Serien, die bleiben"], ["JA", "続く習慣トラッカー"]] as [string, string][],
  },
  game: {
    title: "Island Quest",
    line: "$14.99 · PC · Early access",
    tags: ["Exploration", "Co-op", "Cozy"],
    desc: "Sail between floating islands, light the old crystal towers and build a home on the edge of the sky. Island Quest is a cozy co-op adventure about curiosity, friends and the quiet between storms.",
    langs: [["EN", "Island Quest"], ["FR", "La Quête des Îles"], ["DE", "Inselreise"], ["JA", "アイランドクエスト"]] as [string, string][],
  },
  biz: {
    title: "Holiday boxes are here",
    line: "$32 · 12 treats · gift-wrapped",
    tags: ["Fresh daily", "Local", "Order online"],
    desc: "Twelve of our favourite treats, baked this morning and wrapped for giving: croissants, matcha buns, cinnamon knots and more. Order online, pick up in fifteen minutes, and skip the holiday line.",
    langs: [["EN", "Holiday boxes"], ["ES", "Cajas navideñas"], ["FR", "Coffrets de fêtes"], ["VI", "Hộp quà lễ"]] as [string, string][],
  },
});

/** The Retoucher's sliders: name, value, bar fill */
export const ADJUST: [string, string, number][] = pick({
  store: [["Exposure", "+0.3 EV", 0.62], ["Warmth", "−4", 0.38], ["Skin", "12%", 0.24]] as [string, string, number][],
  app: [["Contrast", "+12%", 0.62], ["Accent", "Indigo", 0.48], ["Corners", "16 px", 0.34]] as [string, string, number][],
  game: [["Sun", "+0.4", 0.62], ["Fog", "18%", 0.38], ["Glow", "24%", 0.44]] as [string, string, number][],
  biz: [["Brightness", "+8%", 0.58], ["Colour pop", "+20%", 0.5], ["Text size", "Large", 0.7]] as [string, string, number][],
});

/** Tool chips: name and swatch */
export type Tool = [string, string];
export const TOOLS: Record<string, Tool[]> = pick({
  store: { cur: [["Drive", "#4a8cff"], ["Vision", "#b6d4ff"]], ret: [["Colour", "#c9bdff"], ["Review", "#7fa8ff"]], copy: [["Storefront", "#7fe3b5"], ["Translate", "#7fa8ff"]], pub: [["Storefront", "#7fe3b5"], ["CMS", "#ff8a8a"]] },
  app: { cur: [["Figma", "#ff8a8a"], ["Vision", "#b6d4ff"]], ret: [["Themes", "#c9bdff"], ["Review", "#7fa8ff"]], copy: [["App Store", "#7fe3b5"], ["Translate", "#7fa8ff"]], pub: [["App Store", "#7fe3b5"], ["TestFlight", "#7fa8ff"]] },
  game: { cur: [["Drive", "#4a8cff"], ["Vision", "#b6d4ff"]], ret: [["Higgsfield", "#e5e5e5"], ["Review", "#7fa8ff"]], copy: [["Steam", "#7fe3b5"], ["Translate", "#7fa8ff"]], pub: [["Steam", "#7fe3b5"], ["Discord", "#a5b4fc"]] },
  biz: { cur: [["Canva", "#4a8cff"], ["Vision", "#b6d4ff"]], ret: [["Higgsfield", "#e5e5e5"], ["Review", "#7fa8ff"]], copy: [["Website", "#7fe3b5"], ["Translate", "#7fa8ff"]], pub: [["Meta Ads", "#7fa8ff"], ["Google", "#ff8a8a"]] },
});

/** The activity log: when (s into the loop; negative = before it, already on screen), icon, plain text, the bold part,
 * and any plain text after it */
export type LogLine = [t: number, icon: IconKey, text: string, bold: string, after?: string];
const W = pick({ store: ["look", "looks", "Spring drop", "Storefront", "Ines", "grade"], app: ["screen", "screens", "Version 2.0", "App Store", "You", "theme"], game: ["concept", "concepts", "Level 3 art", "Steam", "You", "mood"], biz: ["ad", "ads", "Holiday promo", "Website", "You", "style"] });
const [w1, wN, drop, shop, boss, grade] = W;
const upload = TRIGGER.name;
export const LOG: LogLine[] = [
  [-7, "soc", `${SOCIAL.name} scheduled `, "3 posts"],
  [-5, "pub", `${drop} is `, "live", ` · 48 ${wN}`],
  [-1.4, "cam", `${upload} synced `, `48 new ${wN}`],
  [3.0, "cur", `${AGENTS.cur.name} chose `, `${w1} 21`, " as hero"],
  [6.0, "ret", `${AGENTS.ret.name} asked `, boss, ` to pick a ${grade}`],
  [10.2, "ok", `${boss === "You" ? "You" : boss} approved `, `${grade} B`, ` for 48 ${wN}`],
  [14.0, "ret", `${AGENTS.ret.name} finished `, `${w1} 32`],
  [18.6, "pub", "Publisher pushed ", `6 ${wN}`, ` to ${shop}`],
  [21.0, "trans", "Translator finished ", "4 languages"],
  [23.0, "soc", `${SOCIAL.name} scheduled `, "3 posts"],
  [25.0, "pub", `${drop} is `, "live", ` · 48 ${wN}`],
  [28.6, "cam", `${upload} synced `, `48 new ${wN}`],
];

export const KPI = [
  { label: `${wN.charAt(0).toUpperCase() + wN.slice(1)} live`, unit: "/ 48" },
  { label: "Hands-on time", unit: "min" },
  { label: "Time saved", unit: "h" },
];

/** Words in the panels and the engine's live text that change with the business. Whole strings first, then words. */
const SWAP: Record<Scenario, Array<[RegExp, string]>> = {
  store: [],
  app: [[/Grading/g, "Theming"], [/Ines Varga/g, "You"], [/Kai Moreno/g, "Sam Lee"], [/\bInes\b/g, "you"], [/\bKai\b/g, "Sam"], [/light, pose and fit/g, "clarity, flow and fit"], [/Full look visible/g, "Whole screen readable"], [/No harsh shadows · face in frame/g, "High contrast · big tap targets"], [/Spring, sunlit, honest skin/g, "Calm, clear, friendly"], [/Moodboard “Field notes”/g, "Moodboard “Morning light”"], [/Skin tone kept/g, "Text stays readable"], [/Dust and lint removed/g, "Icons lined up"], [/Colour & skin · grade v3/g, "Colours & dark mode · theme v3"], [/Quiet, tactile, no hype/g, "Warm, simple, no jargon"], [/Max 60 words · no emojis/g, "Max 80 words · one emoji"], [/Auto-publish under €500/g, "Auto-ship small fixes"], [/approves the rest/g, "approves the release"], [/Storefront \+ lookbook/g, "App Store + website"], [/Silk slip/g, "Widgets"], [/Photo editor/g, "Theme designer"], [/Photo picker/g, "Screen picker"], [/lookbook/g, "preview"], [/Looks/g, "Screens"], [/looks/g, "screens"], [/Look/g, "Screen"], [/\blook\b/g, "screen"], [/the drop/g, "the release"], [/grade/g, "theme"], [/Grade/g, "Theme"], [/Storefront/g, "App Store"], [/Published/g, "Shipped"]],
  game: [[/Grading/g, "Lighting"], [/Ines Varga/g, "You"], [/Kai Moreno/g, "Riley Jones"], [/\bInes\b/g, "you"], [/\bKai\b/g, "Riley"], [/light, pose and fit/g, "mood, shape and story"], [/Full look visible/g, "Clear silhouette"], [/No harsh shadows · face in frame/g, "Fits the world · readable at small size"], [/Spring, sunlit, honest skin/g, "Cozy, glowing, mysterious"], [/Moodboard “Field notes”/g, "Moodboard “Sky islands”"], [/Skin tone kept/g, "Colours match the world"], [/Dust and lint removed/g, "Seams cleaned up"], [/Colour & skin · grade v3/g, "Light & mood · pass v3"], [/Quiet, tactile, no hype/g, "Warm, curious, no spoilers"], [/Max 60 words · no emojis/g, "Max 80 words · no caps lock"], [/Auto-publish under €500/g, "Auto-post devlogs"], [/approves the rest/g, "approves store art"], [/Storefront \+ lookbook/g, "Steam + devlog"], [/Silk slip/g, "Sky island"], [/Photo editor/g, "Lighting artist"], [/Photo picker/g, "Art director"], [/lookbook/g, "trailer"], [/Looks/g, "Concepts"], [/looks/g, "concepts"], [/Look/g, "Concept"], [/\blook\b/g, "concept"], [/the drop/g, "this level"], [/grade/g, "mood"], [/Grade/g, "Mood"], [/Storefront/g, "Steam"]],
  biz: [[/Grading/g, "Styling"], [/Ines Varga/g, "You"], [/Kai Moreno/g, "Maya Brooks"], [/\bInes\b/g, "you"], [/\bKai\b/g, "Maya"], [/light, pose and fit/g, "message, colour and click-power"], [/Full look visible/g, "Offer easy to read"], [/No harsh shadows · face in frame/g, "Logo visible · one clear message"], [/Spring, sunlit, honest skin/g, "Warm, fresh, homemade"], [/Moodboard “Field notes”/g, "Brand kit “Bloom”"], [/Skin tone kept/g, "Brand colours kept"], [/Dust and lint removed/g, "Typos fixed"], [/Colour & skin · grade v3/g, "Colour & layout · style v3"], [/Quiet, tactile, no hype/g, "Friendly, local, no hype"], [/Max 60 words · no emojis/g, "Max 40 words · one emoji"], [/Auto-publish under €500/g, "Auto-post under $5/day"], [/approves the rest/g, "approves bigger spends"], [/Storefront \+ lookbook/g, "Website + ads"], [/Silk slip/g, "Matcha buns"], [/Photo editor/g, "Designer"], [/Photo picker/g, "Ad picker"], [/lookbook/g, "poster"], [/Looks/g, "Ads"], [/looks/g, "ads"], [/Look/g, "Ad"], [/\blook\b/g, "ad"], [/the drop/g, "the promo"], [/grade/g, "style"], [/Grade/g, "Style"], [/Storefront/g, "Website"], [/€/g, "$"]],
};
/** Rewrites a piece of fixed text for the business on show (the store needs no changes). */
export const tx = (s: string) => SWAP[SCENE].reduce((v, [re, to]) => v.replace(re, to), s);
