import { createContext, useContext, useMemo, type ReactNode } from "react";

/*
 * Milo: the pixel swarm is gone. The page keeps the same small API (so sections can still
 * say "something is happening here"), but it now drives the hero's AI orbit through a window
 * event, and the background is a calm aurora drawn in CSS (see .aurora in site.css).
 */
export interface SwarmApi {
  attract: (x: number, y: number, opts?: unknown) => void;
  release: () => void;
  burst: (x: number, y: number, opts?: unknown) => void;
  hatch: (x: number, y: number, opts?: unknown) => void;
  flutter: () => void;
  takeoff: () => void;
}

export type Signal = "focus" | "idle" | "send" | "done";
export const signal = (type: Signal) => window.dispatchEvent(new CustomEvent("milo:signal", { detail: type }));

const SwarmContext = createContext<SwarmApi>({ attract() {}, release() {}, burst() {}, hatch() {}, flutter() {}, takeoff() {} });
export const useSwarm = () => useContext(SwarmContext);

export function SwarmProvider({ children }: { options?: unknown; children: ReactNode }) {
  const api = useMemo<SwarmApi>(
    () => ({
      attract: () => signal("focus"),
      release: () => signal("idle"),
      burst: () => signal("send"),
      hatch: () => signal("done"),
      flutter() {},
      takeoff() {},
    }),
    []
  );
  return (
    <SwarmContext.Provider value={api}>
      <div className="aurora" aria-hidden="true">
        <i className="a1" />
        <i className="a2" />
        <i className="a3" />
        <span className="aurora-grid" />
      </div>
      {children}
    </SwarmContext.Provider>
  );
}
