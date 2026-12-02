import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "../lib/math";
import { THEMES, applyTheme, themeIndex } from "../lib/theme";
import styles from "./ThemeBar.module.css";

const AUTO_MS = 3600; // how long each theme shows while it cycles on its own
const HOLD_MS = 12000; // after you pick one, it stays this long before cycling again

/** The app's real colour themes, on top of the showcase: tap one, or let it cycle on its own. */
export function ThemeBar() {
  const [cur, setCur] = useState(themeIndex());
  const [auto, setAuto] = useState(true);
  const [look, setLook] = useState({ style: "classic", mode: "night" });
  const pickLook = (next: { style: string; mode: string }) => {
    setLook(next);
    dispatchEvent(new CustomEvent("milo-look", { detail: next }));
  };
  const holdUntil = useRef(0);

  useEffect(() => {
    const on = (e: Event) => setCur((e as CustomEvent<number>).detail);
    addEventListener("milo-theme", on);
    return () => removeEventListener("milo-theme", on);
  }, []);
  useEffect(() => {
    if (!auto || reducedMotion()) return;
    const id = setInterval(() => {
      if (document.hidden || performance.now() < holdUntil.current) return;
      applyTheme(themeIndex() + 1);
    }, AUTO_MS);
    return () => clearInterval(id);
  }, [auto]);

  return (
    <div className={styles.bar}>
      <span className={styles.lb}>THEME</span>
      <div className={styles.dots} role="radiogroup" aria-label="Milo colour theme">
        {THEMES.map((t, i) => (
          <button
            key={t.k}
            type="button"
            role="radio"
            aria-checked={cur === i}
            aria-label={t.name}
            title={t.name}
            className={cur === i ? `${styles.dot} ${styles.on}` : styles.dot}
            style={{ background: `linear-gradient(135deg, ${t.a}, ${t.b})`, color: t.a }}
            onClick={() => {
              holdUntil.current = performance.now() + HOLD_MS;
              applyTheme(i);
            }}
          />
        ))}
      </div>
      <span className={styles.name}>{THEMES[cur].name}</span>
      <span className={styles.sep} />
      <div className={styles.seg} role="group" aria-label="Look">
        <button type="button" aria-pressed={look.style === "milo"} className={look.style === "milo" ? styles.segOn : undefined} onClick={() => pickLook({ ...look, style: "milo" })}>
          Milo
        </button>
        <button type="button" aria-pressed={look.style === "classic"} className={look.style === "classic" ? styles.segOn : undefined} onClick={() => pickLook({ style: "classic", mode: look.style === "classic" ? look.mode : "day" })}>
          Classic
        </button>
      </div>
      {look.style === "classic" && (
        <div className={styles.seg} role="group" aria-label="Day or night">
          <button type="button" aria-label="Day" aria-pressed={look.mode === "day"} className={look.mode === "day" ? styles.segOn : undefined} onClick={() => pickLook({ style: "classic", mode: "day" })}>
            ☀
          </button>
          <button type="button" aria-label="Night" aria-pressed={look.mode === "night"} className={look.mode === "night" ? styles.segOn : undefined} onClick={() => pickLook({ style: "classic", mode: "night" })}>
            ☾
          </button>
        </div>
      )}
      <button type="button" className={auto ? `${styles.auto} ${styles.autoOn}` : styles.auto} aria-pressed={auto} onClick={() => setAuto((a) => !a)}>
        <i />
        Auto
      </button>
    </div>
  );
}
