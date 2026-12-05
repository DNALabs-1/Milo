import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Mesh,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { clamp, createClock, easeIO, sstep } from "../math";
import { pauseSmoothScroll, resumeSmoothScroll } from "../smoothScroll";
import { buildMeadow, meadowUniforms, type MeadowCounts } from "./scene";
import { ATMO_FS, ATMO_VS, FLY_FS, FLY_VS, NL } from "./shaders";

/**
 * Every scroll beat of the stage, as stage progress p (0 = top of the stage, 1 = the stage's last screen).
 * [from, to] pairs are smoothstep ranges.
 */
export const BEATS = {
  cueOut: [0.01, 0.06], // "Scroll to explore"
  heroOut: [0.05, 0.2], // hero fades and rises 60 px
  heroRise: 60,
  rise: [0.08, 0.55], // camera rises and looks up from the grass
  swarmLift: [0.1, 0.32], // every firefly lifts off the grass
  perimStart: 0.3, // perimeter fireflies leave for the dashboard outline (one by one over 0.14)
  perimSpread: 0.14,
  perimDuration: 0.2,
  titleIn: [0.5, 0.64], // "Every glow is a ready buyer." fades in, rising 16 px
  titleRise: 16,
  leadStart: 0.47, // the six lead fireflies fly to the rows' dots, 0.022 apart
  leadStep: 0.022,
  leadDuration: 0.16,
  fadeOut: [0.55, 0.9], // black gradient over the bottom of the scene
  board: [0.6, 0.74], // the dashboard fades in and scales 0.97 → 1
  perimFade: [0.64, 0.76], // perimeter fireflies fade out and shrink
  rowStart: 0.7, // rows appear 0.03 apart; each score counts up over 0.08
  rowStep: 0.03,
  rowCount: 0.08,
  partingEnd: 0.45, // the cursor parts the grass only before this
  partingFade: [0.3, 0.45],
} as const;

/** "Watch Demo": the stage scrolls by itself */
export const DEMO = { duration: 4200, holdFraction: 0 } as const;

export type MeadowElements = {
  canvas: HTMLCanvasElement;
  stage: HTMLElement;
  sticky: HTMLElement;
  hero: HTMLElement;
  cue: HTMLElement;
  fadeOut: HTMLElement;
  board: HTMLElement;
  boardTitle: HTMLElement;
  /** the six dashboard rows, their status dots and score elements (first child = the number's text node) */
  rows: HTMLElement[];
  dots: HTMLElement[];
  scores: HTMLElement[];
  /** the per-row target score */
  scoreValues: number[];
  /** the hero pill's counter */
  litCount: HTMLElement;
};

export type Meadow = {
  /** scroll through the whole stage by itself (10 s) */
  playDemo: () => void;
  dispose: () => void;
};

