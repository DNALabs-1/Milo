import { TEAM } from "../content";

// Where everything sits on the 1080 × 1080 stage, in stage px. The team is spaced evenly round a circle, clockwise
// from the top; each person's name, fit-score chip and toast are placed along the line from the centre to them.

export const STAGE = 1080;
export const CENTER = 540;
export const RADIUS = 330;

/** the dashed inner ring */
export const INNER_RING = RADIUS - 118;
/** 72 ticks outside the ring, one every 5°; every sixth is longer and brighter */
export const TICKS = Array.from({ length: 72 }, (_, i) => {
  const a = (i * 5 * Math.PI) / 180;
  const r1 = RADIUS + 18;
  const r2 = RADIUS + (i % 6 ? 22 : 28);
  return {
    x1: CENTER + Math.cos(a) * r1,
    y1: CENTER + Math.sin(a) * r1,
    x2: CENTER + Math.cos(a) * r2,
    y2: CENTER + Math.sin(a) * r2,
    major: i % 6 === 0,
  };
});

export interface Place {
  /** degrees, −90 = top */
  angle: number;
  /** the photo's centre */
  x: number;
  y: number;
  /** unit vector from the centre out to them */
  ux: number;
  uy: number;
  /** the name label's top centre: beside the people at the sides, above the top one, below the bottom ones */
  labelX: number;
  labelY: number;
  /** the fit-score chip, 104 px inside the ring */
  chipX: number;
  chipY: number;
}

export const PLACES: Place[] = TEAM.map((_, i) => {
  const angle = -90 + i * (360 / TEAM.length);
  const a = (angle * Math.PI) / 180;
  const x = CENTER + Math.cos(a) * RADIUS;
  const y = CENTER + Math.sin(a) * RADIUS;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const side = Math.abs(ux) > 0.8;
  return {
    angle,
    x,
    y,
    ux,
    uy,
    labelX: x + ux * (side ? 150 : 96),
    labelY: y + uy * 96 + (uy > 0.3 ? 6 : uy < -0.6 ? -44 : side ? -20 : -18),
    chipX: CENTER + ux * (RADIUS - 104),
    chipY: CENTER + uy * (RADIUS - 104),
  };
});

/** the arc a task's card flies along: a quadratic curve from the centre to the person, bowed 70 px sideways */
export function flightPath(p: Place) {
  const mid = [(CENTER + p.x) / 2, (CENTER + p.y) / 2];
  const nx = -(p.y - CENTER);
  const ny = p.x - CENTER;
  const nl = Math.hypot(nx, ny);
  const control: [number, number] = [mid[0] + (nx / nl) * 70, mid[1] + (ny / nl) * 70];
  return { control, d: `M${CENTER} ${CENTER} Q${control[0]} ${control[1]} ${p.x} ${p.y}` };
}

/** a point along that curve, s 0 – 1 */
export function alongFlight(p: Place, control: [number, number], s: number): [number, number] {
  const a = 1 - s;
  return [
    a * a * CENTER + 2 * a * s * control[0] + s * s * p.x,
    a * a * CENTER + 2 * a * s * control[1] + s * s * p.y,
  ];
}
