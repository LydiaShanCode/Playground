import { die, pressedText, bake, createSurface } from "./relief.js";
import { HandInput, startCamera, BONES } from "./hands.js";
import { createHud } from "./hud.js";
import { width as W, height as H, fresh, advance, jump, finishScore, ground } from "./games/flight-physics.js";
import { freshSnowball, advanceSnowball, snowballArt } from "./games/snowball.js";
import { freshCookies, advanceCookies, cookieArt } from "./games/cookies.js";
import { runnerArt } from "./games/reindeer.js";

// Steering games sit a little smaller under a score strip, as on the card.
const playScale = .84, gutter = W * (1 - playScale) / 2;
const SCALE = 2; // canvas pixels per game unit

const GAMES = {
  snowball: { fresh: freshSnowball, step: advanceSnowball, art: snowballArt(die), steer: true,
    goal: () => 27, mouse: "Click to launch, then move the mouse to steer the sled",
    hand: "Point at the pearl button to start, then point to steer the sled. Open your palm for the dial" },
  reindeer: { fresh, step: advance, art: runnerArt(die), steer: false,
    goal: () => finishScore, mouse: "Click or press Space to jump",
    hand: "Point at the pearl button to start. The reindeer rides your hand: lift it over the obstacles. Open your palm for the dial" },
  cookies: { fresh: freshCookies, step: advanceCookies, art: cookieArt(die), steer: true,
    goal: () => 16, mouse: "Click, then move to aim Santa. His beam fires by itself",
    hand: "Point at the pearl button to start, then point to move Santa. Open your palm for the dial" },
};

// An embossed mitten is the hand cursor. Its tip sits at the fingertip.
const mitten = die(
  "M-9 16L-10 -2C-11 -14 -6 -20 1 -20C8 -20 11 -14 10 -4L10 16Z" +
  "M-9 5C-15 3 -19 -2 -17 -7C-15 -10 -11 -8 -9 -4Z" +
  "M-12 15H12Q13 15 13 17V25Q13 27 11 27H-11Q-13 27 -13 25V17Q-13 15 -12 15Z",
  "M-8 18V25M-4 18V25M0 18V25M4 18V25M8 18V25" +
  "M-9 -1Q-12 -3 -13 -6M-3 0L3 6M3 0L-3 6M0 -1V7M-4 3H4",
);
const track = bake(150 * 3, 18 * 3, (c) => {
  c.scale(3, 3);
  c.lineWidth = 1.6;
  c.beginPath();
  c.roundRect(3, 4, 144, 10, 5);
  c.stroke();
});

const $ = (s) => document.querySelector(s);
const view = $("#board");
view.width = W * SCALE;
view.height = H * SCALE;
const heights = document.createElement("canvas");
heights.width = view.width;
heights.height = view.height;
const hc = heights.getContext("2d", { willReadFrequently: false });
const render = createSurface(view);
const hud = createHud($("#hud"), select);
if (!render) $("#status").textContent = "This browser has no WebGL, so the relief can't be lit.";

const ui = { game: "snowball", material: "pearl", relief: "raised" };
let game = GAMES[ui.game];
let run = game.fresh(), phase = "ready", result = null;
const hand = new HandInput();
let camera = null, fakeMarks;
let tip = null;          // fingertip on the board, 0..1 (camera mode)
let hudState = {};
const pointer = { x: .5, y: .5, active: false };
const light = [-.5, -.6];

function start() {
  if (phase !== "play") {
    if (phase === "over") run = game.fresh();
    phase = "play";
    result = null;
  }
  // With the camera on, the reindeer rides your hand instead of jumping.
  // Push the first obstacles back so there's time to bring your hand up.
  if (!game.steer && tracking() && !run.distance && !run.delayed) {
    for (const item of run.items) item.x += 380;
    run.delayed = true;
  }
  if (!game.steer && !tracking()) jump(run);
}
const tracking = () => document.body.classList.contains("tracking");
function select(group, value) {
  const box = document.querySelector(`[data-group="${group}"]`);
  for (const b of box.querySelectorAll("button")) b.setAttribute("aria-pressed", b.dataset.value === value);
  ui[group] = value;
  if (group === "game") pickGame(value);
}
function steer(x) {
  if (game.steer && phase === "play") run.target = Math.max(0, Math.min(W, (x - gutter) / playScale));
}
function pickGame(key) {
  game = GAMES[key];
  run = game.fresh();
  phase = "ready";
  result = null;
  hint();
}

