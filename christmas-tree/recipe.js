// Recipe -> 3D ornament.
//
// Claude looks at a photo and writes a recipe: a short list of parts, each with
// a shape, size, place, colour and finish. This file builds it. Parts marked
// "soft" are melted into each other with an SDF, so a snowman's head flows into
// its body like clay instead of being two balls that intersect.

import * as THREE from "three";
import { finish, cap, gem, lathe, ribbon, MAKERS } from "./ornaments.js";

export const SHAPES = ["sphere", "box", "cylinder", "cone", "capsule", "torus", "star", "heart", "gem", "lathe", "bow", "rose"];
export const FINISHES = ["pearl", "mirror", "mercury", "glitter", "bubble", "gold", "silver", "velvet", "gloss", "matte"];

const num = (v, lo, hi, d) => Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d;
const vec = (v, lo, hi, d) => [0, 1, 2].map((i) => num(v?.[i], lo, hi, d));
const hex = (c) => /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : "#f3b3c4";

// Never trust the shape of data that came from outside: clamp every number.
export function clean(r) {
  const parts = (Array.isArray(r?.parts) ? r.parts : []).slice(0, 40).map((p) => ({
    shape: SHAPES.includes(p.shape) ? p.shape : "sphere", finish: FINISHES.includes(p.finish) ? p.finish : "gloss", color: hex(p.color),
    position: vec(p.position, -2, 2, 0), size: vec(p.size, 0.02, 3, 0.5), rotation: vec(p.rotation, -360, 360, 0), soft: !!p.soft,
    profile: Array.isArray(p.profile) ? p.profile.slice(0, 24).map((q) => [num(q?.[0], 0, 2, 0.2), num(q?.[1], -2, 2, 0)]) : [],
  }));
  if (!parts.length) parts.push({ shape: "sphere", finish: "pearl", color: "#f3b3c4", position: [0, 0, 0], size: [2, 2, 2], rotation: [0, 0, 0], soft: false, profile: [] });
  return { name: String(r?.name ?? "Ornament").slice(0, 40), weight: num(r?.weight, 0.1, 1, 0.4), cap: ["gold", "silver", "none"].includes(r?.cap) ? r.cap : "gold", parts };
}

const material = (f, c) => f === "gold" ? finish.gold() : f === "silver" ? finish.silver() : f === "velvet" ? finish.velvet(c, "#" + new THREE.Color(c).lerp(new THREE.Color("#ffffff"), 0.55).getHexString()) : finish[f](c);

function outline(points, depth) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: depth * 0.55, bevelEnabled: true, bevelThickness: depth * 0.22, bevelSize: 0.05, bevelSegments: 5, curveSegments: 24 });
  return g.translate(0, 0, -depth * 0.275);
}
const starPts = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2, R = i % 2 ? 0.21 : 0.46; return [Math.sin(a) * R, Math.cos(a) * R]; });
const heartPts = Array.from({ length: 48 }, (_, i) => { const t = i / 48 * Math.PI * 2; return [16 * Math.sin(t) ** 3 / 36, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) / 36]; });

// Unit-sized geometry (fits a 1x1x1 box), scaled to p.size afterwards.
function geometry(p) {
  switch (p.shape) {
    case "box": { const g = new THREE.BoxGeometry(1, 1, 1, 10, 10, 10), a = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); c.copy(v).clampScalar(-0.4, 0.4); v.sub(c).normalize().multiplyScalar(0.1).add(c); a.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; }
    case "cylinder": return new THREE.CylinderGeometry(0.5, 0.5, 1, 48);
    case "cone": return new THREE.ConeGeometry(0.5, 1, 48);
    case "capsule": return new THREE.CapsuleGeometry(0.25, 0.5, 12, 28);
    case "torus": return new THREE.TorusGeometry(0.38, 0.12, 20, 56);
    case "star": return outline(starPts, 0.5);
    case "heart": return outline(heartPts, 0.6);
    default: return new THREE.SphereGeometry(0.5, 48, 32);
  }
}

// ---------------------------------------------------------------- SDF clay
// A signed distance field answers one question for any point in space: how far
// is the nearest surface? (negative = inside). Two shapes melt together when
// you blend their answers with a smooth minimum instead of a hard one.
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

