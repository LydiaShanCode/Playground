# A Receipt for 2027

A browser-local New Year's Eve photo booth that converts a portrait and intentions into a monochrome thermal-paper keepsake.

## Run locally

Open `index.html` to try photo upload and receipt design, or serve this folder on localhost for browser webcam access:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000. No build step, npm packages, API keys, accounts, or backend required. Images are processed on the device.

## Printing

- **Rongta RP326 (80 mm):** connect the printer and install its OS driver, then select the 80 mm preset and use **Printer setup → Print a test receipt**. The 576-dot raster fits the nominal 72 mm printable area. Use roll-paper size and 100% scale, with browser headers and footers off. The setup panel includes an optional ESC/POS file download for a compatible raw queue.
- **Cabaro Mini:** select the narrow preset (384 dots / 48 mm nominal width), save the PNG, then import it into the printer's companion app. Direct Bluetooth printing is not implemented.

Browser receipt rendering and format switching were checked. Photo upload and the actual physical print flow still need end-to-end testing on the two physical printers.

## Source

- `index.html`: editor and printer controls
- `style.css`: responsive layout and print styling
- `app.js`: receipt canvas, photo dithering, PNG export and ESC/POS encoding
