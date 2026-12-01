import { Fragment, useCallback, useRef } from "react";
import { useFrame } from "../lib/clock";
import { FALSE_LABEL, TRUE_LABEL } from "../lib/content";
import { FALSE_Y, LABEL_X, STAGE_H, STAGE_W, SUB_WIRES, TRUE_Y, WIRE_IDS, WIRES, type WireId } from "../lib/layout";
import { clamp, eio, seg } from "../lib/motion";
import { MINT, falseWire, subWire } from "../lib/palette";
import { LIT_FADE, PACKETS, SUB_IN, TRAIL, WIRE_DRAW, WIRE_IN, evaluated, progress, pulse } from "../lib/timeline";
import styles from "./Wires.module.css";

const DOTS = 7; // the packet's comet: dots shrinking and fading behind the head, then a blurred glow
const GLOW_ID = "knotwire-packet-glow";

/**
 * Every wire on one SVG under the nodes: the agent's dashed sub-node wires, the five flow wires (each a grey base
 * that draws on, and a mint copy the packet lights; the false branch has none), the branch labels and the packet.
 * The SVG attributes are written per frame, so their colours are attributes, not CSS.
 */
export function Wires() {
  const subs = useRef<(SVGPathElement | null)[]>([]);
  const base = useRef<Partial<Record<WireId, SVGPathElement | null>>>({});
  const lit = useRef<Partial<Record<WireId, SVGPathElement | null>>>({});
  const trueLabel = useRef<SVGTextElement>(null);
  const falseLabel = useRef<SVGTextElement>(null);
  const packet = useRef<SVGGElement>(null);

  useFrame(
    useCallback(({ t }) => {
      SUB_IN.forEach((at, i) => {
        const sw = subs.current[i]!;
        sw.setAttribute("opacity", String(seg(t, at + 0.1, at + 0.5)));
        sw.setAttribute("stroke", subWire(pulse(t, i)));
      });
      for (const id of WIRE_IDS) {
        base.current[id]!.setAttribute("stroke-dashoffset", String(1 - seg(t, WIRE_IN[id], WIRE_IN[id] + WIRE_DRAW)));
      }

      // The condition is evaluated: labels in, the false branch dashed and dimmed
      const ev = evaluated(t);
      trueLabel.current!.setAttribute("opacity", String(ev));
      falseLabel.current!.setAttribute("opacity", String(ev * 0.8));
      const w4 = base.current.w4!;
      w4.setAttribute("stroke", falseWire(ev));
      w4.setAttribute("stroke-dasharray", ev > 0.02 ? "0.012 0.012" : "1");
      if (ev > 0.02) w4.setAttribute("stroke-dashoffset", "0");

      // Packets light their wire behind them; the comet's dots (and its glow, last) trail 2.5% apart
      let shown = false;
      for (const [id, s0, d] of PACKETS) {
        const u = progress(t, s0, d);
        const L = lit.current[id]!;
        const fade = 1 - progress(t, LIT_FADE[0], LIT_FADE[1]);
        L.setAttribute("stroke-dasharray", `${t >= s0 ? eio(u) : 0} 1`);
        L.setAttribute("opacity", (0.75 * fade).toFixed(3));
        if (u > 0 && u < 1) {
          shown = true;
          const p = base.current[id]!;
          const len = p.getTotalLength();
          [...packet.current!.children].forEach((c, k) => {
            const pt = p.getPointAtLength(clamp(eio(u) - k * TRAIL) * len);
            c.setAttribute("cx", String(pt.x));
            c.setAttribute("cy", String(pt.y));
          });
        }
      }
      packet.current!.setAttribute("opacity", shown ? "1" : "0");
    }, []),
  );

  return (
    <svg className={styles.wires} width={STAGE_W} height={STAGE_H}>
      <defs>
        <filter id={GLOW_ID} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      {SUB_WIRES.map((d, i) => (
        <path
          key={d}
          ref={(el) => {
            subs.current[i] = el;
          }}
          d={d}
          fill="none"
          stroke="rgba(255,255,255,.22)"
          strokeWidth="1.3"
          strokeDasharray="4 5"
          opacity="0"
        />
      ))}
      {WIRE_IDS.map((id) => (
        <Fragment key={id}>
          <path
            ref={(el) => {
              base.current[id] = el;
            }}
            d={WIRES[id]}
            fill="none"
            stroke="rgba(255,255,255,.2)"
            strokeWidth="1.6"
            pathLength={1}
            strokeDasharray="1"
            strokeDashoffset="1"
          />
          {id !== "w4" && (
            <path
              ref={(el) => {
                lit.current[id] = el;
              }}
              d={WIRES[id]}
              fill="none"
              stroke={MINT}
              strokeWidth="2"
              pathLength={1}
              strokeDasharray="0 1"
            />
          )}
        </Fragment>
      ))}
      <text ref={trueLabel} className={styles.label} x={LABEL_X} y={TRUE_Y} fill={MINT} fontSize="12" opacity="0">
        {TRUE_LABEL}
      </text>
      <text
        ref={falseLabel}
        className={styles.label}
        x={LABEL_X}
        y={FALSE_Y}
        fill="rgba(238,241,240,.45)"
        fontSize="12"
        opacity="0"
      >
        {FALSE_LABEL}
      </text>
      <g ref={packet} opacity="0">
        {Array.from({ length: DOTS }, (_, k) => (
          <circle key={k} r={4.2 - k * 0.45} fill={MINT} opacity={1 - k * 0.13} />
        ))}
        <circle r="14" fill={MINT} opacity=".2" filter={`url(#${GLOW_ID})`} />
      </g>
    </svg>
  );
}
