# Dotwork

An original dot-matrix typeface family. Glyphs sit on a tall grid (140 × 200
units, UPM 2000). Single dots are round, and horizontal runs of dots fuse into
rounded bars, so horizontals read as lines and verticals read as stacked dots.

- Weights: Light (300), Regular (400), Bold (700), Black (900), each with an italic.
  Only the dot size changes between weights. Black dots are large enough to
  touch vertically.
- Italics shift each row by 0.4 of a column. The dots stay round.
- Character set: printable ASCII plus `× · °`.

`dist/` holds the `.otf` (desktop) and `.woff2` (web) files. `specimen.html` previews them.

## Rebuild

```bash
pip install fonttools skia-pathops brotli
```

```bash
python3 build.py
```

Draw or edit glyphs in `glyphs.py`. Each glyph is a small `#`/`.` bitmap.
