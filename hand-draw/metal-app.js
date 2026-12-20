// Metal pen: write in the air, and what you write appears as liquid metal.
//
//   pinch (thumb + index)   pen down: write
//   open your fingers       pen up
//   your other hand         moves the light, so the metal catches it
//   hold an open palm still the metal shivers, then evaporates (clear)
//
// No on-screen UI: the only mark that isn't metal is a thin ring around your
// pinch that closes as your fingers do, so you can feel where the pen is.
// Mouse or touch: drag to write. Keys: C clear, S save.

import { createMetal } from "./metal.js";
import { createTracker, describeHand } from "./hands.js";
import { OneEuro2D } from "./one-euro.js";

const $ = (id) => document.getElementById(id);
const video = $("video"), canvas = $("gl");

// Silver, as three tones (deep, mid, pale), linear 0–1.
const SILVER = [[0.07, 0.085, 0.12], [0.5, 0.54, 0.6], [0.98, 0.99, 1]];
const state = { ramp: SILVER, light: [-0.45, 0.6], lightUntil: 0, strokes: 0 };

let metal, tracker, saving = false;
try {
  metal = createMetal(canvas, video);
} catch (e) {
  $("askText").textContent = e.message;
  $("go").hidden = true;
  $("ask").hidden = false;
}

// ---------------------------------------------------------------- coordinates
function cover() {
  const a = innerWidth / innerHeight, va = (video.videoWidth || 4) / (video.videoHeight || 3);
  return a > va ? [1, va / a] : [a / va, 1];
}
// A landmark (video coordinates, unmirrored) → CSS pixels, through the same
// mirror and object-fit: cover crop the picture uses.
//
// Reach: near the edges of the camera picture part of your hand leaves the
// frame and the tracker can no longer read the pinch. So positions are
// stretched towards the edges: d + k·d³ (d = distance from the centre). In
// the middle the slope is 1 and the pen sits exactly on your fingers; the
// cube only takes over near the edges, so the screen's edge is reached while
// your hand is still a safe distance inside the camera frame.
const REACH = 2.2; // with this, 38% out from the centre reaches the edge (50%)
const reach = (d) => Math.max(-0.5, Math.min(0.5, d + REACH * d * d * d));
function toScreen(p) {
  const [cx, cy] = cover();
  return [(0.5 + reach((0.5 - p.x) / cx)) * innerWidth, (0.5 + reach((p.y - 0.5) / cy)) * innerHeight];
}

// ---------------------------------------------------------------- the pen
// Core line radius in CSS pixels, from the screen size. The blur then puffs
// it out to roughly three times that: ~40 px thick on a laptop.
const baseRadius = () => Math.max(5, Math.min(innerWidth, innerHeight) * 0.008);
const blurRadius = () => Math.max(6, Math.min(innerWidth, innerHeight) * 0.0095);

