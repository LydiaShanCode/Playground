// The studio: four looks, one per reference photo. Each look sets the tree,
// the ornaments, the wall behind it and, most importantly, the light.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createTree, makeSkirt, radiusAt, rng, HEIGHT } from "./tree.js";
import { createStage, mistTexture } from "./stage.js";
import { GLOW, GLOW_MIX } from "./brand.js";
import { makeOrnament, NAMES } from "./ornaments.js";

const $ = (s) => document.querySelector(s), V = (x, y, z) => new THREE.Vector3(x, y, z);
const params = new URLSearchParams(location.search);
const canvas = $("#c"), stage = createStage(canvas, { shot: params.has("shot") }), { renderer, scene, camera, composer, film, glow } = stage;
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.045, minDistance: 0.7, maxDistance: 9, enablePan: false, maxPolarAngle: 1.75, minPolarAngle: 0.7 });

const mist = mistTexture(.5, .5, 1.05);
const LOOKS = {
  // The brand look, from the "soft diffuse glow" board: lilac mist, coral light.
  glow: GLOW,
  // Photo 1: hard afternoon sun on a dense, jewelled treetop against studio blue.
  jewel: {
    tree: "dusty", wall: "#7fa6b4", wallZ: -3.2, lights: 0, view: { at: [0, 1.72, 0], from: [0, 1.72, 3.5], fov: 28 },
    key: { color: "#ffe6c8", power: 3.6, pos: [2.2, 5.2, 4.2], soft: 2.5 }, hemi: ["#b9d2d8", "#7a6350", 0.8], env: { base: "#6f878d", floor: "#7c6654", boxes: [[3.2, 4.2, 4.5, 1.3, "#fff0d6", 24], [-5, 1.5, 2, 2.2, "#a9cbd6", 3.5], [1, -3, 3, 2.5, "#c98a6a", 1.6]] },
    film: { fade: 0.075, tint: "#e6e0d6", shadow: "#1f3743", grain: 0.05, sat: 0.95, exposure: 0.80, vig: 0.22 }, bloom: [0.22, 0.6, 0.9], mode: "pack", mix: "jewel",
  },
  // Photo 2: on-camera flash, pale green wall, crisp shadow.
  pink: {
    tree: "pink", wall: "#a9ac9b", wallZ: -0.98, lights: 0.35, view: { at: [0.02, 1.86, 0], from: [0.1, 1.94, 3.3], fov: 28 },
    key: { color: "#fff6ea", power: 4.4, pos: [-1.5, 3.0, 5.0], soft: 1.2 }, hemi: ["#e6e0d2", "#8c6a62", 0.7], env: { base: "#8a8c7e", floor: "#7d5a52", boxes: [[-0.8, 1.6, 5.5, 0.8, "#ffffff", 34], [5, 2, 0, 2, "#ffe2c4", 2.5], [-5, 2, 0, 2, "#c4cbb8", 2]] },
    film: { fade: 0.045, tint: "#e9e4d3", shadow: "#2c2a1a", grain: 0.055, sat: 1.02, exposure: 0.84, vig: 0.42 }, bloom: [0.22, 0.6, 0.88], mode: "hang", mix: "pink", most: 60, star: true,
  },
  // Photo 3: evening, the tree lit mostly by its own warm lights.
  snow: {
    tree: "flocked", wall: "#eadfca", wallZ: -1.5, lights: 1, view: { at: [0, 1.27, 0], from: [0, 1.25, 5.6], fov: 28 },
    key: { color: "#fff3e0", power: 1.3, pos: [-2.5, 4, 4.5], soft: 7 }, hemi: ["#fff8ea", "#93866c", 1.05], env: { base: "#a3957a", floor: "#6f624c", boxes: [[-3, 3, 4, 1.8, "#fff2da", 6], [4, 2, 2, 1.5, "#ffe2b4", 4], [0, -2, 4, 2, "#ffd59a", 2]] },
    film: { fade: 0.03, tint: "#fbf3e2", shadow: "#2b2618", grain: 0.03, sat: 0.95, exposure: 0.92, vig: 0.30 }, bloom: [0.40, 0.7, 0.92], mode: "hang", mix: "snow", most: 74,
  },
  // Photo 4: pale pink room, very full, pearly.
  blush: {
    tree: "flocked", snow: 1.0, wall: "#e6d2cb", wallZ: -1.3, lights: 0.9, view: { at: [0, 1.27, 0], from: [0.4, 1.35, 5.5], fov: 28 },
    key: { color: "#fff4f0", power: 1.6, pos: [2.5, 3.6, 4.6], soft: 6 }, hemi: ["#fff4f4", "#a88480", 0.95], env: { base: "#b79c96", floor: "#8c6c66", boxes: [[2.5, 2.8, 4.5, 1.5, "#fff6f2", 11], [-4, 2, 2, 1.8, "#ffd9d4", 4]] },
    film: { fade: 0.03, tint: "#fdf0ec", shadow: "#33262a", grain: 0.025, sat: 1.0, exposure: 0.84, vig: 0.22 }, bloom: [0.36, 0.75, 0.9], mode: "hang", mix: "blush", most: 230,
  },
};

