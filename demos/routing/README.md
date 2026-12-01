# Task Routing — ui

Tasks routed to the best-fit teammate, a motion piece by ubernatural, from uberdesigner.ai. Five people sit on a
circle, each with a ring showing their workload. A task card lands in the middle and a scan beam sweeps the circle
once; as it passes each person, a chip pops up with their fit score and counts up. The best match is picked: their
chip turns white, everyone else dims, a curved link draws to them and the card flies along it and shrinks away. A
ripple rings their photo, their load ring grows and glows, and a toast says "Assigned · due Fri". Three tasks go
round like this, the last two a little faster, then "3 tasks routed" fades up in the middle. It loops every 13.6 s.

All motion comes from one function of time on a 1080 × 1080 stage that scales to fit any window, centred (a 9:16
window shows the square scene in the middle). The circle and lines are SVG; the rest is HTML and CSS.

## Run it

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173). `npm run build` makes a static build in `dist/`.
pnpm and yarn work too.

Add `?rec` to the URL to turn off autoplay; then `window.__render(seconds)` in the console shows any moment (`await
window.__ready` first). `prefers-reduced-motion` shows one still frame (t = 3.5 s: the first task matched, its link drawn).

## Record a video

`record.py` draws every frame with `window.__render`, so the recording is frame-exact. With the app running:

```bash
pip3 install playwright
python3 -m playwright install chromium
python3 record.py 1080 1080          # width height [seconds] [url]; default one loop from http://localhost:5173/
ffmpeg -y -framerate 30 -i frames_1080x1080/f%04d.png -c:v libx264 -preset veryfast -crf 16 -pix_fmt yuv420p -movflags +faststart task-routing.mp4
```

For 9:16 use `python3 record.py 1080 1920`: the square scene is centred. Sizes divisible by 3 come out exact (the
page is drawn at 1.5× density).

## What's where

```
index.html                  page title, Google Fonts link (Geist 400/500, Geist Mono 400/500)
public/assets/              the five team photos (240 × 240 JPEGs)
record.py                   frame-by-frame recorder (Playwright)
src/content.ts              the team (names, roles, loads, photos), the tasks (title, meta, scores, winner, due,
                            timing) and every other piece of copy
src/styles/tokens.css       every colour, size and font
src/styles/global.css       the page reset
src/lib/layout.ts           where everything sits on the stage: the circle, each person, label, chip, the flight arc
src/lib/timeline.ts         the loop as one pure function of time: every motion number
src/lib/clock.ts            the one animation-frame loop; ?rec, window.__render and window.__ready
src/lib/stage.ts            how the 1080 × 1080 stage fits the window
src/lib/dom.ts              per-frame DOM writes, only when a value changes
src/components/TaskRouting.tsx   the scene, back to front
src/components/…            Stage, Orbit (rings and ticks), Scan (beam, link, ripple), Member (photo, load ring,
                            name, fit-score chip), Toast, TaskCard, Summary
```

## Make it yours

- **Team:** `TEAM` in `src/content.ts`: name, role, starting load (0 – 1) and photo for each person, clockwise from
  the top. Five or six people fit the circle; drop square photos in `public/assets/`.
- **Tasks:** `TASKS` in `src/content.ts`: the title, the meta row, a fit score per person, who wins, the toast's due
  text, when it starts and how fast it plays (1.3 = 30% faster). The loop's length follows the last task; keep each
  task's start after the previous one's card has flown (start + 3.15 / speed).
- **Copy:** `COPY` in `src/content.ts`: the card's states, the status lines, the toast and the summary.
- **Look:** colours and sizes in `src/styles/tokens.css`; the accent (`--accent`) is the matched tag, the ripple,
  the toast's tick and a load ring's glow.

## Fonts and license

Geist and Geist Mono (Vercel), from Google Fonts under the SIL Open Font License 1.1. The design, code and photos are
licensed to you under your uberdesigner.ai license.