// Raw tracker points are ~30 per second and a little shaky. Two steps turn
// them into handwriting:
//  1. One Euro filter: smooths hard when the hand is slow (no wobble), barely
//     when it's fast (no lag).
//  2. Quadratic curves through the midpoints: each new point p2 bends a curve
//     from mid(p0, p1) to mid(p1, p2) with p1 as the control point. Corners
//     come out round and the line has no visible kinks between samples.
// The width follows speed, like ink: slow strokes swell, quick ones thin out.
class Pen {
  constructor(filter) {
    this.filter = new OneEuro2D(filter);
    this.reset();
  }
  reset() {
    this.down = false;
    this.pts = [];
    this.r = 0;
    this.v = 0;
    this.t = 0;
    this.filter.reset();
  }
  // Returns the smoothed point (CSS px).
  smooth(x, y, t) {
    const s = innerHeight; // filter in screen-height units so its settings don't depend on window size
    const [fx, fy] = this.filter.filter(x / s, y / s, t);
    return [fx * s, fy * s];
  }
  start(p, t) {
    this.down = true;
    this.pts = [p];
    this.t = t;
    this.r = baseRadius();
    // A drop where the pen lands.
    segs.push({ a: p, b: p, ra: this.r * 1.08, rb: this.r * 1.08 });
    state.strokes++;
  }
  move(p, t) {
    const last = this.pts[this.pts.length - 1];
    const dt = Math.max(1 / 120, t - this.t);
    this.t = t;
    const step = Math.hypot(p[0] - last[0], p[1] - last[1]);
    if (step < 0.75) return;
    // Speed (screen heights per second), averaged over ~0.15 s so one fast
    // sample can't pinch the line.
    this.v += (step / dt / innerHeight - this.v) * (1 - Math.exp(-dt / 0.15));
    const R = baseRadius();
    // Slow spots swell into blobs. Fast strokes thin out, but never below 0.9:
    // a thinner core blurs into a field too weak to clear the outline
    // threshold, and the line breaks into beads.
    const target = R * Math.min(1.45, Math.max(0.9, 1.45 - this.v * 0.5));
    // The width eases over ~50 px of line, not per sample: changing it quickly
    // would leave ridges that the chrome picks up as stripes.
    const r0 = this.r;
    this.r += (target - this.r) * (1 - Math.exp(-step / 50));
    this.pts.push(p);
    if (this.pts.length > 3) this.pts.shift();
    if (this.pts.length === 2) {
      curve(this.pts[0], this.pts[0], mid(this.pts[0], this.pts[1]), r0, this.r);
    } else if (this.pts.length === 3) {
      const [p0, p1, p2] = this.pts;
      curve(mid(p0, p1), p1, mid(p1, p2), r0, this.r);
    }
  }
  end() {
    if (this.down && this.pts.length >= 2) {
      const n = this.pts.length;
      const a = mid(this.pts[n - 2], this.pts[n - 1]), b = this.pts[n - 1];
      segs.push({ a, b, ra: this.r, rb: this.r * 1.04 }); // the line runs to its end, with a slight bead
    }
    this.reset();
  }
}
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
let segs = [];
function curve(a, c, b, ra, rb) {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1]);
  const n = Math.max(1, Math.ceil(len / 3));
  let prev = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const p = [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
    segs.push({ a: prev, b: p, ra: ra + (rb - ra) * (t - 1 / n), rb: ra + (rb - ra) * t });
    prev = p;
  }
}

// ---------------------------------------------------------------- gestures
const d2 = (lm, i, j) => Math.hypot(lm[i].x - lm[j].x, lm[i].y - lm[j].y);
// A finger is straight when its tip is well beyond its middle joint, seen from the wrist.
const straight = (lm, tip, pip) => d2(lm, 0, tip) > d2(lm, 0, pip) * 1.12;
const curled = (lm, tip, mcp) => d2(lm, 0, tip) < d2(lm, 0, mcp) * 1.15;
function pose(hand) {
  const lm = hand.landmarks, size = d2(lm, 0, 9) || 1e-6;
  const fingers = [[8, 6, 5], [12, 10, 9], [16, 14, 13], [20, 18, 17]];
  // A flat hand, like a high five. Held still, it wipes the metal away.
  const open = fingers.every(([t, p]) => straight(lm, t, p)) && d2(lm, 4, 5) / size > 0.3;
  // In a fist the thumb rests on the curled index finger, which looks like a
  // pinch to a distance check alone. What gives it away is the index tip
  // folded right back, nearer the wrist than its own knuckle. (In a real
  // pinch the other fingers are often curled too, so only the index decides.)
  const fist = d2(lm, 0, 8) < d2(lm, 0, 5) * 0.97 && fingers.slice(1).every(([t, , m]) => curled(lm, t, m));
  return { open, fist };
}

const pens = [0, 1].map(() => new Pen({ minCutoff: 0.9, beta: 4 }));
const mouse = new Pen({ minCutoff: 4, beta: 0.4 });
let cursor = null;
const gesture = { palmSince: 0, palmAt: null, clearing: 0 };
const PALM_HOLD = 1.3; // seconds
// Thumb-to-index gap, as a share of hand size, below which the pen goes down.
// Fingertip landmarks sit at the very ends of the fingers, so even touching
// pads read as a gap of ~0.15–0.35.
const PINCH_START = 0.38;
// Timing that keeps lines whole when the tracker flickers (seconds).
const START_HOLD = 0.08; // a pinch must last this long before the pen goes down
const RELEASE = 0.2;     // an opened pinch must stay open this long before the pen lifts
const LOST_GRACE = 0.3;  // how long a lost hand can vanish without ending the line
const gates = [0, 1].map(() => ({ pending: [], openSince: 0 }));

