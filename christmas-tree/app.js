// Tinsel: decorate a tree together, in front of the camera.
//
// Every frame:  hands and mouse become "grabbers"  ->  grabbers pick up, carry
// and hang ornaments  ->  physics moves everything  ->  the stage draws it.

import * as THREE from "three";
import { createStage, mistTexture } from "./stage.js";
import { createTree, makeSkirt, radiusAt, HEIGHT } from "./tree.js";
import { makeOrnament } from "./ornaments.js";
import { buildRecipe, recipeFromPixels } from "./recipe.js";
import { Branches, Pendulum, Clock } from "./physics.js";
import { spring } from "./spring.js";
import { startCamera, loadHands, HandTracker } from "./hands.js";
import { Turning } from "./turning.js";
import { drawTracking } from "./tracking.js";
import { drawGesture, playGuide } from "./gestures.js";
import { GLOW } from "./brand.js";
import * as sound from "./sound.js";

const $ = (s) => document.querySelector(s), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp } = THREE.MathUtils, params = new URLSearchParams(location.search), calm = matchMedia("(prefers-reduced-motion: reduce)");
const canvas = $("#c"), video = $("#cam"), stage = createStage(canvas), { renderer, scene, camera, film, key, hemi, glow } = stage;

// ---------------------------------------------------------------- the scene
stage.apply(GLOW);
key.target.position.set(0, 0, 0); key.shadow.mapSize.set(1536, 1536); renderer.shadowMap.autoUpdate = false;
camera.position.set(0, 0, 5.9); camera.lookAt(0, 0, 0);
const tree = createTree(GLOW.tree), branches = new Branches(tree), root = new THREE.Group();
root.add(tree.group, makeSkirt()); scene.add(root);
const HALF = () => Math.tan(camera.fov * Math.PI / 360) * camera.position.z;   // half the visible height at the tree

const SMALL = 0.20, FULL = 0.98, BIG = 1.7;      // tree sizes: smallest, just fills the screen, and towering
const size = { now: 0.72, v: 0, goal: 0.72 }, spin = { a: 0.3, v: 0, last: 0 }, at = { x: 0, goal: 0, lift: 0 };
let screen = "start", hasCamera = false, light = { now: 0.8, goal: 0.8, top: 9 }, dim = 1, room = { now: 1, goal: 1 };

// Every place an ornament can hang, plus the very top for the star.
const spots = tree.hangs.filter((h) => Math.hypot(h.p.x, h.p.z) > tree.branches[h.branch].L * .9).map((h, i) => ({ i, branch: h.branch, az: h.az, p: h.p, t: 1, item: null }));
for (const s of spots) { const b = tree.branches[s.branch]; const r = Math.hypot(s.p.x, s.p.z); s.t = r / b.L;
  // A bauble rests on the outside of the tree, not in it: push its hook out until it clears the branches just below.
  s.out = clamp(radiusAt(tree.style, s.p.y - .13) * 1.06 + .03 - r, .05, .26); }
const TIP = { i: -1, tip: true, p: V(0, HEIGHT - 0.10, 0.01), az: Math.PI / 2, branch: 0, t: 0, item: null };
const tmp = V(), tmp2 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), DOWN = V(0, -1, 0), YAX = V(0, 1, 0);
function spotWorld(s, out) {
  out.copy(s.p); if (!s.tip) out.add(branches.offset(s.branch, s.t, tmp2));
  if (!s.tip) { out.x += Math.cos(s.az) * s.out; out.z += Math.sin(s.az) * s.out; }
  return out.applyAxisAngle(YAX, root.rotation.y).multiplyScalar(size.now).add(root.position);
}
const toScreen = (p, out = {}) => { tmp.copy(p).project(camera); out.x = tmp.x * 0.5 + 0.5; out.y = 0.5 - tmp.y * 0.5; return out; };
const gap = (ax, ay, bx, by) => Math.hypot((ax - bx) * camera.aspect, ay - by);        // distance in screen heights
const fromScreen = (x, y, z, out) => { out.set(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(camera.position); return out.multiplyScalar((z - camera.position.z) / out.z).add(camera.position); };

// ---------------------------------------------------------------- the box of ornaments
const BOX = [
  { type: "bubble", s: .082 }, { type: "pearl", o: { color: "#f7b4c4" }, s: .075 }, { type: "rose", o: { color: "#ffb09a" }, s: .115 }, { type: "finial", s: .075 }, { type: "mirror", o: { color: "#c9a9e8" }, s: .066 },
  { type: "bow", o: { color: "#f08aa8", sheen: "#ffe0ea" }, s: .125 }, { type: "cluster", s: .08 }, { type: "mirror", o: { color: "#ff9f8c" }, s: .068 }, { type: "quartz", s: .072 }, { type: "star", s: .2 },
  { type: "glitter", o: { color: "#ffa98c" }, s: .07 }, { type: "cupcake", s: .08 }, { type: "pearl", o: { color: "#cfc0ea" }, s: .075 }, { type: "snowflake", s: .12 }, { type: "candycane", s: .085 },
  { type: "rhinestone", s: .075 }, { type: "donut", s: .08 }, { type: "teardrop", s: .08 }, { type: "bow", o: { color: "#a81a45", sheen: "#ff9dbb" }, s: .125 }, { type: "pearl", o: { color: "#fbeee6" }, s: .075 },
  { type: "ocean", s: .085 }, { type: "mercury", s: .085 }, { type: "amber", s: .075 }, { type: "garnet", s: .07 }, { type: "mirror", o: { color: "#1d2f86" }, s: .075 }, { type: "glitter", s: .075 },
];
const WEIGHT = { bubble: .12, pearl: .35, rose: .15, finial: .4, mirror: .35, bow: .12, cluster: .7, quartz: .7, glitter: .35, cupcake: .45, snowflake: .15, candycane: .3, rhinestone: .6, donut: .5, teardrop: .35, ocean: .4, mercury: .4, amber: .75, garnet: .75, star: .4 };
const mine = [];                                                     // recipes made from your photos
const weightOf = (e) => e.recipe ? e.recipe.weight ?? .4 : WEIGHT[e.type] ?? .35;
const built = new Map();
function model(e) {
  if (!e.recipe) return makeOrnament(e.type, e.o);
  if (!built.has(e.id)) built.set(e.id, buildRecipe(e.recipe));
  const c = built.get(e.id).clone(); c.userData = built.get(e.id).userData; return c;
}
const TRAY = 10; let page = 0, tray = [];
const pages = () => Math.ceil((BOX.length + mine.length) / TRAY);
function fillTray() {
  for (const t of tray) scene.remove(t.obj);
  const all = [...mine, ...BOX], from = page * TRAY;
  tray = all.slice(from, from + TRAY).map((e, i) => ({ entry: e, i, obj: e.waiting ? waitingBall(e) : model(e), pop: -(i + 1) * 0.05, k: 0, v: 0 }));
  for (const t of tray) { t.obj.scale.setScalar(.0001); scene.add(t.obj); }
}
// Two columns, one each side, so people on both sides can reach. They sit in from
// the edges, because a hand that's half out of the picture can't be tracked.
function trayPlace(t, now, out) {
  const left = t.i % 2 === 0, row = Math.floor(t.i / 2), wide = camera.aspect > 1.05;
  const x = wide ? (left ? 0.13 : 0.87) + (row % 2 ? (left ? 0.04 : -0.04) : 0) : (left ? 0.12 : 0.88), y = 0.17 + row * (wide ? 0.138 : 0.125);
  return fromScreen(x, y + (calm.matches ? 0 : Math.sin(now / 1400 + t.i * 1.7) * 0.008), 0.9, out);
}
const mist = mistTexture(.5, .5, 1.0);
function waitingBall(e) { // a soft pearl holding your photo while the ornament is being made
  const m = new THREE.MeshPhysicalMaterial({ map: e.texture, roughness: .5, iridescence: 1, clearcoat: 1, emissive: "#ff9f9a", emissiveIntensity: .25 }), o = new THREE.Group();
  o.add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), m)); o.userData = { top: 1, waiting: true }; return o;
}

