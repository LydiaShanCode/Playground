# Playground

Static experiments, no build step.

- `photo-meadow/` — Photo Meadow: photo → touchable 3D grass field under the photo's own sky (WebGL2, instanced blades coloured from the photo).
- `living-strands/` — Living Strands: photo or video → swaying strands that are characters up close (WebGL2).
- `holo-disc/` — Holo Disc: photo or selfie → imprint on a black, silver or pink disc modelled as a tilting diffraction grating under three fixed lights (radial rainbow wedges, moulded hub, dust and scratches); saves a PNG.
- `jelly-paint/` — Jelly Paint: photo → three coats of flat, bristled brush strokes that follow the form, painted once to a texture, on toothed paper, with a springy soft-body drag; saves a PNG.
- `keepsake-note/` — Keepsake Note: photo → line engraving on a pastel note with animated guilloche, rosette, ornamental band and a foil flower; three colourways; saves a PNG. An original keepsake design that carries no real currency wording.
- `soft-dabs/` — Soft Dabs: photo → pointillist dabs that split warm and cool, with a draggable bar of light and Light / Wind sliders.
- The six photo experiments above (`photo-meadow/` to `soft-dabs/`) use public-domain National Gallery of Art paintings from `room-visuals/moods/` as their built-in samples.
- `m20x-ear/` — ATH-M20x earcup mockup (three.js) for fitting a wing: parametric shape, wing gizmo, measure, import STL/OBJ/GLB/STEP, export STL/GLB.
- `imprint/` — Imprint: Christmas card studio with WebGL paper, letterpress, foil, deboss and handwriting plates.
- `texture-lab/` — Texture Lab: photo → tileable height/normal/colour maps, previews, texture-pack export.
- `crossbook/` — Crossbook: prototype tax tool for global spend (VAT recovery, taxable benefits, work locations), sample data.
- `art-gallery/` — Selected Works: first-person 3D gallery of my artwork (three.js vendored in `art-gallery/vendor/`). Edit titles in the `ART` list in `art-gallery/index.html`.
- `dither-audio/` — Dither Phrase: mic, file or demo audio → live ornamental dot-matrix dither driven by phrase shape, tempo and key.
- `dither-audio/patterns.html` — playground of the audio→visual interaction patterns (in use + ideas), driven by a simulated groove, mic or trigger buttons.
- `slat-camera/` — Slat: live camera sliced into slats that kicks and hats displace, with a pixel HUD; records to video.
- `hand-producer/` — Hand Producer: MediaPipe hand tracking drives drums, chords, filter and reverb; visuals drawn on the hands.
- `prompts/camera-visualizers.md` — shareable build prompts for Slat and Hand Producer.
- `digital-jewelry/` — Digital jewelry: 3D mock-up of a wearable music visualizer (wire-wrapped pendant, norigae bag charm). The screen is a 0.96" SSD1306 128×64 OLED module showing the live `dither-audio/` visualizer (run on a 128×64 grid in a hidden iframe, dithered to 1-bit); click the scene for the demo track. Ctrl/Cmd+V or long-press opens the properties panel (needs http, not file://).
- `colour-catcher/` — Colour catcher: phone camera catches the colours inside a circle (k-means), and a 240×240 round charm screen shows them as a dithered, slowly moving pattern.
- `oled-link/` — OLED Link: phone page runs the visualizer on its mic and streams 1-bit 128×64 frames over Web Bluetooth to an ESP32 + SSD1306 (Arduino sketch and wiring in the folder).
- `usb-enclosure/` — USB Enclosure Lab: Kingston DT101 G2 model (fixed) plus a parametric case (two-piece case split just above the wings: the drive drops into the bottom half and the lid snaps on; a one-piece front-loading sleeve is still an option, flush snap-on plug cap, puffy wings, debossed name with rounded letter rims), built with manifold-3d; exports print-ready body and cap STLs, plus a fit test set (the case at several drive clearances, each marked with dimples, as one zip of bodies and one of caps). Debossed marks come from pre-baked outlines: the names (LYDIA, Hanna, picked from a dropdown) from `usb-enclosure/tools/text_outline.py` (no font file is committed) and the Chinese character traced from an image with `usb-enclosure/tools/trace_glyph.py`. Serve over HTTP to run locally (it loads `case.js` as a module).
- `texture-gallery/` — Skins gallery: folder and envelope UI with configurable skins.
- `room-visuals/` — Room Visuals: listens through the mic and drives visuals from BPM, key, genre, rhythm and melodic phrasing.
- `hand-games/` — Pressed Play: the Christmas card's games (Snowball Bounce, Reindeer Run, Cookie Invasion; logic copied from the Christmas-card repo into `hand-games/games/`) pressed into pearl or cardstock relief and played with webcam hand tracking (MediaPipe Hand Landmarker, loaded from jsDelivr; camera is opt-in, mouse/touch/keys still work). Pieces are baked as height maps and lit by a WebGL shader; the light follows your hand. Serve over HTTP (ES modules).
- `card-gallery/` — Pressed cards: an open canvas of watercolour-paper cards with debossed names and dates.
- `hand-draw/` — Pressed in the air: draw with your fingertip in front of the webcam (MediaPipe Hand Landmarker, pinch = pen down, One Euro filter) or the mouse, and the strokes are pressed into the Christmas card's metal, pearl or cardstock as an emboss or deboss. Your other hand moves the lamp. `hand-draw/words` writes a typed sentence along the path instead of a line; `hand-draw/liquid` turns the full-screen camera into liquid metal your hand smears (pinch to pour a line). `hand-draw/metal` is a metal pen: pinch to write, and your writing stays on the camera picture as polished liquid metal in silver (other hand moves the light, a held open palm wipes it). Loads the hand model from jsDelivr and Google storage when the camera is turned on; serve over HTTP (it uses ES modules).
- `landscapes/` — The Open Land: landscape paintings from the National Gallery of Art open data, one movement at a time.

The home page (`index.html`) mirrors the Play page on lydiashan.com: a grid of preview cards. Each card's image lives in `assets/thumbs/` (1200×800 webp screenshots of the page); add a new experiment to the `items` list in `index.html` with its own thumbnail.

## Run locally

Open any `index.html` in a browser, or serve the folder: `npx serve .`

## Deploy (Vercel)

`vercel.json` deploys the repo root as a static site (no build). Import the repo at
vercel.com/new, or from a machine logged in to Vercel run `npx vercel --prod`.
- `christmas-tree/` — Tinsel: a 3D Christmas tree in front of your family on camera (three.js from `art-gallery/vendor/`, addons in `christmas-tree/vendor/jsm/`). Close your hand to grab an ornament and open it to let go, close both hands and pull apart to grow the tree, hold open hands either side of it and slide both the same way to turn it; the first screen shows each gesture; Ctrl+V hides all the buttons; "Show my hands" draws the tracked hands and what's going wrong; mouse works too. Run `node christmas-tree/server.mjs` (or double-click `christmas-tree/start.command`) and open http://localhost:5178 to turn dropped ornament photos into 3D ornaments through your own Claude Code sign-in; without it, photos only get a colour match. `studio.html` is the playground with one look per reference photo and an ornament shelf, `motion.html` is the branch-bounce study (settings are shared with the tree). The brand look lives in `brand.js`. Camera video stays in the browser.
