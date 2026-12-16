"""Turn Dotwork's sans glyphs into dotted slab serifs.

A stroke ending on the baseline, cap height, x-height or descender line gets
a dot added on each side of its tip. The new dots merge with the tip into a
short slab. Lowercase ascender and x-height tops get only a left serif, as in
a classic book face. A serif dot is skipped when it would run into another
part of the letter.
"""

SERIF_ROWS_BOTTOM = {0, -2}
SERIF_ROWS_TOP = {6, 4}


def to_cells(top, rows):
    return {(c, top - i) for i, r in enumerate(rows) for c, ch in enumerate(r) if ch == "#"}


def to_rows(cells):
    minc = min(c for c, _ in cells)
    maxc = max(c for c, _ in cells)
    top = max(r for _, r in cells)
    bot = min(r for _, r in cells)
    rows = []
    for r in range(top, bot - 1, -1):
        rows.append("".join("#" if (c, r) in cells else "." for c in range(minc, maxc + 1)))
    return top, rows


def is_tip(cells, c, r, inward):
    """(c, r) ends a stroke whose body lies in direction `inward` (-1 down, +1 up)."""
    if (c - 1, r) in cells or (c + 1, r) in cells:
        return False                      # part of a bar, not a stroke tip
    if (c, r - inward) in cells:
        return False                      # stroke continues outward
    return any((c + dc, r + inward) in cells for dc in (-1, 0, 1))


def serifize_glyph(ch, top, rows):
    cells = to_cells(top, rows)
    tips = []
    top_row = max(r for _, r in cells)
    for c, r in sorted(cells):
        if r in SERIF_ROWS_BOTTOM and is_tip(cells, c, r, +1):
            tips.append((c, r, (-1, 1)))
        if r in SERIF_ROWS_TOP and r == top_row and is_tip(cells, c, r, -1):
            tips.append((c, r, (-1,) if ch.islower() else (-1, 1)))
    out = set(cells)
    for c, r, sides in tips:
        for d in sides:
            cell = (c + d, r)
            if cell in out or (c + 2 * d, r) in out:
                continue
            out.add(cell)
    return to_rows(out)


def serifize(G):
    new = {}
    for ch, (top, rows) in G.items():
        if ch.isalnum() and ch.isascii():
            new[ch] = serifize_glyph(ch, top, rows)
        else:
            new[ch] = (top, rows)
    return new
