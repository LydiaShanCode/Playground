// Ornaments, modelled after the reference photos.
//
// Every ornament is built around the origin with a body radius of about 1.
// userData.top says how high its hanging loop sits above the centre.

import * as THREE from "three";
import { rng } from "./tree.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const cache = new Map();
const once = (key, make) => cache.get(key) ?? cache.set(key, make()).get(key);

// ---------------------------------------------------------------- textures
function canvasTexture(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (repeat) t.repeat.set(...repeat);
  return t;
}

// Glitter: a normal map where every fleck points its own way, so flecks flash
// one at a time as the ornament turns.
const flecks = (rx, ry, strength = 0.75) => once(`flecks${rx}${strength}`, () => {
  const n = 256, d = new Uint8Array(n * n * 4), r = rng(3);
  for (let i = 0; i < n * n; i++) {
    const a = r() * TAU, k = Math.pow(r(), 0.7) * strength;
    d.set([127 + 127 * Math.cos(a) * k, 127 + 127 * Math.sin(a) * k, 127 + 127 * Math.sqrt(1 - k * k), 255], i * 4);
  }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
});

// Old silvering: soft blotches and tiny pinholes, like mercury glass.
const tarnish = () => once("tarnish", () => canvasTexture(1024, 512, (x, w, h) => {
  const r = rng(8); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 340; i++) {
    const X = r() * w, Y = r() * h, R = 6 + r() * r() * 60, g = x.createRadialGradient(X, Y, 0, X, Y, R);
    g.addColorStop(0, `rgba(${150 + r() * 60},${140 + r() * 40},${90 + r() * 40},${0.10 + r() * 0.30})`); g.addColorStop(1, "rgba(160,150,110,0)");
    x.fillStyle = g; x.fillRect(X - R, Y - R, R * 2, R * 2);
  }
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(120,96,50,${r() * 0.6})`; x.beginPath(); x.arc(r() * w, r() * h, r() * 1.9, 0, TAU); x.fill(); }
}));

const swirl = () => once("swirl", () => canvasTexture(512, 256, (x, w, h) => {
  const r = rng(31); x.fillStyle = "#808080"; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { const X = r() * w, Y = r() * h, R = 30 + r() * 90, v = r() * 255 | 0; for (const dx of [-w, 0, w]) { const g = x.createRadialGradient(X + dx, Y, 0, X + dx, Y, R); g.addColorStop(0, `rgba(${v},${v},${v},.6)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); x.fillStyle = g; x.fillRect(X + dx - R, Y - R, R * 2, R * 2); } }
}, { srgb: false }));

// ---------------------------------------------------------------- materials
const P = (o) => new THREE.MeshPhysicalMaterial(o);
export const finish = {
  // Pearl is a soft base under a clear skin, with a faint rainbow in between.
  pearl: (c) => once("pearl" + c, () => P({ color: c, roughness: 0.36, metalness: 0.18, clearcoat: 1, clearcoatRoughness: 0.13, iridescence: 0.55, iridescenceIOR: 1.45, iridescenceThicknessMinimum: 260, iridescenceThicknessMaximum: 260, envMapIntensity: 0.95 })),
  mirror: (c, rough = 0.045) => once("mirror" + c + rough, () => P({ color: c, metalness: 1, roughness: rough, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.25 })),
  mercury: (c) => once("mercury" + c, () => P({ color: c, map: tarnish(), metalness: 1, roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 1.2 })),
  glitter: (c, map) => once("glitter" + c + (map ? "m" : ""), () => P({ color: c, map: map ?? null, metalness: 0.75, roughness: 0.32, normalMap: flecks(5, 2.5), normalScale: new THREE.Vector2(1, 1), clearcoat: 0.25, clearcoatRoughness: 0.3, envMapIntensity: 1.5 })),
  // Soap-film glass: almost clear, with the film's thickness swirling the colours.
  bubble: (c) => once("bubble" + c, () => P({ color: c, metalness: 0.25, roughness: 0.06, transparent: true, opacity: 0.5, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 620, iridescenceThicknessMap: swirl(), envMapIntensity: 1.7, emissive: c, emissiveIntensity: 0.10 })),
  gold: (rough = 0.24) => once("gold" + rough, () => P({ color: "#d9a94e", metalness: 1, roughness: rough, envMapIntensity: 1.2 })),
  silver: () => once("silver", () => P({ color: "#d8d6d0", metalness: 1, roughness: 0.2, envMapIntensity: 1.2 })),
  velvet: (c, sheen) => once("velvet" + c, () => P({ color: c, roughness: 1, sheen: 1, sheenRoughness: 0.38, sheenColor: new THREE.Color(sheen), side: THREE.DoubleSide, envMapIntensity: 0.5 })),
  cloth: (c) => once("cloth" + c, () => P({ color: c, roughness: 0.85, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color("#fff0ea"), side: THREE.DoubleSide, envMapIntensity: 0.7, vertexColors: true })),
  gloss: (c) => once("gloss" + c, () => P({ color: c, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 })),
  matte: (c) => once("matte" + c, () => P({ color: c, roughness: 0.75 })),
};

