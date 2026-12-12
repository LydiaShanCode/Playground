// Snap-lid enclosure for the Kingston DT101 G2 (swivel open), built with manifold-3d so the
// exported parts are watertight solids ready for slicing.
// Frame (mm): X along the drive (connector tip at 0), Y across, Z through the thickness, drive centred on Z = 0.

// The drive itself is fixed: these are not user parameters.
export const DRIVE = {
  length: 57.18, width: 17.28, thickness: 10.0,
  bodyStart: 12.6,            // where the plug enters the red body
  plugWidth: 12.0, plugHeight: 4.5,
};

export const CASE_DEFAULTS = {
  clearance: 0.25, wall: 2.4, floor: 1.8, corner: 3.0, frontWall: 1.0, plugGap: 0.3,
  split: 0.0, lipHeight: 2.5, lipThickness: 0.9, lipGap: 0.15,
  snapRadius: 0.4, snapLength: 8, snapCount: 2, pryNotch: 1,
  textLid: 1, textBase: 1, textSize: 7, textDepth: 0.6, textShift: 0, textFlip: 0,
  capOn: 1, capWall: 1.0, capGap: 0.15, capOverlap: 7, capTip: 1.0, capSnap: 0.4, capSlot: 6,
  wings: 1, wingsOn: 0, wingSpan: 18, wingAngle: 18, wingPos: 0.66, wingHeight: 0, wingThickness: 7, wingCurl: 1,
};

