// the faces the page uses (loaded from Google Fonts in index.html)
const FACES = ['400 1em "Montagu Slab"', '500 1em "Montagu Slab"', '400 1em "Geist"', '500 1em "Geist"', '600 1em "Geist"'];

/** Resolves once every face has loaded (or failed). */
export function fontsLoaded() {
  return Promise.all(
    FACES.map((face) => document.fonts.load(face).catch((error: unknown) => console.warn("font failed to load", face, error))),
  ).then(() => undefined);
}
