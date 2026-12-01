# Glowfly — website

A dark landing page for a fictional sales-signals product, by ubernatural, from uberdesigner.ai. The hero is a WebGL
meadow at night: wildflowers, swaying grass and blinking fireflies. As you scroll, the camera rises, the fireflies
lift out of the grass and gather into the outline of the app's dashboard, six of them land on its rows and the
dashboard fills in with tonight's ready buyers. "Watch Demo" plays that scroll by itself. Below: a headline that
lights up word by word, three pricing cards that build themselves, an FAQ, a giant "Join Glowfly" with a spinning
metal logo you can turn with the mouse over an animated ASCII field, and the footer.

## Run it

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173). `npm run build` makes a static build in `dist/`.
pnpm and yarn work too. The meadow is GPU-heavy: a desktop browser shows it best; phones get a lighter version.

## What's where

```
index.html                       page title, description, the Google Fonts link (Montagu Slab, Geist)
public/assets/sleeping-mark.webp the silver mark over "The rest are asleep."
src/content.ts                   every word on the page, the dashboard rows, plans, FAQ, footer links
src/styles/tokens.css            colours, fonts, sizes, the name-fit factor
src/styles/global.css            reset, the 1200 px column (.wrap), Lenis rules
src/lib/meadow/shaders.ts        GLSL: grass, flowers, sky, mist, fireflies, the post pass
src/lib/meadow/scene.ts          builds the meadow and the fireflies
src/lib/meadow/meadow.ts         renderer, bloom, the scroll choreography (BEATS), "Watch Demo"
src/lib/logo3d.ts                the extruded metal mark (drag to turn)
src/lib/roomEnvironment.ts       the studio reflections on the mark
src/lib/codeField.ts             the ASCII field
src/lib/smoothScroll.ts          Lenis smooth scrolling and in-page links
src/components/                  Stage (Nav, Hero, Board), Problem, Pricing, Faq, Join, Footer, Mark, Icon, Button
```

## Make it yours

- **Copy:** `src/content.ts` (brand name, tagline, dashboard rows and scores, plans, FAQ, footer links). Links point to
  sections of this page: swap them for real addresses. The page title and description are in `index.html`.
- **Name:** `BRAND` in `content.ts`, the "Glowfly" in `JOIN.lines`, and `--name-fit` in `tokens.css`, which scales
  the giant "Join …" and the footer wordmark so the name keeps the design's line width (1 for a name as wide as
  "Firefly"; measure yours in Montagu Slab 500).
- **Colours and type:** `tokens.css`; the meadow's colours (flower palettes, grass, fog) in `scene.ts` and
  `shaders.ts`.
- **Motion:** `BEATS` in `meadow.ts` (every scroll beat of the intro as stage progress 0–1), `DEMO` (the auto-scroll),
  `LOGO_MOTION` in `logo3d.ts`, `SMOOTH` in `smoothScroll.ts`.

Reduced motion is respected: no smooth scrolling, the meadow barely sways, the headline is lit at once, the pricing
cards and the ASCII field don't animate and the logo turns slowly.

## Fonts and license

Montagu Slab (Florian Karsten) and Geist (Vercel), both under the SIL Open Font License, loaded from Google Fonts.
three.js and Lenis are MIT-licensed. The design is covered by your uberdesigner license.
