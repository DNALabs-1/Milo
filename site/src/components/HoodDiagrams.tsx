/* Small animated diagrams for the Under the Hood page. Pure SVG + SMIL, 640 × 260. */
const O = "var(--acc)";
const W = "rgba(255,255,255,.88)";
const M = "rgba(255,255,255,.5)";
const L = "rgba(255,255,255,.16)";

function Pulse({ path, dur = 2.4, delay = 0, color = O, r = 3.2 }: { path: string; dur?: number; delay?: number; color?: string; r?: number }) {
  return (
    <circle r={r} style={{ fill: color, filter: `drop-shadow(0 0 6px ${color})` }}>
      <animateMotion path={path} dur={`${dur}s`} begin={`${delay}s`} repeatCount="indefinite" />
    </circle>
  );
}
function Chip({ x, y, label, w = 104, hot = false }: { x: number; y: number; label: string; w?: number; hot?: boolean }) {
  return (
    <g>
      <rect x={x - w / 2} y={y - 15} width={w} height={30} rx={15} fill="#12151c" style={{ stroke: hot ? O : L }} />
      <text x={x} y={y + 4.5} textAnchor="middle" fontSize="12.5" style={{ fill: hot ? O : W }}>
        {label}
      </text>
    </g>
  );
}
function Orb({ x, y, r = 26, label }: { x: number; y: number; r?: number; label?: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r * 2.2} fill="url(#hdGlow)" />
      <circle cx={x} cy={y} r={r} fill="url(#hdOrb)" />
      {label && (
        <text x={x} y={y + r + 20} textAnchor="middle" fontSize="13" fontWeight="600" fill={W}>
          {label}
        </text>
      )}
    </g>
  );
}
const Defs = () => (
  <defs>
    <radialGradient id="hdOrb" cx="38%" cy="34%">
      <stop offset="0" style={{ stopColor: "#ffffff" }} />
      <stop offset=".35" style={{ stopColor: "var(--acc)" }} />
      <stop offset=".75" style={{ stopColor: "var(--acc2)" }} />
      <stop offset="1" style={{ stopColor: "#06221f" }} />
    </radialGradient>
    <radialGradient id="hdGlow">
      <stop offset="0" style={{ stopColor: "var(--acc)", stopOpacity: 0.35 }} />
      <stop offset="1" style={{ stopColor: "var(--acc)", stopOpacity: 0 }} />
    </radialGradient>
  </defs>
);

function Engines() {
  const names = ["Claude Code", "Codex", "Gemini", "Antigravity", "ChatGPT", "Grok", "Local AI"];
  const pts = names.map((n, i) => {
    const a = -Math.PI / 2 + (i / names.length) * Math.PI * 2;
    return { n, x: 320 + Math.cos(a) * 238, y: 130 + Math.sin(a) * 96 };
  });
  return (
    <>
      {pts.map((p, i) => (
        <g key={p.n}>
          <line x1={320} y1={130} x2={p.x} y2={p.y} stroke={L} strokeDasharray="3 5" />
          <Pulse path={`M320 130L${p.x} ${p.y}`} dur={2.6} delay={i * 0.37} r={2.6} />
        </g>
      ))}
      {pts.map((p) => (
        <Chip key={p.n} x={p.x} y={p.y} label={p.n} w={p.n.length * 7.4 + 26} />
      ))}
      <Orb x={320} y={130} r={24} />
      <text x={320} y={135} textAnchor="middle" fontSize="12" fontWeight="700" fill="#04130f">
        Milo
      </text>
    </>
  );
}

