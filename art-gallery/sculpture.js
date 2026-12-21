/* ------------------------------------------------------------------
   "Blue Hour", in the round.
   The drawing's figure (indigo bob, peach face, blush, a bell of a
   periwinkle garment with wave lines) modelled as a signed distance
   field. The SDF is meshed once on the CPU (surface nets) so the figure
   casts shadows and takes ambient occlusion like the rest of the room,
   and the same SDF parts are evaluated again per pixel on the GPU to
   paint glaze regions, eyes and blush, and to cut the incised lines.
   Units are metres; y is up, the figure faces +x, its base is y = 0.
   ------------------------------------------------------------------ */
import * as THREE from 'three';

/* ---------------- SDF (JavaScript) ---------------- */
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
function ellipsoid(px, py, pz, rx, ry, rz) {
  const k0 = len3(px / rx, py / ry, pz / rz), k1 = len3(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 === 0 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
const smax = (a, b, k) => -smin(-a, -b, k);
function capsule(px, py, pz, ax, ay, az, bx, by, bz, r) {
  const pax = px - ax, pay = py - ay, paz = pz - az, bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = Math.min(Math.max((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0), 1);
  return len3(pax - bax * h, pay - bay * h, paz - baz * h) - r;
}
function roundCone(px, py, pz, r1, r2, h) {
  const b = (r1 - r2) / h, a = Math.sqrt(1 - b * b);
  const qx = Math.hypot(px, pz), qy = py;
  const k = -b * qx + a * qy;
  if (k < 0) return Math.hypot(qx, qy) - r1;
  if (k > a * h) return Math.hypot(qx, qy - h) - r2;
  return qx * a + qy * b - r1;
}

// the parts, kept separate so regions can be told apart
function parts(x, y, z) {
  // garment: a cape sloping from the neck to a wide base, flat underneath
  const sz = 0.56;
  let body = roundCone(x + 0.03, y - 0.03, z / sz, 0.31, 0.16, 0.39) * sz;
  body = smin(body, ellipsoid(x + 0.01, y - 0.4, z, 0.2, 0.065, 0.14), 0.08);
  body = smax(body, -y, 0.008);
  // skin: a short neck, the head, a small nose
  let skin = capsule(x, y, z, 0.0, 0.38, 0, 0.03, 0.52, 0, 0.046);
  skin = smin(skin, ellipsoid(x - 0.04, y - 0.62, z, 0.115, 0.135, 0.105), 0.04);
  skin = smin(skin, ellipsoid(x - 0.152, y - 0.6, z, 0.016, 0.022, 0.013), 0.018);
  // hair: a dome swept back, a slanted bob cut, a window for the face
  let hair = smin(ellipsoid(x + 0.04, y - 0.67, z, 0.2, 0.19, 0.17),
                  ellipsoid(x + 0.19, y - 0.53, z, 0.21, 0.21, 0.15), 0.08);
  const cut = 0.26 * (x + 0.38) - 0.966 * (y - 0.37);           // > 0 below the bob line
  hair = smax(hair, cut, 0.02);
  hair = smax(hair, -ellipsoid(x - 0.19, y - 0.555, z, 0.13, 0.13, 0.115), 0.025);
  return [body, skin, hair];
}
export function sdf(x, y, z) {
  const [b, s, h] = parts(x, y, z);
  return smin(smin(b, s, 0.02), h, 0.012);
}

/* ---------------- surface nets mesher ---------------- */
function mesh(f, min, max, step) {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1, ny = Math.ceil((max[1] - min[1]) / step) + 1, nz = Math.ceil((max[2] - min[2]) / step) + 1;
  const field = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    field[at(i, j, k)] = f(min[0] + i * step, min[1] + j * step, min[2] + k * step);

  const cellVert = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const corners = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
  const edges = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) { v[c] = field[at(i + corners[c][0], j + corners[c][1], k + corners[c][2])]; if (v[c] < 0) inside++; }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += corners[a][0] + t * (corners[b][0] - corners[a][0]);
      sy += corners[a][1] + t * (corners[b][1] - corners[a][1]);
      sz += corners[a][2] + t * (corners[b][2] - corners[a][2]);
      n++;
    }
    cellVert[at(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / n) * step, min[1] + (j + sy / n) * step, min[2] + (k + sz / n) * step);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s0 = field[at(i, j, k)] < 0;
    // edge along +x
    if (i < nx - 1 && s0 !== (field[at(i + 1, j, k)] < 0))
      quad(cellVert[at(i, j - 1, k - 1)], cellVert[at(i, j, k - 1)], cellVert[at(i, j, k)], cellVert[at(i, j - 1, k)], !s0);
    // edge along +y
    if (j < ny - 1 && s0 !== (field[at(i, j + 1, k)] < 0))
      quad(cellVert[at(i - 1, j, k - 1)], cellVert[at(i - 1, j, k)], cellVert[at(i, j, k)], cellVert[at(i, j, k - 1)], !s0);
    // edge along +z
    if (k < nz - 1 && s0 !== (field[at(i, j, k + 1)] < 0))
      quad(cellVert[at(i - 1, j - 1, k)], cellVert[at(i, j - 1, k)], cellVert[at(i, j, k)], cellVert[at(i - 1, j, k)], !s0);
  }
  // smooth normals straight from the field's gradient
  const nrm = new Float32Array(pos.length), e = step * 0.5;
  for (let p = 0; p < pos.length; p += 3) {
    const x = pos[p], y = pos[p + 1], z = pos[p + 2];
    const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    nrm[p] = gx / l; nrm[p + 1] = gy / l; nrm[p + 2] = gz / l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

/* ---------------- SDF parts + paint (GLSL) ---------------- */
const GLSL = /* glsl */`
varying vec3 vObj;
float sbEll(vec3 p, vec3 r){ float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float sbSmin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float sbSmax(float a, float b, float k){ return -sbSmin(-a, -b, k); }
float sbCap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float sbCone(vec3 p, float r1, float r2, float h){
  float b = (r1 - r2) / h, a = sqrt(1.0 - b * b); vec2 q = vec2(length(p.xz), p.y); float k = dot(q, vec2(-b, a));
  if (k < 0.0) return length(q) - r1; if (k > a * h) return length(q - vec2(0.0, h)) - r2; return dot(q, vec2(a, b)) - r1; }
vec3 sbParts(vec3 p){
  float sz = 0.56;
  float body = sbCone(vec3(p.x + 0.03, p.y - 0.03, p.z / sz), 0.31, 0.16, 0.39) * sz;
  body = sbSmin(body, sbEll(p - vec3(-0.01, 0.4, 0.0), vec3(0.2, 0.065, 0.14)), 0.08);
  float skin = sbCap(p, vec3(0.0, 0.38, 0.0), vec3(0.03, 0.52, 0.0), 0.046);
  skin = sbSmin(skin, sbEll(p - vec3(0.04, 0.62, 0.0), vec3(0.115, 0.135, 0.105)), 0.04);
  skin = sbSmin(skin, sbEll(p - vec3(0.152, 0.6, 0.0), vec3(0.016, 0.022, 0.013)), 0.018);
  float hair = sbSmin(sbEll(p - vec3(-0.04, 0.67, 0.0), vec3(0.2, 0.19, 0.17)),
                      sbEll(p - vec3(-0.19, 0.53, 0.0), vec3(0.21, 0.21, 0.15)), 0.08);
  float cut = 0.26 * (p.x + 0.38) - 0.966 * (p.y - 0.37);
  hair = sbSmax(hair, cut, 0.02);
  hair = sbSmax(hair, -sbEll(p - vec3(0.19, 0.555, 0.0), vec3(0.13, 0.13, 0.115)), 0.025);
  return vec3(body, skin, hair);
}
// incised line patterns (height: 0 = surface, 1 = bottom of a groove)
float sbHairLines(vec3 p){
  float r = length(vec2(p.x + 0.36, p.y - 0.84)) + 0.035 * sin(p.z * 8.0 + p.y * 6.0);
  float f = abs(fract(r * 17.0) - 0.5);
  return smoothstep(0.035, 0.012, 0.5 - f) * smoothstep(0.36, 0.46, p.y);
}
float sbRobeLines(vec3 p){
  float w = p.y * 11.0 + 1.8 * sin(p.x * 7.0 + p.z * 9.0 + p.y * 4.0) + 0.9 * sin(atan(p.z, p.x) * 2.0 + p.y * 9.0);
  float f = abs(fract(w) - 0.5);
  return smoothstep(0.025, 0.008, 0.5 - f) * smoothstep(0.47, 0.41, p.y);
}
float sbDot(vec3 p, vec3 c, vec3 s, float r){ return length((p - c) * s) - r; }
`;

export function buildSculpture() {
  const geo = mesh(sdf, [-0.44, -0.01, -0.24], [0.4, 0.88, 0.24], 0.0055);

  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL + `
        vec3 sbPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection){
          vec3 sx = normalize(dFdx(surf_pos)), sy = normalize(dFdy(surf_pos));
          vec3 r1 = cross(sy, surf_norm), r2 = cross(surf_norm, sx);
          float det = dot(sx, r1) * faceDirection;
          return normalize(abs(det) * surf_norm - sign(det) * (dHdxy.x * r1 + dHdxy.y * r2));
        }
        float sbRough; float sbH;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 d = sbParts(vObj);
          // which glaze: the nearest part wins, with a hairline of blend
          float wHair = smoothstep(0.004, -0.004, d.z - min(d.x, d.y));
          float wSkin = (1.0 - wHair) * smoothstep(0.004, -0.004, d.y - d.x);
          float wRobe = 1.0 - wHair - wSkin;
          vec3 indigo = vec3(0.045, 0.03, 0.28);
          vec3 hairLine = vec3(0.62, 0.62, 0.9);
          vec3 robe = vec3(0.30, 0.37, 0.80), robeLine = vec3(0.07, 0.07, 0.42);
          vec3 skin = vec3(0.90, 0.62, 0.47);
          float hl = sbHairLines(vObj), rl = sbRobeLines(vObj);
          vec3 cHair = mix(indigo, hairLine, hl * 0.85);
          vec3 cRobe = mix(robe, robeLine, rl);
          // painted face, mirrored to both sides
          vec3 q = vec3(vObj.xy, abs(vObj.z));
          vec3 cSkin = skin;
          float blush = sbDot(q, vec3(0.122, 0.588, 0.068), vec3(1.0, 1.0, 1.0), 0.028);
          cSkin = mix(cSkin, vec3(0.86, 0.33, 0.30), 0.75 * smoothstep(0.012, -0.012, blush));
          float eye = sbDot(q, vec3(0.143, 0.632, 0.041), vec3(1.0, 2.4, 1.3), 0.0105);
          float brow = sbDot(q, vec3(0.133, 0.665, 0.047), vec3(1.0, 6.5, 1.0), 0.02);
          cSkin = mix(cSkin, indigo, smoothstep(0.0015, -0.0015, min(eye, brow)));
          diffuseColor.rgb = cHair * wHair + cSkin * wSkin + cRobe * wRobe;
          sbRough = wHair * mix(0.38, 0.6, hl) + wSkin * 0.6 + wRobe * mix(0.5, 0.75, rl);
          sbH = 0.7 * wHair * hl + wRobe * rl;
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = sbRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = sbPerturb(-vViewPosition, normal, vec2(dFdx(sbH), dFdy(sbH)) * -0.0007 / max(length(fwidth(vObj)), 1e-5), faceDirection);`);
  };

  const figure = new THREE.Mesh(geo, mat);
  figure.castShadow = true; figure.receiveShadow = true;
  return figure;
}
