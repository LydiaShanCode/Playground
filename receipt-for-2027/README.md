# Lucky 27

A New Year's photo booth with a private, in-browser camera and thermal receipt. Serve the folder over HTTPS or localhost for camera access. No build step required.

The camera captures video frames only. Guests can also import a photo. Fill one or more resolutions and capture or tap Make receipt. Start over clears the current guest. The illustration uses a fictional generated sample photo.

## Printing

Open the HTTPS site in desktop Chrome. Select one printer at a time under Printer. Keep the tab open and in front while sending. The model preference persists across visits. Device connections last only in the current tab.

- Rongta RP326. Power on, connect USB, choose Rongta and Connect USB, then select the receipt printer. Print sample sends a 576-dot ESC/POS raster, feeds and cuts. If an installed driver holds the USB interface, use System print and select the 80 mm roll at 100% scale with no margins, headers or footers.
- Cabaro Mini. Turn on the printer, disconnect its companion app, choose Cabaro Mini and Connect Bluetooth, and select your printer. Experimental support for 384-dot GB01-family units with BLE service AE30 or AF30 and characteristics AE01 and AE02. Verify the sample on paper. Other models may use a different protocol. Save for Cabaro provides an image for the manufacturer's app.
- On iPhone Safari use the system print dialog for an AirPrint queue or share the PNG to the companion app. Direct USB and Bluetooth require browser device APIs.

After connection, Print sends to the selected printer. The app does not automatically retry partial jobs. Sent means the browser completed the writes. Physical hardware has not been tested.

## Source

- printers.js manages USB and Bluetooth connections and encodes GB01 print rows.

- app.js handles the camera, upload, reset and exports.
- receipt.js draws the logo, dithered portrait, items and barcode.
- fortunes.js matches themes in English locally and chooses a fortune and lucky numbers.
- index.html and style.css define the glass controls and camera illustration.
