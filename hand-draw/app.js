import { createSurface } from "./surface.js";
import { OneEuro2D } from "./one-euro.js";
import { createTracker, describeHand, BONES } from "./hands.js";

const $ = (id) => document.getElementById(id);
const card = $("card"), gl = $("gl"), cursor = $("cursor"), lamp = $("lamp");

// Colours from the Christmas card's own stock list.
const MATERIALS = [
  { name: "Metal", press: 1, colours: ["#c2c4c5", "#e3e4e7", "#e1bd86", "#deac99", "#535358"] },
  { name: "Pearl", press: -1, colours: ["#f0e6db"] },
  { name: "Cardstock", press: 1, colours: ["#ffffff", "#f7ecd4", "#a4b4bf", "#802130", "#2b463f"] },
];

const state = {
  material: 0,
  colour: [0, 0, 0],
  sign: 1,
  depth: 4,
  width: 10,
  light: [-0.45, 0.55, 0.7],
};

// ---------------------------------------------------------------- surface
let surface;
try {
  surface = createSurface(gl);
} catch (e) {
  $("hintText").textContent = e.message;
  throw e;
}

// The ink canvas is the height map: white strokes on black.
const ink = document.createElement("canvas");
const ictx = ink.getContext("2d");
let box = { left: 0, top: 0, width: 1, height: 1 }, dpr = 1;
let needsRender = true;

function layout() {
  const portrait = innerHeight > innerWidth * 1.1;
  const aspect = portrait ? 5 / 7 : 7 / 5;
  // Leave the side gutters free for the hint and the camera preview on wide screens.
  const maxW = innerWidth - (innerWidth > 1000 ? 470 : 32), maxH = innerHeight - 170;
  let w = Math.min(maxW, maxH * aspect), h = w / aspect;
  w = Math.round(w);
  h = Math.round(h);
  const left = Math.round((innerWidth - w) / 2);
  const top = Math.round(Math.max(76, (innerHeight - 90 - h) / 2 + 20));
  Object.assign(card.style, { left: left + "px", top: top + "px", width: w + "px", height: h + "px" });
  box = { left, top, width: w, height: h };
  // Cap the pixel count so the blur passes stay cheap on big screens.
  dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / (w * h)));
  ink.width = Math.round(w * dpr);
  ink.height = Math.round(h * dpr);
  surface.resize(ink.width, ink.height, dpr);
  redrawInk();
}

// ---------------------------------------------------------------- strokes
// Points are stored in card widths, so strokes survive a resize.
const strokes = [];
let active = null;

function prepare() {
  ictx.lineCap = ictx.lineJoin = "round";
  ictx.strokeStyle = ictx.fillStyle = "#fff";
}
function px(p) {
  const s = box.width * dpr;
  return [p.x * s, p.y * s, p.w * s];
}
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: (a.w + b.w) / 2 });

// Words version: instead of a line, the stroke lays a sentence along its path.
// We walk along the path, and each time we've travelled the width of the next
// letter we stamp it, rotated to the direction of travel (the path's tangent).
// The sentence carries on from one stroke to the next.
const WORDS = document.body.dataset.mode === "words";
let wordCursor = 0;
function wordsText() {
  return ($("words")?.value || "").replace(/\s+/g, " ").trim() + " · ";
}
function drawLetters(points, i) {
  if (i === 0) {
    points.walk = { idx: points.start, next: 0 };
    return;
  }
  const text = points.text, walk = points.walk;
  const [x0, y0, w] = px(points[i - 1]), [x1, y1] = px(points[i]);
  const size = w * 2.3;
  ictx.font = `italic 600 ${size}px Georgia, "Times New Roman", serif`;
  ictx.textAlign = "left";
  ictx.textBaseline = "middle";
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (!len) return;
  const angle = Math.atan2(y1 - y0, x1 - x0);
  let along = walk.next; // distance into this segment where the next letter goes
  while (along <= len) {
    const ch = text[walk.idx % text.length];
    const x = x0 + ((x1 - x0) * along) / len, y = y0 + ((y1 - y0) * along) / len;
    ictx.save();
    ictx.translate(x, y);
    ictx.rotate(angle);
    ictx.fillText(ch, 0, 0);
    ictx.restore();
    walk.idx++;
    along += ictx.measureText(ch).width + size * 0.04;
  }
  walk.next = along - len;
  if (points === active?.points) wordCursor = walk.idx;
}

