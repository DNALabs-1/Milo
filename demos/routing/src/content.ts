// Every piece of copy, the team and the tasks. Edit freely: the timeline (src/lib/timeline.ts) reads the team's
// order, loads and the tasks' scores and timing from here, and the loop's length follows the last task.

/** where the photos are served from (public/assets/ in this project) */
export const PHOTOS = import.meta.env.BASE_URL + "assets/";

export interface Member {
  id: string;
  name: string;
  role: string;
  /** workload before any task lands, 0 – 1: the ring around the photo and the % after the role */
  load: number;
  /** file in PHOTOS: a square portrait, shown as a 88 px circle (240 × 240 is plenty) */
  photo: string;
}

/** clockwise from the top: five people sit 72° apart on the circle */
export const TEAM = [
  { id: "claude", name: "Claude", role: "Writing & plans", load: 0.42, photo: "claude.svg" },
  { id: "gpt", name: "ChatGPT", role: "All-rounder", load: 0.58, photo: "gpt.svg" },
  { id: "gemini", name: "Gemini", role: "Images & research", load: 0.3, photo: "gemini.svg" },
  { id: "higgs", name: "Higgsfield", role: "Video · plug-in", load: 0.2, photo: "higgs.svg" },
  { id: "local", name: "Free local AI", role: "Private · on your PC", load: 0.35, photo: "local.svg" },
] as const satisfies readonly Member[];

export type MemberId = (typeof TEAM)[number]["id"];

export interface Task {
  title: string;
  /** the card's meta row: a value alone ("Design"), or a muted label and its value ("Est." "3 days") */
  meta: readonly { label?: string; value: string }[];
  /** fit score per person, 0 – 100 */
  scores: Record<MemberId, number>;
  /** who gets it: the card flies to them and their load grows by LOAD_STEP */
  winner: MemberId;
  /** the toast on landing: "Assigned · <due>" */
  due: string;
  /** seconds into the loop when the card appears */
  start: number;
  /** playback speed of its 3.9 s routing (1.3 = 3 s) */
  speed: number;
}

export const TASKS: readonly Task[] = [
  {
    title: "Write the video script",
    meta: [{ value: "Writing" }, { label: "Est.", value: "4 min" }, { label: "Project", value: "YouTube" }],
    scores: { claude: 94, gpt: 81, gemini: 62, higgs: 12, local: 55 },
    winner: "claude",
    due: "4 min",
    start: 1.1,
    speed: 1,
  },
  {
    title: "Make the intro video",
    meta: [{ value: "Video" }, { label: "Est.", value: "6 min" }, { label: "Uses", value: "Plug-in" }],
    scores: { claude: 18, gpt: 34, gemini: 58, higgs: 96, local: 9 },
    winner: "higgs",
    due: "rendering",
    start: 5.0,
    speed: 1.3,
  },
  {
    title: "Sort 48 new emails",
    meta: [{ value: "Inbox" }, { label: "Cost", value: "Free" }, { label: "Data", value: "Stays private" }],
    scores: { claude: 71, gpt: 66, gemini: 40, higgs: 3, local: 92 },
    winner: "local",
    due: "free",
    start: 8.0,
    speed: 1.3,
  },
];

export const COPY = {
  title: "Milo picks the best AI for each job",
  /** the card's tag: before the scan, while it sweeps, once the best fit is picked */
  states: ["New job", "Matching…", "Matched"],
  finding: "Finding the best AI…",
  matchedWith: "Best fit:",
  fit: "% fit",
  assigned: "Started",
  summary: "3 jobs, 3 best fits",
  summaryNote: "Milo picks · you can always swap",
} as const;
