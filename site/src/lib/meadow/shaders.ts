// GLSL for the meadow. Every shader reads the same uniform set (see meadowUniforms in scene.ts).

/** Firefly lights that tint the grass, flowers and ground */
export const NL = 24;
/** Flower patches that throw coloured light on the grass around them */
export const NFL = 16;

const LIGHT = `
  uniform vec4 uL[${NL}]; uniform vec3 uFogColor; uniform float uFogDensity;
  vec3 fireflyLight(vec3 p){ vec3 c = vec3(0.0);
    for(int i=0;i<${NL};i++){ vec3 d = p - uL[i].xyz; float q = dot(d,d); c += uL[i].w * (exp(-q*2.6)*0.85 + 0.10/(1.0+q*3.0)); }
    return c * vec3(1.0,0.70,0.30); }
  uniform vec4 uFP[${NFL}]; uniform vec3 uFC[${NFL}];
  vec3 flowerLight(vec3 p){ vec3 c = vec3(0.0);
    for(int i=0;i<${NFL};i++){ vec3 d = p - uFP[i].xyz; d.y *= 1.6; c += uFC[i] * exp(-dot(d,d)/(uFP[i].w*uFP[i].w)) * 0.06; }
    return c; }
  vec3 applyFog(vec3 col, float depth){ float f = 1.0 - exp(-pow(depth*uFogDensity, 2.0)); return mix(col, uFogColor, clamp(f,0.0,1.0)); }`;

/* ---------- grass blades and flower stems (one instanced strip per blade) ---------- */
export const BLADE_VS = `attribute vec3 aOff; attribute vec3 aPar; uniform float uTime; uniform float uWind; uniform vec3 uMouse; uniform float uWidth;
  varying float vT; varying vec3 vW; varying float vD; varying float vVar;
  void main(){ float t = position.y; float h = aOff.z; float width = (0.035 + fract(aPar.y*7.13)*0.03) * uWidth;
    vec3 local = vec3(position.x*width*(1.0-t*0.85), t*h, aPar.z*t*t*h); float c = cos(aPar.x), s = sin(aPar.x); local.xz = mat2(c,-s,s,c)*local.xz;
    vec3 wp = vec3(aOff.x, 0.0, aOff.y) + local;
    float sway = sin(uTime*1.25 + aOff.x*0.32 + aOff.y*0.21 + aPar.y)*0.14 + sin(uTime*0.55 + aOff.x*0.07 - aOff.y*0.05)*0.16;
    wp.x += sway*uWind*t*t*h; wp.z += sway*uWind*0.35*t*t*h;
    vec2 dm = wp.xz - uMouse.xy; float dl = length(dm) + 1e-4; float part = uMouse.z * smoothstep(1.0, 0.1, dl) * t * t * h;
    wp.xz += (dm / dl) * part * 0.13; wp.y -= part * 0.03;
    vT = t; vVar = fract(aPar.y*3.71); vW = wp; vec4 mv = viewMatrix*vec4(wp,1.0); vD = -mv.z; gl_Position = projectionMatrix*mv; }`;

export const BLADE_FS =
  LIGHT +
  `uniform vec3 uBase; uniform vec3 uTip; varying float vT; varying vec3 vW; varying float vD; varying float vVar;
  void main(){ vec3 col = mix(uBase, uTip*(0.75+vVar*0.5), vT);
    col += vec3(0.04,0.06,0.09)*pow(vT,2.6)*0.45;                       // cool moonlight on the tips
    col += fireflyLight(vW)*(0.25+0.75*vT) + flowerLight(vW)*(0.15+0.85*vT);
    gl_FragColor = vec4(applyFog(col, vD),1.0); }`;

