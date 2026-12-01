/** Easings and helpers. Every animated value is one of these applied to the story time t. */
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/** Cubic in-out */
export const eio = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

/** Cubic out */
export const eout = (u: number) => 1 - Math.pow(1 - u, 3);

/** 0 before a, 1 after b, cubic in-out between */
export const seg = (t: number, a: number, b: number) => eio(clamp((t - a) / (b - a)));
