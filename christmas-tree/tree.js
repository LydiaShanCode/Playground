// A Christmas tree grown from individual needles.
//
// One "shoot" is a bottle-brush of needles around a thin stem. A branch is a
// row of shoots, a tree is ~150 branches. Every shoot is an *instance*: the
// graphics card stores the shape once and stamps it out ~1,500 times with a
// different position, angle and size. That is how 250,000 needles stay fast.

import * as THREE from "three";

export const HEIGHT = 2.4;           // tree units, tip at y = HEIGHT
const UP = new THREE.Vector3(0, 1, 0);

// Seeded random numbers, so the same tree grows every time.
export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const STYLES = {
  // Pale tinsel-pink PVC: long, blunt, well-separated needles.
  pink: {
    seed: 4, branches: 128, base: 0.80, power: 0.86, rise: 0.78, droop: 0.12,
    shoot: { needles: 150, length: 0.062, width: 0.0052, angle: 0.95, blunt: 1, curl: 0.10 },
    low: "#a35f66", high: "#f3bdc2", snow: 0, snowColor: "#ffffff", rough: 0.42, gap: 0.15, size: 0.27,
  },
  // Snow-flocked fir: dense needles, thick white on the upper side, green below.
  flocked: {
    seed: 11, branches: 168, base: 0.84, power: 0.94, rise: 0.46, droop: 0.20,
    shoot: { needles: 170, length: 0.047, width: 0.0070, angle: 0.98, blunt: 0.6, curl: 0.16 },
    low: "#1d2b17", high: "#5f7344", snow: 0.86, snowColor: "#fffaf0", rough: 0.9, gap: 0.10, size: 0.225,
  },
  // The brand tree: rose needles under soft pink-white flocking.
  blush: {
    seed: 11, branches: 168, base: 0.84, power: 0.94, rise: 0.50, droop: 0.18,
    shoot: { needles: 170, length: 0.050, width: 0.0070, angle: 0.98, blunt: 0.7, curl: 0.16 },
    low: "#b0607c", high: "#f3b4c6", snow: 0.60, snowColor: "#fff0f0", rough: 0.85, gap: 0.10, size: 0.23,
  },
  // Dusty silver-green tabletop tree, mostly hidden behind ornaments.
  dusty: {
    seed: 7, branches: 120, base: 0.62, power: 0.92, rise: 0.60, droop: 0.12,
    shoot: { needles: 130, length: 0.052, width: 0.0042, angle: 0.95, blunt: 0.4, curl: 0.12 },
    low: "#2b332c", high: "#8d9a86", snow: 0.42, snowColor: "#ddd0bd", rough: 0.7, gap: 0.14, size: 0.24,
  },
};

// Radius of the tree's silhouette at height y.
export function radiusAt(style, y) {
  const f = THREE.MathUtils.clamp((y - 0.22) / (HEIGHT - 0.30), 0, 1);
  return style.base * Math.pow(1 - f, style.power) + 0.03;
}