function mesh(g, m, p) { const o = new THREE.Mesh(g, m); if (p) o.position.copy(p); o.castShadow = o.receiveShadow = true; return o; }
export const lathe = (pts, seg = 64) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(pts.length * 8), seg);

// The little crimped metal crown and wire loop.
export function cap(o, y, metal = finish.gold(), s = 1) {
  const g = once("cap", () => {
    const shape = new THREE.CylinderGeometry(0.2, 0.23, 0.2, 40, 3, true), a = shape.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const ang = Math.atan2(a.getZ(i), a.getX(i)), k = 1 + 0.045 * Math.cos(ang * 14);
      const low = a.getY(i) < -0.05 ? 1.1 : 1; a.setX(i, a.getX(i) * k * low); a.setZ(i, a.getZ(i) * k * low);
    }
    shape.computeVertexNormals(); return shape;
  });
  const c = new THREE.Group();
  c.add(mesh(g, metal), mesh(new THREE.CircleGeometry(0.205, 32).rotateX(-Math.PI / 2), metal, V(0, 0.1, 0)), mesh(new THREE.TorusGeometry(0.105, 0.018, 8, 28), metal, V(0, 0.2, 0)));
  c.scale.setScalar(s); c.position.y = y + 0.06 * s; o.add(c);
  o.userData.top = y + 0.34 * s;
}

// A faceted stone. Two shells: the back faces are seen through the front ones,
// which is what makes a gem look deep instead of painted.
export function gem(geo, color, deep) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.computeVertexNormals();
  const o = new THREE.Group();
  const inner = P({ color: deep, metalness: 0.9, roughness: 0.12, flatShading: true, side: THREE.BackSide, envMapIntensity: 1.6, emissive: color, emissiveIntensity: 0.10 });
  const outer = P({ color, metalness: 0.15, roughness: 0.03, flatShading: true, transparent: true, opacity: 0.5, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8, depthWrite: true });
  const a = mesh(g, inner), b = mesh(g, outer); a.renderOrder = 1; b.renderOrder = 2; b.castShadow = false;
  o.add(a, b); return o;
}

