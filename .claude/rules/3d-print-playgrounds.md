# 3D print playgrounds

Applies to every playground in this repo for designing something to 3D print
(for example `usb-enclosure/`), and to any new one.

- **Ctrl+V shows and hides the side panel.** Toggle a `panel-hidden` class on
  `<body>` that hides the panel and lets the 3D view take the full width (the
  renderer resizes through its ResizeObserver). Skip the shortcut while focus is
  in a text or number field, a textarea, a select or a contenteditable, so paste
  still works there. Mention the shortcut in the viewport hint.
- **Always light mode:** `color-scheme: light`, never following the system's dark mode.