function shootGeometry(s, seed) {
  const r = rng(seed), pos = [], nor = [], idx = [];
  const side = new THREE.Vector3(), out = new THREE.Vector3(), dir = new THREE.Vector3();
  const bendX = (r() - 0.5) * s.curl, bendZ = (r() - 0.5) * s.curl;
  const stem = (t) => new THREE.Vector3(bendX * t * t, t, bendZ * t * t);
  // unit-length stem along +Y; needles are thin flat strips
  const L = s.length / 0.24, W = s.width / 0.24;
  for (let i = 0; i < s.needles; i++) {
    const f = i / s.needles, tip = Math.max(0, f - 0.9) * 10;
    const a = i * 2.39996 + r() * 0.5;
    out.set(Math.cos(a), 0, Math.sin(a));
    const lean = s.angle * (1 - tip * 0.75) * (0.85 + r() * 0.3);
    dir.copy(out).multiplyScalar(Math.sin(lean)).addScaledVector(UP, Math.cos(lean)).normalize();
    side.crossVectors(dir, out).normalize();
    if (r() < 0.5) side.lerp(new THREE.Vector3().crossVectors(side, dir), 0.6).normalize();
    const p = stem(f * 0.93), len = L * (0.72 + r() * 0.42) * (f < 0.06 ? 0.7 : 1);
    const q = p.clone().addScaledVector(dir, len);
    q.y -= len * 0.05;
    const w0 = W * 0.5, w1 = W * 0.5 * s.blunt, b = pos.length / 3;
    for (const [c, w] of [[p, -w0], [p, w0], [q, w1], [q, -w1]]) {
      pos.push(c.x + side.x * w, c.y + side.y * w, c.z + side.z * w);
      // Point normals outward from the stem, not off the flat strip, so the
      // whole brush shades like one soft round thing.
      nor.push(dir.x * 0.6 + out.x * 0.7, dir.y * 0.3, dir.z * 0.6 + out.z * 0.7);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

export function createTree(styleName) {
  const style = STYLES[styleName], r = rng(style.seed);
  const group = new THREE.Group();
  const branches = [], hangs = [], shoots = [];
  const N = style.branches;

  for (let i = 0; i < N; i++) {
    // More branches low down, where the tree is wide.
    const u = (i + 0.5) / N, f = THREE.MathUtils.lerp(u, 1 - Math.sqrt(1 - u), 0.72);
    const y0 = 0.24 + f * (HEIGHT - 0.52);
    const az = i * 2.39996 + (r() - 0.5) * 0.5;
    const L = radiusAt(style, y0) * (0.74 + r() * 0.38);
    const rise = THREE.MathUtils.lerp(style.rise * 0.32, style.rise * 1.5, f * f) + (r() - 0.5) * 0.36;
    const droop = style.droop * (1 - f);
    const at = (t) => new THREE.Vector3(
      Math.cos(az) * L * t, y0 + L * (rise * t - droop * 2.2 * t * t + droop * 1.3 * t * t * t), Math.sin(az) * L * t);
    branches.push({ az, L, y0, at });
    const add = (p, d, size) => {
      const t = Math.hypot(p.x, p.z) / L, flat = Math.hypot(d.x, d.z) / d.length();
      shoots.push({ p, d: d.normalize(), size, branch: i, t, dt: size * flat / L });
    };
    const tan = (t) => at(Math.min(1, t + 0.02)).sub(at(Math.max(0, t - 0.02))).normalize();
    // the leader shoots along the branch itself
    const S = style.size;
    for (let d = Math.max(0.05, L * 0.22); d < L - S * 0.25; d += S * 0.62) add(at(d / L), tan(d / L), S * (0.9 + r() * 0.2));
    add(at(Math.max(0, 1 - S * 0.72 / L)), tan(0.98), S);
    // side shoots fan out like fingers, shorter towards the tip
    let sideSign = r() < 0.5 ? 1 : -1;
    for (let d = Math.max(0.09, L * 0.30); d < L - 0.05; d += style.gap * (0.42 + 0.12 * r())) {
      sideSign = -sideSign;
      const t = d / L, dir = tan(t).applyAxisAngle(UP, sideSign * (0.72 + r() * 0.32));
      dir.y += (r() - 0.35) * 0.34;
      add(at(t), dir, S * (0.62 + 0.45 * (1 - t) + r() * 0.12));
    }
    for (const t of L > 0.4 ? [0.98, 0.70] : [0.98]) hangs.push({ p: at(t), az, y: at(t).y, branch: i });
  }
  // the tall leader at the top
  for (let k = 0; k < 3; k++) shoots.push({ p: new THREE.Vector3(0, HEIGHT - 0.56 + k * 0.13, 0), d: new THREE.Vector3((r() - 0.5) * 0.1, 1, (r() - 0.5) * 0.1).normalize(), size: 0.27 - k * 0.02, branch: 0, t: 0, dt: 0, leader: true });

  // ------- fairy lights: tucked inside the branches
  const bulbs = [];
  for (let i = 0; i < 420; i++) {
    const b = branches[Math.floor(Math.pow(r(), 0.9) * N)], t = 0.55 + r() * 0.45, p = b.at(t);
    p.x += (r() - 0.5) * 0.1; p.z += (r() - 0.5) * 0.1; p.y += (r() - 0.5) * 0.07 + 0.022;
    bulbs.push(p);
  }
  bulbs.sort((a, b) => a.y - b.y);   // lowest first, so the lights can climb the tree

  // ------- needles
  const uniforms = {
    uLow: { value: new THREE.Color(style.low) }, uHigh: { value: new THREE.Color(style.high) },
    uSnowColor: { value: new THREE.Color(style.snowColor) }, uSnow: { value: style.snow },
    uLights: { value: 0 }, uTop: { value: 9 },
  };
  // Springy branches: a tiny texture holds how far each branch tip has moved
  // (one pixel per branch). Every needle looks up its own branch and moves by
  // that amount x (distance along the branch) squared, so bases stay put.
  const bend = new Float32Array(N * 4), bendTex = new THREE.DataTexture(bend, N, 1, THREE.RGBAFormat, THREE.FloatType);
  uniforms.uBend = { value: bendTex }; bendTex.needsUpdate = true;
  const BEND = `
        vec3 push = texture2D(uBend, vec2((aBend.x + 0.5) / ${N.toFixed(1)}, 0.5)).xyz;
        float alongBranch = clamp(aBend.y + position.y * aBend.z, 0.0, 1.15);
        mat3 turn = mat3(instanceMatrix);
        transformed += transpose(turn) * push * alongBranch * alongBranch / dot(turn[0], turn[0]);`;
  const mat = new THREE.MeshStandardMaterial({ roughness: style.rough, side: THREE.DoubleSide, envMapIntensity: 0.75 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = `attribute vec4 aInfo; attribute vec3 aBend; uniform sampler2D uBend; varying vec4 vInfo; varying float vSnow, vHeight; uniform float uSnow;\n` + sh.vertexShader
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vInfo = vec4(aInfo.xyz, position.y); vHeight = instanceMatrix[3].y;
        vec3 lean = normalize(mat3(instanceMatrix) * normal);
        float along = length(position.xz);
        float n = fract(sin(dot(floor(position * 9.0) + aInfo.w * 31.0, vec3(12.99, 78.23, 37.7))) * 43758.5);
        vSnow = uSnow * smoothstep(-0.55, 0.30, lean.y + (n - 0.5) * 0.7) * mix(0.75, 1.0, smoothstep(0.0, 0.1, along));` + BEND);
    sh.fragmentShader = `varying vec4 vInfo; varying float vSnow; uniform vec3 uLow, uHigh, uSnowColor; uniform float uLights, uTop; varying float vHeight;\n` + sh.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
        // vInfo.x: 0 at the trunk, 1 at the silhouette. Deep inside is dark.
        float depth = mix(0.16, 1.0, smoothstep(0.15, 0.95, vInfo.x));
        vec3 needle = mix(uLow, uHigh, smoothstep(0.0, 1.0, vInfo.y * 0.6 + vInfo.w * 0.5));
        diffuseColor.rgb = mix(needle, uSnowColor, vSnow) * depth;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        // Light leaking from the nearest fairy lights, worked out in advance per shoot.
        totalEmissiveRadiance += uLights * smoothstep(uTop, uTop - 0.25, vHeight) * vInfo.z * mix(uHigh, uSnowColor, vSnow) * vec3(1.0, 0.80, 0.55);`);
  };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Vector3(), VARIANTS = 4;
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depthMat.onBeforeCompile = (sh) => {
    sh.uniforms.uBend = uniforms.uBend;
    sh.vertexShader = "attribute vec3 aBend; uniform sampler2D uBend;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>" + BEND);
  };
  for (let v = 0; v < VARIANTS; v++) {
    const mine = shoots.filter((_, i) => i % VARIANTS === v), g = shootGeometry(style.shoot, 50 + v * 7);
    const info = new Float32Array(mine.length * 4), hold = new Float32Array(mine.length * 3);
    const mesh = new THREE.InstancedMesh(g, mat, mine.length);
    mine.forEach((s, i) => {
      q.setFromUnitVectors(UP, s.d).multiply(new THREE.Quaternion().setFromAxisAngle(UP, r() * 6.28));
      mesh.setMatrixAt(i, m.compose(s.p, q, e.setScalar(s.size)));
      const mid = s.p.clone().addScaledVector(s.d, s.size * 0.5);
      let glow = 0;
      for (const b of bulbs) glow += Math.exp(-b.distanceToSquared(mid) / 0.0022);
      info.set([s.leader ? 1 : Math.min(1.1, Math.hypot(mid.x, mid.z) / radiusAt(style, mid.y)), r(), Math.min(1.5, glow), r()], i * 4);
      hold.set([s.branch, s.t, s.dt], i * 3);
    });
    g.setAttribute("aInfo", new THREE.InstancedBufferAttribute(info, 4)); g.setAttribute("aBend", new THREE.InstancedBufferAttribute(hold, 3));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = depthMat;
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // ------- wood
  const bark = new THREE.MeshStandardMaterial({ color: styleName === "pink" ? "#9a6a62" : "#3a2c20", roughness: 1 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.045, HEIGHT - 0.25, 10), bark);
  trunk.position.y = (HEIGHT - 0.25) / 2;
  trunk.castShadow = true;
  group.add(trunk);
  const twigG = new THREE.CylinderGeometry(0.003, 0.009, 1, 5).translate(0, 0.5, 0);
  const twigs = new THREE.InstancedMesh(twigG, bark, N);
  branches.forEach((b, i) => {
    const a = b.at(0), z = b.at(0.9), d = z.clone().sub(a), len = d.length();
    twigs.setMatrixAt(i, m.compose(a, q.setFromUnitVectors(UP, d.normalize()), e.set(1, len, 1)));
  });
  twigs.castShadow = true;
  group.add(twigs);

  // ------- bulbs and their halos
  const bulbMat = new THREE.MeshBasicMaterial(), tmp = new THREE.Color();
  const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0075, 8, 6), bulbMat, bulbs.length);
  bulbs.forEach((b, i) => bulbMesh.setMatrixAt(i, m.makeTranslation(b.x, b.y, b.z)));
  group.add(bulbMesh);
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.12, "rgba(255,236,200,.75)");
  gr.addColorStop(0.4, "rgba(255,205,140,.16)"); gr.addColorStop(1, "rgba(255,190,120,0)");
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const haloMat = new THREE.PointsMaterial({ size: 0.21, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, color: new THREE.Color("#ffe6c0").multiplyScalar(2.2) });
  const halo = new THREE.Points(new THREE.BufferGeometry().setFromPoints(bulbs), haloMat);
  group.add(halo);

  const warm = new THREE.Color("#ffdca0"), off = new THREE.Color("#6b5a42");
  return {
    group, style, hangs, branches, uniforms,
    bend, bendTex, bulbs,
    // k: brightness. top: how far up the tree the lights have climbed.
    setLights(k, top = 9) {
      uniforms.uLights.value = k * 0.85; uniforms.uTop.value = top;
      let lit = 0; while (lit < bulbs.length && bulbs[lit].y < top) lit++;
      bulbs.forEach((_, i) => bulbMesh.setColorAt(i, tmp.copy(off).lerp(warm, i < lit ? k : 0).multiplyScalar(i < lit ? 1 + k * 7 : 1)));
      bulbMesh.instanceColor.needsUpdate = true;
      halo.geometry.setDrawRange(0, lit); haloMat.opacity = k * 0.8; halo.visible = k > 0.01;
    },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose(); });
      mat.dispose(); bark.dispose(); bulbMat.dispose(); haloMat.dispose();
    },
  };
}

// ---------------------------------------------------------------- the skirt
const skirtMat = () => new THREE.MeshPhysicalMaterial({ color: "#d9c8c2", roughness: 1 });
export function makeSkirt() { // soft folds of white fabric
  const N = 40, pos = [], idx = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= 160; j++) { const f = i / N, a = j / 160 * 6.2832, w = Math.sin(a * 11 + Math.sin(a * 3) * 1.4) * .05 * f * f, R = .04 + f * (.74 + .05 * Math.sin(a * 5)); pos.push(Math.cos(a) * R, .17 * Math.pow(1 - f, 1.6) + w + .012 - (i === N ? .04 : 0), Math.sin(a) * R); }
  for (let i = 0; i < N; i++) for (let j = 0; j < 160; j++) { const a = i * 161 + j; idx.push(a, a + 1, a + 161, a + 1, a + 162, a + 161); }
  const b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); b.setIndex(idx); b.computeVertexNormals(); const m = new THREE.Mesh(b, skirtMat()); m.receiveShadow = m.castShadow = true; return m;
}