export function ribbon(curve, width, segs, axis, twist = 0) {
  // A flat strip swept along a curve, with a soft crown across its width.
  const pos = [], uv = [], idx = [], W = 6;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, p = curve.getPoint(t), tan = curve.getTangent(t);
    const w = axis.clone().addScaledVector(tan, -axis.dot(tan)).normalize().applyAxisAngle(tan, twist * t), n = V().crossVectors(tan, w).normalize();
    const half = typeof width === "function" ? width(t) / 2 : width / 2;
    for (let j = 0; j <= W; j++) {
      const s = j / W * 2 - 1, q = p.clone().addScaledVector(w, s * half).addScaledVector(n, (1 - s * s) * half * 0.18);
      pos.push(q.x, q.y, q.z); uv.push(j / W, t);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < W; j++) { const a = i * (W + 1) + j, b = a + W + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const ball = () => once("ball", () => new THREE.SphereGeometry(1, 64, 40));
const small = () => once("small", () => new THREE.SphereGeometry(1, 24, 16));

// ---------------------------------------------------------------- the ornaments
export const MAKERS = {
  pearl(o, { color = "#f0b9b6" } = {}) { o.add(mesh(ball(), finish.pearl(color))); cap(o, 1); },
  bubble(o, { color = "#f6dcec" } = {}) { o.add(mesh(ball(), finish.bubble(color))); o.children[0].castShadow = false; cap(o, 1, finish.silver()); },
  mirror(o, { color = "#1d2f86" } = {}) { o.add(mesh(ball(), finish.mirror(color))); cap(o, 1); },
  mercury(o, { color = "#b9cfb6" } = {}) { o.add(mesh(ball(), finish.mercury(color))); cap(o, 1); },
  glitter(o, { color = "#b8346d" } = {}) { o.add(mesh(ball(), finish.glitter(color))); cap(o, 1); },
  ocean(o) {
    // deep blue into green, packed with gold flecks
    const map = once("oceanmap", () => canvasTexture(1024, 512, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h), r = rng(5);
      g.addColorStop(0, "#174a66"); g.addColorStop(0.5, "#10607f"); g.addColorStop(0.72, "#137a72"); g.addColorStop(1, "#2f8a55");
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 5200; i++) { x.fillStyle = ["#e6c98a", "#9fe0dc", "#0b2f4a", "#c79a55"][i % 4]; x.globalAlpha = r() * 0.8; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    }));
    o.add(mesh(ball(), finish.glitter("#ffffff", map))); cap(o, 1);
  },
  amber(o) {
    const g = new THREE.LatheGeometry([[0, -1.28], [0.62, -0.62], [0.95, -0.05], [0.95, 0.12], [0.62, 0.66], [0.2, 0.98]].map(([x, y]) => new THREE.Vector2(x, y)), 11);
    o.add(gem(g, "#e08a1c", "#a34a08")); cap(o, 0.96);
  },
  garnet(o) { o.add(gem(new THREE.DodecahedronGeometry(1.02), "#8a1420", "#3f0509")); cap(o, 0.9, finish.gold(), 0.8); },
  quartz(o) {
    const g = new THREE.IcosahedronGeometry(1, 1), a = g.attributes.position, seen = new Map(), r = rng(21);
    for (let i = 0; i < a.count; i++) {
      const k = [a.getX(i), a.getY(i), a.getZ(i)].map((v) => v.toFixed(3)).join();
      if (!seen.has(k)) seen.set(k, 0.82 + r() * 0.28);
      const s = seen.get(k); a.setXYZ(i, a.getX(i) * s, a.getY(i) * s * 1.1, a.getZ(i) * s);
    }
    const s = gem(g, "#f3c9c4", "#d9a3a8");
    s.children[1].material.iridescence = 1; s.children[1].material.iridescenceIOR = 1.8; s.children[1].material.opacity = 0.62;
    o.add(s); cap(o, 0.98, finish.gold(), 0.8);
  },
  cluster(o, { color = "#f4e3d0" } = {}) {
    // baroque pearls: slightly squashed, crowded together
    const r = rng(14), placed = [];
    for (let tries = 0; tries < 900 && placed.length < 30; tries++) {
      const R = 0.24 + r() * 0.2, p = V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize().multiplyScalar(0.72 + r() * 0.14);
      if (placed.some((q) => q.p.distanceTo(p) < (q.R + R) * 0.84)) continue;
      placed.push({ p, R });
      const m = mesh(small(), finish.pearl(r() < 0.72 ? color : "#f0cdbf"), p); m.scale.set(R * (0.9 + r() * 0.3), R * (0.9 + r() * 0.25), R); m.rotation.set(r() * 3, r() * 3, 0); o.add(m);
    }
    for (let i = 0; i < 26; i++) { const p = V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize().multiplyScalar(0.92); const m = mesh(small(), finish.gold(), p); m.scale.setScalar(0.055); o.add(m); }
    cap(o, 0.98, finish.gold(), 0.7);
  },
  finial(o) {
    // three blown bulbs from one lathe profile, silvered inside, banded in glitter
    const pts = [[0.001, -1.75], [0.07, -1.5], [0.17, -1.28], [0.46, -1.08], [0.52, -0.86], [0.3, -0.64], [0.42, -0.54], [0.72, -0.28], [0.78, 0], [0.7, 0.3], [0.36, 0.52], [0.32, 0.6], [0.5, 0.78], [0.5, 1], [0.26, 1.2], [0.2, 1.28]];
    const map = once("finialmap", () => canvasTexture(8, 1024, (x, w, h) => {
      const g = x.createLinearGradient(0, h, 0, 0);
      for (const [s, c] of [[0, "#d9578f"], [0.31, "#e0709f"], [0.38, "#cfe0cf"], [0.45, "#a9c7b4"], [0.62, "#b8d3c0"], [0.67, "#e58bb0"], [1, "#d34e88"]]) g.addColorStop(s, c);
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    }));
    o.add(mesh(lathe(pts), once("finialmat", () => P({ map, metalness: 1, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.3 }))));
    for (const [y, R] of [[-0.6, 0.33], [0.56, 0.35], [-0.16, 0.765], [0.16, 0.765]]) o.add(mesh(new THREE.TorusGeometry(R, 0.018, 8, 60).rotateX(Math.PI / 2), finish.glitter("#e9d28c"), V(0, y, 0)));
    cap(o, 1.28, finish.silver(), 0.95);
  },
  rhinestone(o) {
    o.add(mesh(ball(), finish.mirror("#b9aeb6", 0.35)));
    const n = 620, g = new THREE.OctahedronGeometry(0.066).scale(1, 0.7, 1), m = new THREE.InstancedMesh(g, P({ color: "#f3e9ee", metalness: 0.85, roughness: 0.08, flatShading: true, iridescence: 1, envMapIntensity: 1.7 }), n), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, s = Math.sqrt(1 - y * y), p = V(Math.cos(a) * s, y, Math.sin(a) * s); m.setMatrixAt(i, M.compose(p, q.setFromUnitVectors(V(0, 1, 0), p), V(1, 1, 1))); }
    o.add(m); cap(o, 1, finish.silver());
  },
  rose(o, { color = "#f0a9a4" } = {}) {
    // Petals on a golden-angle spiral. Each one is a cupped sheet: tight and
    // upright in the middle, leaning further out with every turn.
    const mat = finish.cloth(color), N = 26, S = 12;
    for (let k = 0; k < N; k++) {
      const f = k / (N - 1), pos = [], col = [], idx = [], a0 = k * 2.39996;
      const lean = 0.05 + f * 1.12, tall = 0.42 + f * 0.40, half = 0.24 + f * 0.36, from = 0.05 + f * 0.20, y0 = -0.10 - f * 0.12;
      const ca = Math.cos(a0), sa = Math.sin(a0);
      for (let i = 0; i <= S; i++) for (let j = 0; j <= S; j++) {
        const u = i / S * 2 - 1, v = j / S;
        const w = half * Math.pow(Math.sin(Math.PI * (0.16 + 0.60 * v)), 0.7);     // narrow foot, broad shoulders
        const vv = v * (1 - 0.13 * u * u);
        const tilt = lean * (0.35 + 0.65 * vv), curl = Math.max(0, vv - 0.72) * (0.5 + f * 1.1);
        const x = u * w, cup = (1 - f * 0.55) * x * x * 1.5;                       // sides wrap round the bud
        const out = from + tall * vv * Math.sin(tilt) + curl * 0.55 - cup, up = y0 + tall * vv * Math.cos(tilt) - curl * curl * 1.1 + 0.02 * Math.sin(u * 4 + k) * v * f;
        pos.push(ca * out - sa * x, up, sa * out + ca * x);
        const s = 0.42 + 0.58 * Math.pow(v, 0.8);
        col.push(s * 1.05, s * (0.72 + 0.28 * v), s * (0.72 + 0.26 * v));
      }
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) { const p = i * (S + 1) + j; idx.push(p, p + 1, p + S + 1, p + 1, p + S + 2, p + S + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      o.add(mesh(g, mat));
    }
    for (const c of o.children) c.rotation.x = 1.25; // face outward
    o.userData.top = 0.6; o.userData.nestle = true;
  },
  bow(o, { color = "#a81a45", sheen = "#ff9dbb" } = {}) {
    const m = finish.velvet(color, sheen), Z = V(0, 0.15, 1);
    for (const s of [-1, 1]) {
      const loop = new THREE.CatmullRomCurve3([V(0, 0, 0), V(s * 0.45, 0.34, 0.16), V(s * 1.05, 0.52, 0.12), V(s * 1.28, 0.2, 0), V(s * 0.98, -0.1, -0.1), V(s * 0.42, -0.06, -0.08), V(0, 0, 0)]);
      o.add(mesh(ribbon(loop, (t) => 0.26 + 0.34 * Math.sin(Math.PI * t), 60, Z), m));
      const tail = new THREE.CatmullRomCurve3([V(0, 0, 0.02), V(s * 0.2, -0.42, 0.14), V(s * 0.42, -0.9, 0.05), V(s * 0.7, -1.5, 0.16)]);
      o.add(mesh(ribbon(tail, (t) => 0.24 + 0.26 * t, 40, V(1, 0, 0.1), s * 0.35), m));
    }
    const knot = mesh(ball(), m, V(0, 0, 0.08)); knot.scale.set(0.2, 0.23, 0.17); o.add(knot);
    o.userData.top = 0.25; o.userData.nestle = true;
  },
  star(o) {
    // thousands of metal threads combed from the centre to five points
    const r = rng(9), n = 2600, g = new THREE.BoxGeometry(0.011, 1, 0.004).translate(0, 0.5, 0);
    const mat = P({ color: "#c9a860", metalness: 1, roughness: 0.2, envMapIntensity: 1.7 });
    const m = new THREE.InstancedMesh(g, mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    const edge = (a) => { const k = ((a / TAU * 5) % 1 + 1) % 1, d = Math.abs(k - 0.5) * 2; // d=1 at points
      const A = V(0, 1.3, 0), B = V(Math.sin(TAU / 10) * 0.56, Math.cos(TAU / 10) * 0.56, 0), th = (1 - d) * TAU / 10;
      const dx = Math.sin(th), dy = Math.cos(th), ex = B.x - A.x, ey = B.y - A.y; return (A.x * ey - A.y * ex) / (dx * ey - dy * ex); };
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, k = ((a / TAU * 5) % 1 + 1) % 1, d = Math.abs(k - 0.5) * 2, point = Math.round(a / TAU * 5) / 5 * TAU;
      const face = r() < 0.72 ? 1 : -1, ridge = 0.17 * face, R = edge(a), start = Math.pow(r(), 1.3) * 0.72;
      // threads start along the raised ridge of each arm and sweep to its edge
      const p0 = V(Math.sin(point) * R * start * 0.9, Math.cos(point) * R * start * 0.9, ridge * (1 - start) + 0.03 * face), p1 = V(Math.sin(a) * R, Math.cos(a) * R, 0.02 * face).multiplyScalar(0.94 + r() * 0.1);
      const v = p1.sub(p0), L = v.length(); m.setMatrixAt(i, M.compose(p0, q.setFromUnitVectors(V(0, 1, 0), v.normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), r() * 0.9)), V(1, L, 1)));
      m.setColorAt(i, new THREE.Color().setScalar(0.45 + r() * 0.75 * (0.6 + 0.4 * d)));
    }
    m.castShadow = true; o.add(m);
    const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, R = i % 2 ? 0.5 : 1.22; s[i ? "lineTo" : "moveTo"](Math.sin(a) * R, Math.cos(a) * R); }
    o.add(mesh(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015), finish.gold(0.5)));
    o.userData.top = 1.3; o.userData.topper = true;
  },
  snowflake(o) {
    const wire = finish.silver();
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * TAU, d = V(Math.sin(a), Math.cos(a), 0);
      o.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6).translate(0, 0.5, 0).rotateZ(-a), wire));
      for (let i = 0; i < 6; i++) { const m = mesh(small(), finish.pearl("#e9e6df"), d.clone().multiplyScalar(0.24 + i * 0.155)); m.scale.setScalar(0.082 - Math.abs(i - 2) * 0.006); o.add(m); }
      const loop = new THREE.EllipseCurve(0, 0.42, 0.13, 0.3, 0, TAU).getPoints(40).map((p) => V(p.x, p.y, 0).applyAxisAngle(V(0, 0, 1), -a - TAU / 12));
      o.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop, true), 48, 0.009, 5, true), wire));
    }
    const c = mesh(small(), finish.pearl("#f4efe6")); c.scale.setScalar(0.13); o.add(c); o.userData.top = 1.12;
  },
  candycane(o) {
    const c = new THREE.CurvePath(); c.add(new THREE.LineCurve3(V(0.32, -1.35, 0), V(0.32, 0.55, 0)));
    c.add(new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => V(Math.cos(i / 11 * Math.PI * 1.12) * 0.42 - 0.1, 0.55 + Math.sin(i / 11 * Math.PI * 1.12) * 0.42, 0))));
    const map = once("cane", () => canvasTexture(128, 128, (x, w) => { x.fillStyle = "#fbf3ec"; x.fillRect(0, 0, w, w); x.lineCap = "butt"; for (const [off, lw, col] of [[0, 34, "#c22e48"], [44, 6, "#e59aa3"]]) { x.strokeStyle = col; x.lineWidth = lw; for (let k = -2; k < 3; k++) { x.beginPath(); x.moveTo(-w + off + k * w, -w * 0.5 - w * 0.5); x.lineTo(w + off + k * w, w); x.stroke(); } } }, { repeat: [5, 1] }));
    o.add(mesh(new THREE.TubeGeometry(c, 120, 0.135, 20), once("canemat", () => P({ map, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }))));
    for (const p of [c.getPoint(0), c.getPoint(1)]) { const m = mesh(small(), finish.gloss("#fbf3ec"), p); m.scale.setScalar(0.135); o.add(m); }
    o.userData.top = 0.98;
  },
  cupcake(o) {
    const g = new THREE.CylinderGeometry(0.72, 0.5, 0.78, 96, 1), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const k = 1 + 0.045 * Math.cos(Math.atan2(a.getZ(i), a.getX(i)) * 24); a.setX(i, a.getX(i) * k); a.setZ(i, a.getZ(i) * k); }
    g.computeVertexNormals(); o.add(mesh(g, finish.glitter("#c33a5c"), V(0, -0.55, 0)));
    const icing = finish.matte("#f7e2dc"), pts = []; for (let i = 0; i <= 150; i++) { const t = i / 150; pts.push(V(Math.cos(t * TAU * 3.4) * 0.62 * (1 - t), -0.12 + t * 0.86, Math.sin(t * TAU * 3.4) * 0.62 * (1 - t))); }
    o.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 180, 0.2, 14), icing));
    const base = mesh(ball(), icing, V(0, -0.06, 0)); base.scale.set(0.66, 0.42, 0.66); o.add(base);
    const r = rng(4); for (let i = 0; i < 46; i++) { const t = r(), an = r() * TAU, s = mesh(new THREE.CapsuleGeometry(0.018, 0.07, 3, 6), finish.gloss(["#d0506f", "#a9c7b4", "#d9a94e", "#fff"][i % 4]), V(Math.cos(an) * (0.82 - t * 0.62), -0.02 + t * 0.66, Math.sin(an) * (0.82 - t * 0.62))); s.rotation.set(r() * 3, r() * 3, r() * 3); o.add(s); }
    const ch = mesh(small(), finish.gloss("#b51f3c"), V(0, 0.92, 0)); ch.scale.setScalar(0.16); o.add(ch); o.userData.top = 1.14;
  },
  donut(o) {
    o.add(mesh(new THREE.TorusGeometry(0.62, 0.36, 28, 72), finish.matte("#c98f58")));
    const g = new THREE.TorusGeometry(0.62, 0.385, 28, 120), a = g.attributes.position; // icing: keep the front, wavy edge
    for (let i = 0; i < a.count; i++) { const an = Math.atan2(a.getY(i), a.getX(i)), lim = -0.02 + 0.07 * Math.sin(an * 7) + 0.04 * Math.sin(an * 11 + 1); if (a.getZ(i) < lim) a.setXYZ(i, a.getX(i) * 0.985, a.getY(i) * 0.985, Math.max(a.getZ(i), lim - 0.06) - 0.01); }
    g.computeVertexNormals(); o.add(mesh(g, finish.gloss("#ee9fae")));
    const r = rng(12); for (let i = 0; i < 70; i++) { const an = r() * TAU, b = 0.25 + r() * 2.6, R = 0.62 + Math.cos(b) * 0.39, s = mesh(new THREE.CapsuleGeometry(0.02, 0.09, 3, 6), finish.gloss(["#fff4ec", "#c2355b", "#a9c7b4", "#e2b04a"][i % 4]), V(Math.cos(an) * R, Math.sin(an) * R, Math.sin(b) * 0.39)); s.rotation.set(0, 0, r() * 3); o.add(s); }
    o.userData.top = 1.02;
  },
  teardrop(o) { o.add(mesh(lathe([[0.001, -1.7], [0.1, -1.35], [0.42, -0.7], [0.62, -0.05], [0.55, 0.55], [0.28, 0.95], [0.17, 1.08]], 72), finish.pearl("#f2ece4"))); cap(o, 1.08, finish.silver(), 0.8); },
};

export const NAMES = {
  pearl: "Pearl", bubble: "Soap bubble", mirror: "Mirror glass", mercury: "Mercury glass", ocean: "Ocean glitter", glitter: "Glitter", amber: "Amber gem", garnet: "Garnet", quartz: "Rose quartz",
  cluster: "Pearl cluster", finial: "Glass finial", rhinestone: "Rhinestone", rose: "Fabric rose", bow: "Velvet bow", star: "Tinsel star", snowflake: "Pearl snowflake", candycane: "Candy cane", cupcake: "Cupcake", donut: "Donut", teardrop: "Teardrop",
};

export function makeOrnament(type, options) {
  const key = type + JSON.stringify(options ?? {});
  const proto = once("orn" + key, () => { const o = new THREE.Group(); o.userData = { type, top: 1 }; MAKERS[type](o, options); return o; });
  return proto.clone();   // clones share geometry and materials, so copies are cheap
}
