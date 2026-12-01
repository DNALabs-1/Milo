import { lerp } from "./motion";

/**
 * The colours the animation writes per frame, as the strings it writes. Static colours are tokens in
 * src/styles/tokens.css; these are mixed from the story time, so they live here (an SVG attribute can't read a CSS
 * variable either). The mint is --mint, #b9f5df = rgb(185, 245, 223).
 */
export const MINT = "#b9f5df";
export const MINT_RGB = "185,245,223";

/** A node's ring and glow while it runs (g pulses 0.2 – 1) and after it's checked (g eases to 0.25) */
export const nodeShadow = (on: boolean, g: number) =>
  `inset 0 0 0 1px rgba(${MINT_RGB},${on ? 0.2 + 0.4 * g : 0.09}),inset 0 1px 0 rgba(255,255,255,.07),0 0 ${34 * g}px -8px rgba(${MINT_RGB},${0.4 * g}),0 24px 40px -20px rgba(0,0,0,.95)`;

/** A sub-node's ring and glow as it pulses (a 0 – 1) */
export const subShadow = (a: number) =>
  `inset 0 0 0 1px rgba(${MINT_RGB},${0.09 + 0.5 * a}),0 0 ${24 * a}px -4px rgba(${MINT_RGB},${0.4 * a}),0 18px 30px -16px rgba(0,0,0,.9)`;

/** A sub-node's dashed wire: mint while it pulses, white 22% at rest */
export const subWire = (a: number) => (a > 0.05 ? `rgba(${MINT_RGB},${0.3 + 0.5 * a})` : "rgba(255,255,255,.22)");

/** The false branch's wire dims from 20% to 8% white as the condition is evaluated (ev 0 – 1) */
export const falseWire = (ev: number) => `rgba(255,255,255,${(0.2 - 0.12 * ev).toFixed(3)})`;

/** The trigger's output port: mint ring and glow while hovered, the port's own ring otherwise */
export const PORT_LIT = `inset 0 0 0 1.5px ${MINT},0 0 12px ${MINT}`;
export const PORT_REST = "inset 0 0 0 1.5px rgba(255,255,255,.35)";

/** The Active switch's knob: light, dark once the switch is past halfway on */
export const KNOB_OFF = "#eef1f0";
export const KNOB_ON = "#06130e";

/** The Active switch's track (tg 0 – 1): white 10% → solid mint */
export const activeTrack = (tg: number) =>
  `rgba(${Math.round(lerp(255, 185, tg))},${Math.round(lerp(255, 245, tg))},${Math.round(lerp(255, 223, tg))},${lerp(0.1, 1, tg)})`;
