import { useLayoutEffect, useRef } from "react";
import { LOOP, frameAt, type Frame } from "./timeline";

// One requestAnimationFrame loop drives the whole scene: each frame it works out the Frame for the time since it
// started (modulo the loop) and hands it to every part, so they all draw the same moment.
//
// ?rec in the URL turns off autoplay: then window.__render(seconds) draws any moment, for frame-by-frame capture
// (record.py does this). window.__ready resolves once the fonts and photos are in and the scene can draw.

type Tick = (f: Frame) => void;

const ticks = new Set<Tick>();

export const REC = new URLSearchParams(location.search).has("rec");
export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

declare global {
  interface Window {
    __render?: (seconds: number) => void;
    __ready?: Promise<void>;
    __LOOP?: number;
  }
}
let markReady = () => {};
window.__ready = new Promise<void>((resolve) => {
  markReady = resolve;
});
window.__LOOP = LOOP;

/** draws the moment `seconds` into the loop, everywhere */
export function render(seconds: number) {
  let t = seconds % LOOP; // exact for times inside the loop (a double modulo would turn 2.6 into 2.5999…)
  if (t < 0) t += LOOP;
  const f = frameAt(t);
  ticks.forEach((tick) => tick(f));
}

/** Starts the scene: the loop from t = 0, or one still frame (reduced motion), or t = 0 only (?rec). Returns a stop. */
export function start(still: number) {
  window.__render = render;
  markReady();
  if (REC) {
    render(0);
    return () => {};
  }
  if (reducedMotion()) {
    render(still);
    return () => {};
  }
  render(0); // before the first paint, so the raw layout never shows
  let t0 = -1;
  let frame = 0;
  const loop = (now: number) => {
    if (t0 < 0) t0 = now;
    render((now - t0) / 1000);
    frame = requestAnimationFrame(loop);
  };
  frame = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(frame);
}

/** calls tick with every frame the scene draws (subscribed before the first paint) */
export function useFrame(tick: Tick) {
  const tickRef = useRef(tick);
  useLayoutEffect(() => {
    tickRef.current = tick;
  });
  useLayoutEffect(() => {
    const subscriber: Tick = (f) => tickRef.current(f);
    ticks.add(subscriber);
    return () => {
      ticks.delete(subscriber);
    };
  }, []);
}
