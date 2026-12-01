import { useCallback, useRef } from "react";
import { useFrame } from "../lib/clock";
import { SUB_COPY } from "../lib/content";
import { SUBS } from "../lib/layout";
import { eout } from "../lib/motion";
import { subShadow } from "../lib/palette";
import { SUB_IN, SUB_POP, progress, pulse } from "../lib/timeline";
import { Icon } from "./icons";
import styles from "./SubNode.module.css";

/** One of the agent's sub-nodes (chat model, memory, web search): a 60 px circle with its label under it */
export function SubNode({ index }: { index: number }) {
  const { x, y } = SUBS[index];
  const copy = SUB_COPY[index];
  const el = useRef<HTMLDivElement>(null);

  useFrame(
    useCallback(
      ({ t }) => {
        const u = progress(t, SUB_IN[index], SUB_POP);
        el.current!.style.opacity = String(eout(u));
        el.current!.style.transform = `scale(${0.85 + 0.15 * eout(u)})`;
        el.current!.style.boxShadow = subShadow(pulse(t, index));
      },
      [index],
    ),
  );

  return (
    <div ref={el} className={styles.sub} style={{ left: x - 30, top: y - 30, opacity: 0 }}>
      <Icon name={copy.icon} size={20} />
      <div className={styles.label}>{copy.label}</div>
    </div>
  );
}
