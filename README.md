# Playground

Static experiments, no build step.

- `texture-lab/` — Texture Lab: photo → tileable height/normal/colour maps, previews, texture-pack export.
- `art-gallery/` — Selected Works: first-person 3D gallery of my artwork (three.js vendored in `art-gallery/vendor/`). Edit titles in the `ART` list in `art-gallery/index.html`; the sketchbook (mini book, bottom right) lives in `art-gallery/sketchbook.js`.
- `texture-gallery/` — Skins gallery: folder and envelope UI with configurable skins.

## Run locally

Open any `index.html` in a browser, or serve the folder: `npx serve .`

## Deploy (Vercel)

`vercel.json` deploys the repo root as a static site (no build). Import the repo at
vercel.com/new, or from a machine logged in to Vercel run `npx vercel --prod`.
