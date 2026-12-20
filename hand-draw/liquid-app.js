import { createLiquid } from "./liquid.js";
import { createTracker, describeHand } from "./hands.js";
import { OneEuro2D } from "./one-euro.js";

const $ = (id) => document.getElementById(id);
const video = $("video"), canvas = $("gl");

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
  $("askText").textContent = e.message;
  $("go").hidden = true;
  $("ask").hidden = false;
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
// Each fingertip drags its own narrow trail, so a wave leaves five streaks
// (like fingers through wet paint) rather than one big blob. A pinch pours.
let splats = [], pour = null;
const TIPS = [4, 8, 12, 16, 20];
const TIP_R = 0.024, PINCH_R = 0.03, POUR_R = 0.011;
const tracker5 = () => ({ filter: new OneEuro2D({ minCutoff: 1.5, beta: 0.5 }), prev: null, t: 0, down: false });
const hands = [0, 1].map(() => ({ pen: tracker5(), tips: TIPS.map(tracker5) }));

function push(h, x, y, t, r, pinching) {
  const [fx, fy] = h.filter.filter(x, y, t);
  if (h.prev) {
    const dt = Math.max(1 / 120, t - h.t);
    let vx = (fx - h.prev[0]) / dt, vy = (fy - h.prev[1]) / dt;
    const speed = Math.hypot(vx, vy);
    if (speed > 4) (vx *= 4 / speed), (vy *= 4 / speed); // a tracking jump, not a swipe
    if (speed > 0.05) splats.push({ x: fx, y: fy, from: h.prev, vx, vy, r });
    if (pinching && h.down) pour = { from: h.prev, to: [fx, fy], r: POUR_R };
  }
  h.down = pinching;
  h.prev = [fx, fy];
  h.t = t;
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
  push(pointer, e.clientX / innerWidth, 1 - e.clientY / innerHeight, e.timeStamp / 1000, e.shiftKey ? PINCH_R : 0.04, e.shiftKey);
});
const up = () => {
  pointer.active = false;
  release(pointer);
};
canvas.addEventListener("pointerup", up);
canvas.addEventListener("pointercancel", up);

// ---------------------------------------------------------------- camera + tracking
// The camera starts by itself: the whole experience is your hand.
async function start() {
  $("ask").hidden = true;
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    await video.play();
  } catch {
    $("askText").textContent = "Liquid metal needs your camera.";
    $("ask").hidden = false;
    return;
  }
  try {
    tracker ??= await createTracker();
  } catch (e) {
    console.warn("Hand tracking couldn't load:", e.message); // the mouse still works
  }
}
$("go").onclick = start;
if (liquid) start();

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
    if (!hand) {
      release(h.pen);
      h.tips.forEach(release);
      return;
    }
    const pinching = hand.pinch < (h.pen.down ? 0.45 : 0.32); // hysteresis, as in the card mode
    if (pinching) {
      h.tips.forEach(release);
      const [x, y] = landmarkToUv(hand.pen);
      push(h.pen, x, y, t, PINCH_R, true);
    } else {
      release(h.pen);
      TIPS.forEach((k, j) => {
        const [x, y] = landmarkToUv(hand.landmarks[k]);
        push(h.tips[j], x, y, t, TIP_R, false);
      });
    }
  });
}

// ---------------------------------------------------------------- keys (no on-screen UI)
// 1–4 metal, A all chrome, C clear, S save.
function setMetal(i) {
  state.tint = METALS[i][1].slice(1).match(/../g).map((v) => parseInt(v, 16) / 245);
}
setMetal(0);
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k >= "1" && k <= "4") setMetal(+k - 1);
  else if (k === "a") state.all = !state.all;
  else if (k === "c") liquid?.clear();
  else if (k === "s") saving = true;
});

// ---------------------------------------------------------------- loop
let last = performance.now(), lastSplats = 0;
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
  lastSplats = splats.length || lastSplats;
  splats = [];
  pour = null;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// For automated checks.
window.__liquid = { set tracker(t) { tracker = t; }, state, start };
window.__liquidDebug = () => ({ hands: seen.length, splats: lastSplats });