const MIXES = { // [type, options, size range, how common]
  glow: GLOW_MIX,
  jewel: [
    ["ocean", 0, .13, .165, .7], ["mercury", { color: "#b5cdb4" }, .12, .16, 1.3], ["mirror", { color: "#18277c" }, .11, .145, 1.2], ["pearl", { color: "#efb3ad" }, .10, .14, 3],
    ["pearl", { color: "#f3e6d2" }, .08, .12, 3], ["mirror", { color: "#7a2f63" }, .07, .095, 1.2], ["pearl", { color: "#b9b6c6" }, .07, .09, 1.6], ["amber", 0, .08, .10, 1.6], ["garnet", 0, .075, .095, 1.3],
    ["quartz", 0, .10, .13, 1.5], ["cluster", 0, .09, .13, 3], ["mirror", { color: "#b9651f" }, .09, .13, 1.2], ["glitter", { color: "#9a5f86" }, .09, .11, 1], ["mirror", { color: "#c9a77c" }, .06, .09, 1.5], ["pearl", { color: "#e9c7c0" }, .035, .06, 8], ["mirror", { color: "#a8331d" }, .03, .045, 4], ["pearl", { color: "#f1e3cf" }, .03, .05, 9],
  ],
  pink: [["glitter", { color: "#b03a68" }, .09, .11, 3], ["finial", 0, .085, .1, 3], ["snowflake", 0, .12, .14, 1.6], ["bow", 0, .15, .18, 2], ["pearl", { color: "#e9e6df" }, .05, .065, 1], ["glitter", { color: "#7d4450" }, .03, .035, 2]],
  snow: [["mirror", { color: "#d9a698" }, .058, .068, 5], ["pearl", { color: "#eab3ab" }, .052, .07, 5], ["glitter", { color: "#e7a096" }, .055, .068, 2], ["pearl", { color: "#f4eee2" }, .052, .066, 3], ["mirror", { color: "#d8d2cc" }, .05, .06, 2], ["cupcake", 0, .07, .075, 1.2], ["donut", 0, .07, .075, 1], ["candycane", 0, .075, .085, 1.5], ["teardrop", 0, .07, .078, 1.4], ["mirror", { color: "#c5566c" }, .05, .058, 1.4]],
  blush: [["pearl", { color: "#ec9fa2" }, .06, .095, 8], ["mirror", { color: "#e58d96" }, .05, .08, 5], ["pearl", { color: "#d9bfd0" }, .07, .1, 4], ["pearl", { color: "#f6eee8" }, .06, .085, 4], ["rhinestone", 0, .06, .08, 3], ["rose", 0, .11, .14, 2.4], ["pearl", { color: "#bcd3cc" }, .05, .075, 2], ["glitter", { color: "#eeb6bb" }, .05, .08, 3]],
};

// ------------------------------------------------------------ the room
const wallMat = new THREE.MeshStandardMaterial({ roughness: 0.95 }), wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), wallMat); wall.receiveShadow = true; scene.add(wall);

// ------------------------------------------------------------ dressing the tree
const world = new THREE.Group(); scene.add(world);
let tree, look, dressed = [], lightLevel = 0, lightTarget = 0;
const pick = (mix, r) => { let t = r() * mix.reduce((a, m) => a + m[4], 0); for (const m of mix) if ((t -= m[4]) <= 0) return m; return mix[0]; };
const thread = new THREE.LineBasicMaterial({ color: "#8f7a56" });

