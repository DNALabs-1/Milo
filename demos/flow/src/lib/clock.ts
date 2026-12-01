import { useLayoutEffect } from "react";
import { LOOP, SPEED } from "./timeline";

/**
 * One moment of the loop. `t` is the story time (0 – 16, what every beat in timeline.ts is written in); `T` is the
 * seconds since the loop started, which the caret blink, the spinners and the running glow run on.
 */
export type Frame = { t: number; T: number };
type Writer = (f: Frame) => void;

const writers = new Set<Writer>();
let last: Frame | null = null;

/** Draws the moment `seconds` after the loop started (any value: it wraps every 22.857 s) */
export function draw(seconds: number) {
  const T = seconds;
  const t = (((T % LOOP) + LOOP) % LOOP) * SPEED;
  last = { t, T };
  for (const write of writers) write(last);
}

/**
 * Subscribes a component's writer for as long as it's mounted. The writer only touches the component's own
 * elements (through refs) and gets the latest moment at once, so nothing paints in a half-set state.
 */
export function useFrame(write: Writer) {
  useLayoutEffect(() => {
    writers.add(write);
    if (last !== null) write(last);
    return () => {
      writers.delete(write);
    };
  }, [write]);
}
