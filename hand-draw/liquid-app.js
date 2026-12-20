import { createLiquid } from "./liquid.js";
import { createTracker, describeHand } from "./hands.js";
import { OneEuro2D } from "./one-euro.js";

const $ = (id) => document.getElementById(id);
const video = $("video"), canvas = $("gl"), marks = $("marks"), mctx = marks.getContext("2d");

const METALS = [
  ["Silver", "#e8eaee"],
  ["Gold", "#f2d39a"],
  ["Rose", "#f0c2b0"],
  ["Gunmetal", "#9a9aa2"],
];
const state = { tint: [1, 1, 1], all: false, light: [-0.4, 0.6], lightUntil: 0 };

let liquid, tracker, saving = false;
try {
  liquid = createLiquid(canvas, video);
} catch (e) {
  $("status").textContent = e.message;
  $("go").disabled = true;
}

// ---------------------------------------------------------------- coordinates
// Screen uv here has y pointing up (GL style), 0–1 across the window.
function cover() {
  const a = innerWidth / innerHeight, va = (video.videoWidth || 4) / (video.videoHeight || 3);
  return a > va ? [1, va / a] : [a / va, 1];
}
// A landmark (video coordinates, unmirrored) → screen uv, through the same
// mirror and object-fit: cover crop the picture uses.
function landmarkToUv(p) {
  const [cx, cy] = cover();
  return [0.5 + (1 - p.x - 0.5) / cx, 1 - (0.5 + (p.y - 0.5) / cy)];
}

// ---------------------------------------------------------------- input → splats
let splats = [], pour = null;
const hands = [0, 1].map(() => ({ filter: new OneEuro2D({ minCutoff: 1.5, beta: 0.5 }), prev: null, t: 0, down: false }));
const POUR_R = 0.011, OPEN_R = 0.07, PINCH_R = 0.035;

function push(h, x, y, t, pinching) {
  const [fx, fy] = h.filter.filter(x, y, t);
  if (h.prev) {
    const dt = Math.max(1 / 120, t - h.t);
    let vx = (fx - h.prev[0]) / dt, vy = (fy - h.prev[1]) / dt;
    const speed = Math.hypot(vx, vy);
    if (speed > 4) (vx *= 4 / speed), (vy *= 4 / speed); // a tracking jump, not a swipe
    splats.push({ x: fx, y: fy, vx, vy, r: pinching ? PINCH_R : OPEN_R });
    if (pinching && h.down) pour = { from: h.prev, to: [fx, fy], r: POUR_R };
  }
  h.down = pinching;
  h.prev = [fx, fy];
  h.t = t;
  return [fx, fy];
}
function release(h) {
  h.prev = null;
  h.down = false;
  h.filter.reset();
}

// Mouse and touch: drag to smear, Shift-drag to pour.
const pointer = { filter: new OneEuro2D({ minCutoff: 3, beta: 0.5 }), prev: null, t: 0, down: false };
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointer.active = true;
});
canvas.addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse") {
    state.light = [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];
    state.lightUntil = performance.now() + 3000;
  }
  if (!pointer.active) return;
  push(pointer, e.clientX / innerWidth, 1 - e.clientY / innerHeight, e.timeStamp / 1000, e.shiftKey);
});
const up = () => {
  pointer.active = false;
  release(pointer);
};
canvas.addEventListener("pointerup", up);
canvas.addEventListener("pointercancel", up);

// ---------------------------------------------------------------- camera + tracking
async function start() {
  $("go").disabled = true;
  $("status").textContent = "Starting the camera…";
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    await video.play();
  } catch {
    $("status").textContent = "The camera is off or blocked. Allow it in the browser and try again.";
    $("go").disabled = false;
    return;
  }
  $("start").hidden = true;
  $("hint").hidden = false;
  $("bar").hidden = false;
  try {
    tracker = await createTracker();
  } catch (e) {
    $("hint").lastChild.textContent = " Hand tracking couldn't load (" + e.message + "). The mouse still works.";
  }
}
$("go").onclick = start;

