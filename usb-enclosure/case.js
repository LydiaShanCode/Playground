// Enclosure for the Kingston DT101 G2 (swivel open) with a snap-on plug cap, built with manifold-3d
// so the exported parts are watertight solids ready for slicing. Two body styles:
//  - Two halves (split = 1): the body is split horizontally just above the wings, so the wings stay
//    whole on the bottom half (the tray). The drive drops into the tray, and the tray's tongue snaps
//    into a matching groove inside the lid. The pocket narrows to the red body at the front, so
//    the drive's swivel ring can't slide forward and no catches are needed.
//  - One-piece sleeve (split = 0): the drive slides in through the open front until it meets the
//    closed back wall, and catch ridges inside the opening click over the red body's front corners.
// Frame (mm): X along the drive (connector tip at 0), Y across, Z through the thickness, drive centred on Z = 0.

// The drive itself is fixed: these are not user parameters.
export const DRIVE = {
  length: 57.18, width: 17.28, thickness: 10.0,
  bodyStart: 12.6,            // where the plug enters the red body
  plugWidth: 12.0, plugHeight: 4.5,
  bodyHalfWidth: 7.6,         // red body: its front corners are what the catches hold
  bodyHalfThick: 4.25,        // red body / inner face of the steel cap plates
  bendHalfWidth: 7.8,         // steel cap's rear bend: the widest part that passes the catches at mid-height
  ringStart: 18.46,           // front edge of the swivel's round end (pivot 27.1 minus radius 8.64)
};

export const CASE_DEFAULTS = {
  clearance: 0.35, wall: 2.4, floor: 1.8, corner: 3.0, frontWall: 1.0, plugGap: 0.3,
  split: 1, splitGap: 0.15, splitSnap: 0.45,   // two halves; gap around the lid's tongue; lid snap bump height
  frontCatch: 0.25,
  textLid: 1, textSize: 7, textDepth: 0.8, textRound: 0.3, textShift: 0, textFlip: 0,
  bottomMark: 2, markSize: 13, markShift: 0,   // bottomMark: 0 none, 1 the word, 2 the traced mark
  capOn: 1, capWall: 1.0, capGap: 0.15, capOverlap: 6.5, capTip: 1.0, capSnap: 0.45, capSlot: 6, capRibs: 0.05,   // 0.30 mm snap bite: 0.35 + 0.1 ribs printed too tight to pull off
  wings: 1, wingSpan: 18, wingAngle: 18, wingPos: 0.66, wingHeight: 0, wingThickness: 7, wingCurl: 1,
};

