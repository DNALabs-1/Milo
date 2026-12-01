import { useLayoutEffect } from "react";
import { COPY, TEAM } from "../content";
import { start } from "../lib/clock";
import { Member } from "./Member";
import { Orbit } from "./Orbit";
import { Scan } from "./Scan";
import { Stage } from "./Stage";
import { Summary } from "./Summary";
import { TaskCard } from "./TaskCard";
import { Toast } from "./Toast";

/** the moment shown, still, when the visitor prefers reduced motion: the first task matched, its link drawn */
const STILL = 3.5;

// The scene, back to front: the circle, the beam and link, the team, the toast, the card and the summary. It starts
// the clock before the first paint (every part has subscribed by then).
export function TaskRouting() {
  useLayoutEffect(() => start(STILL), []);
  return (
    <Stage label={COPY.title}>
      <Orbit />
      <Scan />
      {TEAM.map((m, i) => (
        <Member key={m.id} index={i} />
      ))}
      <Toast />
      <TaskCard />
      <Summary />
    </Stage>
  );
}