function dress() {
  const r = rng(77), L = LOOKS[look], mix = MIXES[L.mix], placed = [];
  const put = (m, p, s, az) => {
    const o = makeOrnament(m[0], m[1] || undefined); o.scale.setScalar(s); o.position.copy(p); o.rotation.set((r() - .5) * .2, Math.PI / 2 - az + (r() - .5) * .5, (r() - .5) * .25);
    world.add(o); placed.push({ p, s }); dressed.push(o); return o;
  };
  const extent = { finial: 1.7, teardrop: 1.6, bow: 1.3, candycane: 1.3 };
  const free = (p, s, gap) => placed.every((q) => q.p.distanceTo(p) > (q.s + s) * gap);
  if (L.mode === "pack") {
    // Jewelled: pack from large to small until almost no needles show.
    const wants = []; for (let i = 0; i < 1500; i++) { const m = pick(mix, r); wants.push([m, m[2] + r() * (m[3] - m[2])]); }
    wants.sort((a, b) => b[1] - a[1]);
    let big = 0;
    for (const [m, s] of wants) {
      if (s > .12 && big > 13) continue;
      for (let k = 0; k < 14; k++) {
        const f = 1 - Math.sqrt(r()), y = 0.34 + f * (HEIGHT - 0.42), az = r() * 6.283, R = radiusAt(tree.style, y) * (.84 + r() * .2); if (s > R * .5 + .035) continue;
        const p = V(Math.cos(az) * R, y, Math.sin(az) * R); if (!free(p, s, .93)) continue;
        const o = put(m, p, s, az); if (!["finial", "amber"].includes(m[0])) { o.rotation.set(-1.9 + r() * .5, 0, 0); const h = new THREE.Group(); world.remove(o); h.position.copy(o.position); o.position.set(0, 0, 0); h.rotation.y = Math.PI / 2 - az; h.add(o); world.add(h); dressed[dressed.length - 1] = h; } if (s > .12) big++; break;
      }
    }
    for (const [x, y, s, z] of [[-.05, 2.42, .062, .02], [.05, 2.40, .055, .0], [.0, 2.33, .068, .05], [.075, 2.33, .05, -.02], [-.03, 2.46, .04, -.05]]) put(["pearl", { color: "#f0c0bb" }], V(x, y, z), s, 1.5);
  } else {
    const hangs = tree.hangs.map((h) => [r(), h]).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
    const most = L.most;
    for (const h of hangs) {
      if (placed.length >= most) break;
      const m = pick(mix, r), s = m[2] + r() * (m[3] - m[2]), proto = makeOrnament(m[0], m[1] || undefined), nestle = proto.userData.nestle;
      const drop = proto.userData.top * s + (nestle ? -.02 : .022), p = h.p.clone(); p.y -= nestle ? 0 : drop;
      const out = nestle ? .075 : .03; p.x += Math.cos(h.az) * out; p.z += Math.sin(h.az) * out;
      if (p.y < .16 || !free(p, s * (extent[m[0]] ?? 1), look === "blush" ? 1.0 : 1.7)) continue;
      put(m, p, s, h.az);
      if (!nestle) { const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([h.p, p.clone().add(V(0, proto.userData.top * s, 0))]), thread); world.add(line); dressed[dressed.length - 1].userData.thread = line; }
    }
  }
  if (L.star) { const s = makeOrnament("star"); s.scale.setScalar(.235); s.position.set(0, HEIGHT + .08, .02); s.rotation.z = .09; s.userData = { ...s.userData, always: true }; world.add(s); dressed.push(s); }
  fullness();
}
function fullness() { const k = +$("#full").value; let i = 0; const n = dressed.length; for (const o of dressed) { o.visible = o.userData.always || (i++ * 0.6180339 % 1) < k; if (o.userData.thread) o.userData.thread.visible = o.visible; } void n; }

const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: .9 })); floor.receiveShadow = true; scene.add(floor);
const cloth = makeSkirt(); scene.add(cloth);

