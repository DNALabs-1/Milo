import { useEffect, useState } from "react";
import { STAGE } from "./layout";

// How big the 1080 × 1080 design stage is drawn: it fits the window's shorter side, centred, like the original
// (so a 9:16 window or recording shows the square scene in the middle). The page is the stage's colour, so no
// window shows the square's edge.

export const stageScale = () => Math.min(innerWidth, innerHeight) / STAGE;

/** the current scale; updates on resize */
export function useStageScale() {
  const [scale, setScale] = useState(stageScale);
  useEffect(() => {
    const onResize = () => setScale(stageScale());
    addEventListener("resize", onResize);
    onResize(); // catches a resize between the first render and this effect
    return () => removeEventListener("resize", onResize);
  }, []);
  return scale;
}
