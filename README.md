# Playground

Static experiments, no build step.

- `texture-lab/` — Texture Lab: photo → tileable height/normal/colour maps, previews, texture-pack export.
- `digital-jewelry/` — Digital jewelry: 3D mock-up of a wearable music visualizer (wire-wrapped pendant, norigae bag charm). The screen shows the live `dither-audio/` visualizer, run in a hidden 320×320 iframe; click the scene for the demo track. Ctrl/Cmd+V or long-press opens the properties panel (needs http, not file://).
- `texture-gallery/` — Skins gallery: folder and envelope UI with configurable skins.

## Run locally

Open any `index.html` in a browser, or serve the folder: `npx serve .`

## Deploy (Vercel)

`vercel.json` deploys the repo root as a static site (no build). Import the repo at
vercel.com/new, or from a machine logged in to Vercel run `npx vercel --prod`.