function setLook(name) {
  look = name; const L = LOOKS[name];
  world.clear(); dressed = []; tree?.dispose();
  tree = createTree(L.tree); if (L.snow) tree.uniforms.uSnow.value = L.snow; world.add(tree.group);
  wallMat.map = null; wallMat.emissiveMap = null; wallMat.emissive.set(0); wallMat.color.set(L.wall); scene.background = L.mist ? mist : null; wall.visible = floor.visible = !L.mist;  wall.position.set(0, 1, L.wallZ); floor.material.color.set(L.wall).multiplyScalar(.8);
  stage.apply(L); wallMat.envMapIntensity = .35;
  lightTarget = lightLevel = L.lights; tree.setLights(lightLevel); $("#lights").setAttribute("aria-pressed", lightTarget > 0);
  document.querySelectorAll("#looks button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.look === name));
  dress(); if (shelf) toggleShelf(false); frameTree();
}
function frameTree() {
  const v = LOOKS[look].view, narrow = Math.max(1, .82 / camera.aspect);
  camera.fov = v.fov; camera.updateProjectionMatrix(); controls.target.set(...v.at);
  camera.position.set(...v.from).sub(controls.target).multiplyScalar(narrow).add(controls.target); controls.update();
}

// ------------------------------------------------------------ the ornament shelf
let shelf = null; const TYPES = Object.keys(NAMES);
function toggleShelf(on) {
  $("#shelf").setAttribute("aria-pressed", on); $("#name").textContent = "";
  if (!on) { if (shelf) scene.remove(shelf); shelf = null; world.visible = cloth.visible = true; frameTree(); return; }
  shelf = new THREE.Group(); const cols = camera.aspect > 1.1 ? 7 : 4;
  TYPES.forEach((t, i) => { const o = makeOrnament(t), row = Math.floor(i / cols), inRow = Math.min(cols, TYPES.length - row * cols); o.scale.setScalar(.13); o.position.set((i % cols - (inRow - 1) / 2) * .45, 2.05 - row * .52, 0); o.userData = { ...o.userData, shelf: t }; shelf.add(o); });
  world.visible = cloth.visible = false; scene.add(shelf);
  const rows = Math.ceil(TYPES.length / cols); controls.target.set(0, 2.05 - (rows - 1) * .26 - .04, 0); const need = Math.max(rows * .56, (cols * .47) / camera.aspect) / 2 / Math.tan(camera.fov * Math.PI / 360) * 1.12;
  camera.position.set(0, controls.target.y, need); controls.update();
}

// ------------------------------------------------------------ interaction
$("#looks").onclick = (e) => e.target.dataset.look && setLook(e.target.dataset.look);
$("#lights").onclick = () => { lightTarget = lightTarget > 0 ? 0 : 1; $("#lights").setAttribute("aria-pressed", lightTarget > 0); };
$("#shelf").onclick = () => toggleShelf(!shelf); $("#full").oninput = fullness;
const ray = new THREE.Raycaster(); let down = null;
canvas.addEventListener("pointerdown", (e) => down = [e.clientX, e.clientY]);
canvas.addEventListener("pointerup", (e) => {
  if (!shelf || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  let o = ray.intersectObject(shelf, true)[0]?.object; while (o && !o.userData.shelf) o = o.parent;
  if (o) { focus(o); } else toggleShelf(true);
});
function focus(o) { $("#name").textContent = NAMES[o.userData.shelf]; const d = camera.position.clone().sub(controls.target).normalize(); controls.target.copy(o.position); camera.position.copy(o.position).addScaledVector(d, .85); }

function resize() {
  stage.resize(params.has("shot") ? 1 : Math.min(devicePixelRatio, 1.75));
}
addEventListener("resize", () => { resize(); shelf ? toggleShelf(true) : frameTree(); });
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let last = performance.now();
function draw(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (Math.abs(lightTarget - lightLevel) > .002) { lightLevel += (lightTarget - lightLevel) * Math.min(1, dt * 4); tree.setLights(lightLevel); }
  glow.intensity = shelf ? 0 : lightLevel * .7;
  if (shelf && !reduce.matches) shelf.children.forEach((o, i) => { o.rotation.y = Math.sin(now / 1600 + i) * .55; });
  film.uniforms.uTime.value = reduce.matches ? 0 : now % 97;
  controls.update(); composer.render();
}
if (params.has("shot")) document.body.classList.add("shot");
resize(); setLook(params.get("look") in LOOKS ? params.get("look") : "glow");
if (params.has("shelf")) { toggleShelf(true); if (params.get("shelf")) focus(shelf.children.find((o) => o.userData.shelf === params.get("shelf"))); }
if (params.has("shot")) { for (let i = 0; i < 2; i++) draw(1000); document.title = "ready"; window.stats = renderer.info.render.triangles; }
else renderer.setAnimationLoop(draw);
