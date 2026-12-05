import { useCallback, useEffect, useRef } from "react";
import { BOARD, BRAND, HERO } from "../content";
import { reducedMotion } from "../lib/math";
import { createMeadow, type Meadow } from "../lib/meadow/meadow";
import { Board, type RowPart } from "./Board";
import { Hero } from "./Hero";
import { Nav } from "./Nav";
import styles from "./Stage.module.css";

const ROWS = BOARD.rows.length;

/**
 * The pinned intro: a WebGL meadow of fireflies under the hero. Scrolling lifts the camera and the fireflies
 * gather into the dashboard; "Watch Demo" plays the whole scroll by itself.
 */
export function Stage() {
  const stage = useRef<HTMLElement>(null);
  const sticky = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fadeOut = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const lit = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const cue = useRef<HTMLSpanElement>(null);
  const parts = useRef<Record<RowPart, HTMLElement[]>>({ row: [], dot: [], score: [] });
  const meadow = useRef<Meadow | null>(null);

  const collect = useCallback((part: RowPart, i: number, el: HTMLElement | null) => {
    if (el) parts.current[part][i] = el;
  }, []);

  useEffect(() => {
    let m: Meadow;
    try {
      m = createMeadow(
        {
          canvas: canvas.current!,
          stage: stage.current!,
          sticky: sticky.current!,
          hero: hero.current!,
          cue: cue.current!,
          fadeOut: fadeOut.current!,
          board: board.current!,
          boardTitle: title.current!,
          rows: parts.current.row.slice(0, ROWS),
          dots: parts.current.dot.slice(0, ROWS),
          scores: parts.current.score.slice(0, ROWS),
          scoreValues: BOARD.rows.map((r) => r.score),
          litCount: lit.current!,
        },
        reducedMotion(),
      );
    } catch (error) {
      // no WebGL (blocked GPU, old WebView): the rest of the page still works, over the night background
      console.warn("Glowfly: the meadow needs WebGL", error);
      return;
    }
    meadow.current = m;
    return () => {
      m.dispose();
      meadow.current = null;
    };
  }, []);

  const playDemo = useCallback(() => meadow.current?.playDemo(), []);

  return (
    <>
    <Nav />
    <section id="stage" className={styles.stage} ref={stage} aria-label={`${BRAND} introduction`}>
      <div className={styles.sticky} ref={sticky}>
        <canvas className={styles.canvas} ref={canvas} aria-hidden="true" />
        <div className={styles.veil} aria-hidden="true" />
        <div className={styles.fadeOut} ref={fadeOut} aria-hidden="true" />
        <Hero ref={hero} litRef={lit} onDemo={playDemo} />
        <div className={styles.boardWrap}>
          <h2 className={styles.title} ref={title}>
            {BOARD.title}
          </h2>
          <Board ref={board} collect={collect} />
        </div>
        <span className={styles.cue} ref={cue}>
          {HERO.cue}
        </span>
      </div>
    </section>
    </>
  );
}