// Strokes are drawn as quadratic curves through the midpoints between samples,
// which turns a jagged polyline into a smooth line without adding lag.
function drawPiece(points, i, closing) {
  if (WORDS) return closing ? undefined : drawLetters(points, i);
  const n = i + 1;
  if (n === 1) {
    const [x, y, w] = px(points[0]);
    ictx.beginPath();
    ictx.arc(x, y, w / 2, 0, Math.PI * 2);
    ictx.fill();
    return;
  }
  let from, ctrl, to;
  if (closing) {
    from = n > 2 ? mid(points[n - 2], points[n - 1]) : points[0];
    to = points[n - 1];
  } else if (n === 2) {
    from = points[0];
    to = mid(points[0], points[1]);
  } else {
    from = mid(points[n - 3], points[n - 2]);
    ctrl = points[n - 2];
    to = mid(points[n - 2], points[n - 1]);
  }
  const [x0, y0] = px(from), [x1, y1, w] = px(to);
  ictx.lineWidth = w;
  ictx.beginPath();
  ictx.moveTo(x0, y0);
  if (ctrl) {
    const [cx, cy] = px(ctrl);
    ictx.quadraticCurveTo(cx, cy, x1, y1);
  } else ictx.lineTo(x1, y1);
  ictx.stroke();
}
function drawStroke(points, done) {
  for (let i = 0; i < points.length; i++) drawPiece(points, i, false);
  if (done && points.length > 1) drawPiece(points, points.length - 1, true);
}
function redrawInk() {
  ictx.fillStyle = "#000";
  ictx.fillRect(0, 0, ink.width, ink.height);
  prepare();
  for (const s of strokes) drawStroke(s, true);
  if (active) drawStroke(active.points, false);
  surface.setInk(ink);
  needsRender = true;
}

// x, y in CSS pixels relative to the card.
function begin(x, y, t, pressure = 1) {
  active = { points: [], last: null, w: state.width * pressure };
  active.points.start = wordCursor;
  active.points.text = wordsText();
  add(x, y, t, pressure);
}
function add(x, y, t, pressure = 1) {
  if (!active) return;
  const last = active.last;
  if (last && Math.hypot(x - last.x, y - last.y) < 0.75) return;
  // Taper: fast strokes get thinner, like a nib dragged quickly.
  const speed = last ? Math.hypot(x - last.x, y - last.y) / Math.max(0.004, t - last.t) : 0;
  // (Letters keep one size, so the words version skips the taper.)
  const target = WORDS ? state.width * pressure : state.width * pressure * (1.12 - 0.5 * Math.min(1, speed / 1500));
  active.w += (target - active.w) * 0.35;
  active.last = { x, y, t };
  const s = box.width;
  active.points.push({ x: x / s, y: y / s, w: active.w / s });
  prepare();
  drawPiece(active.points, active.points.length - 1, false);
  surface.setInk(ink);
  needsRender = true;
}
function end() {
  if (!active) return;
  if (active.points.length) {
    prepare();
    if (active.points.length > 1) drawPiece(active.points, active.points.length - 1, true);
    strokes.push(active.points);
    surface.setInk(ink);
    needsRender = true;
  }
  active = null;
}

// ---------------------------------------------------------------- light
function setLight(sx, sy) {
  // Screen position relative to the card centre → direction towards the lamp.
  // GL's y axis points up, the screen's points down.
  const lx = Math.max(-1.4, Math.min(1.4, (sx - box.left - box.width / 2) / (box.width / 2)));
  const ly = Math.max(-1.4, Math.min(1.4, -(sy - box.top - box.height / 2) / (box.height / 2)));
  const target = [lx * 0.85, ly * 0.85, 0.6];
  // Ease towards the target so the glint glides instead of jumping.
  for (let i = 0; i < 3; i++) state.light[i] += (target[i] - state.light[i]) * 0.3;
  needsRender = true;
}