/* ---------- flower heads: position, sway and facing, shared by the head and its halo ---------- */
const HEAD_POS = `
      float h = aOff.z;
      vec3 head = vec3(aOff.x, h, aOff.y);
      float sway = sin(uTime*1.25 + aOff.x*0.32 + aOff.y*0.21 + aPar.y)*0.14 + sin(uTime*0.55 + aOff.x*0.07 - aOff.y*0.05)*0.16;
      head.x += sway*uWind*h; head.z += sway*uWind*0.35*h;
      vec2 dm = head.xz - uMouse.xy; float dl = length(dm) + 1e-4; float part = uMouse.z * smoothstep(1.0, 0.1, dl) * h;
      head.xz += (dm / dl) * part * 0.13; head.y -= part * 0.03;
      vec3 toCam = normalize(cameraPosition - head);
      // each head faces its own way: some open to the camera, some to the sky, some nearly edge-on
      float tl = fract(aPar.z * 7.31);
      vec3 side = normalize(vec3(sin(aPar.x*2.1), 0.0, cos(aPar.x*1.3)));
      vec3 n = normalize(mix(vec3(0.0,1.0,0.0), toCam, 0.25 + 0.55*tl) + side * (0.25 + 0.55*fract(aPar.z*3.17)));
      vec3 tx = normalize(cross(n, vec3(0.0,0.0,1.0))); vec3 tz = normalize(cross(tx, n));
      float spin = aPar.x * 3.0;`;

export const HEAD_VS = `attribute vec3 aOff; attribute vec3 aPar; attribute vec3 aCol; attribute float aPid; uniform float uTime; uniform float uWind; uniform vec3 uMouse;
      varying vec2 vUv; varying vec3 vC; varying vec3 vN; varying vec3 vV; varying float vD; varying float vSeed;
      void main(){ ${HEAD_POS}
        float cnt = 5.0 + floor(fract(aPar.z*5.71)*4.0);
        vec3 lp = position; vec3 ln = normal;
        if (aPid >= 0.0) {
          if (aPid >= cnt) { lp = vec3(0.0); }                                // unused petal slots collapse
          lp.z *= 5.0 / cnt;                                                  // fewer petals → broader ones
          float a = aPid / cnt * 6.2832 + spin + sin(aPid*3.7 + aPar.z*9.0)*0.08;
          float c = cos(a), s = sin(a);
          lp.xz = mat2(c,-s,s,c)*lp.xz; ln.xz = mat2(c,-s,s,c)*ln.xz;
        }
        float sz = aPar.y * 1.75;
        vec3 wp = head + (tx*lp.x + n*lp.y + tz*lp.z) * sz;
        vN = normalize(tx*ln.x + n*ln.y + tz*ln.z); vV = normalize(cameraPosition - wp);
        vUv = uv; vC = aCol; vSeed = aPar.z; vec4 mv = viewMatrix*vec4(wp,1.0); vD = -mv.z; gl_Position = projectionMatrix*mv; }`;

export const HEAD_FS = `uniform vec3 uFogColor; uniform float uFogDensity;
      varying vec2 vUv; varying vec3 vC; varying vec3 vN; varying vec3 vV; varying float vD; varying float vSeed;
      void main(){
        vec3 col;
        if (vUv.y < -1.5) {                                                         // hot white-yellow heart
          float r = vUv.x; col = mix(vec3(1.0,0.96,0.85), vec3(1.0,0.66,0.18), smoothstep(0.2, 1.0, r)) * mix(0.8, 1.25, smoothstep(12.0, 5.0, vD));
        } else {
          float u = vUv.x, v = vUv.y;
          vec3 base = vC * (0.6 + 0.7*pow(1.0-u, 1.4)) * (1.0 - 0.35*smoothstep(0.7, 1.0, abs(v))*smoothstep(0.25, 0.6, u));                           // glowing, brightest toward the middle
          base = mix(base, vec3(1.0,0.86,0.6), smoothstep(0.2, 0.0, u) * 0.6);    // white-hot bleed from the heart
          // dark stamens radiating over the inner petal
          float detail = smoothstep(9.0, 4.5, vD);
          float st = smoothstep(0.9, 1.0, abs(sin(v * 5.5 + vSeed * 20.0))) * smoothstep(0.5, 0.18, u) * smoothstep(0.03, 0.1, u) * detail;
          float tip = smoothstep(0.42, 0.36, u) * smoothstep(0.3, 0.36, u) * smoothstep(0.75, 0.95, abs(sin(v * 5.5 + vSeed * 20.0))) * detail;
          base = mix(base, vec3(0.12,0.04,0.02), st * 0.7) + vec3(1.0,0.8,0.3) * tip * 0.6;
          float rim = pow(1.0 - abs(dot(normalize(vN), vV)), 2.0);
          base += vC * rim * 0.28 + vC * smoothstep(0.82, 1.0, u) * 0.12;            // translucent petal edges
          if (!gl_FrontFacing) base *= 0.75;
          col = base;
        }
        float f = 1.0 - exp(-pow(vD*uFogDensity*0.85, 2.0));
        gl_FragColor = vec4(mix(col, uFogColor, clamp(f, 0.0, 1.0)), 1.0); }`;

