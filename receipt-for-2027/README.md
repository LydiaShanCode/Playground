# Lucky 27

A New Year's photo booth with a private, in-browser camera and thermal receipt. Serve the folder over HTTPS or localhost for camera access. No build step required.

The camera captures video frames only. Guests can also import a photo. Fill one or more resolutions and capture or tap Make receipt. Start over clears the current guest. The illustration uses a fictional generated sample photo.

## Printing

Choose Printer and Rongta RP326. Install the USB printer driver and select 80 mm roll paper, 100% scale, no headers or footers. Print uses the OS dialog with a 576-dot image. The optional ESC/POS binary includes feed and cut commands for a compatible raw queue.

For Cabaro Mini choose Save for Cabaro and open the 384-dot PNG in the companion app. The browser does not pair directly. Verify scale and contrast with a test print before the event. Physical printers have not been tested.

## Source

- app.js handles the camera, upload, reset and exports.
- receipt.js draws the logo, dithered portrait, items and barcode.
- fortunes.js matches themes in English locally and chooses a fortune and lucky numbers.
- index.html and style.css define the glass controls and camera illustration.
