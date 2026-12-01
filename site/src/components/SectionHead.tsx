import { TAGLINE } from "../content";
import styles from "./SectionHead.module.css";

/** A centred section title over the tagline; `lines` break where the design breaks them */
export function SectionHead({ lines, sub }: { lines: readonly string[]; sub?: string }) {
  return (
    <div className={styles.head}>
      <h2>
        {lines.map((l, i) => (
          <span key={i}>
            {i > 0 && <br />}
            {l}
          </span>
        ))}
      </h2>
      <p>
        {sub ?? (
          <>
            {TAGLINE[0]}
            <br />
            {TAGLINE[1]}
          </>
        )}
      </p>
    </div>
  );
}
