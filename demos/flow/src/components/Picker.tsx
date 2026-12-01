import { useCallback, useRef } from "react";
import { useFrame } from "../lib/clock";
import { PICKER_ROWS, PICKER_SECTION, QUERY } from "../lib/content";
import { seg } from "../lib/motion";
import { PICKER_CLOSE, PICKER_OPEN, ROW_LIT, TYPE_AT, TYPE_FOR, caretOn, progress } from "../lib/timeline";
import { Icon } from "./icons";
import styles from "./Picker.module.css";

/** The node picker that opens from the trigger's port: a search field the query types into, and the AI section */
export function Picker() {
  const el = useRef<HTMLDivElement>(null);
  const query = useRef<HTMLSpanElement>(null);
  const caret = useRef<HTMLSpanElement>(null);
  const rows = useRef<(HTMLDivElement | null)[]>([]);

  useFrame(
    useCallback(({ t, T }) => {
      const pk = seg(t, PICKER_OPEN[0], PICKER_OPEN[1]) * (1 - seg(t, PICKER_CLOSE[0], PICKER_CLOSE[1]));
      el.current!.style.opacity = String(pk);
      el.current!.style.transform = `translateY(${(1 - pk) * 8}px) scale(${0.97 + 0.03 * pk})`;
      const q = QUERY.slice(0, Math.floor(progress(t, TYPE_AT, TYPE_FOR) * QUERY.length));
      if (query.current!.textContent !== q) query.current!.textContent = q;
      caret.current!.style.opacity = String(caretOn(T));
      rows.current.forEach((row, i) => row!.classList.toggle(styles.lit, i === 0 && t > ROW_LIT));
    }, []),
  );

  return (
    <div ref={el} className={styles.picker}>
      <div className={styles.search}>
        <Icon name="search" size={16} className={styles.searchIcon} />
        <span ref={query} />
        <span ref={caret} className={styles.caret} />
      </div>
      <div className={styles.section}>{PICKER_SECTION}</div>
      {PICKER_ROWS.map((row, i) => (
        <div
          key={row.name}
          ref={(r) => {
            rows.current[i] = r;
          }}
          className={styles.row}
        >
          <span className={styles.tile}>
            <Icon name={row.icon} size={16} />
          </span>
          <div>
            <div className={styles.name}>{row.name}</div>
            <div className={styles.desc}>{row.desc}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
