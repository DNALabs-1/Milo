import type { CSSProperties, ReactNode } from "react";
import styles from "./Button.module.css";

type Tone = "white" | "dark" | "black" | "light";
type Common = { tone: Tone; className?: string; style?: CSSProperties; children: ReactNode };

/** A link styled as a button (every call to action points to a section of this page) */
export function ButtonLink({ tone, className, style, href, children }: Common & { href: string }) {
  return (
    <a className={`${styles.btn} ${styles[tone]}${className ? ` ${className}` : ""}`} style={style} href={href}>
      {children}
    </a>
  );
}

export function Button({ tone, className, onClick, children }: Common & { onClick: () => void }) {
  return (
    <button type="button" className={`${styles.btn} ${styles[tone]}${className ? ` ${className}` : ""}`} onClick={onClick}>
      {children}
    </button>
  );
}
