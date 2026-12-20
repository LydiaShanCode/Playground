# Angel wing print files (ATH-M20x)

All parts are single closed solids, already laid flat for printing and centred.
Open them in Bambu Studio as they are: you don't need to rotate, repair or add supports.

| File | Size (mm) | Notes |
|---|---|---|
| `angel-wing-left.stl` | 116 × 175 × 8 | Flat back on the bed, feathers facing up |
| `angel-wing-right.stl` | 116 × 175 × 8 | Exact mirror of the left |
| `cap-snap-thin-ring.stl` | 62 × 67 × 16.5 | Snap mount with a full cylinder side, only 0.8 mm thick (two nozzle widths). Clicks lightly over the pivot pins and has a small pull tab to lever it off. Printed top-down. |
| `cap-snap-clips.stl` | 63 × 59 × 16.5 | Snap mount: two thin clips click over the pivot pins, printed top-down |
| `cap-velcro.stl` | 63 × 59 × 18.5 | Velcro mount, printed top-down (pocket for a 50 mm round patch) |
| `cap-velcro-disc.stl` | 59 × 59 × 2.5 | Disc only, no clips: nothing touches the fork arms. Held by a 50 mm velcro patch in its 1 mm pocket. Printed top-down. |

Print **one cap per wing**: the thin-ring snap cap, the clip snap cap, the velcro cap, or the velcro disc. All parts fit on one 256 mm plate.

## What makes them printable

These files come straight from the 3D page with **Print-ready flat back** on (the default).

- **Flat back:** every feather stands on the wing's back plane, so there are no floating layers. The root hub is a dome and the arm bone is a half-round bar, so neither needs supports. Overhang steeper than 45° is under 10 mm² per wing.
- **Printable tips:** feather tips are at least 0.9 mm wide, two widths of a 0.4 mm nozzle, so they don't vanish in the slicer.
- **Solid geometry:** every piece is closed and correctly oriented. The right wing used to export inside-out because it's mirrored; that's fixed.
- **Thin base:** the wing has a 0.4 mm base in its own outline, so feathers that only meet at an edge are still joined into one piece.
- **Caps don't limit tilt:** the cap disc stays inside the edge of the 60 mm post, so the yoke arms swing past it. The only parts in the gap between the post and the fork are two thin clips (1.2 mm), one at each pivot pin. The cup tilts around those pins, so the clips never block the movement.
- **Caps pull off by hand:** on the snap cap, each pin pushes past the clip entry by only 0.35 mm a side, a light click. The velcro cap's clips have open slots and lift straight off.
- **Caps print top-down** on their flat face, with no supports.

## Suggested settings (Bambu Lab X1-Carbon)

- **Layer height:** 0.12 mm for the wings, 0.2 mm for the caps.
- **Walls:** 3 for the wings, 4 for the caps.
- **Infill:** 15% gyroid.
- **Supports:** none for any part.
- **Plate:** textured PEI. No brim needed.

## Assembly

Glue the flat back of each wing onto the top of its cap with CA or 2-part epoxy. The round hub goes toward the **front** of the cup, so the feathers sweep toward the back of your head.
