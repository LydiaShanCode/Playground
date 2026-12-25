// Camera and hand tracking (MediaPipe Hand Landmarker, runs in the browser).
// Video frames stay on this laptop: they go to the model on this page and nowhere else.
//
// update() returns one "grabber" per hand: where it is on screen, and whether
// it's closed. A fist, a cupped hand and a pinch all count as closed. Mouse and touch make the same kind of grabber, so the
// rest of the app doesn't care which one is holding the ornament.

const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const FEW = 4, MANY = 8;                   // looking for fewer hands is faster; it looks for more when the screen fills up
export const CLOSE = 0.62, OPEN = 0.42;    // grip needed to grab, and to let go. Two numbers, so a grab doesn't flicker

export async function startCamera(video) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: "user" } });
  video.srcObject = stream; video.muted = true; video.playsInline = true; await video.play();
  return stream;
}

export async function loadHands() {
  const { FilesetResolver, HandLandmarker } = await import(`${CDN}/vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
  const make = (delegate) => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numHands: FEW, minHandDetectionConfidence: 0.45, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
  try { const m = await make("GPU"); m.runsOn = "GPU"; return m; } catch { const m = await make("CPU"); m.runsOn = "CPU"; return m; }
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
  hands = [];          // {id, x, y (0-1 on screen, mirrored), size, grip 0-1, closed, curls, points, score, side}
  stats = { found: 0, fps: 0, ms: 0, runsOn: "" };
  lastVideo = -1; lastTime = 0; looking = FEW; full = 0;
  constructor(model, video) { this.model = model; this.video = video; this.stats.runsOn = model.runsOn; }

  // view: how the video is cropped to fill the screen
  update(now, view) {
    const { video, stats } = this;
    if (video.readyState < 2 || video.currentTime === this.lastVideo) return this.hands;
    const dt = Math.min(0.2, Math.max(0.008, (now - this.lastTime) / 1000)); this.lastTime = now; this.lastVideo = video.currentTime;
    const start = performance.now(), r = this.model.detectForVideo(video, now);
    stats.ms += (performance.now() - start - stats.ms) * 0.1; stats.fps += (1 / dt - stats.fps) * 0.1; stats.found = r.landmarks.length;
    const found = r.landmarks.map((lm, i) => describe(lm, r.worldLandmarks[i], video.videoWidth / video.videoHeight, view, r.handedness?.[i]?.[0]));
    // Match each detection to the nearest hand from the last frame, closest pairs first.
    const pairs = []; found.forEach((f, i) => this.hands.forEach((h) => pairs.push([Math.hypot((f.palm.x - h.palm.x) * view.aspect, f.palm.y - h.palm.y), i, h])));
    pairs.sort((a, b) => a[0] - b[0]); const usedF = new Set(), usedH = new Set();
    for (const [d, i, h] of pairs) if (d < 0.25 && !usedF.has(i) && !usedH.has(h)) { usedF.add(i); usedH.add(h); this.#apply(h, found[i], dt, now); }
    found.forEach((f, i) => { if (!usedF.has(i)) { const h = { id: "hand" + nextId++, fx: new OneEuro(), fy: new OneEuro(), closed: false, size: f.size, grip: f.grip }; this.#apply(h, f, dt, now); this.hands.push(h); } });
    // Keep a lost hand for a moment, so a few missed frames don't drop the ornament.
    this.hands = this.hands.filter((h) => now - h.seen < 400);
    // Every slot in use? Someone may be missing, so look for more hands.
    this.full = found.length >= this.looking ? this.full + dt : 0;
    if (this.looking === FEW && this.full > 0.6) { this.looking = MANY; this.model.setOptions({ numHands: MANY }); }
    return this.hands;
  }
  #apply(h, f, dt, now) {
    h.x = h.fx.filter(f.x, dt); h.y = h.fy.filter(f.y, dt); h.size += (f.size - h.size) * 0.15; h.seen = now;
    h.grip += (f.grip - h.grip) * (1 - Math.exp(-dt * 28));                       // steady the reading a little
    h.closed = h.grip > (h.closed ? OPEN : CLOSE);
    h.palm = f.palm; h.curls = f.curls; h.points = f.points; h.score = f.score; h.side = f.side;
  }
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const FINGERS = [[5, 8], [9, 12], [13, 16], [17, 20]];     // knuckle and tip of index, middle, ring, little

function describe(lm, world, aspect, view, side) {
  const flat = (a, b) => Math.hypot((lm[a].x - lm[b].x) * aspect, lm[a].y - lm[b].y);
  // "world" points are in metres, in 3D, so they still measure right when the
  // hand is tilted or pointing at the camera. The flat picture doesn't.
  const deep = (a, b) => Math.hypot(world[a].x - world[b].x, world[a].y - world[b].y, world[a].z - world[b].z);
  const palmLength = Math.max(deep(0, 9), 0.03);
  // Curl: a straight finger's tip is far from the wrist, a curled one's is about as near as its knuckle.
  const curls = FINGERS.map(([knuckle, tip]) => clamp01((1.55 - deep(0, tip) / Math.max(deep(0, knuckle), 0.03)) / 0.5));
  // The straightest finger counts double, so pointing or a peace sign isn't a fist.
  const average = (curls[0] + curls[1] + curls[2] + curls[3]) / 4, fist = (average + Math.min(...curls)) / 2;
  // Pinch: the thumb really touching the index or middle fingertip. Resting beside one doesn't count.
  const pinch = clamp01((0.42 - Math.min(deep(4, 8), deep(4, 12)) / palmLength) / 0.28);
  // Cupped, like holding a bauble: fingertips gathered round the thumb. The fingers
  // have to be bent too, or a relaxed flat hand would look like a grab.
  const cup = Math.min(fist * 1.8, clamp01((1.05 - FINGERS.reduce((s, [, tip]) => s + deep(4, tip), 0) / 4 / palmLength) / 0.6));
  const size = Math.max(flat(0, 9), flat(5, 17) * 1.35, 1e-4);
  const place = (p) => ({ x: 1 - (p.x - view.x0) / view.w, y: (p.y - view.y0) / view.h });
  const points = lm.map(place), mean = (ids) => ids.reduce((s, i) => ({ x: s.x + points[i].x / ids.length, y: s.y + points[i].y / ids.length }), { x: 0, y: 0 });
  // The cursor sits mostly on the knuckles: they barely move when the hand closes,
  // so grabbing doesn't jerk it. A little fingertip keeps it where you're reaching.
  const knuckles = mean([5, 9, 13, 17]), tips = mean([4, 8]);
  return { x: knuckles.x * 0.7 + tips.x * 0.3, y: knuckles.y * 0.7 + tips.y * 0.3, palm: mean([0, 9]), size: size / view.h, curls, grip: Math.max(fist, pinch, cup), points, score: side?.score ?? 1, side: side?.categoryName ?? "" };
}
