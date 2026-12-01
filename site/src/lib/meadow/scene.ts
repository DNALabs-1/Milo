import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  Points,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  Vector4,
} from "three";
import {
  BLADE_FS,
  BLADE_VS,
  FLAT_VS,
  flatFS,
  GROUND_FS,
  GROUND_VS,
  HALO_FS,
  HALO_VS,
  HEAD_FS,
  HEAD_VS,
  MIST_FS,
  MIST_VS,
  NFL,
  NL,
  SKY_FS,
  SKY_VS,
  STAR_FS,
  STAR_VS,
} from "./shaders";

type RGB = readonly [number, number, number];

/** One uniform set per scene; the blade, flower and ground shaders all read it. */
export function meadowUniforms(fog: RGB, density: number, reduce: boolean) {
  return {
    uTime: { value: 0 },
    uWind: { value: reduce ? 0.25 : 1 },
    uL: { value: Array.from({ length: NL }, () => new Vector4(0, -50, 0, 0)) },
    uFogColor: { value: new Vector3(...fog) },
    uFogDensity: { value: density },
    uMouse: { value: new Vector3(0, -999, 0) },
    uFP: { value: Array.from({ length: NFL }, () => new Vector4(0, -50, 0, 1)) },
    uFC: { value: Array.from({ length: NFL }, () => new Vector3()) },
  };
}
export type MeadowUniforms = ReturnType<typeof meadowUniforms>;

// flower palettes
const WARM: readonly RGB[] = [
  [1.0, 0.13, 0.08],
  [1.0, 0.28, 0.14],
  [1.0, 0.45, 0.1],
  [0.98, 0.18, 0.3],
];
const COOL: readonly RGB[] = [
  [0.16, 0.32, 1.0],
  [0.24, 0.5, 1.0],
  [0.46, 0.24, 1.0],
  [0.62, 0.2, 0.95],
];

type BladeOptions = { width: number; base: RGB; tip: RGB };

/** grass blades or flower stems: one 4-segment strip, instanced */
function blades(scene: Scene, U: MeadowUniforms, off: Float32Array, par: Float32Array, opts: BladeOptions) {
  const segs = 4;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pos.push(-0.5, t, 0, 0.5, t, 0);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.setAttribute("aOff", new InstancedBufferAttribute(off, 3));
  g.setAttribute("aPar", new InstancedBufferAttribute(par, 3));
  g.instanceCount = off.length / 3;
  const m = new Mesh(
    g,
    new ShaderMaterial({
      side: DoubleSide,
      vertexShader: BLADE_VS,
      fragmentShader: BLADE_FS,
      uniforms: Object.assign(
        { uWidth: { value: opts.width }, uBase: { value: new Vector3(...opts.base) }, uTip: { value: new Vector3(...opts.tip) } },
        U,
      ),
    }),
  );
  m.frustumCulled = false;
  scene.add(m);
}

