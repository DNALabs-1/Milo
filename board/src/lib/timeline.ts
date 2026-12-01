/** The 30-s autoplay: where the demo cursor goes and what it does, and the counts every agent shows at time t */
import { LOOP, NODES, panelBox, type NodeId } from "./board";
import { clamp, lin } from "./math";

type Pt = [number, number];
const grade = panelBox("grade"), ret = panelBox("ret");
/** A point inside a node (its card's upper middle) */
const onNode = (id: NodeId, dx = 130, dy = 44): Pt => [NODES[id].x + dx, NODES[id].y + dy];
const P = {
  out: [1500, 1120] as Pt,
  cur: onNode("cur"),
  ines: onNode("ines", 150),
  ask: onNode("ines", 170, 96),
  option: (i: number): Pt => [grade.x + 24 + i * 174 + 81, grade.y + 104 + 48 + 92],
  approve: [grade.x + 24 + 512 - 68, grade.y + grade.h - 24 - 22] as Pt,
  close: (b: { x: number; y: number }): Pt => [b.x + 840 - 36, b.y + 40],
  ret: onNode("ret"),
  knob: (k: number): Pt => [ret.x + 24 + 512 * k + 4, ret.y + 104 + 48 + 150],
  pub: onNode("pub"),
};

/** The cursor's path: [time, point]; between keys it eases in-out along a slight arc */
export const PATH: [number, Pt][] = [
  [0, P.out], [0.4, P.out], [1.2, P.cur], [2.0, P.cur], [3.0, [700, 420]], [5.4, [860, 300]],
  [5.9, P.close(panelBox("cur"))], [6.3, P.close(panelBox("cur"))], [7.0, [900, 240]], [7.5, P.ines], [7.7, P.ines],
  [7.95, P.ask], [8.2, P.ask], [9.0, P.option(1)], [9.4, P.option(1)], [9.9, P.approve], [10.4, P.approve],
  [11.4, [760, 300]], [12.0, P.ret], [12.5, P.ret], [13.2, P.knob(0.5)], [13.5, P.knob(0.5)], [14.3, P.knob(0.12)],
  [14.6, P.knob(0.12)], [15.6, P.knob(0.88)], [15.9, P.knob(0.88)], [16.5, P.knob(0.5)], [16.8, P.knob(0.5)],
  [17.3, P.close(ret)], [17.6, P.close(ret)], [18.3, P.pub], [18.7, P.pub], [19.6, [900, 700]], [21.6, [1000, 640]],
  [22.2, P.close(panelBox("pub"))], [22.6, P.close(panelBox("pub"))], [23.8, P.out], [LOOP, P.out],
];

/** What the demo does: an action, plus the hover it sets and the element it clicks (press + click ring) or presses */
export type Act =
  | { do: "open"; id: NodeId }
  | { do: "close" }
  | { do: "pick"; i: number }
  | { do: "approve" }
  | { do: "ask" }
  | { do: "drag"; on: boolean }
  | { do: "drop" };
export type Cue = { t: number; hover?: NodeId | null; click?: string; press?: string; act?: Act };
export const CUES: Cue[] = [
  { t: 1.5, hover: "cur" },
  { t: 1.9, click: "n_cur", act: { do: "open", id: "cur" } },
  { t: 6.0, act: { do: "ask" } },
  { t: 6.2, click: "x", act: { do: "close" }, hover: null },
  { t: 7.5, hover: "ines" },
  { t: 8.1, click: "n_ines", act: { do: "open", id: "ines" } },
  { t: 9.3, click: "op1", act: { do: "pick", i: 1 } },
  { t: 10.2, click: "apv", act: { do: "approve" } },
  { t: 10.9, act: { do: "close" }, hover: null },
  { t: 12.1, hover: "ret" },
  { t: 12.4, click: "n_ret", act: { do: "open", id: "ret" } },
  { t: 13.5, act: { do: "drag", on: true }, press: "knob" },
  { t: 16.8, act: { do: "drag", on: false } },
  { t: 17.5, click: "x", act: { do: "close" }, hover: null },
  { t: 18.2, hover: "pub" },
  { t: 18.6, click: "n_pub", act: { do: "open", id: "pub" } },
  { t: 22.5, click: "x", act: { do: "close" }, hover: null },
  /** The drop resets: every count rolls back to the start over 1.6 s, ready for the next loop */
  { t: 27.4, act: { do: "drop" } },
];
/** Where each count starts the loop (and rolls back to after the drop) */
export const START = { cur: 20, ret: 18, copy: 16, trans: 11, pub: 7 };
export type Counts = typeof START;
export const TOTAL = 48;

/** Looks done per agent at t: each works at its own pace; the Retoucher stops while it waits for Ines and resumes
 *  0.8 s after her approval at 4.4 / s; the Publisher follows the slower of Retoucher and Translator */
export function counts(t: number, askT: number, apprT: number): Counts {
  const cur = clamp(20 + 2 * t, 0, TOTAL);
  let ret: number;
  if (askT < 0 || t < askT) ret = 18 + t;
  else if (apprT < 0 || t < apprT + 0.8) ret = 18 + askT;
  else ret = Math.min(TOTAL, 18 + askT + 4.4 * (t - apprT - 0.8));
  const copy = clamp(16 + 2 * t, 0, TOTAL), trans = clamp(11 + 2.2 * t, 0, TOTAL);
  const pub = clamp(Math.min(ret, trans) - 4 * (1 - lin(23, 25, t)), 0, TOTAL);
  return { cur, ret, copy, trans, pub };
}