function hint() {
  const using = camera || fakeMarks !== undefined ? "hand" : "mouse";
  $("#hint").textContent = game[using] +
    (using === "hand" ? ". The mitten is your fingertip; the light follows it." : ". The light follows your pointer.");
}

function stamp(sprite, x, y, w, h) {
  hc.drawImage(sprite, x, y, w ?? sprite.unitWidth, h ?? sprite.unitHeight);
}
function centered(text, size, x, y) {
  const s = pressedText(text, size);
  stamp(s, x - s.unitWidth / 2, y - s.unitHeight / 2);
}

function paint() {
  hc.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  hc.clearRect(0, 0, W, H);
  hc.fillStyle = "#fff";

  // Score strip
  const goal = game.goal();
  const score = run.score;
  if (phase !== "over") {
    const label = pressedText("Score " + score, 15);
    stamp(label, 8, (game.steer ? 23 : 16) - label.unitHeight / 2);
    const tx = W - 166, ty = game.steer ? 14 : 7;
    stamp(track, tx, ty, 150, 18);
    hc.globalAlpha = .62;
    hc.beginPath();
    hc.roundRect(tx + 5, ty + 6, Math.max(6, 140 * score / goal), 6, 3);
    hc.fill();
    hc.globalAlpha = 1;
    if (phase === "ready" && !tracking()) centered("Click to start", 13, W / 2, game.steer ? 23 : 16);
  }

  hc.save();
  if (game.steer) {
    hc.translate(gutter, 46);
    hc.scale(playScale, playScale);
  } else hc.translate(0, 32);
  hc.beginPath();
  hc.rect(0, 0, W, H);
  hc.clip();
  if (phase !== "over") game.art(hc, run);
  hc.restore();

  if (phase === "over") {
    centered(result.won ? "You won!" : "Score " + result.score, 40, W / 2, tracking() ? H * .2 : H / 2 - 22);
    if (!tracking()) centered("Click or press Space to play again", 14, W / 2, H / 2 + 30);
  }

  const cursor = tracking() ? tip : hand.present ? hand : null;
  const riding = game === GAMES.reindeer && phase === "play" && run.handLift != null;
  if (cursor && !riding && !hudState.point && !(hudState.show > .3)) {
    hc.save();
    hc.translate(cursor.x * W, cursor.y * H);
    hc.rotate(hand.angle * .6);
    hc.scale(1.3, 1.3);
    hc.translate(-1, 20);
    hc.drawImage(mitten, -40, -24, 80, 240);
    hc.restore();
  }

  render?.(heights, { light, material: ui.material, raised: ui.relief === "raised", scale: SCALE,
    cutout: document.body.classList.contains("tracking") });
}

function drawPreview(marks) {
  const c = $("#bones"), ctx = c.getContext("2d");
  ctx.clearRect(0, 0, c.width, c.height);
  if (!marks) return;
  ctx.strokeStyle = "#ffffffcc";
  ctx.fillStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [a, b] of BONES) {
    ctx.moveTo(marks[a].x * c.width, marks[a].y * c.height);
    ctx.lineTo(marks[b].x * c.width, marks[b].y * c.height);
  }
  ctx.stroke();
  for (const [i, m] of marks.entries()) {
    ctx.beginPath();
    ctx.arc(m.x * c.width, m.y * c.height, i === 8 ? 6 : 3, 0, 7);
    ctx.fill();
  }
}

