import {
  ACESFilmicToneMapping,
  BufferGeometry,
  CanvasTexture,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  type Shape,
  ShapeUtils,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from "three";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";
import { createClock } from "./math";
import { RoomEnvironment } from "./roomEnvironment";

/** The mark as one even-odd path on a 60 × 60 tile: the rounded square with the firefly cut out. */
const MARK_SVG = `<svg width="60" height="60" viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="M15 0H45C53.2843 0 60 6.7157 60 15V45C60 53.2843 53.2843 60 45 60H15C6.7157 60 0 53.2843 0 45V15C0 6.7157 6.7157 0 15 0Z M22.312 30A7.687 7.687 0 1 0 37.688 30A7.687 7.687 0 1 0 22.312 30ZM25.594 13.875A4.406 4.406 0 1 0 34.406 13.875A4.406 4.406 0 1 0 25.594 13.875ZM39.558 38.062A4.406 4.406 0 1 0 48.371 38.062A4.406 4.406 0 1 0 39.558 38.062ZM11.629 38.062A4.406 4.406 0 1 0 20.442 38.062A4.406 4.406 0 1 0 11.629 38.062ZM37.33 14.281A17.344 17.344 0 0 1 47.278 31.512L44.85 31.299A14.906 14.906 0 0 0 36.3 16.49ZM39.948 44.207A17.344 17.344 0 0 1 20.052 44.207L21.45 42.21A14.906 14.906 0 0 0 38.55 42.21ZM12.722 31.512A17.344 17.344 0 0 1 22.67 14.281L23.7 16.49A14.906 14.906 0 0 0 15.15 31.299Z"/></svg>`;

/** Tile thickness, outer edge radius, hole edge radius (SVG units) */
const T = 15;
const R_OUT = 6.2;
const R_HOLE = 0.75;

/** Spin: one turn per 9.5 s (a quarter of that under reduced motion), eased back after a drag */
export const LOGO_MOTION = { turn: 9.5, reducedFactor: 0.25, catchUp: 2.2, dragRate: 0.01, startAngle: -0.5 } as const;

/** Extrudes the tile with rounded edges: a quarter-round profile on the outline and on the hole, flat caps. */
function buildTile(shape: Shape) {
  const ex = shape.extractPoints(40);
  const clean = (pts: Vector2[]) => {
    const a = pts.map((p) => new Vector2(p.x, p.y));
    if (a[0].distanceTo(a[a.length - 1]) < 1e-4) a.pop();
    return a;
  };
  const area = (pts: Vector2[]) => {
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      s += a.x * b.y - b.x * a.y;
    }
    return s / 2;
  };
  const outer = clean(ex.shape);
  if (area(outer) < 0) outer.reverse();
  const holes = ex.holes.map((h) => {
    const c = clean(h);
    if (area(c) > 0) c.reverse();
    return c;
  });
  /** per-point outward normals, lengthened at corners so the offset outline keeps its width */
  function solidNormals(pts: Vector2[]) {
    const n = pts.length;
    const out: Vector2[] = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const d1 = p1.clone().sub(p0).normalize();
      const d2 = p2.clone().sub(p1).normalize();
      const n1 = new Vector2(-d1.y, d1.x);
      const n2 = new Vector2(-d2.y, d2.x);
      const m = n1.add(n2);
      const len = m.length();
      if (len < 1e-5) {
        out.push(n2);
        continue;
      }
      m.divideScalar(len);
      out.push(m.multiplyScalar(1 / Math.max(0.4, m.dot(n2))));
    }
    return out;
  }
  /** rings from the front cap round the edge to the back cap: inset `off` at depth z */
  function profile(r: number, segs: number) {
    const h = T / 2 - r;
    const rings: { off: number; z: number }[] = [];
    for (let k = 0; k <= segs; k++) {
      const f = ((k / segs) * Math.PI) / 2;
      rings.push({ off: r * (1 - Math.sin(f)), z: h + r * Math.cos(f) });
    }
    for (let k = segs; k >= 0; k--) {
      const f = ((k / segs) * Math.PI) / 2;
      rings.push({ off: r * (1 - Math.sin(f)), z: -(h + r * Math.cos(f)) });
    }
    return rings;
  }
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const capF: { base: number; n: number }[] = [];
  const capB: { base: number; n: number }[] = [];
  for (const c of [{ pts: outer, r: R_OUT, segs: 16 }, ...holes.map((h) => ({ pts: h, r: R_HOLE, segs: 5 }))]) {
    const nrm = solidNormals(c.pts);
    const rings = profile(c.r, c.segs);
    const n = c.pts.length;
    const lens = [0];
    for (let i = 1; i <= n; i++) lens.push(lens[i - 1] + c.pts[i % n].distanceTo(c.pts[i - 1]));
    const base = pos.length / 3;
    for (const rg of rings) {
      for (let i = 0; i <= n; i++) {
        const p = c.pts[i % n];
        const q = nrm[i % n];
        pos.push(p.x + q.x * rg.off, p.y + q.y * rg.off, rg.z);
        uv.push(lens[i], rg.z);
      }
    }
    const W = n + 1;
    for (let r = 0; r < rings.length - 1; r++)
      for (let i = 0; i < n; i++) {
        const a = base + r * W + i;
        const b = a + 1;
        const d = a + W;
        const e = d + 1;
        idx.push(a, e, b, a, d, e);
      }
    capF.push({ base, n });
    capB.push({ base: base + (rings.length - 1) * W, n });
  }
  function cap(list: { base: number; n: number }[], z: number, up: boolean) {
    const r2 = list.map(({ base, n }) => {
      const a: Vector2[] = [];
      for (let i = 0; i < n; i++) a.push(new Vector2(pos[(base + i) * 3], pos[(base + i) * 3 + 1]));
      return a;
    });
    const tris = ShapeUtils.triangulateShape(r2[0], r2.slice(1));
    const start = pos.length / 3;
    const flat = r2.flat();
    for (const p of flat) {
      pos.push(p.x, p.y, z);
      uv.push(p.x, p.y);
    }
    for (const [i, j, k] of tris) {
      const a = flat[i];
      const b = flat[j];
      const c = flat[k];
      const ccw = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0;
      if (ccw === up) idx.push(start + i, start + j, start + k);
      else idx.push(start + i, start + k, start + j);
    }
  }
  cap(capF, T / 2, true);
  cap(capB, -T / 2, false);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** an 8 × 8 grid of soft dots: the bump map that gives the metal its dimples */
