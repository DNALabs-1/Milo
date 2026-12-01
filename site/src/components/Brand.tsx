import { BRAND } from "../content";
import styles from "./Brand.module.css";
import { MarkWhite } from "./Mark";
import { homeHref } from "../lib/href";

/** The white mark + wordmark, linking to the top (nav and footer) */
export function Brand() {
  return (
    <a className={styles.brand} href={homeHref("#stage")} aria-label={`${BRAND} home`}>
      <MarkWhite className={styles.mark} />
      {BRAND}
    </a>
  );
}