// ---------------------------------------------------------------- ornaments in play
let items = []; const history = [];
function newItem(entry) {
  const obj = model(entry); scene.add(obj);
  const u = obj.userData, it = { entry, obj, s: (entry.s ?? .08) * (entry.type === "star" ? 1 : 1.36), w: weightOf(entry), top: u.top ?? 1, nestle: !!u.nestle, star: entry.type === "star", swing: new Pendulum(), state: "held", spot: null, hook: V(), scale: .1, blend: 1, from: V(), puff: false, drop: 0 };
  items.push(it); return it;
}
function release(it) { if (!it.spot) return; if (!it.spot.tip) { branches.load[it.spot.branch] -= it.w; branches.push(it.spot.branch, it.w * 1.1); } it.spot.item = null; it.spot = null; }
function hang(it, spot, quiet) {
  it.state = "hung"; it.spot = spot; spot.item = it; it.blend = 0; it.from.copy(it.hook); it.landed = !!quiet; if (quiet) it.blend = 1;
  if (!spot.tip) branches.load[spot.branch] += it.w;
}
function landed(it) { // the moment the hook meets the branch
  it.landed = true; const s = it.spot;
  if (!s.tip) { branches.push(s.branch, -0.5 - it.w * 2.4, (Math.random() - .5) * .3); it.swing.vyaw += (Math.random() - .5) * 7; }
  else { branches.vy.forEach((_, i) => branches.vy[i] -= .25 * Math.random()); light.goal = 1; light.top = -.2; sound.tada(); }
  spotWorld(s, tmp); puff(tmp.clone(), s.tip ? 40 : 14); sound.chime(1 - clamp((s.p.y / HEIGHT), 0, 1) * .3 - it.w * .6); sound.rustle(.5 + it.w); save();
}
function remove(it) { release(it); scene.remove(it.obj); items = items.filter((x) => x !== it); }

// ---------------------------------------------------------------- snow puffs
const PUFFS = 160, puffs = { p: new Float32Array(PUFFS * 3).fill(99), v: new Float32Array(PUFFS * 3), life: new Float32Array(PUFFS), next: 0 };
const puffGeo = new THREE.BufferGeometry(); puffGeo.setAttribute("position", new THREE.BufferAttribute(puffs.p, 3)); puffGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3));
const dot = document.createElement("canvas"); dot.width = dot.height = 32; { const x = dot.getContext("2d"), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); }
const puffObj = new THREE.Points(puffGeo, new THREE.PointsMaterial({ size: .032, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending })); puffObj.frustumCulled = false; scene.add(puffObj);
function puff(p, n) { if (calm.matches) return; for (let k = 0; k < n; k++) { const i = puffs.next++ % PUFFS; puffs.p.set([p.x, p.y, p.z], i * 3); puffs.v.set([(Math.random() - .5) * .5, Math.random() * .35, (Math.random() - .3) * .5].map((v) => v * (.4 + size.now * .6)), i * 3); puffs.life[i] = 1; } }
function stepPuffs(dt) {
  const c = puffGeo.attributes.color.array;
  for (let i = 0; i < PUFFS; i++) { if (puffs.life[i] <= 0) { puffs.p[i * 3 + 1] = 99; continue; } puffs.life[i] -= dt * .75; for (let k = 0; k < 3; k++) { puffs.v[i * 3 + k] *= Math.exp(-2.6 * dt); puffs.p[i * 3 + k] += puffs.v[i * 3 + k] * dt; } puffs.v[i * 3 + 1] -= .22 * dt; const a = Math.max(0, puffs.life[i]) ** 2 * .9; c.set([a, a * .93, a * .92], i * 3); }
  puffGeo.attributes.position.needsUpdate = puffGeo.attributes.color.needsUpdate = true;
}