export function createMeadow(el: MeadowElements, reduce: boolean): Meadow {
  const { canvas, stage, sticky, hero, cue, fadeOut, board, boardTitle, rows, dots, scores, scoreValues } = el;
  // phones and small tablets get a lighter meadow (decided once, at start)
  const mobile = Math.min(innerWidth, innerHeight) < 700;
  const counts: MeadowCounts = {
    blades: mobile ? 18000 : 52000,
    flowers: mobile ? 800 : 1800,
    patches: mobile ? 14 : 22,
    base: mobile ? 120 : 170,
    sparks: mobile ? 24 : 44,
    perim: mobile ? 70 : 100,
  };

  // The canvas is only the last copy of the post chain, so it needs no antialiasing of its own.
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  // Quality ladder: start sharp but not Retina-heavy, then step down on slower computers (see govern() below)
  const LADDER = (mobile ? [1, 0.85, 0.7] : [1.25, 1, 0.85, 0.7]).map((x) => Math.min(window.devicePixelRatio || 1, x));
  let tier = 0;
  // No real graphics chip (hardware acceleration off, a remote desktop, a very old PC): show the meadow as a still
  // picture instead of animating it, so scrolling stays smooth. The story on top still plays.
  let frozen = false, drewFrozen = false;
  try { const gl = renderer.getContext(); const dbg = gl.getExtension("WEBGL_debug_renderer_info"); const name = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); if (/swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(name)) frozen = true; } catch {}
  renderer.setPixelRatio(LADDER[0]);
  renderer.setClearColor(0x05070d, 1);
  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.1, 400);
  camera.position.set(0, 2.7, 8.6);
  camera.lookAt(0, -0.6, -5);

  const U = meadowUniforms([0.04, 0.064, 0.11], 0.036, reduce);
  const lights = U.uL.value;
  const flies = buildMeadow(scene, U, counts, renderer.getPixelRatio());

  // fireflies as points
  const N = flies.length;
  const PERIM = counts.perim;
  const fPos = new Float32Array(N * 3);
  const fB = new Float32Array(N);
  const fS = new Float32Array(N);
  const fg = new BufferGeometry();
  fg.setAttribute("position", new BufferAttribute(fPos, 3));
  fg.setAttribute("aB", new BufferAttribute(fB, 1));
  fg.setAttribute("aS", new BufferAttribute(fS, 1));
  const fPoints = new Points(
    fg,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uPR: { value: renderer.getPixelRatio() } },
      vertexShader: FLY_VS,
      fragmentShader: FLY_FS,
    }),
  );
  fPoints.frustumCulled = false;
  scene.add(fPoints);

  // post: bloom + atmosphere. An 8-bit multisampled target: smooth edges and supported everywhere
  // (a multisampled half-float target renders black on some GPUs / Safari)
  const rt = new WebGLRenderTarget(4, 4, { type: UnsignedByteType, samples: mobile ? 0 : 2 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(512, 512), mobile ? 0.55 : 0.7, 0.55, 0.82);
  composer.addPass(bloom);
  // ShaderPass copies its uniforms, so the pass's uTime stays 0 and the light streaks hold still, as in the design
  // (set atmo.uniforms.uTime.value = t in the frame loop to make them flow)
  const atmo = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: U.uTime, uAspect: { value: 1 } },
    vertexShader: ATMO_VS,
    fragmentShader: ATMO_FS,
  });
  composer.addPass(atmo);

  const tmp = new Vector3();
  const fwd = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  let W = 1;
  let H = 1;
  function resize() {
    const r = sticky.getBoundingClientRect();
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    drewFrozen = false; // a still picture is redrawn once at the new size
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(W, H);
    atmo.uniforms.uAspect.value = W / H;
  }
  addEventListener("resize", resize);
  resize();
  /** the world point `depth` units in front of the camera under screen point (sx, sy) */
  function screenToWorld(sx: number, sy: number, depth: number, out: Vector3) {
    tmp.set((sx / W) * 2 - 1, -(sy / H) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
    return out.copy(camera.position).addScaledVector(tmp, depth / tmp.dot(fwd));
  }
  type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number };
  /** a point at fraction u of the way round rect's outline, clockwise from its top-left corner */
  function perimPoint(r: Rect, u: number): [number, number] {
    const w = r.width;
    const h = r.height;
    let d = (u % 1) * 2 * (w + h);
    if (d < w) return [r.left + d, r.top];
    d -= w;
    if (d < h) return [r.right, r.top + d];
    d -= h;
    if (d < w) return [r.right - d, r.bottom];
    d -= w;
    return [r.left, r.bottom - d];
  }

  // pointer, relative to the sticky screen
  let mx = -9999;
  let my = -9999;
  let pmx = 0;
  let pmy = 0;
  let inStage = false;
  let lmx = 0;
  let lmy = 0;
  let moveAcc = 0;
  const hit = new Vector3();
  const mouseW = new Vector3(0, 0, 0);
  let partS = 0;
  const onPointerMove = (e: PointerEvent) => {
    const r = sticky.getBoundingClientRect();
    mx = e.clientX - r.left;
    my = e.clientY - r.top;
    pmx = mx / W - 0.5;
    pmy = my / H - 0.5;
    inStage = my >= 0 && my <= H;
  };
  const onPointerLeave = () => {
    inStage = false;
  };
  addEventListener("pointermove", onPointerMove, { passive: true });
  document.addEventListener("pointerleave", onPointerLeave);

  // scroll progress through the stage, eased per frame
  let pTarget = 0;
  let p = 0;
  let auto: { raf: number } | null = null;
  let visible = true;
  const readScroll = () => {
    const r = stage.getBoundingClientRect();
    pTarget = clamp(-r.top / Math.max(1, r.height - innerHeight));
    visible = r.bottom > 0 && r.top < innerHeight;
  };
  addEventListener("scroll", readScroll, { passive: true });
  readScroll();

  const stopAuto = () => {
    if (auto) {
      cancelAnimationFrame(auto.raf);
      auto = null;
      resumeSmoothScroll();
    }
  };
  const stopEvents = ["wheel", "touchstart", "keydown"] as const;
  for (const ev of stopEvents) addEventListener(ev, stopAuto, { passive: true });
  function playDemo() {
    stopAuto();
    const top = stage.getBoundingClientRect().top + scrollY;
    const end = top + stage.offsetHeight - innerHeight;
    const t0 = performance.now();
    pauseSmoothScroll();
    scrollTo({ top, behavior: "instant" });
    const run = { raf: 0 };
    auto = run;
    const step = (now: number) => {
      const t = clamp((now - t0) / DEMO.duration);
      // moves right away, then settles gently on the app
      const e = t < DEMO.holdFraction ? 0 : (t - DEMO.holdFraction) / (1 - DEMO.holdFraction);
      scrollTo({ top: top + (end - top) * (1 - Math.pow(1 - e, 3)), behavior: "instant" });
      if (t < 1 && auto) run.raf = requestAnimationFrame(step);
      else {
        auto = null;
        resumeSmoothScroll();
      }
    };
    run.raf = requestAnimationFrame(step);
  }

  const clock = createClock();
  const camPos = new Vector3();
  const camLook = new Vector3();
  // fixed set of grass-lighting fireflies: the six leads + the nearest ambient ones
  const lightSrc = flies
    .filter((f) => f.role === "lead")
    .concat(
      flies.filter((f) => f.role === "ambient").sort((a, b) => b.hz - a.hz),
      flies.filter((f) => f.role === "perim"),
    )
    .slice(0, NL);
  let raf = 0;

  // Frame-time governor: if the last 30 visible frames (or 1.5 s of them) averaged slower than ~45 fps, drop a quality step (sharpness,
  // then bloom, then half the frame rate). Only ever steps down, so it never flickers between levels.
  let gAt = 0, gN = 0, gSum = 0, skip = false, odd = false;
  function govern(now: number) {
    if (gAt && now - gAt < 1000) { gSum += now - gAt; gN++; } // a gap over 1 s is a paused tab, not a slow frame
    gAt = now;
    if (gN < 30 && !(gN >= 5 && gSum > 1500)) return;
    const avg = gSum / gN; gN = 0; gSum = 0;
    if (avg < 22) return;
    if (tier < LADDER.length - 1) { tier++; renderer.setPixelRatio(LADDER[tier]); (fPoints.material as ShaderMaterial).uniforms.uPR.value = LADDER[tier]; resize(); }
    else if (bloom.enabled) bloom.enabled = false;
    else if (!skip) skip = true;
    else frozen = true;
  }
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.delta(), 0.05);
    const t = clock.elapsed;
    if (!visible) { gAt = 0; return; }
    if (!frozen && skip && (odd = !odd)) return;
    if (!frozen) govern(now);
    U.uTime.value = t;
    p += (pTarget - p) * (auto ? 0.2 : 0.1);

    const rise = sstep(BEATS.rise[0], BEATS.rise[1], p);
    camPos.set(pmx * 0.45, 2.7 + rise * 0.4 - pmy * 0.18, 8.6 - rise * 1.7);
    camLook.set(pmx * 0.2, -0.6 + rise * 2.7, -5 - rise * 5);
    camera.position.lerp(camPos, 0.06);
    camera.lookAt(camLook);
    camera.updateMatrixWorld();
    camera.getWorldDirection(fwd);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);

    // the grass parts around the cursor (meadow phase only)
    let target = 0;
    if (inStage && !reduce && p < BEATS.partingEnd) {
      tmp.set((mx / W) * 2 - 1, -(my / H) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
      if (tmp.y < -0.01) {
        const k = (0.5 - camera.position.y) / tmp.y;
        hit.copy(camera.position).addScaledVector(tmp, k);
        if (hit.z > -30) {
          target = 1 - sstep(BEATS.partingFade[0], BEATS.partingFade[1], p);
          mouseW.lerp(hit, partS < 0.05 ? 1 : 0.18);
        }
      }
    }
    partS += (target - partS) * 0.08;
    U.uMouse.value.set(mouseW.x, mouseW.z, partS);
    // fireflies lift out of the grass where the cursor moves: one spark per 34 px of travel
    const mv = Math.hypot(mx - lmx, my - lmy);
    lmx = mx;
    lmy = my;
    if (partS > 0.35 && mv < 400) {
      moveAcc += mv;
      while (moveAcc > 34) {
        moveAcc -= 34;
        const f = flies.find((q) => q.role === "spark" && !q.alive);
        if (!f) break;
        const a = Math.random() * 6.283;
        const r = Math.random() * 0.7;
        f.s0.set(mouseW.x + Math.cos(a) * r, 0.25 + Math.random() * 0.45, mouseW.z + Math.sin(a) * r * 0.8);
        f.v.set((Math.random() - 0.5) * 0.6, 0.45 + Math.random() * 0.55, (Math.random() - 0.5) * 0.45);
        f.alive = true;
        f.age = 0;
        f.life = 2.2 + Math.random() * 2.0;
      }
    }
    const heroOut = sstep(BEATS.heroOut[0], BEATS.heroOut[1], p);
    hero.style.opacity = String(1 - heroOut);
    hero.style.transform = `translateY(${-heroOut * BEATS.heroRise}px)`;
    hero.style.visibility = heroOut > 0.99 ? "hidden" : "visible";
    cue.style.opacity = String(1 - sstep(BEATS.cueOut[0], BEATS.cueOut[1], p));
    fadeOut.style.opacity = String(sstep(BEATS.fadeOut[0], BEATS.fadeOut[1], p));
    const glass = sstep(BEATS.board[0], BEATS.board[1], p);
    board.style.opacity = String(glass);
    board.style.pointerEvents = glass > 0.6 ? "auto" : "none";
    board.style.transform = `scale(${0.97 + glass * 0.03})`;
    const tIn = sstep(BEATS.titleIn[0], BEATS.titleIn[1], p);
    boardTitle.style.opacity = String(tIn);
    boardTitle.style.transform = `translateY(${(1 - tIn) * BEATS.titleRise}px)`;

    // the hero pill's counter ticks up every 2.6 s (by 2, three times in ten)


    const sr = sticky.getBoundingClientRect();
    const br = board.getBoundingClientRect();
    const rect: Rect = { left: br.left - sr.left, top: br.top - sr.top, right: br.right - sr.left, bottom: br.bottom - sr.top, width: br.width, height: br.height };
    const D = 7; // how far in front of the camera the swarm gathers
    const perimFade = sstep(BEATS.perimFade[0], BEATS.perimFade[1], p);
    let perimI = 0;

    for (let i = 0; i < N; i++) {
      const f = flies[i];
      const amp = reduce ? 0.4 : 1;
      if (f.role === "spark") {
        if (f.alive) {
          f.age += dt;
          if (f.age > f.life) f.alive = false;
        }
        if (!f.alive) {
          f.b = 0;
          fB[i] = 0;
          fPos[i * 3 + 1] = -50;
          continue;
        }
        const k = f.age;
        const fl = 0.6 + 0.4 * Math.pow(Math.max(0, Math.sin(t * f.rate * 1.6 + f.ph)), 6);
        f.pos.copy(f.s0).addScaledVector(f.v, k * (1 - k / (f.life * 3)));
        f.pos.x += Math.sin(t * 1.7 + f.ph) * 0.12 * k;
        f.pos.z += Math.cos(t * 1.3 + f.ph) * 0.08 * k;
        f.b = sstep(0, 0.3, k) * (1 - sstep(f.life * 0.55, f.life, k)) * fl;
        fPos[i * 3] = f.pos.x;
        fPos[i * 3 + 1] = f.pos.y;
        fPos[i * 3 + 2] = f.pos.z;
        fB[i] = f.b;
        fS[i] = f.size * 0.95;
        continue;
      }
      const wx = f.hx + (Math.sin(t * f.a1 + f.p[0]) * f.r1 + Math.sin(t * f.a2 + f.p[1]) * f.r2) * amp;
      const wy =
        f.hy +
        Math.sin(t * f.a2 * 1.3 + f.p[2]) * 0.22 * amp +
        sstep(BEATS.swarmLift[0], BEATS.swarmLift[1], p) * f.lift * (f.role === "ambient" ? 0.35 : 1);
      const wz = f.hz + Math.cos(t * f.a1 * 0.8 + f.p[3]) * f.r1 * 0.8 * amp;
      let blink =
        0.1 +
        0.9 * Math.pow(Math.max(0, Math.sin(t * f.rate + f.ph)), 14) +
        0.45 * Math.pow(Math.max(0, Math.sin(t * f.rate * 2.0 + f.ph + 1.2)), 30);
      let s = 0;
      if (f.role === "perim") {
        s = easeIO(clamp((p - BEATS.perimStart - f.delay * BEATS.perimSpread) / BEATS.perimDuration));
        const [sx, sy] = perimPoint(rect, perimI / PERIM + Math.sin(t * 0.4 + i) * 0.002);
        perimI++;
        screenToWorld(sx, sy, D, f.tgt);
      } else if (f.role === "lead") {
        s = easeIO(clamp((p - BEATS.leadStart - i * BEATS.leadStep) / BEATS.leadDuration));
        const dr = dots[i].getBoundingClientRect();
        screenToWorld(dr.left - sr.left + dr.width / 2, dr.top - sr.top + dr.height / 2, D, f.tgt);
        rows[i].toggleAttribute("data-lit", s > 0.97 && glass > 0.2);
      }
      // fireflies near the cursor drift away from it and flare (before they leave for the dashboard)
      if (s < 0.05 && mx > -999) {
        tmp.set(wx, wy, wz).project(camera);
        const px = (tmp.x * 0.5 + 0.5) * W;
        const py = (-tmp.y * 0.5 + 0.5) * H;
        const dx = px - mx;
        const dy = py - my;
        const d = Math.hypot(dx, dy);
        if (d < 150 && tmp.z < 1) {
          const k = 1 - d / 150;
          f.ox += ((dx / (d || 1)) * k * 0.9 - f.ox) * 0.08;
          f.oy += ((-dy / (d || 1)) * k * 0.9 - f.oy) * 0.08;
          f.boost = Math.max(f.boost, k);
        }
      }
      f.ox *= 0.985;
      f.oy *= 0.985;
      f.boost *= 0.96;
      blink = Math.min(1, blink + f.boost * 0.9);
      f.pos.set(wx, wy, wz).addScaledVector(right, f.ox).addScaledVector(up, f.oy);
      if (s > 0) {
        // fly to the target along an arc
        const arc = Math.sin(s * Math.PI);
        f.pos.lerp(f.tgt, s);
        f.pos.addScaledVector(up, arc * 1.1).addScaledVector(right, arc * Math.cos(i * 1.7) * 0.9);
      }
      let b = blink;
      if (f.role === "perim") b = (blink * (1 - s) + 0.85 * s) * (1 - perimFade);
      if (f.role === "lead") b = (blink * (1 - s) + s) * (1 - glass);
      f.b = b;
      fPos[i * 3] = f.pos.x;
      fPos[i * 3 + 1] = f.pos.y;
      fPos[i * 3 + 2] = f.pos.z;
      fB[i] = b;
      fS[i] = f.size * (f.role === "perim" ? 1 - perimFade * 0.5 : 1);
    }
    fg.attributes.position.needsUpdate = true;
    fg.attributes.aB.needsUpdate = true;
    fg.attributes.aS.needsUpdate = true;

    for (let k = 0; k < NL; k++) {
      const f = lightSrc[k];
      lights[k].set(f.pos.x, f.pos.y, f.pos.z, f.b * (f.pos.y < 3.5 ? 1 : 0.4));
    }

    // dashboard rows appear one by one and their scores count up
    rows.forEach((row, i) => {
      const start = BEATS.rowStart + i * BEATS.rowStep;
      row.toggleAttribute("data-on", p > start);
      const v = String(Math.round(scoreValues[i] * sstep(start, start + BEATS.rowCount, p)));
      const text = scores[i].firstChild;
      if (text && text.nodeValue !== v) text.nodeValue = v;
    });
    if (!frozen || !drewFrozen) { composer.render(); drewFrozen = frozen; }
  }
  raf = requestAnimationFrame(frame);

  return {
    playDemo,
    dispose() {
      cancelAnimationFrame(raf);
      if (auto) cancelAnimationFrame(auto.raf);
      removeEventListener("resize", resize);
      removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      removeEventListener("scroll", readScroll);
      for (const ev of stopEvents) removeEventListener(ev, stopAuto);
      scene.traverse((o) => {
        if (o instanceof Mesh || o instanceof Points) {
          o.geometry.dispose();
          (o.material as ShaderMaterial).dispose();
        }
      });
      bloom.dispose();
      atmo.dispose();
      composer.dispose();
      rt.dispose();
      renderer.dispose();
    },
  };
}