/** flower heads: flat anemone/cosmos discs, 5–8 translucent petals, each head tilted its own way */
function flowerHeads(scene: Scene, U: MeadowUniforms, fOff: Float32Array, fPar: Float32Array, fCol: Float32Array, count: number) {
  // one petal template along +X; the shader fans it out to the head's petal count
  const MAXP = 8;
  const US = 12;
  const VS = 6;
  const P: number[] = [];
  const UV: number[] = [];
  const PID: number[] = [];
  const IDX: number[] = [];
  for (let k = 0; k < MAXP; k++) {
    const base = P.length / 3;
    for (let iu = 0; iu <= US; iu++) {
      const u = iu / US;
      const half = 0.5 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u * 1.9 - 0.95) / 0.95, 2.2)), 0.5) * (0.45 + 0.55 * u);
      for (let iv = 0; iv <= VS; iv++) {
        const v = (iv / VS) * 2 - 1;
        const r = 0.05 + u * 0.45;
        const w = v * half * 0.56;
        const y = 0.06 * u + 0.035 * v * v * u - 0.03 * u * u * u + (k % 2) * 0.006; // nearly flat, soft dish
        P.push(r, y, w);
        UV.push(u, v);
        PID.push(k);
      }
    }
    for (let iu = 0; iu < US; iu++)
      for (let iv = 0; iv < VS; iv++) {
        const a = base + iu * (VS + 1) + iv;
        const b = a + 1;
        const c = a + VS + 1;
        const d = c + 1;
        IDX.push(a, c, b, b, c, d);
      }
  }
  // heart: a low dome
  const hb = P.length / 3;
  const RS = 8;
  const AS = 14;
  for (let ir = 0; ir <= RS; ir++) {
    const rr = ir / RS;
    for (let ia = 0; ia <= AS; ia++) {
      const a = (ia / AS) * Math.PI * 2;
      P.push(Math.cos(a) * rr * 0.1, 0.035 + 0.04 * (1 - rr * rr), Math.sin(a) * rr * 0.1);
      UV.push(rr, -2);
      PID.push(-1);
    }
  }
  for (let ir = 0; ir < RS; ir++)
    for (let ia = 0; ia < AS; ia++) {
      const a = hb + ir * (AS + 1) + ia;
      const b = a + 1;
      const c = a + AS + 1;
      const d = c + 1;
      IDX.push(a, b, c, b, d, c);
    }

  const g = new InstancedBufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(P, 3));
  g.setAttribute("uv", new Float32BufferAttribute(UV, 2));
  g.setAttribute("aPid", new Float32BufferAttribute(PID, 1));
  g.setIndex(IDX);
  g.computeVertexNormals();
  g.setAttribute("aOff", new InstancedBufferAttribute(fOff, 3));
  g.setAttribute("aPar", new InstancedBufferAttribute(fPar, 3));
  g.setAttribute("aCol", new InstancedBufferAttribute(fCol, 3));
  g.instanceCount = count;
  const solid = new Mesh(g, new ShaderMaterial({ side: DoubleSide, uniforms: U, vertexShader: HEAD_VS, fragmentShader: HEAD_FS }));
  solid.frustumCulled = false;
  scene.add(solid);

  // soft halo + fake depth of field
  const q = new InstancedBufferGeometry();
  q.setAttribute("position", new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  q.setAttribute("uv", new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  q.setIndex([0, 1, 2, 0, 2, 3]);
  q.setAttribute("aOff", new InstancedBufferAttribute(fOff, 3));
  q.setAttribute("aPar", new InstancedBufferAttribute(fPar, 3));
  q.setAttribute("aCol", new InstancedBufferAttribute(fCol, 3));
  q.instanceCount = count;
  const glow = new Mesh(
    q,
    new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: U, vertexShader: HALO_VS, fragmentShader: HALO_FS }),
  );
  glow.frustumCulled = false;
  glow.renderOrder = 2;
  scene.add(glow);
}

/** a far ridge: a strip of sine hills in one flat colour */
function hills(z: number, amp: number, base: number, rgb: RGB, seed: number) {
  const pts: number[] = [];
  const idx: number[] = [];
  for (let i = 0, x = -170; x <= 170; x += 2, i++) {
    const h = base + amp * (0.55 * Math.sin(x * 0.021 + seed) + 0.3 * Math.sin(x * 0.057 + seed * 2.1) + 0.15 * Math.sin(x * 0.13 + seed * 3.7));
    pts.push(x, -2, z, x, h, z);
    if (x > -170) {
      const a = (i - 1) * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pts, 3));
  g.setIndex(idx);
  return new Mesh(g, new ShaderMaterial({ side: DoubleSide, vertexShader: FLAT_VS, fragmentShader: flatFS(rgb) }));
}

export type Role = "lead" | "perim" | "ambient" | "spark";

export type Fly = {
  role: Role;
  /** home position */
  hx: number;
  hy: number;
  hz: number;
  /** wander: rates, phases, radii */
  a1: number;
  a2: number;
  p: number[];
  r1: number;
  r2: number;
  /** blink rate and phase */
  rate: number;
  ph: number;
  size: number;
  /** perimeter fireflies leave one by one: 0–1 delay */
  delay: number;
  /** how high it rises as the swarm lifts */
  lift: number;
  /** cursor push (camera right / up) and brightness boost */
  ox: number;
  oy: number;
  boost: number;
  b: number;
  pos: Vector3;
  tgt: Vector3;
  /** sparks: lifted out of the grass by the cursor */
  alive: boolean;
  age: number;
  life: number;
  s0: Vector3;
  v: Vector3;
};

export type MeadowCounts = {
  /** grass blades */
  blades: number;
  flowers: number;
  patches: number;
  /** base fireflies (6 leads + perimeter + ambient) and sparks */
  base: number;
  sparks: number;
  perim: number;
};

export const LEADS = 6;
// where the six lead fireflies (one per dashboard row) live in the meadow
const LEAD_HOMES = [
  [-2.6, 0.9, -1.5],
  [1.8, 1.2, -3.5],
  [-0.6, 0.7, 0.8],
  [3.4, 0.8, -1.2],
  [-3.8, 1.4, -4.5],
  [0.9, 1.6, -6],
] as const;

/**
 * Builds the meadow into `scene`: sky, stars, hills, ground, flower patches, grass, stems, heads, mist and the
 * fireflies' data (their points are made by the caller). Random draws happen in a fixed order.
 */