let lastVideoTime = -1, seen = [];
function track(now) {
  if (!tracker || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  const result = tracker.detectForVideo(video, now);
  const aspect = video.videoWidth / video.videoHeight;
  const t = now / 1000;
  seen = result.landmarks.slice(0, 2).map((lm) => describeHand(lm, aspect));
  hands.forEach((h, i) => {
    const hand = seen[i];
    if (!hand) return release(h);
    const pinching = hand.pinch < (h.down ? 0.45 : 0.32); // hysteresis, as in the card mode
    const [x, y] = landmarkToUv(hand.pen);
    hand.screen = push(h, x, y, t, pinching);
    hand.pinching = pinching;
    // An open hand sweeps with its palm too, so the whole hand moves the liquid.
    const last = splats[splats.length - 1];
    if (!pinching && last && last.x === hand.screen[0]) {
      const [px, py] = landmarkToUv(hand.palm);
      splats.push({ x: px, y: py, vx: last.vx, vy: last.vy, r: 0.09 });
    }
  });
}

function drawMarks() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (marks.width !== innerWidth * dpr) {
    marks.width = innerWidth * dpr;
    marks.height = innerHeight * dpr;
  }
  mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  mctx.clearRect(0, 0, innerWidth, innerHeight);
  for (const hand of seen) {
    if (!hand.screen) continue;
    const x = hand.screen[0] * innerWidth, y = (1 - hand.screen[1]) * innerHeight;
    mctx.beginPath();
    mctx.arc(x, y, hand.pinching ? 7 : 11, 0, Math.PI * 2);
    mctx.lineWidth = 1.5;
    mctx.strokeStyle = "rgba(255,255,255,.9)";
    mctx.fillStyle = hand.pinching ? "rgba(255,255,255,.6)" : "transparent";
    mctx.shadowColor = "rgba(0,0,0,.35)";
    mctx.shadowBlur = 3;
    mctx.fill();
    mctx.stroke();
  }
}

// ---------------------------------------------------------------- toolbar
const sw = $("swatches");
for (const [name, c] of METALS) {
  const b = document.createElement("button");
  b.className = "swatch";
  b.style.background = c;
  b.title = name;
  b.setAttribute("aria-label", name);
  b.setAttribute("aria-pressed", "false");
  b.onclick = () => {
    state.tint = c.slice(1).match(/../g).map((v) => parseInt(v, 16) / 245);
    for (const o of sw.children) o.setAttribute("aria-pressed", String(o === b));
  };
  sw.append(b);
}
sw.firstChild.click();
function toggleAll() {
  state.all = !state.all;
  $("all").setAttribute("aria-pressed", String(state.all));
}
$("all").onclick = toggleAll;
$("clear").onclick = () => liquid.clear();
$("save").onclick = () => (saving = true);
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input, textarea, [contenteditable]")) return;
  if (e.key.toLowerCase() === "c") liquid.clear();
  if (e.key.toLowerCase() === "a") toggleAll();
});

// ---------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = (now - last) / 1000;
  last = now;
  track(now);
  if (now > state.lightUntil) {
    // With nobody steering the lamp, let it drift so the chrome keeps shimmering.
    const t = now / 1000;
    state.light = [Math.cos(t * 0.35) * 0.6, 0.55 + 0.25 * Math.sin(t * 0.5)];
  }
  if (liquid && video.readyState >= 2) {
    liquid.frame({ dt, splats, pour, tint: state.tint, light: state.light, all: state.all, time: now / 1000 });
    if (saving) {
      saving = false;
      canvas.toBlob((blob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "liquid-metal.png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
    }
  }
  splats = [];
  pour = null;
  drawMarks();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// For automated checks.
window.__liquid = { set tracker(t) { tracker = t; }, state, start };