// ---------------------------------------------------------------- grabbers
// One for each hand, finger or mouse. {id, x, y, down, lead, holds: item | "tree" | null}
const grabbers = new Map(); let stretch = null;
const REACH = 0.095;                                                  // how close a hand has to be, in screen heights
function under(g) {
  let best = null, bd = 1e9; const p = {}; const reach = g.kind === "hand" ? REACH : .02;
  for (const it of items) {
    if (it.state !== "hung") continue; toScreen(it.obj.position, p); const r = it.s * size.now / HALF() / 2, d = gap(g.x, g.y, p.x, p.y) - r;
    const behind = it.obj.position.z < root.position.z - .02 ? .2 : 0; if (behind) continue;
    if (d < reach && d - it.obj.position.z * .05 < bd) { bd = d - it.obj.position.z * .05; best = it; }
  }
  for (const t of tray) { if (t.entry.waiting) continue; toScreen(t.obj.position, p); const d = gap(g.x, g.y, p.x, p.y) - .045; if (d < reach && d < bd) { bd = d; best = t; } }
  return best;
}
function near(g, t) { if (t.state && t.state !== "hung") return 1e9; toScreen(t.obj.position, q2d); return gap(g.x, g.y, q2d.x, q2d.y) - .045; }
const q2d = {};
function take(g, hit) {
  if (hit.entry && hit.pop !== undefined) { const it = newItem(hit.entry); it.scale = hit.obj.scale.x; it.obj.position.copy(hit.obj.position); it.hook.copy(hit.obj.position); it.hook.y += it.top * it.scale; it.z = hit.obj.position.z; hit.pop = -.25; hit.obj.scale.setScalar(.001); g.holds = it; it.fresh = true; }
  else { it_grab(hit); g.holds = hit; }
  sound.chime(Math.random() * .4 + .5, .35); say("");
}
// Mouse and touch: a press is always on purpose, so anywhere empty turns the tree.
function grab(g) { sound.wake(); if (screen !== "tree") return; const hit = under(g); if (hit) take(g, hit); else takeTree(g); }
function takeTree(g) { g.holds = "tree"; g.px = g.x; spin.v *= .3; }

// Hands: a closed hand might mean "grab", or it might just be relaxed. So a hand
// only acts if it closes ON something, and gets a short moment to do it.
//   on a button      -> presses it (if it was already hovering there)
//   both lead hands  -> grow the tree
//   on an ornament   -> takes it
//   on empty air     -> nothing, until it opens again
// Closed hands never turn the tree. That takes two open hands: see turning.js.
const MOMENT = 300, FALLING = 1.1;                                       // milliseconds; screen heights a second
function tryGrab(g, now) {
  if (g.hand.vy <= FALLING && g.over && g.since - g.overAt > 250) { sound.wake(); g.over.click(); g.spent = true; return; }
  if (g.hand.vy > FALLING || g.y > 1 || g.x < 0 || g.x > 1) { if (now - g.since > MOMENT) g.spent = true; return; }    // an arm dropping out of the way
  const other = g.lead && [...grabbers.values()].find((o) => o !== g && o.kind === "hand" && o.lead && o.down && !o.hand.stale && (o.holds === "tree" || !o.holds)), starting = !hinted.grow && size.goal < .45;
  const hit = g.hover && near(g, g.hover) < REACH * 1.5 ? g.hover : under(g);
  if (other && (starting || other.holds === "tree" || !hit)) return growTree(g, other);
  if (starting && g.lead) return;                                        // still tiny: wait for the second hand
  if (hit) { take(g, hit); g.spent = true; }
  else if (now - g.since > MOMENT) g.spent = true;
}
function growTree(a, b) { for (const g of [a, b]) { g.holds = "tree"; g.spent = true; } stretch = { a, b }; holdStretch(); }
const spread = () => Math.max(.16, gap(stretch.a.x, stretch.a.y, stretch.b.x, stretch.b.y));
function holdStretch() { stretch.d = spread(); stretch.s = size.goal; }                                                   // measure from here
function it_grab(it) { it.z = it.obj.position.z; release(it); it.state = "held"; it.swing.ready = it.swing.ready && !it.nestle; }
function drop(g) {
  const it = g.holds; g.holds = null; if (stretch && (stretch.a === g || stretch.b === g)) { stretch.a.holds = stretch.b.holds = null; stretch = null; save(); }  // letting go with one hand ends it for both, so the tree doesn't spin
  if (!it || it === "tree") return;
  const s = nearest(it);
  if (s) { hang(it, s); history.push(it); if (it.fresh) { it.fresh = false; hinted.hang = true; } } else { it.state = "falling"; it.drop = 0; }
}
// The free branch closest to where the ornament's loop is on screen.
function nearest(it) {
  const a = toScreen(it.hook, {}), p = {}; let best = null, bd = .045 + .075 * size.now;
  if (it.star) { if (TIP.item) return null; spotWorld(TIP, tmp2); toScreen(tmp2.clone(), p); return gap(a.x, a.y - .0, p.x, p.y) < .16 ? TIP : null; }
  for (const s of spots) {
    if (s.item) continue; const w = spotWorld(s, V()); if (w.z < root.position.z + .12 * size.now) continue;     // only branches facing you
    toScreen(w, p); const d = gap(a.x, a.y, p.x, p.y) - (w.z - root.position.z) * .05; if (d < bd) { bd = d; best = s; }
  }
  return best;
}
// The two biggest hands are the closest to the laptop: that person leads.
let leadIds = new Set();
function chooseLead(hands) {
  if ((stretch || turning.on) && hands.some((h) => leadIds.has(h.id)) && (stretch || leadIds.size === 2)) return;
  const near = [...hands].sort((a, b) => b.size * (leadIds.has(b.id) ? 1.25 : 1) - a.size * (leadIds.has(a.id) ? 1.25 : 1))[0]; if (!near) return leadIds = new Set();
  // Their other hand: a similar size, close by, and usually the opposite side. A tilted hand looks
  // much smaller, so this is a loose match, never "nearly as big as the first".
  const like = (h) => h.size / near.size + (leadIds.has(h.id) ? .3 : 0) + (h.side && h.side !== near.side ? .3 : 0) - gap(h.x, h.y, near.x, near.y) * .2;
  const other = hands.filter((h) => h !== near && h.size > near.size * .5).sort((p, q) => like(q) - like(p))[0];
  leadIds = new Set([near.id, other?.id].filter(Boolean));
}
function setGrabber(id, kind, x, y, down, lead) {
  let g = grabbers.get(id); if (!g) grabbers.set(id, g = { id, kind, holds: null, down: false, x, y, dx: 0 });
  g.dx = x - g.x; g.x = x; g.y = y; g.lead = lead;
  if (kind === "hand") return g;                                         // hands go through tryGrab
  if (down && !g.down) { g.down = true; grab(g); }
  else if (!down && g.down) { g.down = false; drop(g); }
  return g;
}
function loseGrabber(id) { const g = grabbers.get(id); if (!g) return; g.over?.classList.remove("near"); drop(g); g.el?.remove(); grabbers.delete(id); }

canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); canvas.classList.add("hold"); setGrabber("p" + e.pointerId, "pointer", e.clientX / innerWidth, e.clientY / innerHeight, true, true); });
canvas.addEventListener("pointermove", (e) => { if (grabbers.has("p" + e.pointerId)) setGrabber("p" + e.pointerId, "pointer", e.clientX / innerWidth, e.clientY / innerHeight, true, true); });
for (const t of ["pointerup", "pointercancel"]) canvas.addEventListener(t, (e) => { canvas.classList.remove("hold"); loseGrabber("p" + e.pointerId); });
addEventListener("wheel", (e) => { e.preventDefault(); if (screen === "tree") { size.goal = clamp(size.goal * Math.exp(-e.deltaY * .0016), SMALL, BIG); hinted.grow ||= size.goal > .5; } }, { passive: false });

// ---------------------------------------------------------------- moving things
const clock = new Clock();
function carry(g, dt) {
  const it = g.holds; if (!it) return;
  if (it === "tree") {
    if (stretch) {
      if (stretch.a !== g) return;
      // Lost sight of a hand? Freeze, then carry on from the same size when it's back.
      if (stretch.a.hand.stale || stretch.b.hand.stale) { stretch.lost = true; return; } if (stretch.lost) { stretch.lost = false; holdStretch(); }
      const want = clamp(stretch.s * (spread() / stretch.d) ** 1.7, SMALL, BIG), most = 1.5 * dt; size.goal += clamp(want - size.goal, -most, most); hinted.grow ||= size.goal > .5; return;
    }
    if (g.hand?.stale) { g.lost = true; return; } if (g.lost) { g.lost = false; g.px = g.x; }
    const d = (g.x - g.px) * camera.aspect; g.px = g.x; spin.a += d * 2.6; if (dt > 0) spin.v = lerp(spin.v, d * 2.6 / dt, .35); hinted.spin ||= Math.abs(d) > .003; return;
  }
  const s = nearest(it), front = root.position.z + .55 * size.now + .2, z = s ? spotWorld(s, tmp).z + .05 : Math.max(front, .35);
  it.z = lerp(it.z ?? z, z, 1 - Math.exp(-9 * dt)); fromScreen(g.x, g.y, it.z, tmp); tmp.y += it.top * it.scale * .8;
  if (s !== it.over) { if (s && !s.tip) { branches.push(s.branch, -.28); } it.over = s; }     // the branch you'd land on dips
  it.goal = (it.goal ?? V()).copy(tmp);
}
function stepAll(dt) {
  // tree size: a slightly bouncy spring, so growing it feels alive
  [size.now, size.v] = spring(size.now, size.v, size.goal, 70, 9.5, dt); if (size.now < .12) { size.now = .12; size.v = 0; }
  const held = [...grabbers.values()].some((g) => g.holds === "tree") || turning.on; if (!held) { spin.v *= Math.exp(-1.15 * dt); spin.a += spin.v * dt; } else spin.v *= Math.exp(-6 * dt);
  const vNow = (spin.a - spin.prev) / dt || 0; spin.prev = spin.a; spin.smooth = lerp(spin.smooth ?? 0, vNow, .12); const acc = clamp((spin.smooth - (spin.last ?? 0)) / dt, -60, 60); spin.last = spin.smooth;
  at.x += (at.goal - at.x) * (1 - Math.exp(-4 * dt)); if (screen === "tree") at.lift *= Math.exp(-4 * dt);
  root.rotation.y = -spin.a * -1; root.scale.setScalar(size.now); root.position.set(at.x, lerp(-.42, -1.24, clamp((size.now - SMALL) / (FULL - SMALL), 0, 1)) - Math.max(0, size.now - FULL) * (HEIGHT + .26) + at.lift, 0);
  branches.step(dt, -acc);
  for (const it of items) {
    const want = it.state === "held" ? it.s * Math.max(size.now, .5) : it.s * size.now; it.scale += (want - it.scale) * (1 - Math.exp(-10 * dt));
    const g = 7.5 * Math.max(size.now, .35), len = Math.max(.02, it.top * it.scale + (it.nestle ? 0 : .016 * size.now));
    if (it.state === "falling") { it.swing.vel.y -= 5 * dt; it.obj.position.addScaledVector(it.swing.vel, dt); it.drop += dt; it.scale *= Math.exp(-3 * dt); continue; }
    if (it.state === "held") { if (it.goal) it.hook.lerp(it.goal, 1 - Math.exp(-70 * dt)); }
    else { spotWorld(it.spot, tmp); if (it.blend < 1) { it.blend = Math.min(1, it.blend + dt / .14); it.hook.lerpVectors(it.from, tmp, 1 - (1 - it.blend) ** 2); if (it.blend === 1 && !it.landed) landed(it); } else it.hook.copy(tmp); }
    it.swing.step(it.hook, len, g, it.state === "held" ? 3.2 : 1.15 + (1 - it.w) * .8, dt);
  }
}
function pose() {
  for (const it of items) {
    if (it.state === "falling") { it.obj.scale.setScalar(Math.max(.0001, it.scale)); it.obj.rotation.x += .05; continue; }
    const down = it.swing.down(tmp), facing = it.spot ? Math.PI / 2 - it.spot.az + root.rotation.y : 0;
    it.turn = it.turn === undefined ? 0 : it.turn; it.turn += (Math.atan2(Math.sin(facing - it.turn), Math.cos(facing - it.turn))) * (it.state === "hung" ? .25 : .1);
    if (it.star && it.spot) { it.obj.quaternion.setFromAxisAngle(YAX, it.turn); q1.setFromAxisAngle(V(0, 0, 1), branches.y[0] * 1.5); it.obj.quaternion.multiply(q1); it.obj.position.copy(it.hook); it.obj.position.y += .72 * it.scale; }
    else {
      q1.setFromUnitVectors(DOWN, down); q2.setFromAxisAngle(YAX, it.turn + it.swing.yaw); it.obj.quaternion.copy(q1).multiply(q2);
      it.obj.position.copy(it.swing.bob);
      if (it.nestle && it.spot) { it.obj.position.copy(it.hook); it.obj.position.x += Math.cos(it.spot.az - root.rotation.y) * .03 * size.now; it.obj.position.z += Math.sin(it.spot.az - root.rotation.y) * .03 * size.now; }
    }
    it.obj.scale.setScalar(it.scale);
  }
  const gone = items.filter((it) => it.state === "falling" && it.drop > 1.1); gone.forEach(remove); if (gone.length) save();
}
function moveTray(now, dt) {
  const show = screen === "tree" ? 1 : 0;
  for (const t of tray) {
    if (t.pop < 0) { t.pop = Math.min(0, t.pop + dt); if (t.pop === 0) t.k = 0; }
    else [t.k, t.v] = spring(t.k ?? 0, t.v, show, 160, 14, Math.min(dt, .02));
    trayPlace(t, now, t.obj.position); const fit = .092 / Math.max(1, (t.obj.userData.top ?? 1) * .78) * (t.entry.type === "bow" || t.entry.type === "star" ? .86 : 1);
    t.obj.scale.setScalar(Math.max(.0001, (t.k ?? 0) * fit)); t.obj.visible = (t.k ?? 0) > .01;
    t.obj.rotation.y = calm.matches ? 0 : Math.sin(now / 1900 + t.i) * .5; if (t.entry.waiting) t.obj.rotation.y = now / 500;
  }
}

