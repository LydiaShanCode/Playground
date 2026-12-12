# Playground

Static experiments, no build step.

- `texture-lab/` — Texture Lab: photo → tileable height/normal/colour maps, previews, texture-pack export.
- `digital-jewelry/` — Digital jewelry: 3D mock-up of a wearable music visualizer (wire-wrapped pendant, norigae bag charm). The screen is a 0.96" SSD1306 128×64 OLED module showing the live `dither-audio/` visualizer (run on a 128×64 grid in a hidden iframe, dithered to 1-bit); click the scene for the demo track. Ctrl/Cmd+V or long-press opens the properties panel (needs http, not file://).
- `colour-catcher/` — Colour catcher: phone camera catches the colours inside a circle (k-means), and a 240×240 round charm screen shows them as a dithered, slowly moving pattern.
- `oled-link/` — OLED Link: phone page runs the visualizer on its mic and streams 1-bit 128×64 frames over Web Bluetooth to an ESP32 + SSD1306 (Arduino sketch and wiring in the folder).
- `texture-gallery/` — Skins gallery: folder and envelope UI with configurable skins.

## Run locally

Open any `index.html` in a browser, or serve the folder: `npx serve .`

## Deploy (Vercel)

`vercel.json` deploys the repo root as a static site (no build). Import the repo at
vercel.com/new, or from a machine logged in to Vercel run `npx vercel --prod`.
