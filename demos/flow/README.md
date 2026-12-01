# knotwire — ui

A workflow editor in motion, by ubernatural, from uberdesigner.ai: a dark node-based automation canvas with a dot
grid, soft mist in two corners, film grain, glass panels and one mint accent for live data. A 22.9-second loop plays
by itself on a 1920 × 1080 stage that scales to fit the window: the pointer clicks the trigger's port, the node
picker opens and "AI ag" types itself; AI Agent is added and wired in, its chat model, memory and web search attach,
and a condition "If score > 70" branches to Update CRM → Notify sales and to Add to nurture. Test workflow sends a
packet down the wires: each node spins, then checks with its result, and the agent's sub-nodes pulse while it
thinks. The condition labels its branches ("✓ true" lights up, "✕ false · skipped" dims its wire and node), the
execution log slides up line by line, and the workflow is switched to Active.

## Run it

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173). `npm run build` makes a static build in `dist/`.
pnpm and yarn work too.

## What's where

```
index.html                       title, Google Fonts (Geist 400–600, Geist Mono 400–500)
src/styles/tokens.css            every static colour and size: change the look here
src/styles/global.css            reset and page background
src/lib/content.ts               the words: breadcrumb, nodes, sub-nodes, picker, run button, labels, log
src/lib/layout.ts                node positions and widths, sub-nodes, the wires' paths, label positions
src/lib/timeline.ts              every beat of the loop (story time 0 – 16 at 0.7 per second), the pointer's path
src/lib/palette.ts               the colours written per frame (glows, the switch, the false branch)
src/lib/motion.ts                easings (cubic in-out, cubic out) and seg()
src/lib/clock.ts                 draw(seconds) and useFrame(): one moment handed to every animated component
src/lib/useLoop.ts               the loop; reduced motion shows one still; window.__render / __RENDERING__
src/components/Stage.tsx         the 1920 × 1080 stage, scaled to fit and centred; mist, dot grid, grain
src/components/Wires.tsx         every wire, the branch labels and the packet, on one SVG
src/components/Node.tsx          a node: icon, title, ports, badge (spinner / check), result
src/components/SubNode.tsx       the agent's chat model, memory and web search
src/components/TopBar.tsx        mark, breadcrumb, version, the Active switch, History, Save
src/components/Rail.tsx          the left rail
src/components/Controls.tsx      + and Test workflow
src/components/Picker.tsx        the node picker
src/components/Log.tsx           the execution log
src/components/Cursor.tsx        the pointer
src/components/icons.tsx         Lucide icons and the mark
```

## Your own workflow

The words are in `src/lib/content.ts`, the nodes' positions and widths in `src/lib/layout.ts` (the wires follow
them), and the moment each node pops in, runs and checks in `src/lib/timeline.ts` (`NODE_IN`, `EXEC`, `PACKETS`). If
you move the trigger's port or the picker, move the pointer's keys in `POINTER` too.

## Rendering frames

`window.__render(s)` draws any moment, s in seconds since the loop started (it wraps every 22.857 s). Set
`window.__RENDERING__ = true` before the page loads to turn the live loop off and render frame by frame, e.g. with
Playwright, for a video export: every frame is a pure function of s, so the export is frame-exact.

Fonts: Geist and Geist Mono (Vercel), SIL Open Font License 1.1, from Google Fonts. Icons: Lucide (lucide.dev), ISC
licence. The product, workflow and data are fictional.
