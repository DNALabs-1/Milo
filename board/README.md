# Atelier Agents — ui

An agent workflow board, by ubernatural, from uberdesigner.ai. **Atelier Nord**, a small fashion label, runs its
spring drop with six AI agents and two people on one dark node board (1440 × 1080 stage):

- **Shoot upload** (48 looks) → **Curator** → **Retoucher** and **Copywriter** → **Translator** → **Publisher** →
  **Storefront** and **Social**. Each agent shows its progress bar, a count out of 48 and a status pill; dots run
  along the edges between the nodes.
- **Ines Varga** (art director) and **Kai Moreno** (merch lead) sit above, linked by dashed edges.
- Below: the **activity log** (the newest four lines, a new one drops in on top) and three **KPIs**: looks live,
  hands-on time, time saved.

A 30-second demo plays with its own cursor: it opens the Curator (scores count up, four picks, a hero), the
Retoucher stops and **asks Ines to pick a grade** (amber ask, "1 needs you"), she opens it, picks **Soft neutral**
and approves; the Retoucher's **before/after** is dragged across; the Publisher's queue fills step by step; the
drop goes **live** (48/48, all pills mint), and the counts roll back for the next loop.

Move the mouse (or click) to take over: hover a node to light its branch, click an agent to open its panel
(Curator, Retoucher with a draggable before/after, Copywriter typing its product copy in four languages,
Translator, Publisher, Storefront), click **Ines** to send a new grade request, then pick a grade and approve it.
**Esc** closes a panel, **R** restarts the demo.

- Reduced motion: one still of the demo (the grade picked) until you take over.

## Run it

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173). `npm run build` makes a static build in `dist/`.
pnpm and yarn work too. The fonts and photos are in `public/`, so it works offline.

## Recording

Add `?rec` to the URL to stop the demo clock; then `window.__render(t)` draws moment t of the 30-s demo (seconds;
the state is stepped from 0 at 1/60 s, so a moment is always the same), `window.__ready` resolves when the fonts are
in and the photos decoded, and `window.__LOOP` is 30. Setting `window.__MANUAL = true` also stops the real clock.

## Sound (bonus)

`soundtrack/atelier-agents-sound.m4a` is the piece's own 30-second soundtrack, timed to the demo from t = 0 (AAC,
48 kHz stereo). The page doesn't play it; lay it under a recording of the loop.

## What's where

```
src/content.ts                    every word: header, nodes, panels, the log, KPIs; the photos; the grades
src/lib/board.ts                  the stage, node positions, edges, branches, panel boxes
src/lib/timeline.ts               the demo cursor's path and cues, the counts at time t
src/lib/engine.ts                 the state, one step, the draw, input, fit, ?rec, __render, reduced motion
src/lib/theme.ts                  icons, tile tints, the colours the engine writes
src/lib/assets.ts                 waits (at most 3 s) for the faces and photos
src/lib/math.ts                   clamp, eases, springs
src/components/AtelierAgents.tsx  the board: header, edges, nodes, log, KPIs, cursor
src/components/Panels.tsx         the five panels
src/components/Parts.tsx          tiles, pills, people, tool chips, the panel's head and side
src/styles/tokens.css             fonts, ground, text, amber, mint, hairlines
src/styles/atelier.css            every element's style, at the stage's design size
```

## Licences

Host Grotesk and Geist Mono: SIL Open Font License 1.1 (`public/fonts/`). Photos: Unsplash (Unsplash License). The
sound is ubernatural's own, licensed with the template. Icons are drawn for this piece.