export function buildCase(W, p, word = null, mark = null) {
  const { Manifold, CrossSection } = W;
  const junk = [];
  const k = o => (junk.push(o), o);
  const Q = 32;

  const c = p.clearance, D = DRIVE;
  // Cavity: drive envelope plus clearance
  const cx0 = D.bodyStart - c, cx1 = D.length + c;
  const cy = D.width / 2 + c, cz = D.thickness / 2 + c;
  // Outer shell
  const ox0 = cx0 - p.frontWall, ox1 = cx1 + p.wall, oy = cy + p.wall, oz = cz + p.floor;

  const rrect = (x0, x1, y, r) => {
    r = Math.max(0.01, Math.min(r, (x1 - x0) / 2 - 0.01, y - 0.01));
    return k(k(k(CrossSection.square([x1 - x0 - 2 * r, 2 * y - 2 * r], true)).offset(r, 'Round', 2, Q)).translate([(x0 + x1) / 2, 0]));
  };
  const prism = (cs, z0, z1) => k(k(Manifold.extrude(cs, z1 - z0)).translate([0, 0, z0]));
  const box = (x0, x1, y0, y1, z0, z1) => k(k(Manifold.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));

  // Fully rounded outer block: hull of eight corner spheres
  const r = Math.max(0.2, Math.min(p.corner, oy - 0.1, oz - 0.1, (ox1 - ox0) / 2 - 0.1));
  const corners = [];
  for (const x of [ox0 + r, ox1 - r]) for (const y of [-oy + r, oy - r]) for (const z of [-oz + r, oz - r])
    corners.push(k(k(Manifold.sphere(r, Q)).translate([x, y, z])));
  const outer = k(Manifold.hull(corners));

  // With the cap on, the front of the body steps in to a neck: the cap slides over it and sits flush.
  const inset = p.capOn ? p.capWall + p.capGap : 0, xNeck = ox0 + p.capOverlap;
  const rn = Math.max(0.3, r - inset), nyc = oy - inset - rn, nzc = oz - inset - rn;
  let shellBody = outer;
  if (p.capOn) {
    const sp = [];
    for (const x of [ox0 + rn, ox1 - rn]) for (const y of [-nyc, nyc]) for (const z of [-nzc, nzc]) sp.push(k(k(Manifold.sphere(rn, Q)).translate([x, y, z])));
    const neck = k(k(Manifold.hull(sp)).intersect(box(-200, xNeck, -200, 200, -200, 200)));
    shellBody = k(Manifold.union([k(outer.intersect(box(xNeck, 200, -200, 200, -200, 200))), neck]));
  }

  // Cavity runs out through the front so the plug sticks out; the rear wall stays closed.
  // Two halves: in front of the swivel's round end the pocket narrows to the red body, which traps the
  // drive (the ring can't pass forward) and leaves the neck under the cap much thicker.
  const split = !!p.split;
  const xStep = D.ringStart - c, cyN = D.bodyHalfWidth + c, czN = D.bodyHalfThick + c;
  const cavity = split
    ? k(Manifold.union([prism(rrect(xStep, cx1, cy, 1.5), -cz, cz), prism(rrect(ox0 - 6, xStep + 2, cyN, 0.8), -czN, czN)]))
    : prism(rrect(ox0 - 6, cx1, cy, 1.5), -cz, cz);

  // Wings: full pillows centred on wingHeight
  const wings = [];
  if (p.wings) {
    const right = buildWing(W, k, p);
    for (const sg of [1, -1]) {
      let w = k(right.rotate([0, 0, -p.wingAngle]));                 // sweep tips towards the rear
      w = k(w.translate([ox0 + (ox1 - ox0) * p.wingPos, oy - 2.5, p.wingHeight]));
      if (sg < 0) w = k(w.mirror([0, 1, 0]));
      wings.push(w);
    }
  }

  let body = k(Manifold.union([shellBody, ...wings]));
  body = k(body.subtract(cavity));
  // Split height: just above the wings so they stay whole on the bottom half (mid-height without wings)
  let zSplit = 0, splitClamped = false;
  if (split) {
    const wingTop = wings.length ? Math.max(...wings.map(w => w.boundingBox().max[2])) : -Infinity;
    zSplit = Math.max(0, wingTop + 0.4);
    const zMax = oz - p.floor * 0.5 - 0.9;                 // keep at least a usable lid
    if (zSplit > zMax) { zSplit = zMax; splitClamped = true; }
  }

  // Front catches: a rounded vertical ridge on each side wall inside the opening, just in front of
  // the red body. Its edge reaches frontCatch over the body's front corners. It sits at mid-height,
  // clear of the steel cap plates, so only the cap's rear bend and the red body push past it.
  const catchR = 0.6;
  if (p.frontCatch > 0 && !split) {
    const yEdge = D.bodyHalfWidth - p.frontCatch, xc = ox0 + catchR, zh = Math.min(2.5, D.bodyHalfThick - catchR - 0.6);
    const ridge = sg => k(Manifold.hull([
      k(k(Manifold.sphere(catchR, 24)).translate([xc, sg * (yEdge + catchR), -zh])), k(k(Manifold.sphere(catchR, 24)).translate([xc, sg * (yEdge + catchR), zh])),
      k(k(Manifold.sphere(catchR, 24)).translate([xc, sg * (cy + 0.5), -zh])), k(k(Manifold.sphere(catchR, 24)).translate([xc, sg * (cy + 0.5), zh]))]));
    body = k(Manifold.union([body, k(k(Manifold.union([ridge(1), ridge(-1)])).intersect(box(ox0, D.bodyStart - 0.05, -200, 200, -200, 200)))]));
  }

  // Debossed marks: the word on the top; on the bottom (the back) the word or the traced mark
  const ccwPolys = polys => {
    const area = polys.reduce((a2, poly) => a2 + poly.reduce((s2, q, i) => { const r2 = poly[(i + 1) % poly.length]; return s2 + q[0] * r2[1] - r2[0] * q[1]; }, 0), 0);
    return area < 0 ? polys.map(poly => poly.slice().reverse()) : polys;   // the Positive fill rule wants outer contours CCW
  };
  const fitsFlat = tb => tb.min[0] >= ox0 + r && tb.max[0] <= ox1 - r && tb.min[1] >= -oy + r && tb.max[1] <= oy - r;
  let textFits = true, markFits = true, textBounds = null, markBounds = null;
  let wordCs = null;
  if (word && p.textSize > 0) {
    const [bx0, by0, bx1, by1] = word.bounds;
    wordCs = k(new CrossSection(ccwPolys(word.polygons)));
    wordCs = k(k(k(k(wordCs.translate([-(bx0 + bx1) / 2, -(by0 + by1) / 2])).scale(p.textSize)).rotate(p.textFlip ? 180 : 0)).translate([(ox0 + ox1) / 2 + p.textShift, 0]));
    // Pull each letter in by 0.12 mm so the italic letters' near-touching corners keep at least a nozzle
    // width of plastic between them; otherwise the slicer drops those slivers and the letters run together.
    wordCs = k(wordCs.offset(-0.12, 'Round', 2, Q));
  }
  // A debossed outline cut down from a surface at zs (dir -1: into the top, +1: into the bottom). With
  // textRound > 0 the rim is a quarter-round fillet: the opening is R wider at the surface and curves down
  // to the letter's wall at depth R, built from slices 0.1 mm deep (half a typical 0.2 mm print layer).
  const R = Math.max(0, Math.min(p.textRound || 0, p.textDepth));
  const deboss = (cs, zs, dir) => {
    const cuts = [prism(cs, ...(dir < 0 ? [zs - p.textDepth, zs + 1] : [zs - 1, zs + p.textDepth]))];
    const n = Math.ceil(R / 0.1);
    for (let j = 0; j < n; j++) {
      const t0 = R * j / n, t1 = R * (j + 1) / n, tm = (t0 + t1) / 2;
      const o = R - Math.sqrt(Math.max(0, R * R - (R - tm) * (R - tm)));   // quarter circle: R at the surface, 0 at depth R
      if (o < 0.005) continue;
      const g = k(cs.offset(o, 'Round', 2, 16));
      cuts.push(prism(g, ...(dir < 0 ? [zs - t1, zs + 1] : [zs - 1, zs + t1])));
    }
    return k(Manifold.union(cuts));
  };
  const rimBounds = cs => { if (!R) return cs.bounds(); const g = k(cs.offset(R, 'Round', 2, Q)); return g.bounds(); };
  if (p.textDepth > 0) {
    if (p.textLid && wordCs) {
      textBounds = rimBounds(wordCs); textFits = fitsFlat(textBounds);
      body = k(body.subtract(deboss(wordCs, oz, -1)));
    }
    let backCs = null;
    if (p.bottomMark === 1 && wordCs) backCs = k(wordCs.mirror([0, 1]));          // reads correctly once turned over
    if (p.bottomMark === 2 && mark && p.markSize > 0) {
      // The mark stands upright with its top towards the rear, as seen with the case turned over and
      // the plug pointing down: mark (right, up) maps to (+Y, +X) on the bottom face, i.e. swap x and y.
      const [mx0, my0, mx1, my1] = mark.bounds;
      const swapped = mark.polygons.map(poly => poly.map(([x, y]) => [y, x]).reverse());
      backCs = k(new CrossSection(ccwPolys(swapped)));
      backCs = k(k(k(backCs.translate([-(my0 + my1) / 2, -(mx0 + mx1) / 2])).scale(p.markSize)).translate([(ox0 + ox1) / 2 + p.markShift, 0]));
    }
    if (backCs) {
      markBounds = rimBounds(backCs); markFits = fitsFlat(markBounds);
      body = k(body.subtract(deboss(backCs, -oz, 1)));
    }
  }

  // Plug cap: slides over the neck, flush with the body, and stops against the shoulder. Ridges inside
  // the cap click into vertical slots on the sides of the neck.
  let cap = null, capInfo = {};
  if (p.capOn) {
    const g = p.capGap, cw = p.capWall, yc = oy - r, zc = oz - r, xEnd = xNeck - 0.1;
    const shell = (rad, x0, cy2, cz2) => {
      const sp = [];
      for (const x of [x0, xEnd + rad + 1]) for (const y of [-cy2, cy2]) for (const z of [-cz2, cz2]) sp.push(k(k(Manifold.sphere(rad, Q)).translate([x, y, z])));
      return k(Manifold.hull(sp));
    };
    const capOut = shell(r, -p.capTip - cw + r, yc, zc);
    const capIn = shell(rn + g, -p.capTip + rn + g, nyc, nzc);
    cap = k(k(capOut.subtract(capIn)).intersect(box(-200, xEnd, -200, 200, -200, 200)));
    if (p.capSnap > 0) {
      const xs = ox0 + p.capOverlap / 2, yN = oy - inset;                       // neck side face
      const len = Math.max(1, Math.min(p.capSlot, 2 * nzc));
      const bar = (y, rad) => k(Manifold.hull([k(k(Manifold.sphere(rad, 24)).translate([xs, y, -len / 2])), k(k(Manifold.sphere(rad, 24)).translate([xs, y, len / 2]))]));
      for (const sg of [1, -1]) {
        body = k(body.subtract(bar(sg * yN, p.capSnap + 0.05)));
        cap = k(Manifold.union([cap, k(bar(sg * (yN + g), p.capSnap).intersect(capOut))]));
      }
    }
    // Grip ribs: two thin ribs along the inside of the cap's top and bottom, running the way the cap
    // slides. They press lightly on the neck (capRibs mm), so the cap can't wobble whatever your
    // printer's tolerance, but they slide rather than click. Keep them light: 0.1 mm ribs plus a 0.35 mm snap printed too tight to pull off.
    // Each rib tapers to nothing at the cap's mouth so it starts gently.
    if (p.capRibs > 0) {
      // A shallow round-topped rib: a 0.7 mm radius rod sunk into the cap wall so only its crown stands
      // proud (gap + capRibs), which leaves it about 1 mm wide: wide enough to print as a real bead.
      const rh = g + p.capRibs, R = 0.7, zf = oz - cw, xa = ox0 + 0.6, xb = xEnd - 2.5, xm = xEnd - 0.05;
      const ribs = [];
      for (const y of [-nyc * 0.55, nyc * 0.55]) for (const sz of [1, -1]) {
        const ball = (x, h) => k(k(Manifold.sphere(R, 20)).translate([x, y, sz * (zf + R - h)]));
        ribs.push(k(Manifold.hull([ball(xa, rh), ball(xb, rh)])), k(Manifold.hull([ball(xb, rh), ball(xm, 0.01)])));
      }
      cap = k(Manifold.union([cap, k(k(k(Manifold.union(ribs)).intersect(capOut)).intersect(box(-200, xEnd, -200, 200, -200, 200)))]));
    }
    const neckPocketZ = split && xNeck <= xStep ? czN : cz, neckPocketY = split && xNeck <= xStep ? cyN : cy;
    capInfo = { capLength: xEnd + p.capTip + cw, capBack: xNeck, capOuter: [2 * oy, 2 * oz],
      neckSide: oy - inset - neckPocketY, neckTop: oz - inset - neckPocketZ, capRibs: p.capRibs, capSnapBite: p.capSnap - g,
      bodyBehindCap: ox1 - xNeck, textUnderCap: !!((textBounds && textBounds.min[0] < xNeck) || (markBounds && markBounds.min[0] < xNeck)) };
  }

  // Fit-test marks: N small dimples on the solid back face (and on the cap's closed end), so the
  // prints of a fit set can be told apart. Size 1 has one dimple, size 2 two, and so on.
  const dots = Math.max(0, Math.min(8, Math.round(p.fitDots || 0)));
  if (dots > 0) {
    const dotR = 0.6, pitch = 2.2, sink = 0.35;
    const row = x => k(Manifold.union(Array.from({ length: dots }, (_, i) =>
      k(k(Manifold.sphere(dotR, 24)).translate([x, (i - (dots - 1) / 2) * pitch, 0])))));
    body = k(body.subtract(row(ox1 + dotR - sink)));     // on the tray's back face (it's below the split)
    if (cap) cap = k(cap.subtract(row(-p.capTip - p.capWall - dotR + sink)));
  }

  // Two halves: cut at zSplit. The bottom half (tray) gets a tongue around its long sides and back that
  // rises into a matching groove inside the lid's wall, with round snap bumps on the tongue that click
  // into grooves in the lid. With nothing sticking out of the lid's underside, the lid prints right way up
  // (flat split face on the bed, LYDIA on top) with no supports. Snaps sit clear of the wing roots, where
  // the tray wall can't flex.
  let lid = null, splitInfo = {};
  if (split) {
    const g = p.splitGap, tT = Math.min(0.9, p.wall * 0.4), tH = 1.0, sb = 0.6, sp = p.splitSnap;
    const xT0 = Math.max(xNeck + 0.4, xStep + 1.6);         // the tongue stops behind the neck (the cap holds the front) and the pocket's front corners
    const band = (grow) => {
      const outerCs = rrect(xT0 - grow, cx1 + tT + grow, cy + tT + grow, 1.5 + tT + grow);
      const innerCs = rrect(xT0 - 10, cx1, cy, 1.5);
      return k(outerCs.subtract(innerCs));
    };
    const tongue = prism(band(0), zSplit - 0.01, zSplit + tH);
    const groove = prism(band(g), zSplit - 1, zSplit + tH + g);
    const up = box(-200, 200, -200, 200, zSplit, 200), down = box(-200, 200, -200, 200, -200, zSplit);
    let tray = k(Manifold.union([k(body.intersect(down)), tongue]));
    lid = k(k(body.intersect(up)).subtract(groove));
    // Snap positions: along the long sides in the stretches clear of the wing roots, plus one on the back
    const rootBox = wings.length ? k(k(Manifold.union(wings)).intersect(box(-200, 200, -oy - 0.5, oy + 0.5, -200, 200))).boundingBox() : null;
    const free = []; const xa = xT0 + 1.5, xb = cx1 - 2;
    if (rootBox) { free.push([xa, rootBox.min[0] - 1], [rootBox.max[0] + 1, xb]); } else free.push([xa, xb]);
    const sx = free.filter(([a, b2]) => b2 - a >= 5).map(([a, b2]) => [(a + b2) / 2, Math.min(7, b2 - a - 1)]);
    const zb = zSplit + tH / 2;
    const capsule = (a, b2, rad) => k(Manifold.hull([k(k(Manifold.sphere(rad, 20)).translate(a)), k(k(Manifold.sphere(rad, 20)).translate(b2))]));
    const bumps = [], dents = [];
    for (const [x, len] of sx) for (const sg of [1, -1]) {
      const y = sg * (cy + tT + sp - sb);
      bumps.push(capsule([x - len / 2, y, zb], [x + len / 2, y, zb], sb));
      dents.push(capsule([x - len / 2 - 0.3, y, zb], [x + len / 2 + 0.3, y, zb], sb + 0.05));
    }
    { const x = cx1 + tT + sp - sb, len = Math.min(7, 2 * cy - 4);
      bumps.push(capsule([x, -len / 2, zb], [x, len / 2, zb], sb));
      dents.push(capsule([x, -len / 2 - 0.3, zb], [x, len / 2 + 0.3, zb], sb + 0.05)); }
    if (sp > 0) {
      // bumps only where they stand proud of the tongue's outer face, and within the tongue's height
      const tongueOut = prism(band(sp + 0.01), zSplit + 0.05, zSplit + tH - 0.05);
      tray = k(Manifold.union([tray, k(k(Manifold.union(bumps)).intersect(tongueOut))]));
      lid = k(lid.subtract(k(Manifold.union(dents))));
    }
    // Fit-set marks for the lid: on its top, behind the name, where the top is still flat
    if (dots > 0) lid = k(lid.subtract(k(Manifold.union(Array.from({ length: dots }, (_, i) =>
      k(k(Manifold.sphere(0.6, 24)).translate([ox1 - r - 1.6, (i - (dots - 1) / 2) * 2.2, oz + 0.6 - 0.35])))))));
    body = tray;
    const lidSkin = (oz - r) + Math.sqrt(Math.max(0, r * r - Math.max(0, cy + tT + g - (oy - r)) ** 2)) - (zSplit + tH + g);
    splitInfo = { zSplit, splitClamped, lidThickness: oz - zSplit, trayDepth: zSplit + oz, tongue: [tT, tH], splitBite: sp - g,
      splitSnaps: 2 * sx.length + 1, lidSkinOverGroove: lidSkin, lidSideSkin: p.wall - tT - g, lidSkinAtDent: p.wall - tT - g - (sp + 0.05 - g) };
  }

  const info = {
    ...capInfo, ...splitInfo, split,
    textFits: textFits && markFits, textLeft: p.floor - p.textDepth,
    outer: [ox1 - ox0, 2 * oy, 2 * oz],
    plugExposed: ox0,
    bridge: 2 * cy,                                         // unsupported ceiling span when printed flat
    catchHold: p.frontCatch,                                // overlap over the red body's front corners
    catchSqueeze: p.frontCatch > 0 ? D.bendHalfWidth - (D.bodyHalfWidth - p.frontCatch) : 0,   // how far the cap's rear bend pushes each catch aside
  };
  // Collapse the sub-micron sliver edges booleans leave behind, so slicers that weld nearby
  // vertices still see a closed mesh. 0.01 mm is far below any printer's resolution.
  body = k(body.simplify(0.01)); if (cap) cap = k(cap.simplify(0.01)); if (lid) lid = k(lid.simplify(0.01));
  for (const o of junk) if (o !== body && o !== cap && o !== lid) o.delete();
  return { body, lid, cap, info };
}

