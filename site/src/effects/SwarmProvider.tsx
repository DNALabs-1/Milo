import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { PixelSwarm, type AttractOptions, type BurstOptions, type HatchOptions, type SwarmOptions } from "./pixel-swarm";

export interface SwarmApi {
  attract: (x: number, y: number, opts?: AttractOptions) => void;
  release: () => void;
  burst: (x: number, y: number, opts?: BurstOptions) => void;
  hatch: (x: number, y: number, opts?: HatchOptions) => void;
  flutter: () => void;
  takeoff: () => void;
}

const SwarmContext = createContext<SwarmApi>({ attract() {}, release() {}, burst() {}, hatch() {}, flutter() {}, takeoff() {} });

/** Any component can call useSwarm() to pull, release or scatter the butterflies, or hatch a new one. */
export const useSwarm = () => useContext(SwarmContext);

/**
 * Mounts the fixed butterfly canvas behind the page and shares its controls.
 * Coordinates passed to attract/burst/hatch are viewport px.
 * Elements matching `quiet` dim the swarm behind them so text stays readable.
 */
export function SwarmProvider({
  options,
  quiet = "[data-swarm-quiet]",
  children,
}: {
  options: Partial<SwarmOptions>;
  quiet?: string;
  children: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<PixelSwarm | null>(null);

  useEffect(() => {
    const narrow = window.innerWidth < 768;
    const swarm = new PixelSwarm(canvas.current, { ...(narrow ? { cell: 6, count: 10 } : {}), ...options });
    swarm.watchQuiet(quiet);
    swarm.start();
    engine.current = swarm;
    // Last resort for a device that stays very slow even after the swarm has halved its own
    // frame rate: the page drops its backdrop blur (see "is-lite" in styles.css), the most
    // expensive effect on a weak GPU. Healthy devices never get here.
    const goLite = () => document.documentElement.classList.add("is-lite");
    window.addEventListener("swarm:strained", goLite);
    return () => {
      window.removeEventListener("swarm:strained", goLite);
      swarm.destroy();
    };
    // options are read once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const api = useMemo<SwarmApi>(
    () => ({
      attract: (x, y, opts) => engine.current?.attract(x, y, opts),
      release: () => engine.current?.release(),
      burst: (x, y, opts) => engine.current?.burst(x, y, opts),
      hatch: (x, y, opts) => engine.current?.hatch(x, y, opts),
      flutter: () => engine.current?.flutter(),
      takeoff: () => engine.current?.takeoff(),
    }),
    []
  );

  return (
    <SwarmContext.Provider value={api}>
      <canvas ref={canvas} className="swarm" aria-hidden="true" />
      {children}
    </SwarmContext.Provider>
  );
}
