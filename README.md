# Playground

Static experiments, no build step.

- `texture-lab/` — Texture Lab: photo → tileable height/normal/colour maps, previews, texture-pack export.
- `usb-enclosure/` — USB Enclosure Lab: Kingston DT101 G2 model (fixed) plus a parametric case (two-piece case split just above the wings: the drive drops into the bottom half and the lid snaps on; a one-piece front-loading sleeve is still an option, flush snap-on plug cap, puffy wings, debossed name with rounded letter rims), built with manifold-3d; exports print-ready body and cap STLs, plus a fit test set (the case at several drive clearances, each marked with dimples, as one zip of bodies and one of caps). Debossed marks come from pre-baked outlines: the names (LYDIA, Hanna, picked from a dropdown) from `usb-enclosure/tools/text_outline.py` (no font file is committed) and the Chinese character traced from an image with `usb-enclosure/tools/trace_glyph.py`. Serve over HTTP to run locally (it loads `case.js` as a module).
- `texture-gallery/` — Skins gallery: folder and envelope UI with configurable skins.

## Run locally

Open any `index.html` in a browser, or serve the folder: `npx serve .`

## Deploy (Vercel)

`vercel.json` deploys the repo root as a static site (no build). Import the repo at
vercel.com/new, or from a machine logged in to Vercel run `npx vercel --prod`.