/* soft halo + fake depth of field: near heads get a large out-of-focus glow */
export const HALO_VS = `attribute vec3 aOff; attribute vec3 aPar; attribute vec3 aCol; uniform float uTime; uniform float uWind; uniform vec3 uMouse;
      varying vec2 vUv; varying vec3 vC; varying float vD; varying float vNear;
      void main(){ ${HEAD_POS}
        vec4 mv0 = viewMatrix*vec4(head,1.0); vNear = smoothstep(3.6, 1.4, -mv0.z);
        vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 wp = head + n * aPar.y * 0.1 + (R*position.x + Up*position.y) * aPar.y * (3.2 + vNear * 2.2);
        vUv = uv; vC = aCol; vec4 mv = viewMatrix*vec4(wp,1.0); vD = -mv.z; gl_Position = projectionMatrix*mv; }`;

export const HALO_FS = `uniform float uFogDensity; varying vec2 vUv; varying vec3 vC; varying float vD; varying float vNear;
      void main(){ float r = length(vUv-0.5)*2.0;
        float a = exp(-r*r*8.0)*0.09 + exp(-r*r*45.0)*0.16 + vNear*exp(-r*r*2.6)*0.16;
        vec3 col = mix(vC, vec3(1.0,0.88,0.6), exp(-r*r*45.0));
        float fog = 1.0 - exp(-pow(vD*uFogDensity, 2.0));
        gl_FragColor = vec4(col * a * (1.0 - fog*0.85), 1.0); }`;

