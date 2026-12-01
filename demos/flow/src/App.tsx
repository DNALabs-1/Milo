import { Controls } from "./components/Controls";
import { Cursor } from "./components/Cursor";
import { Log } from "./components/Log";
import { Node } from "./components/Node";
import { Picker } from "./components/Picker";
import { Rail } from "./components/Rail";
import { Stage } from "./components/Stage";
import { SubNode } from "./components/SubNode";
import { TopBar } from "./components/TopBar";
import { Wires } from "./components/Wires";
import { DESCRIPTION } from "./lib/content";
import { NODE_IDS, SUBS } from "./lib/layout";
import { useLoop } from "./lib/useLoop";

/** The editor, in painting order: wires under the nodes, the chrome over them, the pointer on top */
export function App() {
  useLoop();

  return (
    <Stage label={DESCRIPTION}>
      <Wires />
      {NODE_IDS.map((id) => (
        <Node key={id} id={id} />
      ))}
      {SUBS.map((s, i) => (
        <SubNode key={s.id} index={i} />
      ))}
      <TopBar />
      <Rail />
      <Controls />
      <Picker />
      <Log />
      <Cursor />
    </Stage>
  );
}