export function buildCase(W, p, word = null) {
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
  const s = Math.max(-cz + 0.5, Math.min(cz - 0.5, p.split));   // split plane Z

  const rrect = (x0, x1, y, r) => {
    r = Math.max(0.01, Math.min(r, (x1 - x0) / 2 - 0.01, y - 0.01));
    return k(k(k(CrossSection.square([x1 - x0 - 2 * r, 2 * y - 2 * r], true)).offset(r, 'Round', 2, Q)).translate([(x0 + x1) / 2, 0]));
  };
  const prism = (cs, z0, z1) => k(k(Manifold.extrude(cs, z1 - z0)).translate([0, 0, z0]));
  const box = (x0, x1, y0, y1, z0, z1) => k(k(Manifold.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
  const halfSpace = (above, z) => box(-200, 200, -200, 200, above ? z : -200, above ? 200 : z);

  // Fully rounded outer block: hull of eight corner spheres
  const r = Math.max(0.2, Math.min(p.corner, oy - 0.1, oz - 0.1, (ox1 - ox0) / 2 - 0.1));
  const corners = [];
  for (const x of [ox0 + r, ox1 - r]) for (const y of [-oy + r, oy - r]) for (const z of [-oz + r, oz - r])
    corners.push(k(k(Manifold.sphere(r, Q)).translate([x, y, z])));
  const outer = k(Manifold.hull(corners));

  // With the cap on, the front of the body steps in to a neck: the cap slides over it and sits flush.
  const inset = p.capOn ? p.capWall + p.capGap : 0, xNeck = ox0 + p.capOverlap;
  const rn = Math.max(0.3, r - inset), nyc = oy - inset - rn, nzc = oz - inset - rn;
  let body = outer;
  if (p.capOn) {
    const sp = [];
    for (const x of [ox0 + rn, ox1 - rn]) for (const y of [-nyc, nyc]) for (const z of [-nzc, nzc]) sp.push(k(k(Manifold.sphere(rn, Q)).translate([x, y, z])));
    const neck = k(k(Manifold.hull(sp)).intersect(box(-200, xNeck, -200, 200, -200, 200)));
    body = k(Manifold.union([k(outer.intersect(box(xNeck, 200, -200, 200, -200, 200))), neck]));
  }

  const cavity = prism(rrect(cx0, cx1, cy, 1.5), -cz, cz);
  const slot = box(ox0 - 2, cx0 + 0.5, -(D.plugWidth / 2 + p.plugGap), D.plugWidth / 2 + p.plugGap,
    -(D.plugHeight / 2 + p.plugGap), D.plugHeight / 2 + p.plugGap);

  // Lip on the base (sides and rear only; the front wall is a plain butt joint so it can stay thin)
  const behindFront = box(p.capOn ? xNeck + 0.5 : cx0, 200, -200, 200, -200, 200);   // lip stays clear of the neck
  const lipTop = s + p.lipHeight;
  const lipCs = k(rrect(cx0 - p.lipThickness, cx1 + p.lipThickness, cy + p.lipThickness, 1.5 + p.lipThickness).subtract(rrect(cx0, cx1, cy, 1.5)));
  const lip = k(prism(lipCs, s - 0.01, lipTop).intersect(behindFront));
  const recess = k(prism(rrect(cx0 - p.lipThickness - p.lipGap, cx1 + p.lipThickness + p.lipGap, cy + p.lipThickness + p.lipGap, 1.5 + p.lipThickness + p.lipGap),
    s - 0.01, lipTop + p.lipGap).intersect(behindFront));

  // Snap bumps on the outside of the lip, matching grooves in the lid
  const capsule = (x, y, z, len, rad) => k(Manifold.hull([
    k(k(Manifold.sphere(rad, 24)).translate([x - len / 2, y, z])),
    k(k(Manifold.sphere(rad, 24)).translate([x + len / 2, y, z]))]));
  const bumps = [], grooves = [];
  const n = Math.round(p.snapCount), zSnap = s + p.lipHeight * 0.5, yLip = cy + p.lipThickness;
  for (let i = 0; i < (p.snapRadius > 0 ? n : 0); i++) {
    const x = cx0 + (cx1 - cx0) * (i + 1) / (n + 1);
    for (const sg of [1, -1]) {
      bumps.push(capsule(x, sg * yLip, zSnap, p.snapLength, p.snapRadius));
      grooves.push(capsule(x, sg * yLip, zSnap, p.snapLength + 0.4, p.snapRadius + p.lipGap + 0.05));
    }
  }

  // Wings: full pillows centred on wingHeight. They belong to one part; where a wing rises into the
  // other part's half it stops just short of that part's outer surface, so the lid still lifts straight off.
  const wingParts = { base: [], lid: [] };
  if (p.wings) {
    const onLid = !!p.wingsOn;
    const right = buildWing(W, k, p);
    const g = 0.25, rg = r + g, grow = [];
    for (const x of [ox0 + r, ox1 - r]) for (const y of [-oy + r, oy - r]) for (const z of [-oz + r, oz - r])
      grow.push(k(k(Manifold.sphere(rg, Q)).translate([x, y, z])));
    const keepOut = k(k(Manifold.hull(grow)).intersect(halfSpace(!onLid, s)));
    for (const sg of [1, -1]) {
      let w = k(right.rotate([0, 0, -p.wingAngle]));                 // sweep tips towards the rear
      w = k(w.translate([ox0 + (ox1 - ox0) * p.wingPos, oy - 2.5, p.wingHeight]));
      if (sg < 0) w = k(w.mirror([0, 1, 0]));
      wingParts[onLid ? 'lid' : 'base'].push(k(w.subtract(keepOut)));
    }
  }

  let base = k(body.intersect(halfSpace(false, s)));
  base = k(Manifold.union([base, lip, ...bumps, ...wingParts.base]));
  base = k(k(base.subtract(cavity)).subtract(slot));

  let lid = k(body.intersect(halfSpace(true, s)));
  if (wingParts.lid.length) lid = k(Manifold.union([lid, ...wingParts.lid]));
  lid = k(k(k(lid.subtract(recess)).subtract(cavity)).subtract(slot));
  if (grooves.length) lid = k(lid.subtract(k(Manifold.union(grooves))));
  if (p.pryNotch) lid = k(lid.subtract(box(ox1 - 0.8, ox1 + 5, -3, 3, s - 0.01, s + 1.2)));

  // Debossed word on the lid top and the base bottom
  let textFits = true, textBounds = null;
  if (word && (p.textLid || p.textBase) && p.textSize > 0 && p.textDepth > 0) {
    let polys = word.polygons;
    const area = polys.reduce((a, poly) => a + poly.reduce((s2, q, i) => { const r2 = poly[(i + 1) % poly.length]; return s2 + q[0] * r2[1] - r2[0] * q[1]; }, 0), 0);
    if (area < 0) polys = polys.map(poly => poly.slice().reverse());      // the Positive fill rule wants outer contours CCW
    const [bx0, by0, bx1, by1] = word.bounds, h = p.textSize;
    let cs = k(new CrossSection(polys));
    cs = k(k(k(cs.translate([-(bx0 + bx1) / 2, -(by0 + by1) / 2])).scale(h)).rotate(p.textFlip ? 180 : 0));
    const tx = (ox0 + ox1) / 2 + p.textShift;
    cs = k(cs.translate([tx, 0]));
    const tb = cs.bounds(); textBounds = tb;
    // Flat area of the top/bottom faces (inside the rounded edges)
    textFits = tb.min[0] >= ox0 + r && tb.max[0] <= ox1 - r && tb.min[1] >= -oy + r && tb.max[1] <= oy - r;
    if (p.textLid) lid = k(lid.subtract(prism(cs, oz - p.textDepth, oz + 1)));
    if (p.textBase) base = k(base.subtract(prism(k(cs.mirror([0, 1])), -oz - 1, -oz + p.textDepth)));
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
        const slot = bar(sg * yN, p.capSnap + 0.05);
        base = k(base.subtract(slot)); lid = k(lid.subtract(slot));
        cap = k(Manifold.union([cap, k(bar(sg * (yN + g), p.capSnap).intersect(capOut))]));
      }
    }
    capInfo = { capLength: xEnd + p.capTip + cw, capBack: xNeck, capOuter: [2 * oy, 2 * oz],
      neckSide: p.wall - inset, neckTop: p.floor - inset,
      bodyBehindCap: ox1 - xNeck, textUnderCap: !!(textBounds && textBounds.min[0] < xNeck) };
  }

  const info = {
    ...capInfo,
    textFits, textLeft: p.floor - p.textDepth,
    outer: [ox1 - ox0, 2 * oy, 2 * oz],
    plugExposed: ox0,
    baseHeight: s + oz, lidHeight: oz - s,
    lidWallAtLip: p.wall - p.lipThickness - p.lipGap,
    lipClearsCeiling: lipTop + p.lipGap <= cz - 0.01,
    splitClamped: s !== p.split,
  };
  // Collapse the sub-micron sliver edges booleans leave behind, so slicers that weld nearby
  // vertices still see a closed mesh. 0.01 mm is far below any printer's resolution.
  base = k(base.simplify(0.01)); lid = k(lid.simplify(0.01)); if (cap) cap = k(cap.simplify(0.01));
  for (const o of junk) if (o !== base && o !== lid && o !== cap) o.delete();
  return { base, lid, cap, info };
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
