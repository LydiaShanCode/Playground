// Camera and hand tracking (MediaPipe Hand Landmarker, runs in the browser).
// Video frames stay on this laptop: they go to the model on this page and nowhere else.
//
// update() returns one "grabber" per hand: where the pinch is on screen, and
// whether it's closed. Mouse and touch make the same kind of grabber, so the
// rest of the app doesn't care which one is holding the ornament.

const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const MAX_HANDS = 8;                       // four people, two hands each
const CLOSE = 0.34, OPEN = 0.52;           // two thresholds, so a pinch doesn't flicker

export async function startCamera(video) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: "user" } });
  video.srcObject = stream; video.muted = true; video.playsInline = true; await video.play();
  return stream;
}

export async function loadHands() {
  const { FilesetResolver, HandLandmarker } = await import(`${CDN}/vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
  const make = (delegate) => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numHands: MAX_HANDS, minHandDetectionConfidence: 0.45, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
  try { return await make("GPU"); } catch { return await make("CPU"); }
}

// One Euro filter: heavy smoothing when still, light smoothing when fast.
class OneEuro {
  x = null; dx = 0;
  filter(value, dt) {
    if (this.x === null) return this.x = value;
    const a = (hz) => 1 / (1 + 1 / (2 * Math.PI * hz * dt));
    this.dx += a(1) * ((value - this.x) / dt - this.dx);
    return this.x += a(1.6 + 5 * Math.abs(this.dx)) * (value - this.x);
  }
}

let nextId = 1;
export class HandTracker {
  hands = [];          // {id, x, y (0-1 on screen, mirrored), size, pinching, seen}
  lastVideo = -1; lastTime = 0;
  constructor(model, video) { this.model = model; this.video = video; }

  // view: how the video is cropped to fill the screen
  update(now, view) {
    const { video } = this;
    if (video.readyState < 2 || video.currentTime === this.lastVideo) return this.hands;
    const dt = Math.min(0.2, Math.max(0.008, (now - this.lastTime) / 1000)); this.lastTime = now; this.lastVideo = video.currentTime;
    const found = this.model.detectForVideo(video, now).landmarks.map((lm) => describe(lm, video.videoWidth / video.videoHeight, view));
    // Match each detection to the nearest hand from the last frame, closest pairs first.
    const pairs = []; found.forEach((f, i) => this.hands.forEach((h) => pairs.push([Math.hypot((f.palm.x - h.palm.x) * view.aspect, f.palm.y - h.palm.y), i, h])));
    pairs.sort((a, b) => a[0] - b[0]); const usedF = new Set(), usedH = new Set();
    for (const [d, i, h] of pairs) if (d < 0.22 && !usedF.has(i) && !usedH.has(h)) { usedF.add(i); usedH.add(h); this.#apply(h, found[i], dt, now); }
    found.forEach((f, i) => { if (!usedF.has(i)) { const h = { id: "hand" + nextId++, fx: new OneEuro(), fy: new OneEuro(), pinching: false, size: f.size }; this.#apply(h, f, dt, now); this.hands.push(h); } });
    // Keep a lost hand for a moment, so one missed frame doesn't drop the ornament.
    this.hands = this.hands.filter((h) => now - h.seen < 280);
    return this.hands;
  }
  #apply(h, f, dt, now) {
    h.x = h.fx.filter(f.x, dt); h.y = h.fy.filter(f.y, dt); h.palm = f.palm; h.size += (f.size - h.size) * 0.15; h.seen = now;
    h.pinching = f.pinch < (h.pinching ? OPEN : CLOSE);
  }
}

function describe(lm, aspect, view) {
  const d = (a, b) => Math.hypot((lm[a].x - lm[b].x) * aspect, lm[a].y - lm[b].y);
  // Dividing by the hand's own size makes a pinch mean the same thing near and far.
  // Two rulers (length and width of the palm), so a tilted hand still measures right.
  const size = Math.max(d(0, 9), d(5, 17) * 1.35, 1e-4);
  const place = (x, y) => ({ x: 1 - (x - view.x0) / view.w, y: (y - view.y0) / view.h });
  const p = place((lm[4].x + lm[8].x) / 2, (lm[4].y + lm[8].y) / 2), palm = place((lm[0].x + lm[9].x) / 2, (lm[0].y + lm[9].y) / 2);
  return { ...p, palm, size: size / view.h, pinch: d(4, 8) / size };
}
