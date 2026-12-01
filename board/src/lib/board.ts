/** The board's geometry: the 1440 × 1080 stage, where each node sits, the edges between them, and the panels */

export const STAGE_W = 1440;
export const STAGE_H = 1080;
/** One loop of the autoplay, s */
export const LOOP = 30;

/** Node width; x, y and height per node (stage px) */
export const NODE_W = 232;
export const NODES = {
  trig: { x: 44, y: 404, h: 196 },
  cur: { x: 324, y: 452, h: 100 },
  ret: { x: 604, y: 340, h: 100 },
  copy: { x: 604, y: 600, h: 100 },
  pub: { x: 884, y: 452, h: 100 },
  trans: { x: 884, y: 720, h: 100 },
  store: { x: 1164, y: 316, h: 148 },
  social: { x: 1164, y: 576, h: 148 },
  ines: { x: 604, y: 132, h: 76 },
  kai: { x: 884, y: 132, h: 76 },
};
export type NodeId = keyof typeof NODES;
export const NODE_IDS = Object.keys(NODES) as NodeId[];
/** Ines's card grows by this much when the Retoucher's ask shows in it */
export const ASK_GROW = 44;

/** Edges: from, to, and how they run ("up" = straight up out of the from node, "ask" = dashed, straight up) */
export type Edge = [NodeId, NodeId, ("up" | "ask")?];
export const EDGES: Edge[] = [
  ["trig", "cur"],
  ["cur", "ret"],
  ["cur", "copy"],
  ["ret", "pub"],
  ["copy", "pub"],
  ["copy", "trans"],
  ["trans", "pub", "up"],
  ["pub", "store"],
  ["pub", "social"],
  ["ret", "ines", "ask"],
  ["pub", "kai", "ask"],
];
/** A curve from the right edge's middle to the left edge's middle, or a straight vertical line from the node's centre */
export function edgePath(a: NodeId, b: NodeId, m?: string) {
  const A = NODES[a], B = NODES[b];
  if (m) {
    const x = A.x + NODE_W / 2;
    return `M${x} ${A.y} L${x} ${B.y + B.h}`;
  }
  const x1 = A.x + NODE_W, y1 = A.y + A.h / 2, x2 = B.x, y2 = B.y + B.h / 2, dx = (x2 - x1) / 2;
  return `M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`;
}

/** Hovering a node lights its branch: these nodes (and the edges between them) stay bright */
export const BRANCH: Partial<Record<NodeId, NodeId[]>> = {
  ines: ["ines", "ret", "cur", "trig"],
  copy: ["copy", "cur", "trig", "trans", "pub"],
  cur: ["cur", "trig", "ret", "copy"],
  ret: ["ret", "cur", "trig", "pub", "ines"],
  pub: ["pub", "ret", "copy", "trans", "store", "social", "kai"],
  trans: ["trans", "copy", "pub"],
  store: ["store", "pub"],
};

/** The five panels and their fixed heights (top and bottom padding stay 24) */
export const PANEL_H = { cur: 554, grade: 600, ret: 556, copy: 588, pub: 524 };
export type PanelType = keyof typeof PANEL_H;
export const PANEL_TYPES = Object.keys(PANEL_H) as PanelType[];
/** Which panel a node opens (Translator shares the Copywriter's, Storefront the Publisher's; Ines opens the ask) */
export const OPENS: Partial<Record<NodeId, PanelType>> = { cur: "cur", ines: "grade", ret: "ret", copy: "copy", trans: "copy", pub: "pub", store: "pub" };
/** Panels open 840 wide at x 300, centred on y 484, on an even px */
export const PANEL_W = 840;
const PANEL_X = 300;
export const panelBox = (ty: PanelType) => ({ x: PANEL_X, y: Math.round((484 - PANEL_H[ty] / 2) / 2) * 2, w: PANEL_W, h: PANEL_H[ty] });

/** The sparkline every panel's "Pace" row draws */
export const SPARK = "M0 26 L12 22 L24 24 L36 14 L48 18 L60 10 L72 16 L84 12 L96 20 L108 8 L120 14 L132 6 L144 12 L156 9 L168 4";
