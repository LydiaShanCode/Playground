import { die, pressedText, createSurface } from "./relief.js";
import { startCamera } from "./hands.js";
import { createHud } from "./hud.js";
import { width as W, height as H, fresh, advance, jump, ground, deerX } from "./games/flight-physics.js";
import { runnerArt } from "./games/reindeer.js";

// Pressed Play: the card's Reindeer Run, played with nothing but your hand.
// The camera is the background, the pieces are pressed pearl, and the only
// controls are gestures:
//   point at the pearl bauble -> start
//   raise and lower your hand -> the reindeer rides it, held by a beaded rein

const SCALE = 2; // canvas pixels per game unit
const art = runnerArt(die);
const $ = (s) => document.querySelector(s);
const view = $("#board");
view.width = W * SCALE;
view.height = H * SCALE;
const heights = document.createElement("canvas");
heights.width = view.width;
heights.height = view.height;
const hc = heights.getContext("2d");
const render = createSurface(view);
const hud = createHud($("#hud"));

let run = fresh(), phase = "ready", result = null, endedAt = -10, played = false;
let camera = null, fakeMarks;
let hudState = {};
const pointer = { x: .5, y: .5, active: false };
const light = [-.5, -.6];
const live = $("#live");

const tracking = () => document.body.classList.contains("tracking");
function say(text) { if (live.textContent !== text) live.textContent = text; }

function start() {
  if (phase === "play") {
    if (run.handLift == null) jump(run);
    return;
  }
  run = fresh();
  phase = "play";
  result = null;
  played = true;
  // Push the first obstacles back so there's time to bring your hand up.
  if (tracking()) for (const item of run.items) item.x += 380;
  else jump(run);
  say("Playing");
}

function centered(text, size, x, y) {
  const s = pressedText(text, size);
  hc.drawImage(s, x - s.unitWidth / 2, y - s.unitHeight / 2, s.unitWidth, s.unitHeight);
}

function paint(now) {
  hc.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  hc.clearRect(0, 0, W, H);
  hc.fillStyle = hc.strokeStyle = "#fff";

  hc.save();
  hc.beginPath();
  hc.rect(0, 0, W, H);
  hc.clip();
  art(hc, run);
  hc.restore();

  // The rein: a strand of pressed beads from the reindeer's neck to your palm.
  if (hudState.palm && phase === "play" && run.handLift != null) {
    const r = view.getBoundingClientRect();
    const px = (hudState.palm[0] - r.left) / r.width * W, py = (hudState.palm[1] - r.top) / r.height * H;
    const nx = deerX + 22, ny = ground - 38 - run.lift - 22;
    const len = Math.hypot(px - nx, py - ny);
    const n = Math.max(4, Math.round(len / 9)), sag = Math.min(40, len * .18);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      hc.beginPath();
      hc.arc(nx + (px - nx) * t, ny + (py - ny) * t + Math.sin(Math.PI * t) * sag, 1.9, 0, 7);
      hc.fill();
    }
    hc.beginPath();
    hc.arc(px, py, 5, 0, 7);
    hc.fill();
  }

  // Result: one pressed word or number that fades in and out.
  if (phase === "over" && now - endedAt < 2.2) {
    const t = now - endedAt;
    hc.globalAlpha = Math.min(1, t * 4) * Math.min(1, (2.2 - t) * 3);
    // A run that scored nothing shows nothing; the bauble coming back says enough.
    if (result.won || result.score) centered(result.won ? "North Pole" : String(result.score), result.won ? 46 : 64, W / 2, H * .34);
    hc.globalAlpha = 1;
  }
  if (!tracking() && phase !== "play") centered("Click or press Space", 14, W / 2, H * .5);

  render?.(heights, { light, material: "pearl", raised: true, scale: SCALE, cutout: tracking() });
}