// Puffy wing: a scalloped wing outline (smooth leading edge sweeping up to a tip, three round lobes
// along the trailing edge) inflated into a pillow, plus a curl on top. Root at the origin, spans +Y,
// centred on Z = 0, total thickness = wingThickness.
function buildWing(W, k, p) {
  const { Manifold, CrossSection } = W;
  const s = p.wingSpan / 18, t = p.wingThickness;
  const circ = (u, v, r) => k(k(CrossSection.circle(r * s, 48)).translate([v * s, u * s]));
  const blade = k(CrossSection.hull([circ(1.5, 0.5, 5.6), circ(9, 4.2, 3.8), circ(17.5, 10, 1.1)]));
  const outline = k(CrossSection.union([blade, circ(3.8, -3.4, 3.7), circ(9.2, -1.3, 3.3), circ(13.8, 2.3, 2.7)]));
  // Extrude symmetric about Z = 0 and round every edge with smoothed normals into a full pillow
  // (smoothing bulges past the outline, so scale the result back to the outline's footprint and the set thickness)
  let pillow = k(k(k(k(Manifold.extrude(outline, t, 0, 0, 1, true)).calculateNormals(100)).smoothByNormals()).refine(6));
  const ob = outline.bounds(), pb = pillow.boundingBox();
  const sx = (ob.max[0] - ob.min[0]) / (pb.max[0] - pb.min[0]), sy = (ob.max[1] - ob.min[1]) / (pb.max[1] - pb.min[1]);
  pillow = k(k(k(pillow.translate([-(pb.min[0] + pb.max[0]) / 2, -(pb.min[1] + pb.max[1]) / 2, 0]))
    .scale([sx, sy, t / (pb.max[2] - pb.min[2])])).translate([(ob.min[0] + ob.max[0]) / 2, (ob.min[1] + ob.max[1]) / 2, 0]));
  const parts = [pillow];
  if (p.wingCurl) {
    const tube = 0.85 * s, pts = [];
    for (let i = 0; i <= 30; i++) {
      const f = i / 30, ang = -2.4 + f * 2 * Math.PI * 1.3, rr = 3.1 - 2.5 * f;
      pts.push([6.0 + rr * Math.cos(ang), 0.3 + rr * Math.sin(ang)]);
    }
    const ball = (q) => k(k(k(Manifold.sphere(tube, 16)).scale([1, 1, 0.85])).translate([q[1] * s, q[0] * s, t * 0.47]));
    for (let i = 0; i < pts.length - 1; i++) parts.push(k(Manifold.hull([ball(pts[i]), ball(pts[i + 1])])));
  }
  return k(Manifold.union(parts));
}
