/** Icons (24 × 24 stroke paths), each icon's tile tint, and the colours the engine writes inline (mirroring tokens.css) */

export const ICON = {
  cam: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  cur: '<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>',
  ret: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16M12 12l5.6-5.6"/>',
  copy: '<path d="M5 19h4L19 9l-4-4L5 15z"/><path d="M13 7l4 4"/>',
  pub: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 14v5h14v-5"/>',
  trans: '<path d="M4 6h9M8.5 4v2M11 6c-1 4-4 7-7 8M6.5 9.5c1.5 2 3.5 3.5 6 4.5M13 20l3.5-9 3.5 9M14.2 17h4.6"/>',
  store: '<path d="M4 9l1.5-5h13L20 9M4 9h16v11H4zM9 20v-6h6v6"/>',
  soc: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.5"/><circle cx="16.8" cy="7.2" r=".8" fill="currentColor"/>',
  ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
} as const;
export type IconKey = keyof typeof ICON;

/** Tile background and icon colour per icon */
export const TINT: Record<IconKey, [string, string]> = {
  cam: ["rgba(255,255,255,.08)", "#d8d8d6"],
  cur: ["rgba(120,180,255,.14)", "#b6d4ff"],
  ret: ["rgba(160,140,255,.16)", "#c9bdff"],
  copy: ["rgba(255,160,120,.14)", "#ffc5a8"],
  pub: ["rgba(127,227,181,.12)", "#a9efce"],
  trans: ["rgba(255,220,120,.12)", "#ffe3a0"],
  store: ["rgba(255,255,255,.08)", "#d8d8d6"],
  soc: ["rgba(255,140,190,.12)", "#ffb8d6"],
  ok: ["rgba(255,181,71,.14)", "#ffb547"],
};

/** Inline colours: --t1, --am, --mint, the light mint of finished labels, and the edges' white */
export const C = {
  t1: "#ededec",
  amber: "#ffb547",
  mint: "#7fe3b5",
  mintText: "#a9efce",
  edge: (a: string) => `rgba(255,255,255,${a})`,
  amberEdge: (a: string) => `rgba(255,181,71,${a})`,
};