function partDistance(p) {
  const inv = new THREE.Matrix4().compose(new THREE.Vector3(...p.position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.rotation.map((d) => d * Math.PI / 180))), new THREE.Vector3(1, 1, 1)).invert();
  const v = new THREE.Vector3(), [sx, sy, sz] = p.size.map((s) => s / 2);
  return (x, y, z) => {
    v.set(x, y, z).applyMatrix4(inv);
    if (p.shape === "box") { const r = Math.min(sx, sy, sz) * 0.3, qx = Math.abs(v.x) - sx + r, qy = Math.abs(v.y) - sy + r, qz = Math.abs(v.z) - sz + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r; }
    if (p.shape === "torus") { const R = sx * 0.76, r = Math.max(0.03, sx * 0.24); return Math.hypot(Math.hypot(v.x, v.y) - R, v.z) - r; }
    if (p.shape === "cylinder" || p.shape === "capsule" || p.shape === "cone") {
      const r0 = Math.min(sx, sz), t = THREE.MathUtils.clamp((v.y + sy) / (2 * sy), 0, 1), r = p.shape === "cone" ? r0 * (1 - t * 0.92) : r0;
      const cap = p.shape === "capsule" ? Math.min(r0, sy) : 0.03, y = THREE.MathUtils.clamp(v.y, -sy + cap, sy - cap);
      return p.shape === "capsule" ? Math.hypot(v.x, v.y - y, v.z) - r0 : Math.max(Math.hypot(v.x, v.z) - r, Math.abs(v.y) - sy);
    }
    const k0 = Math.hypot(v.x / sx, v.y / sy, v.z / sz), k1 = Math.hypot(v.x / (sx * sx), v.y / (sy * sy), v.z / (sz * sz));
    return k1 < 1e-6 ? -Math.min(sx, sy, sz) : k0 * (k0 - 1) / k1;
  };
}

// Surface nets: sample the field on a grid, drop one vertex in every cell the
// surface passes through, and join neighbours. Smooth, and only ~40 lines.
function melt(parts, k = 0.14) {
  const ds = parts.map(partDistance), box = new THREE.Box3();
  for (const p of parts) { const r = Math.hypot(...p.size) / 2 + 0.1; box.expandByPoint(new THREE.Vector3(...p.position).addScalar(r)); box.expandByPoint(new THREE.Vector3(...p.position).addScalar(-r)); }
  const span = box.getSize(new THREE.Vector3()), N = 60, h = Math.max(span.x, span.y, span.z) / N, n = [span.x, span.y, span.z].map((s) => Math.ceil(s / h) + 2);
  const at = (x, y, z) => { let d = 1e9; for (const f of ds) d = smin(d, f(x, y, z), k); return d; };
  const [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), id = (i, j, l) => i + nx * (j + ny * l);
  for (let l = 0; l < nz; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[id(i, j, l)] = at(box.min.x + i * h, box.min.y + j * h, box.min.z + l * h);
  const cell = new Int32Array(F.length).fill(-1), pos = [], col = [], idx = [], colors = parts.map((p) => new THREE.Color(p.color)), c = new THREE.Color();
  const E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let l = 0; l < nz - 1; l++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let x = 0, y = 0, z = 0, m = 0; const v = [];
    for (let a = 0; a < 8; a++) v[a] = F[id(i + (a & 1), j + (a >> 1 & 1), l + (a >> 2))];
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += (a & 1) + t * ((b & 1) - (a & 1)); y += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); z += (a >> 2) + t * ((b >> 2) - (a >> 2)); m++; }
    if (!m) continue;
    x = box.min.x + (i + x / m) * h; y = box.min.y + (j + y / m) * h; z = box.min.z + (l + z / m) * h;
    cell[id(i, j, l)] = pos.length / 3; pos.push(x, y, z);
    let tot = 0; c.setRGB(0, 0, 0); ds.forEach((f, q) => { const w = Math.exp(-f(x, y, z) * 34); tot += w; c.r += colors[q].r * w; c.g += colors[q].g * w; c.b += colors[q].b * w; }); col.push(c.r / tot, c.g / tot, c.b / tot);
  }
  const quad = (a, b, d, e, flip) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; flip ? idx.push(a, d, b, a, e, d) : idx.push(a, b, d, a, d, e); };
  for (let l = 1; l < nz - 1; l++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[id(i, j, l)] < 0;
    if (s !== F[id(i + 1, j, l)] < 0) quad(cell[id(i, j - 1, l - 1)], cell[id(i, j, l - 1)], cell[id(i, j, l)], cell[id(i, j - 1, l)], !s);
    if (s !== F[id(i, j + 1, l)] < 0) quad(cell[id(i - 1, j, l - 1)], cell[id(i - 1, j, l)], cell[id(i, j, l)], cell[id(i, j, l - 1)], !s);
    if (s !== F[id(i, j, l + 1)] < 0) quad(cell[id(i - 1, j - 1, l)], cell[id(i, j - 1, l)], cell[id(i, j, l)], cell[id(i - 1, j, l)], !s);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function buildRecipe(raw) {
  const r = clean(raw), inner = new THREE.Group(), o = new THREE.Group();
  const add = (g, m) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; inner.add(x); return x; };
  const place = (x, p) => { x.position.set(...p.position); x.rotation.set(...p.rotation.map((d) => d * Math.PI / 180)); };
  // clay: soft parts of the same finish melt together
  for (const f of FINISHES) {
    const soft = r.parts.filter((p) => p.soft && p.finish === f && !["star", "heart", "gem", "lathe", "bow", "rose"].includes(p.shape));
    if (soft.length < 2) { soft.forEach((p) => p.soft = false); continue; }
    const m = material(f, "#ffffff").clone(); m.vertexColors = true; if (f === "gold" || f === "silver") m.color.set("#ffffff");
    add(melt(soft), m);
  }
  for (const p of r.parts) {
    if (p.soft && !["star", "heart", "gem", "lathe", "bow", "rose"].includes(p.shape)) continue;
    let x;
    if (p.shape === "bow" || p.shape === "rose") { x = new THREE.Group(); MAKERS[p.shape](x, { color: p.color, sheen: "#ffe0ea" }); const s = Math.max(...p.size) / 2.4; inner.add(x); place(x, p); x.scale.setScalar(s); continue; }
    if (p.shape === "gem") { x = gem(new THREE.IcosahedronGeometry(0.5, 0), p.color, "#" + new THREE.Color(p.color).multiplyScalar(0.45).getHexString()); inner.add(x); }
    else if (p.shape === "lathe" && p.profile.length > 2) { const pts = p.profile.map(([a, b]) => [Math.max(0.001, a), b]).sort((a, b) => a[1] - b[1]); x = add(lathe(pts), material(p.finish, p.color)); place(x, p); continue; }
    else x = add(geometry(p), material(p.finish, p.color));
    place(x, p); x.scale.set(...p.size);
  }
  // centre it and make every recipe about the same size
  const b = new THREE.Box3().setFromObject(inner), size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3()), k = 2.2 / Math.max(size.x, size.y * 0.8, size.z, 0.01);
  inner.position.copy(mid).multiplyScalar(-k); inner.scale.setScalar(k); o.add(inner);
  const top = size.y * k / 2; o.userData = { top: top + 0.05, weight: r.weight, name: r.name };
  if (r.cap !== "none") cap(o, top - 0.03, r.cap === "gold" ? finish.gold() : finish.silver(), 0.85);
  return o;
}