function Tank() {
  const cols = [90, 320, 550];
  const av = (x: number, y: number, k: number) => <circle key={`${x}${y}`} cx={x} cy={y} r={11} fill="#12151c" style={{ stroke: k ? O : W }} strokeOpacity={k ? 1 : 0.55} />;
  return (
    <>
      <text x={cols[0]} y={40} textAnchor="middle" fontSize="12" fill={M}>ROUND 1</text>
      <text x={cols[1]} y={40} textAnchor="middle" fontSize="12" fill={M}>ROUND 2</text>
      <text x={cols[2]} y={40} textAnchor="middle" fontSize="12" fill={M}>ROUND 3</text>
      {[0, 1, 2].map((i) => av(cols[0] - 40 + i * 40, 120, 0))}
      {[0, 1, 2].map((i) => av(cols[1] - 40 + i * 40, 120, 1))}
      <path d={`M${cols[1] - 40} 104 Q${cols[1]} 74 ${cols[1] + 40} 104`} fill="none" style={{ stroke: O }} strokeOpacity=".6" />
      <path d={`M${cols[1] + 40} 136 Q${cols[1]} 166 ${cols[1] - 40} 136`} fill="none" style={{ stroke: O }} strokeOpacity=".6" />
      <Pulse path={`M${cols[1] - 40} 104 Q${cols[1]} 74 ${cols[1] + 40} 104`} dur={1.8} r={2.4} />
      <Pulse path={`M${cols[1] + 40} 136 Q${cols[1]} 166 ${cols[1] - 40} 136`} dur={1.8} delay={0.9} r={2.4} />
      <rect x={cols[2] - 34} y={88} width={68} height={64} rx={8} fill="#12151c" style={{ stroke: O }} />
      {[104, 116, 128].map((y) => (
        <line key={y} x1={cols[2] - 22} x2={cols[2] + 14} y1={y} y2={y} stroke={M} strokeWidth={2} strokeLinecap="round" />
      ))}
      <text x={cols[2] + 18} y={146} fontSize="16" fill="#4ade80">✓</text>
      {[0, 1].map((i) => (
        <g key={i}>
          <line x1={cols[i] + 74} x2={cols[i + 1] - 74} y1={120} y2={120} stroke={L} strokeDasharray="3 5" />
          <Pulse path={`M${cols[i] + 74} 120L${cols[i + 1] - 74} 120`} dur={1.6} delay={i * 0.8} />
        </g>
      ))}
      <text x={cols[0]} y={190} textAnchor="middle" fontSize="13" fill={W}>Each AI reviews</text>
      <text x={cols[0]} y={208} textAnchor="middle" fontSize="13" fill={W}>on its own</text>
      <text x={cols[1]} y={190} textAnchor="middle" fontSize="13" fill={W}>They audit</text>
      <text x={cols[1]} y={208} textAnchor="middle" fontSize="13" fill={W}>each other</text>
      <text x={cols[2]} y={190} textAnchor="middle" fontSize="13" fill={W}>One verdict</text>
      <text x={cols[2]} y={208} textAnchor="middle" fontSize="13" fill={W}>and a game plan</text>
    </>
  );
}

function Loop() {
  const helpers = [60, 95, 130, 165, 200].map((y) => ({ x: 300, y }));
  return (
    <>
      {helpers.map((h, i) => (
        <g key={i}>
          <line x1={130} y1={130} x2={h.x} y2={h.y} stroke={L} />
          <line x1={h.x} y1={h.y} x2={470} y2={130} stroke={L} />
          <Pulse path={`M130 130L${h.x} ${h.y}`} dur={2.2} delay={i * 0.3} r={2.4} color={W} />
          <Pulse path={`M${h.x} ${h.y}L470 130`} dur={2.2} delay={1.1 + i * 0.3} r={2.4} />
          <circle cx={h.x} cy={h.y} r={8} fill="#12151c" style={{ stroke: O }} strokeOpacity=".7" />
        </g>
      ))}
      <path d="M470 160 Q400 245 300 210" fill="none" stroke="#fbbf24" strokeDasharray="4 5" />
      <Pulse path="M470 160 Q400 245 300 210" dur={2.4} delay={0.6} color="#fbbf24" r={2.6} />
      <text x={402} y={238} fontSize="12" fill="#fbbf24">↺ sent back to fix</text>
      <Orb x={110} y={130} r={22} label="Main agent" />
      <text x={300} y={34} textAnchor="middle" fontSize="12" fill={M}>SWARM</text>
      <circle cx={490} cy={130} r={22} fill="#12151c" stroke={W} strokeOpacity=".7" />
      <text x={490} y={135} textAnchor="middle" fontSize="13" fill={W}>Check</text>
      <line x1={512} x2={568} y1={130} y2={130} stroke={L} />
      <Pulse path="M512 130L568 130" dur={1.4} color="#4ade80" r={2.6} />
      <Chip x={598} y={130} label="✓ Done" w={70} />
    </>
  );
}