// ---------------------------------------------------------------- mouse, touch, pen
let pointerId = null;
gl.addEventListener("pointerdown", (e) => {
  if (pointerId !== null || handPen.down) return;
  pointerId = e.pointerId;
  gl.setPointerCapture(e.pointerId);
  begin(e.offsetX, e.offsetY, e.timeStamp / 1000, pressureOf(e));
});
gl.addEventListener("pointermove", (e) => {
  if (e.pointerId !== pointerId) return;
  for (const c of e.getCoalescedEvents?.() ?? [e])
    add(c.offsetX, c.offsetY, c.timeStamp / 1000, pressureOf(c));
});
const stop = (e) => {
  if (e.pointerId !== pointerId) return;
  pointerId = null;
  end();
};
gl.addEventListener("pointerup", stop);
gl.addEventListener("pointercancel", stop);
function pressureOf(e) {
  return e.pointerType === "pen" ? 0.35 + 1.1 * e.pressure : 1;
}
// With no hand on the lamp, the mouse moves it.
addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse" && !lightHandSeen) setLight(e.clientX, e.clientY);
});

// ---------------------------------------------------------------- hand tracking
const video = $("video"), skeleton = $("skeleton"), sctx = skeleton.getContext("2d");
const camStatus = $("camStatus"), pinchMeter = $("pinchMeter");
const penFilter = new OneEuro2D({ minCutoff: 1.2, beta: 0.02 });
const handPen = { down: false, lastSeen: 0, at: null };
let tracker = null, stream = null, lastVideoTime = -1, lightHandSeen = false;
let pinchClose = 0.32;

// The video fills the screen with object-fit: cover (scaled up until it covers
// the window, overflow cropped) and mirrored. Map landmarks through that same
// transform, so the pen sits exactly on your fingertip in the background.
function toScreen(p) {
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
  const scale = Math.max(innerWidth / vw, innerHeight / vh);
  const dw = vw * scale, dh = vh * scale;
  return [(innerWidth - dw) / 2 + (1 - p.x) * dw, (innerHeight - dh) / 2 + p.y * dh];
}

async function startCamera() {
  $("cam").hidden = false;
  $("bg").hidden = false;
  document.body.classList.add("camera");
  camStatus.textContent = "Starting the camera…";
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch (e) {
    camStatus.textContent = "The camera is off or blocked. You can still draw with the mouse.";
    $("bg").hidden = true;
    document.body.classList.remove("camera");
    $("camera").textContent = "Use camera";
    return;
  }
  video.srcObject = stream;
  await video.play();
  skeleton.width = video.videoWidth;
  skeleton.height = video.videoHeight;
  $("camera").textContent = "Stop camera";
  $("camera").classList.remove("primary");
  if (!tracker) {
    camStatus.textContent = "Loading the hand model (about 8 MB, once)…";
    try {
      tracker = await createTracker();
    } catch (e) {
      camStatus.textContent = "Couldn't load hand tracking: " + e.message;
      return;
    }
  }
  camStatus.textContent = "Show your hand to the camera.";
  $("hintText").textContent =
    "The pen follows your fingertip on screen. Pinch thumb and index finger to draw, open them to lift the pen. Your other hand moves the lamp.";
}
function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
  $("cam").hidden = true;
  $("bg").hidden = true;
  document.body.classList.remove("camera");
  $("camera").textContent = "Use camera";
  $("camera").classList.add("primary");
  liftHandPen();
  cursor.classList.remove("on");
  lamp.classList.remove("on");
  lightHandSeen = false;
}
$("camera").addEventListener("click", () => (stream ? stopCamera() : startCamera()));

function liftHandPen() {
  if (handPen.down) end();
  handPen.down = false;
  cursor.classList.remove("down");
}

