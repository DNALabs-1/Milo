/** Milo's real colour themes (the same five as Settings › Colour theme in the app). */
export const THEMES = [
  { k: "cyan", name: "Holo Cyan", a: "#5CFFE0", b: "#4CC9F0" },
  { k: "blue", name: "Arc Blue", a: "#6CCBFF", b: "#8C9EFF" },
  { k: "green", name: "Matrix Green", a: "#5CFF8A", b: "#B6FF5C" },
  { k: "ember", name: "Ember", a: "#FFB547", b: "#FF7A59" },
  { k: "violet", name: "Violet Pulse", a: "#C3A6FF", b: "#6EE7FF" },
] as const;

let current = 0;
export const themeIndex = () => current;

/** Paints the whole site in one theme and tells anyone listening (canvases that need to redraw). */
export function applyTheme(i: number) {
  current = ((i % THEMES.length) + THEMES.length) % THEMES.length;
  const t = THEMES[current];
  const r = document.documentElement.style;
  r.setProperty("--acc", t.a);
  r.setProperty("--acc2", t.b);
  window.dispatchEvent(new CustomEvent("milo-theme", { detail: current }));
}

/** The accent colours as they are right now (for canvas code). */
export function accent(): [string, string] {
  const t = THEMES[current];
  return [t.a, t.b];
}