export function buildMeadow(scene: Scene, U: MeadowUniforms, n: MeadowCounts, pixelRatio: number) {
  const flP = U.uFP.value;
  const flC = U.uFC.value;

  // sky
  scene.add(
    new Mesh(
      new SphereGeometry(200, 32, 16),
      new ShaderMaterial({ side: BackSide, depthWrite: false, uniforms: { uFogColor: U.uFogColor }, vertexShader: SKY_VS, fragmentShader: SKY_FS }),
    ),
  );

  // stars
  {
    const count = 900;
    const pos = new Float32Array(count * 3);
    const ph = new Float32Array(count);
    const sz = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const th = Math.random() * Math.PI * 2;
      const y = 0.08 + Math.pow(Math.random(), 0.8) * 0.9;
      const r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(th) * r * 180, y * 180, Math.sin(th) * r * 180], i * 3);
      ph[i] = Math.random() * 6.28;
      sz[i] = 1 + Math.random() * 1.6;
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("aPh", new BufferAttribute(ph, 1));
    g.setAttribute("aS", new BufferAttribute(sz, 1));
    scene.add(
      new Points(
        g,
        new ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          uniforms: { uTime: U.uTime, uPR: { value: pixelRatio } },
          vertexShader: STAR_VS,
          fragmentShader: STAR_FS,
        }),
      ),
    );
  }

  scene.add(hills(-110, 9, 5, [0.03, 0.048, 0.085], 1.3));
  scene.add(hills(-75, 5, 2.2, [0.016, 0.027, 0.046], 4.1));

  // ground
  {
    const g = new PlaneGeometry(300, 300);
    g.rotateX(-Math.PI / 2);
    scene.add(new Mesh(g, new ShaderMaterial({ uniforms: U, vertexShader: GROUND_VS, fragmentShader: GROUND_FS })));
  }

  // ---- flower field: patches of colour ----
  const pickPal = () => (Math.random() < 0.5 ? WARM : COOL);
  const NP = n.patches;
  const patches = Array.from({ length: NP }, () => {
    const z = 5.5 - 28 * Math.pow(Math.random(), 1.2);
    const x = (Math.random() * 2 - 1) * (7.5 + (7 - z) * 0.45);
    const pal = pickPal();
    return { x, z, r: 1.6 + Math.random() * 2.8, c: pal[(Math.random() * pal.length) | 0] };
  });
  // coloured light each patch throws onto the grass around it
  patches.forEach((pa, i) => {
    if (i < NFL) {
      flP[i].set(pa.x, 0.75, pa.z, pa.r * 0.8);
      flC[i].set(pa.c[0], pa.c[1], pa.c[2]);
    }
  });

  const FLOWERS = n.flowers;
  const fOff = new Float32Array(FLOWERS * 3);
  const fPar = new Float32Array(FLOWERS * 3);
  const fCol = new Float32Array(FLOWERS * 3);
  // a grid of placed heads, so no two sit closer than minD
  const cellS = 0.5;
  const grid = new Map<number, [number, number][]>();
  const key = (gx: number, gz: number) => gx * 10007 + gz;
  const tooClose = (x: number, z: number, minD: number) => {
    const gx = Math.floor(x / cellS);
    const gz = Math.floor(z / cellS);
    for (let a = -2; a <= 2; a++)
      for (let b = -2; b <= 2; b++) {
        const l = grid.get(key(gx + a, gz + b));
        if (l) for (const q of l) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < minD * minD) return true;
      }
    return false;
  };
  let tries = 0;
  for (let i = 0; i < FLOWERS; i++) {
    let x: number;
    let z: number;
    let c: RGB;
    if (Math.random() < 0.78) {
      const pa = patches[(Math.random() * NP) | 0];
      const a = Math.random() * 6.283;
      const d = Math.sqrt(Math.random()) * pa.r;
      x = pa.x + Math.cos(a) * d;
      z = pa.z + Math.sin(a) * d * 0.75;
      c = Math.random() < 0.35 ? pa.c : pickPal()[(Math.random() * 4) | 0];
    } else {
      z = 6.2 - 34 * Math.pow(Math.random(), 1.15);
      x = (Math.random() * 2 - 1) * (8.5 + (7 - z) * 0.5);
      c = pickPal()[(Math.random() * 4) | 0];
    }
    if (Math.random() < 0.3) {
      // extra flowers in the centre of the lawn
      z = 4.5 - 20 * Math.pow(Math.random(), 1.1);
      x = (Math.random() * 2 - 1) * (3.5 + (7 - z) * 0.18);
      c = pickPal()[(Math.random() * 4) | 0];
    }
    const minD = 0.58 + Math.max(0, -z) * 0.03; // a bit more room in the distance too
    if (tooClose(x, z, minD) && tries++ < 60000) {
      i--;
      continue;
    }
    {
      const k = key(Math.floor(x / cellS), Math.floor(z / cellS));
      let cell = grid.get(k);
      if (!cell) grid.set(k, (cell = []));
      cell.push([x, z]);
    }
    const j = 0.8 + Math.random() * 0.3;
    fOff.set([x, z, 0.45 + Math.random() * 0.85], i * 3);
    fPar.set([Math.random() * 6.283, 0.12 + Math.random() * 0.13, Math.random()], i * 3); // phase, head size, shape seed
    fCol.set([Math.min(1, c[0] * j), Math.min(1, c[1] * j), Math.min(1, c[2] * j)], i * 3);
  }

  // grass
  {
    const B = n.blades;
    const off = new Float32Array(B * 3);
    const par = new Float32Array(B * 3);
    for (let i = 0; i < B; i++) {
      const z = 6.8 - 44 * Math.pow(Math.random(), 1.45);
      const spread = 9 + (7.5 - z) * 0.55;
      off.set([(Math.random() * 2 - 1) * spread, z, 0.32 + Math.random() * 0.75 + (Math.random() < 0.1 ? 0.55 : 0)], i * 3);
      par.set([Math.random() * Math.PI * 2, Math.random() * 6.28, (Math.random() - 0.5) * 0.55], i * 3);
    }
    blades(scene, U, off, par, { width: 1, base: [0.005, 0.012, 0.008], tip: [0.06, 0.13, 0.07] });
  }
  // flower stems: same wind as the heads, but their phase slot takes the head's phase (as in the design), so a stem
  // tip and its head drift a little apart
  {
    const off = new Float32Array(FLOWERS * 3);
    const par = new Float32Array(FLOWERS * 3);
    for (let i = 0; i < FLOWERS; i++) {
      off.set([fOff[i * 3], fOff[i * 3 + 1], fOff[i * 3 + 2]], i * 3);
      par.set([Math.random() * 6.28, fPar[i * 3], 0], i * 3);
    }
    blades(scene, U, off, par, { width: 0.45, base: [0.008, 0.016, 0.012], tip: [0.05, 0.1, 0.06] });
  }

  flowerHeads(scene, U, fOff, fPar, fCol, FLOWERS);

  // low mist drifting over the meadow: two layers
  {
    const mistMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: Object.assign({ uH: { value: 0 } }, U),
      vertexShader: MIST_VS,
      fragmentShader: MIST_FS,
    });
    for (const [y, h] of [
      [1.0, 0.0],
      [1.7, 3.7],
    ]) {
      const pl = new Mesh(new PlaneGeometry(90, 70), mistMat.clone());
      pl.material.uniforms.uH.value = h;
      for (const k of Object.keys(U) as (keyof MeadowUniforms)[]) pl.material.uniforms[k] = U[k];
      pl.rotation.x = -Math.PI / 2;
      pl.position.set(0, y, -20);
      pl.renderOrder = 3;
      scene.add(pl);
    }
    mistMat.dispose();
  }

  // fireflies: leads (one per dashboard row), perimeter (outline the dashboard), ambient, sparks (cursor)
  const N = n.base + n.sparks;
  const flies: Fly[] = [];
  for (let i = 0; i < N; i++) {
    const role: Role = i >= n.base ? "spark" : i < LEADS ? "lead" : i < LEADS + n.perim ? "perim" : "ambient";
    const lead = role === "lead" ? LEAD_HOMES[i] : null;
    const z = lead ? lead[2] : 5.5 - 30 * Math.pow(Math.random(), 1.2);
    const spread = 6 + (6 - z) * 0.45;
    flies.push({
      role,
      hx: lead ? lead[0] : (Math.random() * 2 - 1) * spread,
      hy: lead ? lead[1] : 0.3 + Math.pow(Math.random(), 1.4) * 2.0,
      hz: z,
      a1: 0.08 + Math.random() * 0.18,
      a2: 0.21 + Math.random() * 0.3,
      p: Array.from({ length: 4 }, () => Math.random() * 6.28),
      r1: 0.5 + Math.random() * 0.9,
      r2: 0.15 + Math.random() * 0.3,
      rate: 0.55 + Math.random() * 1.1,
      ph: Math.random() * 6.28,
      size: role === "lead" ? 1.6 : 0.85 + Math.random() * 0.75,
      delay: Math.random(),
      lift: 0.6 + Math.random() * 1.2,
      ox: 0,
      oy: 0,
      boost: 0,
      b: 0,
      pos: new Vector3(),
      tgt: new Vector3(),
      alive: false,
      age: 0,
      life: 1,
      s0: new Vector3(),
      v: new Vector3(),
    });
  }
  return flies;
}
