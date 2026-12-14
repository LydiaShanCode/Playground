# Playground

Static experiments, no build step.

- `imprint/` — Imprint: Christmas card studio with WebGL paper, letterpress, foil, deboss and handwriting plates.
- `texture-lab/` — Texture Lab: photo → tileable height/normal/colour maps, previews, texture-pack export.
- `texture-gallery/` — Skins gallery: folder and envelope UI with configurable skins.

## Run locally

Open any `index.html` in a browser, or serve the folder: `npx serve .`

## Deploy (Vercel)

`vercel.json` deploys the repo root as a static site (no build). Import the repo at
vercel.com/new, or from a machine logged in to Vercel run `npx vercel --prod`.
