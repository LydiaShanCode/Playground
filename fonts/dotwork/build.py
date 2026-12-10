"""Build the Dotwork dot-matrix font family.

    pip install fonttools skia-pathops brotli
    python3 build.py

Glyphs are drawn on an anisotropic grid (PX wide by PY tall). A single dot is a
circle; a horizontal run of dots becomes one rounded bar, drawn a touch thinner
than the dot so it does not read heavier. Only the dot size changes per weight.
Italics shear the grid (each row shifts 0.4 column) while dots stay round.
"""
import math
import os

import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.t2CharStringPen import T2CharStringPen

import sys
from glyphs import G

SERIF = "--serif" in sys.argv
FAMILY = "Dotwork Serif" if SERIF else "Dotwork"
if SERIF:
    from serif import serifize
    G = serifize(G)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "dist-serif" if SERIF else "dist")

UPM = 2000
PX, PY = 140, 200          # grid pitch: columns, rows
BAR = 0.9                  # bar thickness relative to dot diameter
KAPPA = 0.5522847498
SLANT = 0.4 * PX / PY      # italic: 0.4 column per row
VERSION = "1.000"

WEIGHTS = [                # (style name, usWeightClass, dot diameter)
    ("Light", 300, 90),
    ("Regular", 400, 140),
    ("Bold", 700, 200),
    ("Black", 900, 270),
]


def circle(pen, cx, cy, r):
    k = r * KAPPA
    pen.moveTo((cx + r, cy))
    pen.curveTo((cx + r, cy + k), (cx + k, cy + r), (cx, cy + r))
    pen.curveTo((cx - k, cy + r), (cx - r, cy + k), (cx - r, cy))
    pen.curveTo((cx - r, cy - k), (cx - k, cy - r), (cx, cy - r))
    pen.curveTo((cx + k, cy - r), (cx + r, cy - k), (cx + r, cy))
    pen.closePath()


def capsule(pen, x1, x2, cy, r):
    k = r * KAPPA
    pen.moveTo((x1, cy - r))
    pen.lineTo((x2, cy - r))
    pen.curveTo((x2 + k, cy - r), (x2 + r, cy - k), (x2 + r, cy))
    pen.curveTo((x2 + r, cy + k), (x2 + k, cy + r), (x2, cy + r))
    pen.lineTo((x1, cy + r))
    pen.curveTo((x1 - k, cy + r), (x1 - r, cy + k), (x1 - r, cy))
    pen.curveTo((x1 - r, cy - k), (x1 - k, cy - r), (x1, cy - r))
    pen.closePath()


def runs(row):
    out, start = [], None
    for i, ch in enumerate(row + "."):
        if ch == "#" and start is None:
            start = i
        elif ch != "#" and start is not None:
            out.append((start, i - 1))
            start = None
    return out


def sidebearing(d):
    return 55 + d * 0.15


def advance_for(cols, d):
    sb = sidebearing(d)
    return round(2 * sb + d + (cols - 1) * PX)


def build_glyph(ch, d, italic):
    top, rows = G[ch]
    cols = max(len(r) for r in rows)
    x0 = sidebearing(d) + d / 2
    path = pathops.Path()
    pen = path.getPen()
    for i, row in enumerate(rows):
        y = (top - i) * PY
        shift = y * SLANT if italic else 0
        for a, b in runs(row):
            xa = x0 + a * PX + shift
            xb = x0 + b * PX + shift
            if a == b:
                circle(pen, xa, y, d / 2)
            else:
                capsule(pen, xa, xb, y, d * BAR / 2)
    path.simplify(fix_winding=True, keep_starting_points=False)
    adv = advance_for(cols, d)
    t2 = T2CharStringPen(adv, None)
    path.draw(t2)
    return t2.getCharString(), adv


def glyph_name(ch):
    from fontTools.agl import UV2AGL
    return UV2AGL.get(ord(ch), "uni%04X" % ord(ch))


def build_font(style, wclass, d, italic):
    full_style = style if not italic else ("Italic" if style == "Regular" else style + " Italic")
    order = [".notdef", "space"] + [glyph_name(c) for c in G]
    fb = FontBuilder(UPM, isTTF=False)
    fb.setupGlyphOrder(order)
    cmap = {32: "space", 0xA0: "space"}
    cmap.update({ord(c): glyph_name(c) for c in G})
    fb.setupCharacterMap(cmap)

    charstrings, metrics = {}, {}
    # .notdef: hollow-looking box of dots
    p = T2CharStringPen(advance_for(5, d), None)
    for cx in range(5):
        for cy in range(7):
            if cx in (0, 4) or cy in (0, 6):
                circle(p, sidebearing(d) + d / 2 + cx * PX, cy * PY, d / 2)
    charstrings[".notdef"] = p.getCharString()
    metrics[".notdef"] = (advance_for(5, d), 0)
    space_adv = advance_for(4, d)
    charstrings["space"] = T2CharStringPen(space_adv, None).getCharString()
    metrics["space"] = (space_adv, 0)

    for ch in G:
        cs, adv = build_glyph(ch, d, italic)
        name = glyph_name(ch)
        charstrings[name] = cs
        metrics[name] = (adv, 0)

    ps_name = FAMILY.replace(" ", "") + "-" + full_style.replace(" ", "")
    if style in ("Regular", "Bold"):
        family, sub = FAMILY, full_style
    else:
        family = FAMILY + " " + style
        sub = "Italic" if italic else "Regular"
    fb.setupCFF(ps_name, {"FullName": FAMILY + " " + full_style}, charstrings, {})
    cs_tbl = fb.font["CFF "].cff.topDictIndex[0].CharStrings
    hm = {}
    for n in order:
        bp = BoundsPen(cs_tbl)
        cs_tbl[n].draw(bp)
        hm[n] = (metrics[n][0], round(bp.bounds[0]) if bp.bounds else 0)
    fb.setupHorizontalMetrics(hm)

    ascent, descent = 1500, -600
    fb.setupHorizontalHeader(ascent=ascent, descent=descent)
    names = {
        "familyName": family,
        "styleName": sub,
        "uniqueFontIdentifier": f"{FAMILY} {full_style} {VERSION}",
        "fullName": FAMILY + " " + full_style,
        "psName": ps_name,
        "version": "Version " + VERSION,
        "typographicFamily": FAMILY,
        "typographicSubfamily": full_style,
    }
    fb.setupNameTable(names)
    fs_sel = (0x01 if italic else 0) | (0x20 if style == "Bold" else 0)
    if not (italic or style == "Bold"):
        fs_sel |= 0x40
    fb.setupOS2(
        usWeightClass=wclass,
        sTypoAscender=ascent, sTypoDescender=descent, sTypoLineGap=0,
        usWinAscent=ascent, usWinDescent=-descent,
        sxHeight=4 * PY + round(d / 2), sCapHeight=6 * PY + round(d / 2),
        fsSelection=fs_sel, achVendID="NONE",
    )
    angle = -math.degrees(math.atan(SLANT)) if italic else 0
    fb.setupPost(italicAngle=angle, isFixedPitch=0)
    fb.font["head"].macStyle = (0x02 if italic else 0) | (0x01 if style == "Bold" else 0)
    return fb.font, ps_name


def main():
    os.makedirs(OUT, exist_ok=True)
    for style, wclass, d in WEIGHTS:
        for italic in (False, True):
            font, ps = build_font(style, wclass, d, italic)
            font.save(os.path.join(OUT, ps + ".otf"))
            font.flavor = "woff2"
            font.save(os.path.join(OUT, ps + ".woff2"))
            print("built", ps)


if __name__ == "__main__":
    main()