// No helper running? Read the photo's colours and outline and make a simple
// ornament from them. Honest and quick, but it can't recognise what's in it.
export function recipeFromPixels(img) {
  const n = 64, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data, bg = [0, 0, 0]; let m = 0;
  for (let i = 0; i < n; i++) for (const p of [i, n * (n - 1) + i, i * n, i * n + n - 1]) { for (let k = 0; k < 3; k++) bg[k] += d[p * 4 + k]; m++; }
  bg.forEach((v, k) => bg[k] = v / m);
  const bins = new Map(); let x0 = n, x1 = 0, y0 = n, y1 = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = (j * n + i) * 4, [r, g, b] = [d[q], d[q + 1], d[q + 2]]; if (Math.hypot(r - bg[0], g - bg[1], b - bg[2]) < 60 || d[q + 3] < 40) continue;
    x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j);
    const key = (r >> 5) << 10 | (g >> 5) << 5 | b >> 5, e = bins.get(key) ?? [0, 0, 0, 0, 0]; const sat = Math.max(r, g, b) - Math.min(r, g, b); e[0] += r; e[1] += g; e[2] += b; e[3]++; e[4] += 1 + sat / 60; bins.set(key, e);
  }
  const top = [...bins.values()].sort((a, b) => b[4] - a[4]).map((e) => "#" + e.slice(0, 3).map((v) => Math.round(v / e[3]).toString(16).padStart(2, "0")).join(""));
  const a = top[0] ?? "#f3b3c4", b = top.find((h) => new THREE.Color(h).getHSL({}).h && Math.abs(new THREE.Color(h).getHSL({}).h - new THREE.Color(a).getHSL({}).h) > 0.08) ?? top[3] ?? "#ffe9dc";
  const img2 = (img.naturalWidth || img.width) / (img.naturalHeight || img.height), ratio = ((x1 - x0) || 1) / ((y1 - y0) || 1) * img2;
  const ring = (y, R) => ({ shape: "torus", position: [0, y, 0], size: [R * 2.63, R * 2.63, 0.25], rotation: [90, 0, 0], color: b, finish: "glitter" });
  const body = ratio < 0.62 ? { shape: "lathe", profile: [[0, -1.6], [0.12, -1.25], [0.42, -0.75], [0.62, -0.1], [0.5, 0.5], [0.2, 0.9], [0.16, 1]], position: [0, 0, 0], size: [1, 1, 1] } : { shape: "sphere", position: [0, 0, 0], size: [2, 2, 2] };
  return { name: "Colour match", weight: 0.4, cap: "gold", parts: [{ ...body, color: a, finish: "mercury" }, ...(ratio < 0.62 ? [] : [ring(0.22, 0.98), ring(-0.22, 0.98)])] };
}
