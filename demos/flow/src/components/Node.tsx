import { useCallback, useRef } from "react";
import { useFrame } from "../lib/clock";
import { NODE_COPY } from "../lib/content";
import { NODES, type NodeId } from "../lib/layout";
import { clamp, eout } from "../lib/motion";
import { PORT_LIT, PORT_REST, nodeShadow } from "../lib/palette";
import {
  EXEC,
  EXEC_END,
  GLOW_DECAY,
  GLOW_PULSE,
  NODE_IN,
  NODE_POP,
  NODE_RISE,
  PORT_HOVER,
  SPIN,
  evaluated,
  progress,
} from "../lib/timeline";
import { Icon } from "./icons";
import styles from "./Node.module.css";

/**
 * A node: icon tile, title and subtitle, ports on its edges, a badge on its corner (spinner while it runs, a check
 * once it's done) and its result under it. It pops in at its time; while the flow runs it glows mint.
 */
export function Node({ id }: { id: NodeId }) {
  const { x, y, w } = NODES[id];
  const copy = NODE_COPY[id];
  const exec = EXEC[id];
  const node = useRef<HTMLDivElement>(null);
  const port = useRef<HTMLDivElement>(null);
  const running = useRef<HTMLSpanElement>(null);
  const spinner = useRef<SVGSVGElement>(null);
  const done = useRef<HTMLSpanElement>(null);
  const items = useRef<HTMLDivElement>(null);

  useFrame(
    useCallback(
      ({ t, T }) => {
        const el = node.current!;
        const u = progress(t, NODE_IN[id], NODE_POP);
        el.style.opacity = String(clamp(u * 2));
        el.style.transform = `translateY(${(1 - eout(u)) * NODE_RISE}px) scale(${0.94 + 0.06 * eout(u)})`;

        // The false branch's node dims once the condition is evaluated
        if (id === "nur" && t > NODE_IN.nur + NODE_POP) el.style.opacity = (1 - 0.45 * evaluated(t)).toFixed(3);

        // The pointer hovers the trigger's output port: it grows and lights up
        if (port.current) {
          const hp = t > PORT_HOVER[0] && t < PORT_HOVER[1] ? 1 : 0;
          port.current.style.boxShadow = hp ? PORT_LIT : PORT_REST;
          port.current.style.transform = `scale(${hp ? 1.5 : 1})`;
        }

        if (!exec) return;
        const [s0, d] = exec;
        const on = t >= s0 && t < EXEC_END;
        const isDone = t >= s0 + d && t < EXEC_END;
        running.current!.style.display = on && !isDone ? "" : "none";
        done.current!.style.display = isDone ? "" : "none";
        spinner.current!.style.transform = `rotate(${T * SPIN}deg)`;
        const g = on && !isDone ? 0.6 + 0.4 * Math.sin(T * GLOW_PULSE) : isDone ? clamp(1 - (t - s0 - d) / GLOW_DECAY) * 0.8 + 0.25 : 0;
        el.style.boxShadow = nodeShadow(on, g);
        const tx = isDone ? copy.result! : "";
        if (items.current!.textContent !== tx) items.current!.textContent = tx;
      },
      [id, exec, copy],
    ),
  );

  return (
    <div ref={node} className={styles.node} style={{ left: x, top: y, width: w, opacity: 0 }}>
      <div className={styles.icon}>
        <Icon name={copy.icon} size={20} />
      </div>
      <div>
        <div className={styles.title}>{copy.title}</div>
        <div className={styles.sub}>{copy.sub}</div>
      </div>
      {id !== "trig" && <div className={`${styles.port} ${styles.in}`} />}
      {id !== "ntf" && id !== "nur" && id !== "iff" && (
        <div ref={id === "trig" ? port : undefined} className={`${styles.port} ${styles.out}`} />
      )}
      {id === "iff" && (
        <>
          <div className={`${styles.port} ${styles.outTrue}`} />
          <div className={`${styles.port} ${styles.outFalse}`} />
        </>
      )}
      <div className={styles.badge}>
        {exec && (
          <>
            <span ref={running} className={styles.running} style={{ display: "none" }}>
              <svg ref={spinner} width="14" height="14" viewBox="0 0 14 14">
                <circle className={styles.spinTrack} cx="7" cy="7" r="5.5" fill="none" strokeWidth="1.8" />
                <path
                  className={styles.spinArc}
                  d="M7 1.5a5.5 5.5 0 0 1 5.5 5.5"
                  fill="none"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span ref={done} className={styles.done} style={{ display: "none" }}>
              <Icon name="check" size={12} stroke={3} />
            </span>
          </>
        )}
      </div>
      <div ref={items} className={styles.items} />
    </div>
  );
}