// ---------------------------------------------------------------- camera + tracking
async function start() {
  $("ask").hidden = true;
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    await video.play();
  } catch {
    $("askText").textContent = "The metal pen needs your camera.";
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
if (metal) start();

// ?debug shows what the tracker sees, for tuning on a real camera.
const debug = new URLSearchParams(location.search).has("debug")
  ? document.body.appendChild(Object.assign(document.createElement("pre"), {
      style: "position:fixed;left:12px;bottom:12px;margin:0;font:12px/1.4 ui-monospace,monospace;color:#fff;text-shadow:0 1px 2px #0008;pointer-events:none",
    }))
  : null;
let lastVideoTime = -1, seen = [], lostAt = [0, 0];
function track(now) {
  if (!tracker || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  const result = tracker.detectForVideo(video, now);
  const aspect = video.videoWidth / video.videoHeight;
  const t = now / 1000;
  const found = result.landmarks.slice(0, 2).map((lm) => describeHand(lm, aspect));

  // Keep each hand on the same pen between frames: the model's order can swap
  // when two hands are visible, so match by distance to where each was.
  const prev = seen;
  if (found.length === 2 && prev.length === 2) {
    const keep = d(found[0].pen, prev[0].pen) + d(found[1].pen, prev[1].pen);
    const swap = d(found[0].pen, prev[1].pen) + d(found[1].pen, prev[0].pen);
    if (swap < keep) found.reverse();
  }
  seen = found;

  if (debug) debug.textContent = `${fps.toFixed(0)} fps\n` + (found.length
    ? found.map((h, i) => `hand ${i + 1}  gap ${h.pinch.toFixed(2)}  ${pens[i].down ? "WRITING" : ""} ${pose(h).fist ? "fist" : ""} ${pose(h).open ? "palm" : ""}`).join("\n")
    : "no hand");
  cursor = null;
  let freeHand = null, anyPen = false;
  pens.forEach((pen, i) => {
    const hand = found[i], gate = gates[i];
    if (!hand) {
      // The tracker can drop a hand for a moment (fast moves, motion blur).
      // Keep the line alive; if the hand comes back pinching, it joins up.
      if (pen.down && t - lostAt[i] > LOST_GRACE) (pen.end(), (gate.openSince = 0));
      if (!pen.down) gate.pending = [];
      return;
    }
    lostAt[i] = t;
    // Hysteresis: harder to start than to keep going. And never in a fist.
    const pinching = hand.pinch < (pen.down ? 0.55 : PINCH_START) && !pose(hand).fist;
    // The pen point sits between thumb and index tip, so it jumps when the
    // fingers flick open. While the pen waits to lift, hold it where it was
    // instead of feeding that jump into the smoothing.
    const p = pen.down && !pinching ? pen.pts[pen.pts.length - 1] : pen.smooth(...toScreen(hand.pen), t);
    if (!pen.down) {
      // Start time: a pinch must hold for a moment before the pen goes down,
      // so a one-frame flicker doesn't leave a stray drop. The points seen
      // while waiting are kept, and the line is drawn from the first one.
      if (pinching) {
        gate.pending.push([p, t]);
        if (t - gate.pending[0][1] >= START_HOLD) {
          const [first, ...rest] = gate.pending;
          pen.start(first[0], first[1]);
          rest.forEach(([q, tq]) => pen.move(q, tq));
          gate.pending = [];
        }
      } else gate.pending = [];
    } else if (pinching) {
      gate.openSince = 0;
      pen.move(p, t); // after a short flicker this bridges the gap from the last pinched point
    } else {
      // Release time: the pen waits before lifting. Nothing is drawn while it
      // waits, so if you really let go, the line ends where you last pinched.
      gate.openSince ||= t;
      if (t - gate.openSince > RELEASE) {
        pen.end();
        gate.openSince = 0;
      }
    }
    if (pen.down || gate.pending.length) anyPen = true;
    else freeHand = freeHand || hand;
    // The ring: wide when the fingers are apart, closing onto the line as you pinch.
    if (!cursor || pen.down) {
      const R = baseRadius();
      const open = Math.min(1, Math.max(0, (hand.pinch - PINCH_START) / 0.6));
      cursor = { x: p[0], y: p[1], r: pen.down ? R + 4 : R + 6 + open * 26, down: pen.down };
    }
  });

  // The free hand steers the light.
  if (freeHand) {
    const [x, y] = toScreen(freeHand.palm);
    const target = [(x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2];
    state.light = state.light.map((v, k) => v + (target[k] * 1.3 - v) * 0.25);
    state.lightUntil = now + 2500;
  }

  // Poses, only while not writing.
  const h = !anyPen && found.find((f) => pose(f).open);
  if (h) {
    const at = toScreen(h.palm);
    const still = gesture.palmAt && d({ x: at[0], y: at[1] }, { x: gesture.palmAt[0], y: gesture.palmAt[1] }) < innerHeight * 0.04;
    if (!gesture.palmSince || !still) {
      gesture.palmSince = t;
      gesture.palmAt = at;
    }
    if (t - gesture.palmSince > PALM_HOLD && !gesture.clearing && !gesture.palmUsed) {
      gesture.palmUsed = true; // one wipe per hold: lower the hand before the next
      clearAll();
    }
  } else {
    gesture.palmSince = 0;
    gesture.palmAt = null;
    gesture.palmUsed = false;
  }
}
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function clearAll() {
  gesture.clearing = performance.now();
  pens.forEach((p) => p.reset());
}

// ---------------------------------------------------------------- mouse and touch
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  mouse.start(mouse.smooth(e.clientX, e.clientY, e.timeStamp / 1000), e.timeStamp / 1000);
});
canvas.addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse") {
    state.light = [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];
    state.lightUntil = performance.now() + 3000;
  }
  if (mouse.down) {
    for (const c of e.getCoalescedEvents?.() ?? [e])
      mouse.move(mouse.smooth(c.clientX, c.clientY, c.timeStamp / 1000), c.timeStamp / 1000);
  }
});
const up = () => mouse.end();
canvas.addEventListener("pointerup", up);
canvas.addEventListener("pointercancel", up);