// ---------------------------------------------------------------- hints, one at a time
const hinted = { grow: false, spin: false, hang: false }; let said = "", sayUntil = 0;
let hintGesture = null;
function say(text, ms = 0, gesture = null) { said = text; sayUntil = ms ? performance.now() + ms : 0; $("#hint span").textContent = text; $("#hint canvas").hidden = !gesture; hintGesture = gesture; }
function coach(now) {
  if (sayUntil) { if (now < sayUntil) return; say(""); }
  if (screen !== "tree") return; const cam = hasCamera && tracker; let t = "", show = null;
  if (hasCamera && !tracker && handState !== "failed") t = "Getting ready to see your hands…";
  else if (!hinted.grow) { show = "grow"; t = cam ? "Close both hands, then pull them apart to grow the tree" : "Scroll to grow the tree"; }
  else if (!hinted.hang) { const holding = [...grabbers.values()].some((g) => g.holds && g.holds !== "tree"); show = holding ? "hang" : "grab"; t = !cam ? "Drag an ornament onto a branch" : holding ? "Open your hand over a branch to hang it" : "Close your hand on an ornament to pick it up"; }
  else if (!hinted.spin) { show = "turn"; t = cam ? "Hold open hands either side of the tree, then slide both the same way to turn it" : "Drag the tree to turn it"; }
  if (t !== said) say(t, 0, cam ? show : null);
  if (hintGesture) drawGesture($("#hint canvas"), hintGesture, now, calm.matches);
}

// ---------------------------------------------------------------- photos become ornaments
const loadImage = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
let helper = null;
const findHelper = () => fetch("/api/health").then((r) => r.ok && r.headers.get("content-type")?.includes("json")).catch(() => false);
async function addPhoto(file) {
  if (!file.type.startsWith("image/")) return say("That file isn't a picture", 3500);
  let img; const url = URL.createObjectURL(file);
  try { img = await loadImage(url); } catch { return say("I couldn't open that picture. Try a JPG or PNG.", 5000); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  const k = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = img.width * k; c.height = img.height * k; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace;
  const e = { id: crypto.randomUUID(), waiting: true, texture, s: .1 }; mine.unshift(e); page = 0; fillTray(); say("Making an ornament from your photo…");
  helper = await findHelper(); let note = "";
  try {
    if (!helper) throw new Error("no helper");
    const r = await fetch("/api/ornament", { method: "POST", body: JSON.stringify({ image: c.toDataURL("image/jpeg", .88) }) }), j = await r.json(); if (!r.ok) throw new Error(j.error);
    e.recipe = j; note = `${j.name} is ready to hang`;
  } catch (err) { e.recipe = recipeFromPixels(c); note = helper ? `Claude couldn't do that one, so I matched its colours. (${err.message.slice(0, 90)})` : "I matched the colours. Run the local helper to have Claude model the real shape."; console.warn(err); }
  delete e.waiting; delete e.texture; texture.dispose(); fillTray(); sound.chime(.9); const t = tray.find((x) => x.entry === e); if (t) { trayPlace(t, 0, tmp); puff(tmp.clone(), 24); } say(note, 5500); save();
}
const addPhotos = (files) => [...files].slice(0, 12).forEach(addPhoto);
let drags = 0;
addEventListener("dragenter", (e) => { e.preventDefault(); drags++; document.body.classList.add("dropping"); });
addEventListener("dragleave", () => { if (--drags <= 0) document.body.classList.remove("dropping"); });
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { e.preventDefault(); drags = 0; document.body.classList.remove("dropping"); if (screen === "start") begin(); addPhotos(e.dataTransfer.files); });
$("#add").onclick = () => $("#file").click(); $("#file").onchange = (e) => { addPhotos(e.target.files); e.target.value = ""; };

