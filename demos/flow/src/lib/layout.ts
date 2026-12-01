/** Positions on the 1920 × 1080 stage: the nodes, the agent's sub-nodes and the wires between them. */
export const STAGE_W = 1920;
export const STAGE_H = 1080;

export type NodeId = "trig" | "ai" | "iff" | "crm" | "nur" | "ntf";
export type WireId = "w1" | "w2" | "w3" | "w4" | "w5";
type Point = readonly [number, number];

/** Nodes: top-left corner and width (all 76 tall), in the order they're painted */
export const NODES: Record<NodeId, { x: number; y: number; w: number }> = {
  trig: { x: 300, y: 480, w: 236 },
  ai: { x: 640, y: 480, w: 262 },
  iff: { x: 1010, y: 480, w: 206 },
  crm: { x: 1330, y: 360, w: 226 },
  nur: { x: 1330, y: 610, w: 226 },
  ntf: { x: 1640, y: 360, w: 206 },
};
export const NODE_IDS = Object.keys(NODES) as NodeId[];

/** The agent's sub-nodes: centres of the 60 px circles */
export const SUBS = [
  { id: "chat", x: 690, y: 690 },
  { id: "mem", x: 770, y: 690 },
  { id: "tool", x: 850, y: 690 },
] as const;

/** A wire: a horizontal-tangent cubic from a to b, its handles half the run apart (at least 60) */
const wire = (a: Point, b: Point) => {
  const dx = Math.max(60, (b[0] - a[0]) * 0.5);
  return `M${a[0]} ${a[1]} C${a[0] + dx} ${a[1]} ${b[0] - dx} ${b[1]} ${b[0]} ${b[1]}`;
};
const out = (k: NodeId): Point => [NODES[k].x + NODES[k].w, NODES[k].y + 38];
const inn = (k: NodeId): Point => [NODES[k].x, NODES[k].y + 38];
const { iff, ai } = NODES;

/** The flow's wires; the condition's true output is 18 px down its right edge, the false output 58 px */
export const WIRES: Record<WireId, string> = {
  w1: wire(out("trig"), inn("ai")),
  w2: wire(out("ai"), inn("iff")),
  w3: wire([iff.x + iff.w, iff.y + 18], inn("crm")),
  w4: wire([iff.x + iff.w, iff.y + 58], inn("nur")),
  w5: wire(out("crm"), inn("ntf")),
};
export const WIRE_IDS = Object.keys(WIRES) as WireId[];

/** Dashed wires from the top of each sub-node up into the agent's bottom edge, fanned 0.4 × their spread */
const AI_BOTTOM = ai.y + 76;
export const SUB_WIRES = SUBS.map(
  ({ x, y }) =>
    `M${x} ${y - 30} C${x} ${y - 60} ${ai.x + ai.w / 2 + (x - 770) * 0.4} ${AI_BOTTOM + 30} ${ai.x + ai.w / 2 + (x - 770) * 0.4} ${AI_BOTTOM}`,
);

/** The branch labels, 30 px right of the condition: "✓ true" above it, "✕ false · skipped" below */
export const LABEL_X = iff.x + iff.w + 30;
export const TRUE_Y = iff.y + 2;
export const FALSE_Y = iff.y + 92;