function track(now) {
  if (!tracker || !stream || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  const result = tracker.detectForVideo(video, now);
  const aspect = video.videoWidth / video.videoHeight;
  const hands = result.landmarks.map((lm) => describeHand(lm, aspect));
  const t = now / 1000;

  // Which hand holds the pen? Keep the one that was drawing; otherwise the
  // one that is pinching; otherwise the one nearest the last pen position.
  let pen = null;
  if (hands.length === 1) pen = hands[0];
  else if (hands.length === 2) {
    const near = (h) => (handPen.at ? Math.hypot(h.pen.x - handPen.at.x, h.pen.y - handPen.at.y) : 0);
    const pinching = hands.filter((h) => h.pinch < pinchClose);
    if (handPen.down || pinching.length !== 1) pen = near(hands[0]) <= near(hands[1]) ? hands[0] : hands[1];
    else pen = pinching[0];
  }
  const lightHand = hands.find((h) => h !== pen);

  drawSkeleton(hands, pen);

  if (!pen) {
    pinchMeter.style.width = "0";
    // A tracker drops a frame now and then; only lift the pen after a short gap.
    if (now - handPen.lastSeen > 180) {
      liftHandPen();
      penFilter.reset();
      handPen.at = null;
      cursor.classList.remove("on");
    }
    camStatus.textContent = "Show your hand to the camera.";
  } else {
    handPen.lastSeen = now;
    handPen.at = pen.pen;
    const [rx, ry] = toScreen(pen.pen);
    const [sx, sy] = penFilter.filter(rx, ry, t);
    cursor.style.transform = `translate(${sx}px, ${sy}px)` + (handPen.down ? " scale(.7)" : "");
    cursor.classList.add("on");
    // Show how closed the pinch is: full bar = touching.
    pinchMeter.style.width = Math.max(0, Math.min(100, (1 - pen.pinch / (pinchClose * 3)) * 100)) + "%";

    // Hysteresis: close below the threshold, but only reopen well above it,
    // so a pinch hovering at the threshold doesn't flicker the pen up and down.
    if (!handPen.down && pen.pinch < pinchClose && pointerId === null) {
      handPen.down = true;
      cursor.classList.add("down");
      begin(sx - box.left, sy - box.top, t);
    } else if (handPen.down && pen.pinch > pinchClose * 1.4) {
      liftHandPen();
    } else if (handPen.down) {
      add(sx - box.left, sy - box.top, t);
    }
    camStatus.textContent = handPen.down ? "Drawing…" : lightHand ? "Pinch to draw · other hand holds the lamp" : "Pinch to draw";
  }

  if (lightHand) {
    lightHandSeen = true;
    const [lx, ly] = toScreen(lightHand.palm);
    setLight(lx, ly);
    lamp.style.transform = `translate(${lx}px, ${ly}px)`;
    lamp.classList.add("on");
  } else {
    lightHandSeen = false;
    lamp.classList.remove("on");
  }
}

function drawSkeleton(hands, pen) {
  const w = skeleton.width, h = skeleton.height;
  sctx.clearRect(0, 0, w, h);
  for (const hand of hands) {
    const lm = hand.landmarks;
    const isPen = hand === pen;
    sctx.strokeStyle = isPen ? "rgba(255,255,255,.8)" : "rgba(255,200,90,.9)";
    sctx.lineWidth = Math.max(2, w / 320);
    sctx.beginPath();
    for (const [a, b] of BONES) {
      sctx.moveTo(lm[a].x * w, lm[a].y * h);
      sctx.lineTo(lm[b].x * w, lm[b].y * h);
    }
    sctx.stroke();
    if (isPen) {
      sctx.fillStyle = handPen.down ? "#fff" : "rgba(255,255,255,.2)";
      sctx.beginPath();
      sctx.arc(hand.pen.x * w, hand.pen.y * h, Math.max(6, w / 100), 0, Math.PI * 2);
      sctx.fill();
      sctx.stroke();
    }
  }
}

// ---------------------------------------------------------------- toolbar
function hex(c) {
  return c.slice(1).match(/../g).map((v) => parseInt(v, 16) / 255);
}
function pick(group, el) {
  for (const b of group.querySelectorAll("button")) b.setAttribute("aria-pressed", b === el ? "true" : "false");
}
function setColour(c, el) {
  const rgb = hex(c);
  // Leave white paper a little headroom so its lit slopes don't clip.
  state.colour = state.material === 2 ? rgb.map((v) => v * 0.955) : rgb;
  pick($("swatches"), el);
  needsRender = true;
}
function setMaterial(i) {
  state.material = i;
  pick($("materials"), $("materials").children[i]);
  const m = MATERIALS[i];
  // Each material starts with the press the card gives it (pearl is engraved).
  setSign(m.press);
  const sw = $("swatches");
  sw.replaceChildren(
    ...m.colours.map((c) => {
      const b = document.createElement("button");
      b.className = "swatch";
      b.style.background = c;
      b.title = c;
      b.setAttribute("aria-label", "Colour " + c);
      b.onclick = () => setColour(c, b);
      return b;
    }),
  );
  setColour(m.colours[0], sw.firstChild);
}
function setSign(s) {
  state.sign = s;
  pick($("press"), $("press").querySelector(`[data-sign="${s}"]`));
  needsRender = true;
}
$("materials").addEventListener("click", (e) => {
  const b = e.target.closest("[data-material]");
  if (b) setMaterial(+b.dataset.material);
});
$("press").addEventListener("click", (e) => {
  const b = e.target.closest("[data-sign]");
  if (b) setSign(+b.dataset.sign);
});
$("width").addEventListener("input", (e) => (state.width = +e.target.value));
function undo() {
  end();
  const gone = strokes.pop();
  if (gone && WORDS) wordCursor = gone.start;
  redrawInk();
}
function clear() {
  end();
  strokes.length = 0;
  wordCursor = 0;
  redrawInk();
}
$("undo").onclick = undo;
$("clear").onclick = clear;
$("save").onclick = () => {
  // Render and read back in the same task, before the browser clears the buffer.
  draw();
  gl.toBlob((blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `pressed-${MATERIALS[state.material].name.toLowerCase()}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
};

// Tuning panel: live One Euro and pinch parameters.
$("tuneBtn").onclick = () => {
  const open = $("tune").hidden;
  $("tune").hidden = !open;
  $("tuneBtn").setAttribute("aria-expanded", String(open));
};
function bindRange(id, format, apply) {
  const input = $(id), out = $(id + "Out");
  const update = () => {
    out.textContent = format(+input.value);
    apply(+input.value);
  };
  input.addEventListener("input", update);
  update();
}
bindRange("minCutoff", (v) => v.toFixed(1) + " Hz", (v) => penFilter.set({ minCutoff: v }));
bindRange("beta", (v) => v.toFixed(3), (v) => penFilter.set({ beta: v }));
bindRange("pinch", (v) => v.toFixed(2), (v) => (pinchClose = v));
bindRange("depth", (v) => v.toFixed(1) + " px", (v) => ((state.depth = v), (needsRender = true)));

addEventListener("keydown", (e) => {
  if (e.target.closest("input, textarea, [contenteditable]")) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    undo();
  } else if (e.metaKey || e.ctrlKey || e.altKey) return;
  else if (e.key >= "1" && e.key <= "3") setMaterial(+e.key - 1);
  else if (e.key.toLowerCase() === "e") setSign(-state.sign);
  else if (e.key.toLowerCase() === "c") clear();
});

// ---------------------------------------------------------------- loop
function draw() {
  surface.render({
    material: state.material,
    tint: state.colour,
    sign: state.sign,
    depth: state.depth,
    light: state.light,
  });
  needsRender = false;
}
function frame(now) {
  track(now);
  if (needsRender) draw();
  requestAnimationFrame(frame);
}

addEventListener("resize", layout);
setMaterial(0);
layout();
requestAnimationFrame(frame);

// For automated checks.
window.__handDraw = {
  state, strokes, begin, add, end, setLight, setMaterial, setSign,
  box: () => box,
  set tracker(t) { tracker = t; },
};