let last = null;
function frame(ms) {
  const now = ms / 1000;
  // Physics gets a capped step so a slow frame can't tunnel through a tree;
  // the bauble's hold timer gets real time, so it still fills on a slow machine.
  const real = Math.min(.25, now - (last ?? now));
  const dt = Math.min(.05, real);
  last = now;

  const marks = fakeMarks !== undefined ? fakeMarks : camera ? camera.detect(ms) : null;
  if (tracking()) {
    const resting = phase === "play" || now - endedAt < 1.6;
    hudState = hud({ marks, video: $("#video"), dt: real, light, showPlay: !resting,
      loading: !camera && fakeMarks === undefined, caption: played ? null : "point here", onPlay: start });
    // Your palm's height on screen becomes the reindeer's height. The band is
    // where a relaxed hand actually moves in a webcam frame: low in the
    // picture is the ground, about a third of the way down is the top of the
    // sky. If the camera loses your hand, the reindeer keeps its height and
    // the world waits for you (see `held` below), so tracking hiccups never
    // cost a run.
    if (hudState.palm) {
      const k = (.86 - hudState.palm[1] / innerHeight) / .5;
      const want = 150 * Math.max(0, Math.min(1, k));
      run.handLift = run.handLift == null ? want : run.handLift + (want - run.handLift) * Math.min(1, dt * 14);
    }
    say(!marks ? "Show one hand to the camera" : phase === "play" ? "Playing" : "Point at the pearl bauble to play");
  }

  // The light leans toward your fingertip (or the mouse), like tilting a card.
  const r = view.getBoundingClientRect();
  const src = hudState.tip ? { x: (hudState.tip[0] - r.left) / r.width, y: (hudState.tip[1] - r.top) / r.height }
    : pointer.active ? pointer : null;
  const tx = -.5 + (src ? (src.x - .5) * .9 : 0), ty = -.6 + (src ? (src.y - .5) * .9 : 0);
  const ease = Math.min(1, dt * 6);
  light[0] += (tx - light[0]) * ease;
  light[1] += (ty - light[1]) * ease;

  // Fixed 120 Hz physics steps keep the game identical to the card. While
  // your hand holds the rein, its height replaces the jump.
  const held = tracking() && !hudState.palm; // hand out of view: pause
  if (phase === "play" && !held) {
    let left = dt;
    while (left > 0) {
      const step = Math.min(left, 1 / 120);
      const ride = run.handLift != null;
      if (ride) { run.lift = run.handLift; run.speed = 0; }
      const alive = advance(run, step);
      if (ride) { run.lift = run.handLift; run.speed = 0; }
      if (!alive) {
        phase = "over";
        result = { won: run.won, score: run.score };
        endedAt = now;
        say(run.won ? "You reached the North Pole" : `Score ${run.score}`);
        break;
      }
      left -= step;
    }
  } else if (phase === "ready" && !held) {
    run.distance += dt * 40; // the landscape drifts while it waits
  }
  paint(now);
  requestAnimationFrame(frame);
}

// Mouse, touch and keyboard still work, for when there is no camera.
view.addEventListener("pointerdown", (e) => {
  if (e.button) return;
  e.preventDefault();
  start();
});
view.addEventListener("pointermove", (e) => {
  const r = view.getBoundingClientRect();
  Object.assign(pointer, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, active: true });
});
view.addEventListener("pointerleave", () => { pointer.active = false; });
addEventListener("keydown", (e) => {
  if ([" ", "Enter", "ArrowUp"].includes(e.key)) {
    e.preventDefault();
    if (!e.repeat) start();
  }
});

// The camera starts on its own: playing with your hand is the default.
async function openCamera() {
  document.body.classList.add("tracking");
  document.body.classList.remove("nocamera");
  try {
    camera = await startCamera($("#video"), say);
  } catch (err) {
    document.body.classList.remove("tracking");
    document.body.classList.add("nocamera");
    $("#why").textContent = err.name === "NotAllowedError"
      ? "Camera blocked. Allow it to play with your hand."
      : "The camera couldn't start.";
  }
}
$("#retry").addEventListener("click", openCamera);

// Test hook: feed landmarks without a camera.
window.handGames = {
  feed(marks) {
    document.body.classList.add("tracking");
    document.body.classList.remove("nocamera");
    fakeMarks = marks;
  },
  get state() { return { phase, run, hud: hudState, light: [...light] }; },
};

if (new URLSearchParams(location.search).has("nocamera")) document.body.classList.add("nocamera");
else openCamera();
requestAnimationFrame(frame);
