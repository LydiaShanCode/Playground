# Angel wing print files (ATH-M20x)

All four parts are single closed solids, already laid flat for printing and centred.
Open them in Bambu Studio as they are: you don't need to rotate, repair or add supports.

| File | Size (mm) | Notes |
|---|---|---|
| `angel-wing-left.stl` | 116 × 175 × 8 | Flat back on the bed, feathers facing up |
| `angel-wing-right.stl` | 116 × 175 × 8 | Exact mirror of the left |
| `cap-snap-ring.stl` | 64 × 64 × 16.5 | Snap-ring mount, printed top-down |
| `cap-velcro.stl` | 64 × 64 × 18.5 | Velcro mount, printed top-down (pocket for a 50 mm round patch) |

Print **one cap per wing**, either the snap ring or the velcro cap. All four parts fit on one 256 mm plate.

## What makes them printable

These files come straight from the 3D page with **Print-ready flat back** on (the default).

- **Flat back:** every feather stands on the wing's back plane, so there are no floating layers. The root hub is a dome and the arm bone is a half-round bar, so neither needs supports. Overhang steeper than 45° is under 10 mm² per wing.
- **Printable tips:** feather tips are at least 0.9 mm wide, two widths of a 0.4 mm nozzle, so they don't vanish in the slicer.
- **Solid geometry:** every piece is closed and correctly oriented. The right wing used to export inside-out because it's mirrored; that's fixed.
- **Thin base:** the wing has a 0.4 mm base in its own outline, so feathers that only meet at an edge are still joined into one piece.
- **Caps:** printed top-down on their flat face. No supports, about 1.8 mm walls on the lip, and 0.35 mm clearance around the 60 mm post.

## Suggested settings (Bambu Lab X1-Carbon)

- **Layer height:** 0.12 mm for the wings, 0.2 mm for the caps.
- **Walls:** 3 for the wings, 4 for the caps.
- **Infill:** 15% gyroid.
- **Supports:** none for any part.
- **Plate:** textured PEI. No brim needed.

## Assembly

Glue the flat back of each wing onto the top of its cap with CA or 2-part epoxy. The round hub goes toward the **front** of the cup, so the feathers sweep toward the back of your head.