function Phone() {
  return (
    <>
      <rect x={70} y={70} width={70} height={124} rx={14} fill="#12151c" stroke={W} strokeOpacity=".6" />
      <line x1={96} x2={114} y1={182} y2={182} stroke={M} strokeWidth={2} strokeLinecap="round" />
      <text x={105} y={220} textAnchor="middle" fontSize="13" fill={W}>Your phone</text>
      <rect x={448} y={78} width={140} height={92} rx={10} fill="#12151c" stroke={W} strokeOpacity=".6" />
      <path d="M498 192h40M518 170v22" stroke={W} strokeOpacity=".6" />
      <text x={518} y={220} textAnchor="middle" fontSize="13" fill={W}>Your computer</text>
      <Orb x={518} y={124} r={16} />
      <circle cx={320} cy={130} r={30} fill="#12151c" style={{ stroke: O }} />
      <rect x={309} y={128} width={22} height={16} rx={3} fill="none" style={{ stroke: O }} strokeWidth={1.8} />
      <path d="M313 128v-5a7 7 0 0 1 14 0v5" fill="none" style={{ stroke: O }} strokeWidth={1.8} />
      <text x={320} y={186} textAnchor="middle" fontSize="12" fill={M}>RELAY · CAN'T READ IT</text>
      <line x1={146} x2={288} y1={130} y2={130} stroke={L} strokeDasharray="3 5" />
      <line x1={352} x2={444} y1={130} y2={130} stroke={L} strokeDasharray="3 5" />
      <Pulse path="M146 126L444 126" dur={2.6} r={3} />
      <Pulse path="M444 134L146 134" dur={2.6} delay={1.3} color={W} r={3} />
    </>
  );
}

function Handoff() {
  return (
    <>
      <rect x={50} y={80} width={130} height={86} rx={10} fill="#12151c" stroke={W} strokeOpacity=".6" />
      <text x={115} y={128} textAnchor="middle" fontSize="13" fill={W}>Your PC</text>
      <rect x={460} y={80} width={130} height={86} rx={10} fill="#12151c" stroke={W} strokeOpacity=".6" />
      <text x={525} y={128} textAnchor="middle" fontSize="13" fill={W}>Your Mac</text>
      <Chip x={320} y={86} label="GitHub · code" w={136} />
      <Chip x={320} y={160} label="Google Drive · files" w={160} />
      {[86, 160].map((y) => (
        <g key={y}>
          <path d={`M180 123 Q250 ${y} 252 ${y}`} fill="none" stroke={L} />
          <path d={`M388 ${y} Q390 ${y} 460 123`} fill="none" stroke={L} />
        </g>
      ))}
      <Pulse path="M180 123 Q250 86 252 86 L388 86 Q390 86 460 123" dur={3.2} r={2.6} color={W} />
      <Pulse path="M180 123 Q250 160 252 160 L388 160 Q390 160 460 123" dur={3.2} delay={1.6} r={2.6} color={W} />
      <circle r={7} style={{ fill: O, filter: `drop-shadow(0 0 8px ${O})` }}>
        <animateMotion path="M115 196 L525 196" dur="4s" repeatCount="indefinite" keyPoints="0;0;1;1" keyTimes="0;.3;.7;1" calcMode="linear" />
      </circle>
      <line x1={115} x2={525} y1={196} y2={196} stroke={L} strokeDasharray="2 6" />
      <text x={320} y={232} textAnchor="middle" fontSize="12" fill={M}>THE BATON: ONE COMPUTER AT A TIME</text>
    </>
  );
}

export function Diagram({ kind }: { kind: "engines" | "tank" | "phone" | "handoff" | "loop" }) {
  const D = { engines: Engines, tank: Tank, phone: Phone, handoff: Handoff, loop: Loop }[kind];
  return (
    <svg viewBox="0 0 640 260" role="img" aria-label={`Diagram: ${kind}`} style={{ width: "100%", height: "auto", display: "block", fontFamily: "var(--body)" }}>
      <Defs />
      <D />
    </svg>
  );
}
