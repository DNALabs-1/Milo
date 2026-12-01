/** Every word on the board: the header, the nodes, the five panels, the activity log and the KPIs */
import type { IconKey } from "./lib/theme";

/** The photos in public/photos: six looks from the shoot, the hero for the before/after, the two people */
const B = import.meta.env.BASE_URL;
export const PHOTO = {
  f0: B + "photos/look-1.jpg",
  f1: B + "photos/look-2.jpg",
  f2: B + "photos/look-3.jpg",
  f3: B + "photos/look-4.jpg",
  f4: B + "photos/look-5.jpg",
  f5: B + "photos/lookbook.jpg",
  hero: B + "photos/hero.jpg",
  ines: B + "photos/ines.jpg",
  kai: B + "photos/kai.jpg",
} as const;
export type PhotoKey = keyof typeof PHOTO;
export const url = (k: PhotoKey) => `url(${PHOTO[k]})`;

export const HEADER = {
  brand: "Milo",
  run: "Online store · Spring drop",
  needs: "1 needs you",
  meta: "6 agents · 2 people",
  pause: "Pause run",
};

/** The five agents on the board: icon, name, line under it */
export const AGENTS = {
  cur: { icon: "cur", name: "Photo picker", sub: "Claude · picks the best shots" },
  ret: { icon: "ret", name: "Photo editor", sub: "Gemini · fixes the colors" },
  copy: { icon: "copy", name: "Writer", sub: "Claude · product descriptions" },
  pub: { icon: "pub", name: "Publisher", sub: "ChatGPT · puts it in the store" },
  trans: { icon: "trans", name: "Translator", sub: "Free AI on your PC" },
} as const satisfies Record<string, { icon: IconKey; name: string; sub: string }>;
export type AgentId = keyof typeof AGENTS;
export const AGENT_IDS: AgentId[] = ["cur", "ret", "copy", "pub", "trans"];

export const TRIGGER = { name: "Shoot upload", sub: "Drive · /spring", more: "+44", count: "48 looks · 2.1 GB", status: "Synced" };
export const STORE = { name: "Storefront", sub: "Online store · EU" };
export const SOCIAL = { name: "Social", sub: "@ateliernord" };
export const PEOPLE = {
  ines: { name: "Ines Varga", role: "Art director · grades", ask: "Photo editor asks · pick a look" },
  kai: { name: "Kai Moreno", role: "Merch lead · launches" },
};

/** The grades: a CSS filter per option (A, B, C), and the raw look before grading */
export const GRADES = [
  "sepia(.3) saturate(1.3) contrast(1.06) brightness(1.02)",
  "saturate(.72) contrast(.95) brightness(1.07)",
  "hue-rotate(14deg) saturate(.55) contrast(.9) brightness(.95)",
];
export const RAW = "saturate(.95) brightness(.86) contrast(.86) sepia(.12)";
export const GRADE_NAMES = ["Warm film", "Soft neutral", "Cool matte"];
export const GRADE_DE = [3.8, 1.2, 2.6];

/** The Curator's six looks and their scores (8.4 and up are picked; look 0 is the hero) */
export const LOOKS: PhotoKey[] = ["f0", "f1", "f2", "f3", "f4", "f5"];
export const SCORES = [9.4, 8.1, 8.8, 9.1, 7.6, 8.4];

/** The Publisher's queue: photo, product, price, colour and sizes */
export const QUEUE: [PhotoKey, string, string, string][] = [
  ["f0", "Linen wrap dress", "€360", "Ecru · 5 sizes"],
  ["f1", "Tailored linen suit", "€420", "Ecru · 6 sizes"],
  ["f2", "Sheer layer top", "€180", "Chalk · 4 sizes"],
  ["f3", "Field shirt", "€150", "White · 5 sizes"],
  ["f4", "Poplin day dress", "€290", "White · 5 sizes"],
  ["f5", "Printed lookbook", "€60", "Print run 400"],
];
export const QUEUE_STEPS = ["Grade", "Copy", "Price", "Live"];
export const QUEUE_DOING = ["grading", "writing copy", "checking price", "going live"];

/** The Copywriter's product and the text it types */
export const PRODUCT = {
  title: "Tailored linen suit",
  line: "€420 · Ecru · XS–XL",
  tags: ["Linen 100%", "Relaxed fit", "Made in Porto"],
  desc: "Cut from washed Portuguese linen, the suit sits easy on the shoulder and softens with every wear. Wide lapels, a single button and trousers with a long, relaxed leg. Ecru, unlined, made to be lived in.",
  langs: [
    ["EN", "Tailored linen suit"],
    ["FR", "Costume en lin"],
    ["DE", "Leinenanzug"],
    ["JA", "リネンスーツ"],
  ] as [string, string][],
};

/** The Retoucher's sliders: name, value, bar fill */
export const ADJUST: [string, string, number][] = [
  ["Exposure", "+0.3 EV", 0.62],
  ["Warmth", "−4", 0.38],
  ["Skin", "12%", 0.24],
];

/** Tool chips: name and swatch */
export type Tool = [string, string];
export const TOOLS: Record<string, Tool[]> = {
  cur: [["Drive", "#4a8cff"], ["Vision", "#b6d4ff"]],
  ret: [["Colour", "#c9bdff"], ["Review", "#7fa8ff"]],
  copy: [["Storefront", "#7fe3b5"], ["Translate", "#7fa8ff"]],
  pub: [["Storefront", "#7fe3b5"], ["CMS", "#ff8a8a"]],
};

/** The activity log: when (s into the loop; negative = before it, already on screen), icon, plain text, the bold part,
 * and any plain text after it */
export type LogLine = [t: number, icon: IconKey, text: string, bold: string, after?: string];
export const LOG: LogLine[] = [
  [-7, "soc", "Social scheduled ", "3 posts"],
  [-5, "pub", "Spring drop is ", "live", " · 48 looks"],
  [-1.4, "cam", "Shoot upload synced ", "48 new looks"],
  [3.0, "cur", "Photo picker chose ", "look 21", " as hero"],
  [6.0, "ret", "Photo editor asked ", "Ines", " to pick a grade"],
  [10.2, "ok", "Ines approved ", "grade B", " for 48 looks"],
  [14.0, "ret", "Photo editor fixed ", "look 32"],
  [18.6, "pub", "Publisher pushed ", "6 looks", " to Storefront"],
  [21.0, "trans", "Translator finished ", "FR · DE · JA"],
  [23.0, "soc", "Social scheduled ", "3 posts"],
  [25.0, "pub", "Spring drop is ", "live", " · 48 looks"],
  [28.6, "cam", "Shoot upload synced ", "48 new looks"],
];

export const KPI = [
  { label: "Looks live", unit: "/ 48" },
  { label: "Hands-on time", unit: "min" },
  { label: "Time saved", unit: "h" },
];
