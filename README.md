# Playground

Static experiments, no build step.

- `m20x-ear/` — ATH-M20x earcup mockup (three.js) for fitting a wing: parametric shape, wing gizmo, measure, import STL/OBJ/GLB/STEP, export STL/GLB.
- `imprint/` — Imprint: Christmas card studio with WebGL paper, letterpress, foil, deboss and handwriting plates.
- `texture-lab/` — Texture Lab: photo → tileable height/normal/colour maps, previews, texture-pack export.
- `crossbook/` — Crossbook: prototype tax tool for global spend (VAT recovery, taxable benefits, work locations), sample data.
- `art-gallery/` — Selected Works: first-person 3D gallery of my artwork (three.js vendored in `art-gallery/vendor/`). Edit titles in the `ART` list in `art-gallery/index.html`.
- `dither-audio/` — Dither Phrase: mic, file or demo audio → live ornamental dot-matrix dither driven by phrase shape, tempo and key.
- `dither-audio/patterns.html` — playground of the audio→visual interaction patterns (in use + ideas), driven by a simulated groove, mic or trigger buttons.
- `digital-jewelry/` — Digital jewelry: 3D mock-up of a wearable music visualizer (wire-wrapped pendant, norigae bag charm). The screen is a 0.96" SSD1306 128×64 OLED module showing the live `dither-audio/` visualizer (run on a 128×64 grid in a hidden iframe, dithered to 1-bit); click the scene for the demo track. Ctrl/Cmd+V or long-press opens the properties panel (needs http, not file://).
- `colour-catcher/` — Colour catcher: phone camera catches the colours inside a circle (k-means), and a 240×240 round charm screen shows them as a dithered, slowly moving pattern.
- `oled-link/` — OLED Link: phone page runs the visualizer on its mic and streams 1-bit 128×64 frames over Web Bluetooth to an ESP32 + SSD1306 (Arduino sketch and wiring in the folder).
- `texture-gallery/` — Skins gallery: folder and envelope UI with configurable skins.
- `room-visuals/` — Room Visuals: listens through the mic and drives visuals from BPM, key, genre, rhythm and melodic phrasing.
- `card-gallery/` — Pressed cards: an open canvas of watercolour-paper cards with debossed names and dates.
- `landscapes/` — The Open Land: landscape paintings from the National Gallery of Art open data, one movement at a time.

## Run locally

Open any `index.html` in a browser, or serve the folder: `npx serve .`

## Deploy (Vercel)

`vercel.json` deploys the repo root as a static site (no build). Import the repo at
vercel.com/new, or from a machine logged in to Vercel run `npx vercel --prod`.
