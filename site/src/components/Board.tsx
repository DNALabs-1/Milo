import type { Ref } from "react";
import { BOARD, BRAND } from "../content";
import styles from "./Board.module.css";
import { Icon, type IconName } from "./Icon";
import { MarkOrange } from "./Mark";

const NAV_ICONS: IconName[] = ["dashboard", "signals", "companies", "outreach", "reports"];

/** per row: the row, its status dot and its score (whose first child is the number's text node) */
export type RowPart = "row" | "dot" | "score";

type Props = {
  ref: Ref<HTMLDivElement>;
  /** hands each row's elements to the meadow loop */
  collect: (part: RowPart, i: number, el: HTMLElement | null) => void;
};

/** The dashboard the swarm builds: a static picture of the app (role="img") */
export function Board({ ref, collect }: Props) {
  return (
    <div className={styles.board} ref={ref} role="img" aria-label={BOARD.label}>
      <aside className={styles.sb}>
        <div className={styles.sbTop}>
          <span className={styles.sbBrand}>
            <MarkOrange className={styles.sbLogo} />
            {BRAND}
          </span>
          <span className={styles.sbIco}>
            <Icon name="panel" />
          </span>
        </div>
        <nav className={styles.sbNav}>
          {BOARD.nav.map((label, i) => (
            <span key={label} className={i === 0 ? `${styles.sbItem} ${styles.on}` : styles.sbItem}>
              <Icon name={NAV_ICONS[i]} />
              {label}
            </span>
          ))}
        </nav>
        <div className={styles.sbBottom}>
          <div className={styles.sbCard}>
            <div>
              <span className={styles.sbNew}>
                <Icon name="rising" stroke={1.8} />
                {BOARD.newSignal.label}
              </span>
              <span className={styles.sbT}>{BOARD.newSignal.text}</span>
            </div>
            <span className={styles.sbChev}>
              <Icon name="chevron" stroke={1.7} />
            </span>
          </div>
          <div className={styles.sbCard}>
            <span className={styles.sbAva}>{BOARD.account.initial}</span>
            <div>
              <span className={styles.sbT}>{BOARD.account.name}</span>
              <span className={styles.sbS}>{BOARD.account.email}</span>
            </div>
            <span className={styles.sbChev}>
              <Icon name="chevron" stroke={1.7} />
            </span>
          </div>
          <span className={styles.sbItem}>
            <Icon name="help" />
            {BOARD.footerNav[0]}
          </span>
          <span className={styles.sbItem}>
            <Icon name="settings" />
            {BOARD.footerNav[1]}
          </span>
        </div>
      </aside>
      <div className={styles.mn}>
        <div className={styles.mnHead}>
          <div>
            <h3 className={styles.mnTitle}>{BOARD.heading}</h3>
            <span className={styles.mnSub}>{BOARD.sub}</span>
          </div>
          <div className={styles.mnTools}>
            <span className={styles.mnSearch}>
              <Icon name="search" />
              {BOARD.search}
            </span>
            <span className={styles.seg}>
              {BOARD.segments.map((s, i) => (
                <span key={s} className={i === 0 ? styles.on : undefined}>
                  {s}
                </span>
              ))}
            </span>
          </div>
        </div>
        <div className={styles.stats}>
          {BOARD.stats.map((s) => (
            <div key={s.label} className={styles.stat}>
              <span>{s.label}</span>
              <b>{s.value}</b>
              <em className={styles[s.tone]}>{s.note}</em>
            </div>
          ))}
        </div>
        <div className={styles.tbl}>
          <div className={styles.th}>
            <span />
            {BOARD.columns.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          <ol className={styles.rows}>
            {BOARD.rows.map((r, i) => (
              <li key={r.name} className={styles.row} ref={(el) => collect("row", i, el)}>
                <span className={styles.dot} ref={(el) => collect("dot", i, el)} />
                <span className={styles.co}>
                  <strong>{r.name}</strong>
                  <span>{r.meta}</span>
                </span>
                <span className={styles.chips}>
                  {r.chips.map((c) => (
                    <span key={c} className={styles.chip}>
                      {c}
                    </span>
                  ))}
                </span>
                {/* counts up from 0 as the rows appear */}
                <span className={styles.score} ref={(el) => collect("score", i, el)}>
                  0<small>%</small>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
