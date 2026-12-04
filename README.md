# Playground

Static experiments, no build step.

- `texture-lab/` — Texture Lab: photo → tileable height/normal/colour maps, previews, texture-pack export.
- `dither-audio/` — Dither Phrase: mic, file or demo audio → live ornamental dot-matrix dither driven by phrase shape, tempo and key.
- `dither-audio/patterns.html` — playground of the audio→visual interaction patterns (in use + ideas), driven by a simulated groove, mic or trigger buttons.
- `texture-gallery/` — Skins gallery: folder and envelope UI with configurable skins.

## Run locally

Open any `index.html` in a browser, or serve the folder: `npx serve .`

## Deploy (Vercel)

`vercel.json` deploys the repo root as a static site (no build). Import the repo at
vercel.com/new, or from a machine logged in to Vercel run `npx vercel --prod`.