// ---------------------------------------------------------------- keys (no on-screen UI)
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === "c") clearAll();
  else if (k === "s") saving = true;
});

// ---------------------------------------------------------------- loop
let last = performance.now(), fps = 60;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  last = now;
  track(now);
  if (now > state.lightUntil) {
    // With nobody steering it, the light drifts so the metal keeps glinting.
    const t = now / 1000;
    state.light = [Math.cos(t * 0.3) * 0.7, 0.5 + 0.3 * Math.sin(t * 0.45)];
  }
  if (metal) {
    metal.stamp(segs);
    segs = [];
    // Holding an open palm: the metal starts to shiver, so you can see the clear coming and stop.
    const holding = gesture.palmSince && !gesture.palmUsed ? Math.max(0, (now / 1000 - gesture.palmSince - 0.3) / (PALM_HOLD - 0.3)) : 0;
    let melt = 0;
    if (gesture.clearing) {
      melt = (now - gesture.clearing) / 800;
      if (melt > 1) {
        metal.clear();
        gesture.clearing = 0;
        melt = 0;
      }
    }
    metal.frame({
      ramp: state.ramp, light: state.light, time: now / 1000, melt, blur: blurRadius(),
      cursor: gesture.clearing ? null : cursor,
      shiver: gesture.clearing ? 1 : Math.min(1, holding),
    });
    if (saving) {
      saving = false;
      canvas.toBlob((blob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "metal-writing.png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// For automated checks.
window.__metal = {
  set tracker(t) { tracker = t; },
  state, gesture, start, clearAll,
  get pose() {
    return seen.map((h) => {
      const lm = h.landmarks, r = (a, b, c, e) => +(d2(lm, a, b) / d2(lm, c, e)).toFixed(2);
      return { pinch: +h.pinch.toFixed(2), ...pose(h),
        ext: [[8, 6], [12, 10], [16, 14], [20, 18]].map(([t, q]) => r(0, t, 0, q)),
        curl: [[8, 5], [12, 9], [16, 13], [20, 17]].map(([t, q]) => r(0, t, 0, q)),
        thumb: r(4, 5, 0, 9), spread: r(8, 20, 0, 9) };
    });
  },
  get hands() { return seen.length; },
};
