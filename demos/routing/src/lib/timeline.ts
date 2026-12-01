import { COPY, TASKS, TEAM, type Task } from "../content";
import { CENTER, PLACES, RADIUS, alongFlight, flightPath } from "./layout";

// The whole loop as one pure function of time: frameAt(t) says what every part shows at t seconds. Each task plays
// the same 3.9 s routing on its own clock u = (t − start) × speed, so faster tasks just play it quicker:
//   0 – 0.5    the card rises in at the centre ("New task")
//   0.5 – 2.05 a scan beam sweeps the circle once from the top (0.6 – 1.8 s), "Matching…"; each person's fit score
//              pops up in a chip as the beam passes them and counts up
//   1.9        "Matched": the best fit's chip turns white, the others fade, everyone else dims, the winner grows 8%
//   2.15 – 2.55 a curved link draws from the centre to them; 2.6 – 3.1 the card flies along it and shrinks away
//   3.1 – 3.75 a ripple rings their photo, their load ring grows by LOAD_STEP and glows accent; a toast says
//              "Assigned · <due>" (3.45 – 4.5); the glow fades by 5.4
// After the last task, a summary fades up in the middle and holds until the loop starts again.

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** ease-in-out cubic */
const ease = (t: number) => {
  t = clamp(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
/** ease-out cubic */
const out = (t: number) => {
  t = clamp(t);
  return 1 - Math.pow(1 - t, 3);
};
/** ease-out with a 1.6 overshoot (the photos pop in) */
const back = (t: number) => {
  t = clamp(t);
  const c = 1.6;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};
/** 0 → 1 as t goes from a to b, eased */
const seg = (t: number, a: number, b: number, f = ease) => f((t - a) / (b - a));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** one task's routing at speed 1, seconds */
export const ROUTE = 3.9;
/** how much a landed task adds to its person's load */
export const LOAD_STEP = 0.18;
/** a task is drawn while 0 ≤ u ≤ this */
const TASK_SPAN = 5.5;
const ends = TASKS.map((k) => k.start + ROUTE / k.speed);
/** when the last task's routing ends: the summary comes up 0.1 s later */
export const END = ends[ends.length - 1];
/** the loop: the summary holds for 2.6 s */
export const LOOP = END + 2.6;

/** a fit-score chip goes from translucent to this white (rgb) and its fill alpha from 0.06 to 1 when it wins */
const CHIP_IDLE = [255, 255, 255];
const CHIP_LIT = [242, 241, 238];
const CHIP_IDLE_ALPHA = 0.06;

export interface ChipFrame {
  opacity: number;
  text: string;
  /** rgba() fill */
  fill: string;
  /** dark text on the lit chip */
  dark: boolean;
  /** the hairline ring, until it starts to light */
  ring: boolean;
  scale: number;
}

export interface MemberFrame {
  /** the photo, its rings and the chip's dimming */
  opacity: number;
  scale: number;
  nameOpacity: number;
  /** the load ring's stroke-dashoffset (pathLength 1): 1 − load */
  arc: number;
  /** the accent copy of the load ring, after a task lands */
  glow: number;
  /** "42%" */
  load: string;
  /** null: hidden (opacity 0, the rest left as it was) */
  chip: ChipFrame | null;
}

export interface CardContent {
  task: number;
  /** 0 New task, 1 Matching…, 2 Matched */
  state: 0 | 1 | 2;
  dotOpacity: number;
  /** the spinner's rotation, degrees */
  spin: number;
  matched: boolean;
}

export interface Frame {
  ring: number;
  innerRing: number;
  ticks: number;
  members: MemberFrame[];
  beam: number;
  /** the beam's tip, while a sweep is on (else it stays where it was) */
  beamTip: [number, number] | null;
  link: { d: string; offset: number; opacity: number } | null;
  ripple: { x: number; y: number; r: number; opacity: number } | null;
  toast: { x: number; y: number; opacity: number; lift: number; text: string } | null;
  card: { opacity: number; transform: string; content: CardContent | null };
  summary: { opacity: number; rise: number };
}

const winnerIndex = (k: Task) => TEAM.findIndex((m) => m.id === k.winner);

export function frameAt(t: number): Frame {
  // intro: the rings fade in, the photos pop in one after another, then their load rings draw and names fade up
  const members: MemberFrame[] = TEAM.map((m, i) => {
    const ap = seg(t, 0.15 + i * 0.09, 0.6 + i * 0.09, back);
    // load = base + tasks landed so far
    let ld: number = m.load;
    let hi = 0;
    TASKS.forEach((k) => {
      if (k.winner === m.id) {
        const u = (t - k.start) * k.speed;
        const g = seg(u, 3.1, 3.7);
        ld += LOAD_STEP * g;
        hi = Math.max(hi, g * (1 - seg(u, 4.6, 5.4)));
      }
    });
    const arcIn = seg(t, 0.4 + i * 0.09, 1.2 + i * 0.09);
    return {
      opacity: ap,
      scale: ap,
      nameOpacity: seg(t, 0.45 + i * 0.09, 0.9 + i * 0.09),
      arc: 1 - ld * arcIn,
      glow: hi,
      load: Math.round(ld * 100) + "%",
      chip: null,
    };
  });

  const f: Frame = {
    ring: seg(t, 0, 0.6),
    innerRing: seg(t, 0.2, 0.8),
    ticks: seg(t, 0.1, 0.9),
    members,
    beam: 0,
    beamTip: null,
    link: null,
    ripple: null,
    toast: null,
    card: { opacity: 0, transform: "", content: null },
    summary: { opacity: 0, rise: 0 },
  };

  const dim = TEAM.map(() => 1);
  const grow = TEAM.map(() => 1);

  TASKS.forEach((k, ki) => {
    const u = (t - k.start) * k.speed;
    if (u < 0 || u > TASK_SPAN) return;
    const w = winnerIndex(k);
    const W = PLACES[w];

    // the card at the centre, until it flies
    if (u <= 3.15) {
      const inn = seg(u, 0, 0.5, out);
      f.card.opacity = inn;
      f.card.transform = `translateY(${(1 - inn) * 18}px) scale(${0.96 + 0.04 * inn})`;
      const state = u < 0.6 ? 0 : u < 1.9 ? 1 : 2;
      f.card.content = {
        task: ki,
        state,
        dotOpacity: state === 1 ? 0.4 + 0.6 * Math.abs(Math.sin(u * 6)) : 1,
        spin: u * 540,
        matched: u >= 1.9,
      };
    }

    // the scan beam: one turn from the top, 0.6 – 1.8
    const sweep = clamp((u - 0.6) / 1.2);
    if (u > 0.5 && u < 2.05) {
      f.beam = seg(u, 0.5, 0.7) * (1 - seg(u, 1.85, 2.05));
      const a = ((-90 + 360 * sweep) * Math.PI) / 180;
      f.beamTip = [CENTER + Math.cos(a) * RADIUS, CENTER + Math.sin(a) * RADIUS];
    }

    // fit scores: each chip pops up 0.02 s after the beam passes its person and counts up over 0.45 s
    TEAM.forEach((m, i) => {
      const ui = 0.6 + 1.2 * (((PLACES[i].angle + 90) % 360) / 360) + 0.02;
      const appear = seg(u, ui, ui + 0.25, out);
      const val = Math.round(k.scores[m.id] * seg(u, ui, ui + 0.45, out));
      const win = i === w;
      const op = appear * (win ? 1 - seg(u, 2.95, 3.15) : 1 - seg(u, 1.95, 2.25));
      if (op > 0) {
        const lit = win ? seg(u, 1.95, 2.2) : 0;
        members[i].chip = {
          opacity: op,
          text: val + "%",
          fill: `rgba(${Math.round(lerp(CHIP_IDLE[0], CHIP_LIT[0], lit))},${Math.round(lerp(CHIP_IDLE[1], CHIP_LIT[1], lit))},${Math.round(lerp(CHIP_IDLE[2], CHIP_LIT[2], lit))},${lerp(CHIP_IDLE_ALPHA, 1, lit)})`,
          dark: lit > 0.5,
          ring: !(lit > 0),
          scale: 0.85 + 0.15 * appear + 0.08 * lit,
        };
      }
      const d = seg(u, 1.95, 2.25) * (1 - seg(u, 3.5, 3.9));
      if (!win) dim[i] = Math.min(dim[i], 1 - 0.62 * d);
      else grow[i] = Math.max(grow[i], 1 + 0.08 * seg(u, 1.95, 2.25, out) * (1 - seg(u, 3.6, 3.95)));
    });

    // the link draws, then the card flies along it
    const { control, d } = flightPath(W);
    if (u > 2.1 && u < 3.5) {
      const dr = seg(u, 2.15, 2.55);
      f.link = { d, offset: 1 - dr, opacity: 1 - seg(u, 3.05, 3.4) };
    }
    if (u > 2.6 && u <= 3.15) {
      const s = seg(u, 2.6, 3.1);
      const [x, y] = alongFlight(W, control, s);
      f.card.transform = `translate(${x - CENTER}px,${y - CENTER}px) scale(${lerp(1, 0.08, s)})`;
      f.card.opacity = 1 - seg(u, 2.95, 3.12);
    }

    // landing: a ripple round the photo, then the toast, 112 px towards the centre
    if (u > 3.05 && u < 4.2) {
      const r = seg(u, 3.1, 3.75, out);
      f.ripple = { x: W.x, y: W.y, r: 56 + 40 * r, opacity: (1 - r) * 0.9 };
    }
    if (u > 3.3 && u < 4.6) {
      const to = seg(u, 3.45, 3.7, out) * (1 - seg(u, 4.2, 4.5));
      f.toast = { x: W.x - W.ux * 112, y: W.y - W.uy * 112, opacity: to, lift: (1 - to) * 6, text: `${COPY.assigned} · ${k.due}` };
    }
  });

  members.forEach((m, i) => {
    const ap = m.scale;
    m.opacity = clamp(ap * 1.4) * dim[i];
    m.nameOpacity = m.nameOpacity * dim[i];
    m.scale = Math.max(0, ap) * grow[i];
  });

  const so = seg(t, END + 0.1, END + 0.7, out);
  f.summary = { opacity: so, rise: (1 - so) * 10 };
  return f;
}
