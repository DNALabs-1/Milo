import { clamp, eio, lerp, seg } from "./motion";
import type { NodeId } from "./layout";

/**
 * Every beat of the loop, in story time t: 16 units, played at 0.7 units per second, so one loop lasts 22.857 s.
 * The stage fades in (0 – 0.4); the pointer clicks the trigger's port (1.62), the picker opens, "AI ag" is typed
 * and AI Agent picked (3.0); the agent, its three sub-nodes and the condition with its two branches pop in, each
 * wire drawing on behind them (3.3 – 7.5); Test workflow is clicked (7.35) and a packet runs the wires while each node
 * spins and checks (7.5 – 11.8); the condition labels its branches (10.15), the log slides up (12.0), the workflow is
 * switched to Active (13.2), and at 14.6 – 16 everything fades back out, the stage last.
 */
export const SPEED = 0.7; // story units per second
export const LOOP = 16 / SPEED; // one loop in seconds
export const STILL_AT = 13.8 / SPEED; // the still shown with reduced motion (seconds): the run done, the log up, Active on

export const FADE_IN = [0, 0.4] as const; // the stage, from black
export const FADE_OUT = [15.6, 16] as const; // the stage, to black

/** When each node pops in: 0.6 units, opacity doubled so it's solid halfway, rising 12 px and growing from 94% */
export const NODE_IN: Record<NodeId, number> = { trig: 0, ai: 3.3, iff: 5.6, crm: 6.1, nur: 6.3, ntf: 6.7 };
export const NODE_POP = 0.6;
export const NODE_RISE = 12;

/** The agent's sub-nodes (chat model, memory, web search): pop in over 0.45 from 85%, dashed wire 0.1 – 0.5 after */
export const SUB_IN = [3.9, 4.1, 4.3];
export const SUB_POP = 0.45;

/** Each wire draws on over 0.7 from its start (w1 trigger → agent … w5 CRM → notify) */
export const WIRE_IN = { w1: 3.5, w2: 5.7, w3: 6.2, w4: 6.4, w5: 6.8 } as const;
export const WIRE_DRAW = 0.7;

/** The trigger's output port is hovered (mint ring and glow, 150%) */
export const PORT_HOVER = [1.2, 1.8] as const;

/** The node picker: opens 1.75 – 2.0, closes 3.15 – 3.35; "AI ag" typed 2.0 – 2.6; the first row lit from 2.6 */
export const PICKER_OPEN = [1.75, 2.0] as const;
export const PICKER_CLOSE = [3.15, 3.35] as const;
export const TYPE_AT = 2.0;
export const TYPE_FOR = 0.6;
export const ROW_LIT = 2.6;

/** Test workflow: pressed 7.35 – 7.5, reads "Running…" 7.5 – 12 */
export const RUN_PRESS = [7.35, 7.5] as const;
export const RUNNING = [7.5, 12] as const;

/** Execution: [start, duration] per node: a spinner from the start, a check and the result after the duration */
export const EXEC: Partial<Record<NodeId, readonly [number, number]>> = {
  trig: [7.5, 0.35],
  ai: [8.25, 1.1],
  iff: [9.8, 0.35],
  crm: [10.55, 0.45],
  ntf: [11.4, 0.4],
};
export const EXEC_END = 15.2; // badges, results and glows clear
export const GLOW_DECAY = 1.5; // a checked node's glow eases from 1.05 down to 0.25 over this
export const GLOW_PULSE = 8; // rad/s of the running node's glow (on the seconds clock)
export const SPIN = 540; // deg/s of the spinner (on the seconds clock)

/** Packets: [wire, start, duration]; a seven-dot comet that lights the wire behind it */
export const PACKETS = [
  ["w1", 7.85, 0.45],
  ["w2", 9.35, 0.5],
  ["w3", 10.3, 0.5],
  ["w5", 11.0, 0.45],
] as const;
export const TRAIL = 0.025; // the dots' spacing, as a fraction of the wire
export const LIT_FADE = [14.6, 0.6] as const; // lit wires fade out from 14.6 over 0.6

/** While the agent thinks, its sub-nodes pulse in turn: a sine at 9 rad per unit, 1.3 rad apart */
export const THINK = [8.3, 9.35] as const;
export const pulse = (t: number, i: number) =>
  t > THINK[0] && t < THINK[1] ? Math.max(0, Math.sin((t - THINK[0]) * 9 - i * 1.3)) : 0;

/** The condition is evaluated: "✓ true" and "✕ false · skipped" fade in, the false branch dims (1 → 0 at the end) */
export const evaluated = (t: number) => seg(t, 10.15, 10.5) * (1 - seg(t, 14.6, 15.2));

/** The execution log: slides up 12.0 – 12.5, lines 0.18 apart over 0.4 each, gone 15.0 – 15.5 */
export const LOG_IN = [12.0, 12.5] as const;
export const LOG_OUT = [15.0, 15.5] as const;
export const LOG_LINE = 12.2;
export const LOG_STAGGER = 0.18;
export const LOG_LINE_IN = 0.4;

/** The Active switch turns on */
export const ACTIVE = [13.2, 13.5] as const;

/** Caret blink: on for half of every second (seconds clock) */
export const caretOn = (T: number) => Math.floor(T * 2) % 2;

/**
 * The pointer: [t, x, y, pressed] keys for the top-left corner of its 22 px box (the arrow's tip is 2, 1.5 in),
 * eased in-out between them; pressed = 88% about the box's centre.
 */
export const POINTER: readonly (readonly [number, number, number, number])[] = [
  [0, 1200, 900, 0],
  [0.9, 1200, 900, 0],
  [1.5, 543, 518, 0],
  [1.62, 543, 518, 1], // presses on the trigger's (hovered, 150%) output port
  [1.75, 543, 518, 0],
  [2.7, 600, 520, 0],
  [2.85, 620, 552, 0],
  [3.0, 620, 552, 1], // picks AI Agent (the tip lands just under the lit first row, as designed)
  [3.15, 620, 552, 0],
  [3.8, 860, 800, 0],
  [5.2, 1080, 620, 0],
  [7.2, 1010, 1010, 0],
  [7.35, 1010, 1010, 1], // presses Test workflow
  [7.5, 1010, 1010, 0],
  [9, 1120, 940, 0],
  [16, 1200, 900, 0],
];

/** Progress of a beat [a, b] (clamped 0 – 1, linear) */
export const progress = (t: number, a: number, d: number) => clamp((t - a) / d);

/** Where the pointer is at t, and whether it's pressed */
export function pointerAt(t: number): readonly [number, number, number] {
  for (let i = 0; i < POINTER.length - 1; i++) {
    const a = POINTER[i];
    const b = POINTER[i + 1];
    if (t >= a[0] && t <= b[0]) {
      const u = eio((t - a[0]) / (b[0] - a[0] || 1));
      return [lerp(a[1], b[1], u), lerp(a[2], b[2], u), a[3]];
    }
  }
  return [1200, 900, 0];
}