function dotsTexture() {
  const dc = document.createElement("canvas");
  dc.width = dc.height = 512;
  const g2 = dc.getContext("2d")!;
  g2.fillStyle = "#000";
  g2.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const cx = (x + 0.5) * 64;
      const cy = (y + 0.5) * 64;
      const r = g2.createRadialGradient(cx, cy, 0, cx, cy, 24);
      r.addColorStop(0, "#fff");
      r.addColorStop(0.65, "#9a9a9a");
      r.addColorStop(1, "#000");
      g2.fillStyle = r;
      g2.beginPath();
      g2.arc(cx, cy, 25.6, 0, 6.283);
      g2.fill();
    }
  const t = new CanvasTexture(dc);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(2.2 / 60, 2.2 / 60);
  return t;
}

/** The spinning metal mark in the Join section: drag to turn it, it eases back to its own spin. */
export function createLogo(canvas: HTMLCanvasElement, reduce: boolean, dragClass: string) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04).texture;
  scene.environment = env;
  room.dispose();
  const camera = new PerspectiveCamera(28, 1, 0.1, 100);
  camera.position.set(0, 0.1, 7.2);
  camera.lookAt(0, 0, 0);
  const key = new DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 4, 5);
  scene.add(key);
  const rim = new DirectionalLight(0xffffff, 1.4);
  rim.position.set(-5, 2, -3);
  scene.add(rim);
  scene.add(new HemisphereLight(0xffffff, 0xdfe3ea, 0.5));

  const shapes = new SVGLoader().parse(MARK_SVG).paths.flatMap((p) => p.toShapes());
  const geo = buildTile(shapes[0]);
  geo.center();
  const dots = dotsTexture();
  const mat = new MeshPhysicalMaterial({
    color: 0xe9ebef,
    roughness: 0.14,
    metalness: 1,
    clearcoat: 0.6,
    clearcoatRoughness: 0.08,
    bumpMap: dots,
    bumpScale: 0.55,
    envMapIntensity: 1.15,
  });
  const mesh = new Mesh(geo, mat);
  mesh.rotation.x = Math.PI;
  const pivot = new Group();
  pivot.scale.setScalar(1 / 30);
  pivot.add(mesh);
  scene.add(pivot);

  function resize() {
    const r = canvas.getBoundingClientRect();
    renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false);
    camera.aspect = 1;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();

  let angle: number = LOGO_MOTION.startAngle;
  let vel = 0;
  let dragging = false;
  let lastX = 0;
  let lastT = 0;
  let visible = false;
  const io = new IntersectionObserver(
    (es) => {
      visible = es[0].isIntersecting;
    },
    { rootMargin: "200px" },
  );
  io.observe(canvas);
  const BASE = (reduce ? LOGO_MOTION.reducedFactor : 1) * ((Math.PI * 2) / LOGO_MOTION.turn);
  const onDown = (e: PointerEvent) => {
    dragging = true;
    lastX = e.clientX;
    lastT = performance.now();
    canvas.classList.add(dragClass);
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging) return;
    const now = performance.now();
    const dx = e.clientX - lastX;
    angle += dx * LOGO_MOTION.dragRate;
    vel = ((dx * LOGO_MOTION.dragRate) / Math.max(1, now - lastT)) * 1000;
    lastX = e.clientX;
    lastT = now;
  };
  const onEnd = () => {
    dragging = false;
    canvas.classList.remove(dragClass);
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onEnd);
  canvas.addEventListener("pointercancel", onEnd);

  const clock = createClock();
  let raf = 0;
  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.delta(), 0.05);
    const t = clock.elapsed;
    if (!visible) return;
    if (!dragging) {
      vel += (BASE - vel) * Math.min(1, dt * LOGO_MOTION.catchUp);
      angle += vel * dt;
    }
    // a slow wobble on the other two axes and a gentle bob
    pivot.rotation.set(0.18 + Math.sin(t * 0.6) * 0.06, angle, -0.22 + Math.sin(t * 0.45) * 0.03);
    pivot.position.y = Math.sin(t * 0.9) * 0.04;
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    removeEventListener("resize", resize);
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("pointermove", onMove);
    canvas.removeEventListener("pointerup", onEnd);
    canvas.removeEventListener("pointercancel", onEnd);
    geo.dispose();
    mat.dispose();
    dots.dispose();
    env.dispose();
    pmrem.dispose();
    renderer.dispose();
  };
}
