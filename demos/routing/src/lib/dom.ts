// Per-frame DOM writes, only when the value changes (most of the scene is still most of the time).

const last = new WeakMap<Element, Map<string, string>>();

const changed = (el: Element, key: string, value: string) => {
  let seen = last.get(el);
  if (!seen) last.set(el, (seen = new Map()));
  if (seen.get(key) === value) return false;
  seen.set(key, value);
  return true;
};

/** sets a style property (kebab-case, custom properties too) */
export function setStyle(el: HTMLElement | SVGElement | null, prop: string, value: string | number) {
  const v = String(value);
  if (!el || !changed(el, prop, v)) return;
  if (v) el.style.setProperty(prop, v);
  else el.style.removeProperty(prop);
}

/** sets an attribute (SVG geometry, opacity) */
export function setAttr(el: Element | null, name: string, value: string | number) {
  const v = String(value);
  if (el && changed(el, `@${name}`, v)) el.setAttribute(name, v);
}

/** always rewrites the text, even when it's the same: a text node left alone can keep its old raster position while
 *  its parent scales (a chip's "88%" sat 1 px off for a frame) */
export function setText(el: Element | null, value: string) {
  if (el) el.textContent = value;
}

/** display: none, or back to the stylesheet's display */
export function setShown(el: HTMLElement | null, shown: boolean) {
  setStyle(el, "display", shown ? "" : "none");
}
