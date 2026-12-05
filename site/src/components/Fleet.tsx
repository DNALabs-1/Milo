import { useEffect, useRef, useState } from "react";
import styles from "./Fleet.module.css";
import { SectionHead } from "./SectionHead";

/** Every computer you own, working as one Milo: six labelled computers around the Milo orb, with work flowing out to
 *  each and their status changing as jobs move around. Only transform and opacity animate, and it rests off screen. */
type Kind = "tower" | "mini" | "laptop" | "monitor" | "server" | "studio";
const PCS: { name: string; sub: string; kind: Kind; x: number; y: number }[] = [
  { name: "Gaming PC", sub: "RTX 5070 · 64 GB", kind: "tower", x: 14, y: 22 },
  { name: "Mac mini", sub: "Always-on hub", kind: "mini", x: 50, y: 8 },
  { name: "MacBook", sub: "On the go", kind: "laptop", x: 86, y: 22 },
  { name: "Office PC", sub: "At the office", kind: "monitor", x: 86, y: 78 },
  { name: "Linux server", sub: "In the closet", kind: "server", x: 50, y: 92 },
  { name: "Studio Mac", sub: "Video & design", kind: "studio", x: 14, y: 78 },
];
// what each computer is doing, scene by scene ("" = resting, "you" = someone's using it, so Milo's work waits)
const SCENES: string[][] = [
  ["Unreal: building the level", "Gemma 4 · answering chats", "Writing the launch post", "Codex · writing tests", "Backing up projects", "Rendering the trailer"],
  ["Unreal: building the level", "Routines · daily report", "you", "Codex · writing tests", "Gemma 4 on its own GPU", "Rendering the trailer"],
  ["Lighting pass · GPU 1", "Researching 12 sources", "you", "Checking the work", "Swarm helper · 3 jobs", "Cutting 5 Shorts"],
  ["Lighting pass · GPU 1", "Researching 12 sources", "Picking up the step", "", "Swarm helper · 3 jobs", "Cutting 5 Shorts"],
];
function Icon({ k }: { k: Kind }) {
  const p: Record<Kind, string> = {
    tower: "M7 3h10v18H7zM10 6h4M10 9h4M12 17h.01",
    mini: "M3 10h18v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM7 14h.01",
    laptop: "M5 5h14v10H5zM2 19h20",
    monitor: "M3 4h18v12H3zM9 20h6M12 16v4",
    server: "M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01",
    studio: "M3 4h18v13H3zM8 21h8M12 17v4M14 8l3 2.5-3 2.5",
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={p[k]} />
    </svg>
  );
}
export function Fleet() {
  const [scene, setScene] = useState(0);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    let id = 0;
    const io = new IntersectionObserver(([e]) => {
      clearInterval(id);
      if (e.isIntersecting) id = window.setInterval(() => setScene((s) => (s + 1) % SCENES.length), 2600);
    });
    if (ref.current) io.observe(ref.current);
    return () => { io.disconnect(); clearInterval(id); };
  }, []);
  const now = SCENES[scene];
  return (
    <section className={styles.fleet} id="computers" ref={ref}>
      <div className="wrap">
        <SectionHead lines={["Every computer you own.", "One Milo."]} sub="Connect your computers with a code. Milo sends each job to the one with room for it, steps aside when someone is using a computer, and picks up on another one where it left off." />
        <div className={styles.map} role="img" aria-label="Six computers connected to Milo: a gaming PC, a Mac mini, a MacBook, an office PC, a Linux server and a studio Mac, each working on a different job">
          <svg className={styles.wires} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {PCS.map((c, i) => (
              <line key={i} x1="50" y1="50" x2={c.x} y2={c.y} className={now[i] && now[i] !== "you" ? styles.live : ""} />
            ))}
          </svg>
          {PCS.map((c, i) =>
            now[i] && now[i] !== "you" ? (
              <i key={`p${i}-${scene}`} className={styles.packet} style={{ "--dx": `${c.x - 50}cqw`, "--dy": `${(c.y - 50) * 0.625}cqw`, animationDelay: `${i * 0.18}s` } as React.CSSProperties} />
            ) : null,
          )}
          <div className={styles.hub}>
            <span className={styles.orb} aria-hidden="true" />
            <b>Milo</b>
            <small>{now.filter((x) => x && x !== "you").length} jobs running</small>
          </div>
          {PCS.map((c, i) => {
            const st = now[i] === "you" ? "you" : now[i] ? "busy" : "idle";
            return (
              <div key={c.name} className={`${styles.pc} ${styles[st]}`} style={{ left: `${c.x}%`, top: `${c.y}%` }}>
                <span className={styles.ico}><Icon k={c.kind} /></span>
                <span className={styles.txt}>
                  <b>{c.name}</b>
                  <small>{c.sub}</small>
                  <em key={scene}>{st === "you" ? "In use · Milo waits" : st === "busy" ? now[i] : "Ready for work"}</em>
                </span>
              </div>
            );
          })}
        </div>
        <p className={styles.note}>Windows, Mac and Linux. Only your computers, sealed end to end. Lend spare power to your Crew soon.</p>
      </div>
    </section>
  );
}
