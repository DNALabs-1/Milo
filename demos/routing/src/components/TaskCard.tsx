import { useRef } from "react";
import { COPY, PHOTOS, TASKS, TEAM } from "../content";
import { useFrame } from "../lib/clock";
import { setStyle, setShown, setText } from "../lib/dom";
import { CENTER } from "../lib/layout";
import styles from "./TaskCard.module.css";

// The task card in the middle: a tag (New task → Matching… → Matched), the title, the meta row, and a status line
// (a spinner and "Finding the best match…", then the winner's photo and "Matched with <name> · <score>% fit").
// The timeline moves it in, and flies it to the winner.
export function TaskCard() {
  const card = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLSpanElement>(null);
  const state = useRef<HTMLSpanElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const metas = useRef<(HTMLDivElement | null)[]>([]);
  const spinner = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const lead = useRef<HTMLSpanElement>(null);
  const name = useRef<HTMLSpanElement>(null);
  const tail = useRef<HTMLSpanElement>(null);
  const shown = useRef(-1);

  useFrame((f) => {
    setStyle(card.current, "opacity", f.card.opacity);
    setStyle(card.current, "transform", f.card.transform);
    const c = f.card.content;
    if (!c) return;
    const task = TASKS[c.task];
    const winner = TEAM.find((m) => m.id === task.winner) ?? TEAM[0];
    if (shown.current !== c.task) {
      shown.current = c.task;
      setText(title.current, task.title);
      metas.current.forEach((el, i) => setShown(el, i === c.task));
      if (photo.current) photo.current.src = PHOTOS + winner.photo;
    }
    tag.current?.setAttribute("data-state", String(c.state));
    setText(state.current, COPY.states[c.state]);
    setStyle(dot.current, "opacity", c.dotOpacity);
    setShown(spinner.current, !c.matched);
    setStyle(spinner.current, "transform", `rotate(${c.spin}deg)`);
    setShown(photo.current, c.matched);
    setText(lead.current, c.matched ? `${COPY.matchedWith} ` : COPY.finding);
    setText(name.current, c.matched ? winner.name : "");
    setText(tail.current, c.matched ? ` · ${task.scores[winner.id]}${COPY.fit}` : "");
  });

  return (
    <div ref={card} className={styles.card} style={{ left: CENTER, top: CENTER }}>
      <div ref={tag} className={styles.tag} data-state="0">
        <span ref={dot} className={styles.dot} />
        <span ref={state}>{COPY.states[0]}</span>
      </div>
      <div ref={title} className={styles.title}>
        {TASKS[0].title}
      </div>
      {TASKS.map((k, i) => (
        <div
          key={i}
          ref={(el) => {
            metas.current[i] = el;
          }}
          className={styles.meta}
          style={i === 0 ? undefined : { display: "none" }}
        >
          {k.meta.map((m, j) =>
            m.label ? (
              <span key={j}>
                {`${m.label} `}
                <span className={styles.value}>{m.value}</span>
              </span>
            ) : (
              <span key={j}>
                <span className={styles.value}>{m.value}</span>
              </span>
            ),
          )}
        </div>
      ))}
      <div className={styles.status}>
        <div ref={spinner} className={styles.spinner} />
        <img ref={photo} className={styles.photo} alt="" style={{ display: "none" }} />
        <span>
          <span ref={lead}>{COPY.finding}</span>
          <span ref={name} className={styles.name} />
          <span ref={tail} />
        </span>
      </div>
    </div>
  );
}
