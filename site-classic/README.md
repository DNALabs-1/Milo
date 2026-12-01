# QIRA — landing page

Dark SaaS landing page for an invented AI product that builds what you describe, over a live pixel-butterfly
background. React 19 + Vite 8 + TypeScript (strict), no UI or animation libraries.

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm build      # type-check + production build in dist/
pnpm lint
pnpm preview
```

Any static host works. QIRA, its `qira.run` address, Northstar and Alex Morgan are invented placeholders: replace
them with your own.

## Where things live

```
src/
  data/content.ts      all copy, plans, stats and the list of video clips
  styles/tokens.css    colours, fonts, easings, page width
  styles/site.css      base, type, layout, every section and every animation (section 6, "MOTION")
  motion/index.tsx     Reveal, SplitText, Scramble, CountUp, GlyphRoll, scroll progress, typewriter
  effects/
    pixel-swarm.ts     butterfly engine (framework-free)
    pixel-field.ts     halftone pixel field behind the footer (framework-free)
    SwarmProvider.tsx  mounts the butterflies, exposes useSwarm()
    PixelFieldCanvas.tsx
  hooks/useDictation.ts voice input
  sections/            one file per section
  icons.tsx            the SVG icons
public/assets/         avatar
public/videos/         clips and their stills (see "Video clips")
```

## Things you will probably change

| What | Where |
| --- | --- |
| Text, prices, stats | `src/data/content.ts` |
| The product name | `src/sections/Header.tsx`, `Hero.tsx`, `Process.tsx`, `Capabilities.tsx`, `Closing.tsx`, `src/data/content.ts` (quote), `index.html` |
| The line that explains the butterflies | `CTA.line` in `src/data/content.ts` |
| Clips in the hero carousel and closing section | `CAROUSEL`, `CTA_TILES` in `src/data/content.ts` |
| Colours, fonts, spacing | `:root` in `src/styles/tokens.css` |
| Butterfly count, size, colours | `options` on `<SwarmProvider>` in `src/App.tsx` (all options are listed at the top of `pixel-swarm.ts`) |
| Speed of the scripted build in the product window | `CHAR_MS`, `DUR`, `LIVE` in `src/sections/Process.tsx` |

## Video clips

Clips are local: `public/videos/NAME.mp4` with a still `NAME.jpg` next to each. They are sized for the tiles
(640×400, 24 fps, no audio — about 7.5 MB for all 21), so the page never downloads or decodes more than it shows.
A tile shows its still at once; the video is mounted only when the tile comes near the screen and plays only while
it is visible. The 21 clips show other uberdesigner templates; swap them for your own work.

To add a clip, keep its full-size original outside the site (for example in a `video-sources/` folder next to
`public/`, which is not deployed) and run:

```bash
ffmpeg -i video-sources/NAME.mp4 -vf "scale=640:400,fps=24" -c:v libx264 -profile:v main -pix_fmt yuv420p \
       -crf 27 -preset slow -an -movflags +faststart public/videos/NAME.mp4
ffmpeg -ss 5 -i video-sources/NAME.mp4 -frames:v 1 -vf scale=640:400 -q:v 5 public/videos/NAME.jpg
```

Then use `NAME` in `CAROUSEL` or `CTA_TILES`.

## Preloader

`src/sections/Preloader.tsx`. One butterfly rests in the middle and flutters while a counter runs
from 000 to 100; then it takes off, the other butterflies pop in, and the page appears with the
swarm already in flight. Timings are the three constants at the top of the file. The count is a
timed sequence (it waits for fonts, not for real asset progress). Skipped under `prefers-reduced-motion`.

## Prompt field

The field in the hero is a working front end; nothing is sent anywhere until you wire it up.

- **Images** — the plus button, drag and drop onto the field, or paste. Up to `MAX_IMAGES` (in `content.ts`).
- **Voice** — the microphone dictates into the text using the browser's speech recognition
  (`src/hooks/useDictation.ts`). Works in Chrome, Edge and Safari on https or localhost; the button is
  disabled where it is unsupported (Firefox). In Chrome the audio is processed by Google's speech service.
  The language is `VOICE_LANG` in `content.ts`.
- **Build** — calls `build(prompt, images)` in `src/App.tsx`. That is the place to call a real backend.

## Butterflies

```tsx
import { useSwarm } from "./effects/SwarmProvider";

const swarm = useSwarm();
swarm.attract(x, y, { ring: 300 }); // gather and circle a point (viewport px)
swarm.release();
swarm.burst(x, y);                  // scatter
swarm.hatch(x, y, { glyphs: text }); // a new butterfly is born from a puff of that text
```

**What they mean.** A butterfly is a shipped idea, and the page says so three times:

- **Build** — the prompt takes flight: a butterfly rises from the field in a puff of the prompt's own letters (`Hero.tsx`).
- **Publish** — each time the product window finishes a build and the address appears, one butterfly leaves the window (`Process.tsx`).
- **Copy** — "Describe it. Watch it fly." in the closing section (`CTA.line`).

A hatched butterfly starts white-hot and cools to its colours. The swarm keeps its size: beyond `spare` (3) newcomers,
the farthest butterflies quietly fade out.

Add `data-swarm-quiet` to any element and the butterflies dim behind it so text stays readable.

Also wired: focusing the prompt field gathers them, **Build** scatters them and restarts the build in the
product window, hovering a capability card pulls them around it, clicking empty space scatters them.

The swarm is random on each load. Pass `seed` (any non-zero integer) in the `SwarmProvider` options for the same
flight every time.

## Motion, section by section

| Section | Motion |
| --- | --- |
| Hero | per-character rise, blur reveal, spring pop, typewriter placeholder, marquee |
| Process | mask reveal, perspective tilt on scroll, typed code, arc spinner, cards that move between columns |
| Capabilities | mask reveal, 3D flip reveal, pointer tilt with a light that follows the cursor |
| Impact | mask reveal, scroll-driven word emphasis in the quote, count-up |
| Pricing | mask reveal, plans sliding in from opposite sides, rolling digits, drawn checks, light sweep |
| Closing | text scramble, parallax clips, underline draw |
| Footer | staggered links over the pixel field, which glows under the pointer |

Everything respects `prefers-reduced-motion`.

## Performance

- Both canvases draw at 1× and are scaled up without smoothing (`image-rendering: pixelated`): square pixels look
  identical, and a retina screen does a quarter of the work. Set `resolution: "device"` to turn this off.
- The butterflies watch their own frame rate. On a device that cannot keep up they first draw every other frame and
  drop the glyph dust; only if it is still very slow does the page give up backdrop blur (`html.is-lite` in
  `site.css`). `adaptive: false` on `<SwarmProvider>` disables both steps.
- The footer field runs at 30 fps and only while it is on screen.

## Notes

- Three layouts: desktop (drawn at 1440, fluid down to 1024), tablet (drawn at 768, used below 1024) and mobile (drawn
  at 390, used below 600). The breakpoints are in section 7 of `site.css`.
- Fonts (Geist, Geist Mono, JetBrains Mono, all SIL Open Font License) are bundled through Fontsource, so the page
  works offline.
- The quote's portrait is AI-generated and shows an invented person.
- The footer's X, Discord and LinkedIn icons are those services' marks: keep them only for real links to your
  accounts there.