// ---------------------------------------------------------------- buttons
$("#more").onclick = () => { page = (page + 1) % pages(); fillTray(); };
$("#lights").onclick = () => setLights(light.goal < .5);
function setLights(on) { light.goal = on ? 1 : 0; if (on && light.now < .1) light.top = -.2; $("#lights").setAttribute("aria-pressed", on); room.goal = on ? .62 : 1; if (on) sound.tada(); }
const resize1 = (k) => () => { size.goal = clamp(size.goal * k, SMALL, BIG); hinted.grow ||= size.goal > .5; save(); };
$("#bigger").onclick = resize1(1.4); $("#smaller").onclick = resize1(1 / 1.4);
let showHands = localStorage.getItem("tinsel-hands") !== "off";
$("#seehands").onclick = () => { showHands = !showHands; localStorage.setItem("tinsel-hands", showHands ? "on" : "off"); $("#seehands").setAttribute("aria-pressed", showHands); }; $("#seehands").setAttribute("aria-pressed", showHands);
const guide = playGuide(calm);
$("#gestures").onclick = () => $("#guide").classList.contains("open") ? closeGuide() : openGuide();
function openGuide() { $("#guide").classList.add("open"); $("#gestures").setAttribute("aria-pressed", true); guide.play(); }
function closeGuide() { $("#guide").classList.remove("open"); $("#gestures").setAttribute("aria-pressed", false); if (screen === "tree") guide.stop(); }
// Control+V hides everything but the tree and ornaments, and brings it back.
let clearing = 0;
addEventListener("keydown", (e) => {
  if (!e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.key.toLowerCase() !== "v" || screen !== "tree" || e.target.closest?.("input:not([type=file]),textarea,select,[contenteditable]")) return;
  e.preventDefault(); const b = document.body, hide = b.classList.toggle("bare"); clearTimeout(clearing); b.classList.toggle("telling", hide);
  if (hide) { closeGuide(); say("Press Control+V to bring the buttons back", 2000); clearing = setTimeout(() => b.classList.remove("telling"), 2000); } else say("");
});
$("#undo").onclick = () => { const it = history.pop(); if (it && items.includes(it)) { remove(it); sound.rustle(); save(); } };
$("#clear").onclick = () => { // press twice, so nobody clears the tree by accident
  const b = $("#clear"); if (b.dataset.sure) { [...items].forEach(remove); history.length = 0; delete b.dataset.sure; b.textContent = "Start over"; save(); }
  else { b.dataset.sure = 1; b.textContent = "Clear the tree?"; setTimeout(() => { delete b.dataset.sure; b.textContent = "Start over"; }, 3000); } };