/* ---------- sky dome, stars, hills, ground, mist ---------- */
export const SKY_VS = `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
export const SKY_FS = `varying vec3 vP; uniform vec3 uFogColor; void main(){ float h = normalize(vP).y;
      vec3 col = mix(uFogColor, vec3(0.008,0.012,0.024), smoothstep(-0.02, 0.42, h));
      col += vec3(0.05,0.07,0.10) * exp(-pow((h-0.03)*14.0,2.0)) * 0.55; gl_FragColor = vec4(col,1.0); }`;

export const STAR_VS = `attribute float aPh; attribute float aS; uniform float uTime; uniform float uPR; varying float vA;
        void main(){ vA = 0.35 + 0.35*sin(uTime*0.8+aPh); gl_PointSize = aS*uPR; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
export const STAR_FS = `varying float vA; void main(){ float d = length(gl_PointCoord-0.5)*2.0; gl_FragColor = vec4(vec3(0.8,0.85,1.0), (1.0-d)*vA); }`;

export const FLAT_VS = `void main(){ gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
export const flatFS = (rgb: readonly number[]) => `void main(){ gl_FragColor = vec4(${rgb.join(",")},1.0); }`;

const WORLD_VS = `varying vec3 vW; varying float vD; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vec4 mv = viewMatrix*w; vD = -mv.z; gl_Position = projectionMatrix*mv; }`;
export const GROUND_VS = WORLD_VS;
export const GROUND_FS =
  LIGHT +
  `varying vec3 vW; varying float vD; void main(){ vec3 col = vec3(0.004,0.009,0.009) + fireflyLight(vW)*0.3 + flowerLight(vW)*0.35; gl_FragColor = vec4(applyFog(col, vD),1.0); }`;

export const MIST_VS = WORLD_VS;
export const MIST_FS = `uniform float uTime; uniform float uH; varying vec3 vW; varying float vD;
        float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
          return mix(mix(hsh(i), hsh(i+vec2(1,0)), u.x), mix(hsh(i+vec2(0,1)), hsh(i+vec2(1,1)), u.x), u.y); }
        float fbm(vec2 p){ float s = 0.0, a = 0.5; for(int i=0;i<4;i++){ s += vn(p)*a; p *= 2.03; a *= 0.5; } return s; }
        void main(){ vec2 q = vW.xz*0.12 + vec2(uTime*0.025 + uH, uTime*0.01);
          float m = smoothstep(0.45, 0.85, fbm(q + fbm(q*1.7)));
          float a = m * smoothstep(2.0, 7.0, vD) * (1.0 - smoothstep(26.0, 44.0, vD)) * 0.22;
          gl_FragColor = vec4(vec3(0.42,0.52,0.66), a); }`;

/* ---------- fireflies (points) ---------- */
export const FLY_VS = `attribute float aB; attribute float aS; uniform float uPR; varying float vB; varying float vD;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vD = -mv.z; vB = aB; gl_PointSize = aS*uPR*(230.0/max(vD,0.5)); gl_Position = projectionMatrix*mv; }`;
export const FLY_FS = `varying float vB; varying float vD; void main(){ float d = length(gl_PointCoord-0.5)*2.0; if(d>1.0) discard;
      float core = smoothstep(0.2,0.0,d); float halo = exp(-d*d*6.5); vec3 col = mix(vec3(1.0,0.60,0.20), vec3(1.0,0.96,0.82), core);
      float a = (core + halo*0.6) * vB * (1.0 - clamp((vD-16.0)/40.0, 0.0, 0.6)); gl_FragColor = vec4(col, a); }`;

/* ---------- post: coloured haze, faint light streaks, vignette ---------- */
export const ATMO_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
export const ATMO_FS = `uniform sampler2D tDiffuse; uniform float uTime; uniform float uAspect; varying vec2 vUv;
      float hsh(float x){ return fract(sin(x*127.1)*43758.5453); }
      void main(){
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        vec2 p = vUv - 0.5; p.x *= uAspect;
        // coloured haze glowing behind the field: maroon on the left, blue on the right
        float band = exp(-pow((vUv.y - 0.66) * 3.2, 2.0));
        col += vec3(0.22,0.035,0.05) * band * exp(-pow((vUv.x - 0.2) * 2.4, 2.0)) * 0.55;
        col += vec3(0.04,0.08,0.26) * band * exp(-pow((vUv.x - 0.82) * 2.4, 2.0)) * 0.55;
        // faint vertical light streaks
        float colId = floor(vUv.x * 140.0);
        float s = step(0.93, hsh(colId)) * hsh(colId + 7.0);
        float flow = 0.5 + 0.5 * sin(vUv.y * 9.0 + hsh(colId + 3.0) * 30.0 - uTime * (0.2 + 0.3 * hsh(colId+11.0)));
        float soft = 1.0 - abs(fract(vUv.x * 140.0) - 0.5) * 2.0;
        col += vec3(0.5,0.45,0.6) * s * flow * soft * smoothstep(0.85, 0.35, vUv.y) * 0.025;
        // vignette
        col *= mix(0.55, 1.0, smoothstep(1.05, 0.35, length(p * vec2(0.85, 1.1))));
        gl_FragColor = vec4(col, 1.0); }`;
