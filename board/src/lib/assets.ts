import { PHOTO } from "../content";

/** The faces the board uses: Host Grotesk 300 (KPIs), 400, 500, 600 (brand); Geist Mono 500 (counts, pills), 600 (badges) */
const FACES = ['300 32px "Host Grotesk"', '400 14px "Host Grotesk"', '500 14px "Host Grotesk"', '600 16px "Host Grotesk"', '500 12px "Geist Mono"', '600 11px "Geist Mono"'];
const WAIT_AT_MOST = 3000; // ms: a slow or blocked file doesn't hold the recorder back for longer

/** One photo, loaded and decoded (a failed one counts as done) */
const photo = (src: string) => {
  const img = new Image();
  img.src = src;
  return img.decode().catch(() => undefined);
};

/** Resolves once the faces and the photos are in, or after 3 s, or at once if they fail to load */
export function assetsIn(): Promise<void> {
  return Promise.race([
    Promise.all([...FACES.map((face) => document.fonts.load(face)), ...Object.values(PHOTO).map(photo)]),
    new Promise((done) => setTimeout(done, WAIT_AT_MOST)),
  ]).then(
    () => undefined,
    () => undefined,
  );
}
