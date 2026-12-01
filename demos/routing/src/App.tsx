import { useEffect, useState } from "react";
import { TaskRouting } from "./components/TaskRouting";
import { PHOTOS, TEAM } from "./content";

// the faces the scene uses; it starts once they and the photos are in, so nothing swaps mid-motion
const FONTS = ['400 1em "Geist"', '500 1em "Geist"', '400 1em "Geist Mono"', '500 1em "Geist Mono"'];

export function App() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const fonts = FONTS.map((font) =>
      document.fonts.load(font).catch((error: unknown) => console.warn("font failed to load", font, error)),
    );
    const photos = TEAM.map((m) => {
      const img = new Image();
      img.src = PHOTOS + m.photo;
      return img.decode().catch((error: unknown) => console.error("photo failed to load", img.src, error));
    });
    Promise.all([...fonts, ...photos]).then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return ready ? <TaskRouting /> : null;
}