let last = null;
function frame(now) {
  const dt = Math.min(.05, (now - (last ?? now)) / 1000);
  last = now;

  // Hand input
  const marks = fakeMarks !== undefined ? fakeMarks : camera ? camera.detect(now) : null;
  if (camera || fakeMarks !== undefined) {
    hand.update(marks, now / 1000);
    // Everything in camera mode is placed where your hand appears on screen.
    hudState = hud({ marks, video: $("#video"), dt, active: true, ui, light, material: ui.material,
      showPlay: phase !== "play", onPlay: start });
    const r = view.getBoundingClientRect();
    const onBoard = ([x, y]) => ({ x: (x - r.left) / r.width, y: (y - r.top) / r.height });
    tip = hudState.tip ? onBoard(hudState.tip) : null;
    if (tip) steer(tip.x * W);
    // Reindeer: your palm's height on screen becomes the deer's height.
    if (game === GAMES.reindeer && hudState.palm) {
      const worldY = onBoard(hudState.palm).y * H - 32;
      const want = Math.max(0, Math.min(150, ground - 38 - worldY));
      run.handLift = run.handLift == null ? want : run.handLift + (want - run.handLift) * Math.min(1, dt * 14);
    } else run.handLift = null;
    drawPreview(marks);
    $("#status").textContent = !camera && fakeMarks === undefined ? "" :
      hand.present ? "Tracking your hand" : "Show one hand to the camera";
  }

  // The light leans toward the pointer, like tilting a card under a lamp.
  const src = tracking() ? tip : pointer.active ? pointer : null;
  const tx = -.5 + (src ? (src.x - .5) * .9 : 0), ty = -.6 + (src ? (src.y - .5) * .9 : 0);
  const ease = Math.min(1, dt * 6);
  light[0] += (tx - light[0]) * ease;
  light[1] += (ty - light[1]) * ease;

  // Fixed 120 Hz physics steps keep the games identical to the card.
  if (phase === "play") {
    let left = dt;
    while (left > 0) {
      const step = Math.min(left, 1 / 120);
      const ride = run.handLift != null;
      if (ride) { run.lift = run.handLift; run.speed = 0; }
      const alive = game.step(run, step);
      if (ride) { run.lift = run.handLift; run.speed = 0; }
      if (!alive) {
        phase = "over";
        result = { won: run.won, score: run.score };
        break;
      }
      left -= step;
    }
  }
  document.body.classList.toggle("playing", phase === "play");
  paint();
  requestAnimationFrame(frame);
}

// Mouse, touch and keyboard always work, camera or not.
function local(e) {
  const r = view.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
}
view.addEventListener("pointerdown", (e) => {
  if (e.button) return;
  e.preventDefault();
  view.setPointerCapture(e.pointerId);
  Object.assign(pointer, local(e), { active: true });
  start();
  steer(pointer.x * W);
  view.focus({ preventScroll: true });
});
view.addEventListener("pointermove", (e) => {
  Object.assign(pointer, local(e), { active: true });
  if (e.pointerType === "mouse" || e.buttons) steer(pointer.x * W);
});
view.addEventListener("pointerleave", () => { pointer.active = false; });
view.addEventListener("keydown", (e) => {
  if (game.steer && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
    e.preventDefault();
    if (phase !== "play") start();
    run.target = Math.max(0, Math.min(W, (run.target ?? W / 2) + (e.key === "ArrowLeft" ? -34 : 34)));
  } else if ([" ", "Enter", "ArrowUp"].includes(e.key)) {
    e.preventDefault();
    if (!e.repeat) start();
  }
});

for (const group of document.querySelectorAll("[data-group]")) {
  group.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-value]");
    if (!b) return;
    select(group.dataset.group, b.dataset.value);
    view.focus({ preventScroll: true });
  });
}

$("#camera").addEventListener("click", async () => {
  const button = $("#camera");
  if (camera) {
    camera.stop();
    camera = null;
    hand.update(null, 0);
    document.body.classList.remove("tracking");
    hud({ marks: null, dt: 1, active: false, ui, light, material: ui.material, showPlay: false });
    button.textContent = "Play with your hand";
    $("#status").textContent = "";
    hint();
    return;
  }
  button.disabled = true;
  document.body.classList.add("tracking");
  try {
    camera = await startCamera($("#video"), (s) => { $("#status").textContent = s; });
    button.textContent = "Stop camera";
    hint();
  } catch (err) {
    document.body.classList.remove("tracking");
    $("#status").textContent = err.name === "NotAllowedError"
      ? "Camera permission was declined. Mouse and keyboard still work."
      : "Couldn't start hand tracking: " + err.message;
  }
  button.disabled = false;
});

// Test hook: feed landmarks without a camera, e.g. from the console.
window.handGames = {
  feed(marks) {
    if (fakeMarks === undefined) document.body.classList.add("tracking");
    fakeMarks = marks;
    hint();
  },
  get state() { return { phase, run, hand, light: [...light] }; },
};

hint();
requestAnimationFrame(frame);