$("#sound").onclick = (e) => { sound.muted.on = !sound.muted.on; e.target.setAttribute("aria-pressed", !sound.muted.on); };
$("#photo").onclick = async () => {
  const b = document.body, wait = (ms) => new Promise((r) => setTimeout(r, ms)); if (b.classList.contains("posing")) return; b.classList.add("posing"); tray.forEach((t) => t.obj.userData.hide = true); hideTray = true;
  for (const n of ["3", "2", "1"]) { $("#count").textContent = n; sound.chime(.5); await wait(900); } $("#count").textContent = "";
  stage.resize(Math.max(ratio, 2)); fitVideo(); frame(performance.now()); const out = document.createElement("canvas"); out.width = canvas.width; out.height = canvas.height; const x = out.getContext("2d"); x.drawImage(canvas, 0, 0);
  const f = out.height * .075; x.font = `${f}px Borel`; x.fillStyle = "#fff6f1"; x.shadowColor = "#ff8c8c"; x.shadowBlur = f * .5; x.fillText("tinsel", f * .6, out.height - f * .25); resize();
  if (!calm.matches) $("#flash").animate([{ opacity: .95 }, { opacity: 0 }], 700); sound.tada();
  out.toBlob((blob) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `tinsel-${new Date().toISOString().slice(0, 10)}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  hideTray = false; b.classList.remove("posing"); say("Saved to your downloads", 4000);
};
let hideTray = false;

// ---------------------------------------------------------------- remembering the tree
const SAVE = "tinsel-tree";
function save() {
  if (screen !== "tree" || params.has("demo")) return;
  const made = mine.filter((e) => e.recipe).map(({ id, recipe, s }) => ({ id, recipe, s }));
  try { localStorage.setItem(SAVE, JSON.stringify({ made, size: size.goal, hung: items.filter((i) => i.spot).map((i) => ({ at: i.spot.i, e: i.entry.recipe ? { id: i.entry.id } : { type: i.entry.type, o: i.entry.o, s: i.entry.s } })) })); } catch { /* storage full or blocked: the tree still works, it just won't be remembered */ }
}
function restore() {
  let d; try { d = JSON.parse(localStorage.getItem(SAVE)); } catch { return false; } if (!d) return false;
  for (const e of d.made ?? []) mine.push(e);
  for (const h of d.hung ?? []) { const e = h.e.id ? mine.find((m) => m.id === h.e.id) : h.e, s = h.at < 0 ? TIP : spots[h.at]; if (!e || !s || s.item) continue; try { place(e, s); } catch (x) { console.warn(x); } }
  return (d.hung ?? []).length > 0 && d.size;
}
function place(e, s) { const it = newItem(e); hang(it, s, true); history.push(it); it.scale = it.s * size.now; return it; }
function dressUp(n) { // the start screen (and ?demo) shows a finished tree
  const order = spots.map((s, i) => [(i * .6180339) % 1, s]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), taken = []; let k = 0;
  for (const s of order) { if (taken.length >= n) break; if (s.p.y < .35 || taken.some((p) => p.distanceTo(s.p) < .2)) continue; const e = BOX.slice(0, 20).filter((b) => b.type !== "star")[(k++ * 7) % 19]; place(e, s); taken.push(s.p); }
  place(BOX.find((b) => b.type === "star"), TIP);
}

// ---------------------------------------------------------------- camera
const mirror = document.createElement("canvas"), mirrorX = mirror.getContext("2d", { alpha: false }); let mirrorAt = -1;
let tracker = null, texture = null, handState = "off", brightness = 1; const crop = { x0: 0, y0: 0, w: 1, h: 1, aspect: 1 };
// The camera picture you see is the exact one the hands were found in, so the two
// always line up. Until tracking is ready (or if it's very slow), show the live camera.
function showPicture(p) { if (mirror.width !== video.videoWidth) { mirror.width = video.videoWidth; mirror.height = video.videoHeight; texture.dispose(); } mirrorX.drawImage(p, 0, 0, mirror.width, mirror.height); texture.needsUpdate = true; }
function livePicture() { if (!texture || (tracker && tracker.stats.ms > 0 && tracker.stats.ms < 90) || video.readyState < 2 || video.currentTime === mirrorAt) return; mirrorAt = video.currentTime; showPicture(video); }
function fitVideo() { // cover the screen like background-size: cover, and mirror it
  if (!texture) return; const va = video.videoWidth / video.videoHeight, sa = camera.aspect; crop.w = Math.min(1, sa / va); crop.h = Math.min(1, va / sa); crop.x0 = (1 - crop.w) / 2; crop.y0 = (1 - crop.h) / 2; crop.aspect = sa;
  texture.wrapS = THREE.RepeatWrapping; texture.repeat.set(-crop.w, crop.h); texture.offset.set(1 - crop.x0, crop.y0);
}
const eye = document.createElement("canvas"); eye.width = 16; eye.height = 9; const eyeX = eye.getContext("2d", { willReadFrequently: true }); let nextLook = 0; const roomLight = new THREE.Color(1, 1, 1);
function matchRoom(now) { // tint and brighten the tree's light to match your room, so it looks like it's really there
  if (now < nextLook || video.readyState < 2) return; nextLook = now + 500; eyeX.drawImage(video, 0, 0, 16, 9); const d = eyeX.getImageData(0, 0, 16, 9).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const n = d.length / 4 * 255, m = Math.max(.05, (r + g + b) / 3 / n); brightness = m; roomLight.lerp(tmpC.setRGB(r / n / m, g / n / m, b / n / m), .3); dim = lerp(dim, clamp(.55 + m * .95, .6, 1.15), .3);
}
const tmpC = new THREE.Color(), hemiBase = new THREE.Color(GLOW.hemi[0]);
async function begin(withCamera) {
  if (screen === "tree") return; sound.wake();
  const b = $("#go");
  if (withCamera) {
    b.disabled = true; b.textContent = "Waiting for your camera…";
    try { await startCamera(video); hasCamera = true; } catch (e) { b.disabled = false; b.textContent = "Turn on the camera"; const p = $("#start .small"); p.textContent = e.name === "NotAllowedError" ? "The browser blocked the camera. Allow it from the icon in the address bar, then try again." : e.name === "NotReadableError" ? "Another app is using the camera. Close it, then try again." : "I couldn't find a camera. You can still use a mouse."; return; }
    texture = new THREE.CanvasTexture(mirror); texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter; texture.colorSpace = THREE.SRGBColorSpace; scene.background = texture; ratio = Math.min(ratio, 1.3); resize(); video.addEventListener("resize", fitVideo); film.uniforms.uMist.value = .62; film.uniforms.uGrain.value = .028; film.uniforms.uFade.value = .03;
    handState = "loading"; loadHands().then((m) => { tracker = new HandTracker(m, video, (frame, ms) => { if (ms < 90) showPicture(frame); }); handState = "ready"; }).catch((e) => { console.warn(e); handState = "failed"; say("Hand tracking couldn't load, so use the mouse for now. Check your internet and reload to try again.", 9000); });
  }
  screen = "tree"; document.body.dataset.screen = "tree"; closeGuide(); [...items].forEach(remove); history.length = 0; at.goal = 0; spin.v = 0;
  const s = restore(); size.goal = s || SMALL; if (s) hinted.grow = hinted.hang = true; else { size.now = .14; size.v = 1.2; } puff(V(0, -.3, .2), 40); light.goal = .8; light.top = 9; $("#lights").setAttribute("aria-pressed", "true"); fillTray();
}
$("#go").onclick = () => begin(true); $("#mouse").onclick = () => begin(false);

// ---------------------------------------------------------------- every frame
let screenFps = 60, last = performance.now(), slow = 0, ratio = Math.min(devicePixelRatio, 1.6), tick = 0;
function resize() { stage.resize(ratio); fitVideo(); }
// Two open hands around the tree turn it. While they do, they can't grab or press anything.
const turning = new Turning(), TURN = 5;                                 // radians for each screen height the hands slide
let turnedAt = 0;
function turnTree(hands, now) {
  const dt = Math.min(.1, (now - turnedAt) / 1000); turnedAt = now; if (screen !== "tree" || stretch) return turning.stop();
  const base = toScreen(root.position, {}), tip = toScreen(tmp2.copy(root.position).setY(root.position.y + HEIGHT * size.now), {});
  const pair = hands.filter((h) => leadIds.has(h.id)).map((h) => ({ id: h.id, x: h.x, y: h.y, size: h.size, vy: h.vy, closed: h.closed, stale: h.stale, busy: !!grabbers.get(h.id)?.holds }));
  const was = turning.on, d = turning.update(pair, { x: base.x, top: tip.y, bottom: base.y }, camera.aspect, now, dt) * TURN;
  if (!turning.on) return; if (!was) { spin.v *= .3; hinted.spin = true; say(""); }
  spin.a += d; if (dt > 0) spin.v = lerp(spin.v, d / dt, .25);
}
function readHands(now) {
  if (!tracker) return; const hands = tracker.update(now, crop); chooseLead(hands); turnTree(hands, now); const seen = new Set();
  for (const h of hands) {
    seen.add(h.id); const g = setGrabber(h.id, "hand", h.x, h.y, h.closed, leadIds.has(h.id)); g.hand = h;
    if (!g.el) { g.el = document.createElement("div"); g.el.className = "hand"; g.el.innerHTML = "<i></i>"; $("#cursors").append(g.el); }
    g.el.style.transform = `translate(${h.x * innerWidth}px,${h.y * innerHeight}px)`; g.el.className = `hand${g.lead ? " lead" : ""}${h.closed ? " shut" : ""}`; g.el.firstChild.style.transform = `scale(${.15 + .5 * h.grip})`;
    if (h.stale || screen !== "tree") continue;
    if (turning.on && g.lead) { g.hover = null; g.over?.classList.remove("near"); g.over = null; g.down = false; continue; }
    if (!h.closed) {
      if (g.down) { g.down = false; g.spent = false; drop(g); }
      if (h.grip < .5 || !g.hover) g.hover = h.vy > FALLING ? null : under(g);        // remember what it was reaching for, so closing the hand can't slip off it
      else if (near(g, g.hover) > REACH * 1.5) g.hover = null;
      const b = document.elementFromPoint(h.x * innerWidth, h.y * innerHeight)?.closest?.("button") ?? null; if (b !== g.over && (h.grip < .5 || !g.over)) { g.over?.classList.remove("near"); g.over = b; g.overAt = now; b?.classList.add("near"); }
    } else if (!g.down) { g.down = true; g.spent = false; g.since = now; }
    if (g.down && !g.holds && !g.spent) tryGrab(g, now);
  }
  for (const id of [...grabbers.keys()]) if (id.startsWith("hand") && !seen.has(id)) loseGrabber(id);
}
// What a hand is up to, in words, for the tracking view.
function doing(id) {
  const g = grabbers.get(id), h = g?.holds; if (turning.on && g?.lead) return "Turning the tree"; if (h) return h !== "tree" ? "Holding an ornament" : "Growing the tree";
  if (g?.down) return !hinted.grow && size.goal < .45 ? "Now close the other hand" : "Closed on empty air"; if (g?.hand && !g.hand.armed) return "Open your hand first"; return g?.hover ? "Close to grab" : turning.ready && g?.lead ? "Slide both to turn" : "";
}
// The ornament you'd take glows and swells a little before you close your hand.
const halos = Array.from({ length: 8 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffObj.material.map, color: "#ffb48a", transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending })); s.visible = false; scene.add(s); return s; });
function showTargets(dt) {
  const hot = new Set(); if (!hideTray) for (const g of grabbers.values()) if (g.hover && !g.holds && !g.down && g.kind === "hand") hot.add(g.hover);
  let i = 0; for (const t of [...tray, ...items]) { t.hot = (t.hot ?? 0) + ((hot.has(t) ? 1 : 0) - (t.hot ?? 0)) * (1 - Math.exp(-14 * dt)); if (t.hot < .02 || i >= halos.length) continue; const s = halos[i++]; s.visible = true; s.position.copy(t.obj.position); s.scale.setScalar(.62 * (.7 + .3 * t.hot)); s.material.opacity = t.hot * .95; t.obj.scale.multiplyScalar(1 + .22 * t.hot); }
  for (; i < halos.length; i++) halos[i].visible = false;
}
function frame(now) {
  const real = Math.min(.1, (now - last) / 1000); last = now; tick++;
  livePicture(); readHands(now); for (const g of grabbers.values()) carry(g, real);
  if (screen === "start" && !calm.matches) spin.a += real * .12;
  clock.run(real, stepAll); pose(); moveTray(now, real); showTargets(real); stepPuffs(real); branches.write(); for (const t of tray) if (hideTray) t.obj.visible = false;
  light.now += (light.goal - light.now) * (1 - Math.exp(-3 * real)); if (light.top < 2.8) light.top += real * 1.5;
  tree.setLights(light.now * (calm.matches ? 1 : .96 + .04 * Math.sin(now / 700)), light.top);
  room.now += (room.goal - room.now) * (1 - Math.exp(-2 * real)); if (hasCamera) matchRoom(now); const k = room.now * dim;
  scene.backgroundIntensity = hasCamera ? lerp(1, .5, (1 - room.now) / .38) : 1; key.intensity = GLOW.key.power * k; hemi.intensity = GLOW.hemi[2] * k; hemi.color.copy(hemiBase).multiply(roomLight); scene.environmentIntensity = .4 + .6 * k; glow.intensity = light.now * .7 * size.now; glow.position.set(root.position.x, root.position.y + size.now, -.3);
  if (tick % (hasCamera ? 3 : 2) === 0) renderer.shadowMap.needsUpdate = true;
  film.uniforms.uTime.value = calm.matches ? 0 : now % 97; coach(now); stage.composer.render();
  screenFps = lerp(screenFps, 1 / Math.max(real, .004), .05);
  drawTracking({ on: showHands && hasCamera && screen === "tree" && !hideTray, now, tracker, state: handState, brightness, screenFps, doing });
  // If the laptop struggles, draw fewer pixels rather than fewer frames.
  slow = lerp(slow, real, .04); if (tick > 90 && slow > .027 && ratio > .8) { ratio = Math.max(.8, ratio * .82); slow = .016; tick = 0; resize(); }
  // Drawing and hand tracking share one graphics chip. If the hands fall behind, draw a little less finely so they can keep up.
  if (tracker && tick > 150 && tracker.stats.delay > 45 && ratio > .9) { ratio = Math.max(.9, ratio * .85); tick = 0; resize(); }
}
scene.background = mist; resize(); addEventListener("resize", () => { resize(); placeStart(); });
const placeStart = () => { if (screen === "start") { const wide = camera.aspect > 1; at.goal = at.x = wide ? camera.aspect * HALF() * .42 : 0; size.goal = size.now = wide ? .72 : .4; at.lift = wide ? .5 : .75; } };
placeStart(); dressUp(54);
if (params.has("demo")) { begin(false); [...items].forEach(remove); size.goal = size.now = FULL; dressUp(+params.get("demo") || 60); hinted.grow = hinted.hang = hinted.spin = true; }
renderer.setAnimationLoop(frame);
window.tinsel = { stage, addPhoto, setGrabber, get all() { return items; }, size, spin, turning, branches, tray: () => tray, toScreen, spots, spotWorld, grabbers, light, tracker: () => tracker, BOX };
