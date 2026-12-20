// Hand tracking with MediaPipe's Hand Landmarker, entirely in the browser.
//
// Each video frame goes through a small neural network (WebAssembly + GPU)
// that returns 21 landmarks per hand: x and y from 0 to 1 across the frame,
// plus a relative depth z. Landmark 0 is the wrist, 4 the thumb tip, 8 the
// index fingertip, 9 the base of the middle finger. Nothing leaves the device.

const VERSION = "1.5.0";
// ?mp=<url> lets you point at a local copy of @mediapipe/tasks-vision.
const LIB = new URLSearchParams(location.search).get("mp") ||
  `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

// One Euro filter (Casiez et al. 2012): a low-pass filter whose cutoff rises
// with speed. Slow hand = heavy smoothing (no jitter); fast hand = light
// smoothing (no lag). Two knobs: minCutoff (jitter) and beta (lag).
export class OneEuro {
  constructor(minCutoff = 1.2, beta = 0.012, dCutoff = 1) {
    Object.assign(this, { minCutoff, beta, dCutoff, x: null, dx: 0 });
  }
  static alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }
  filter(value, dt) {
    if (this.x === null || dt <= 0) return (this.x = value);
    const rawSpeed = (value - this.x) / dt;
    this.dx += OneEuro.alpha(this.dCutoff, dt) * (rawSpeed - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += OneEuro.alpha(cutoff, dt) * (value - this.x);
    return this.x;
  }
  reset() { this.x = null; this.dx = 0; }
}

// Turns raw landmarks into what the games need: a pointer and a flick.
export class HandInput {
  constructor() {
    this.fx = new OneEuro();
    this.fy = new OneEuro();
    this.present = false;
    this.x = .5; this.y = .5;
    this.angle = 0;
    this.lift = 0;          // upward palm speed, in hand-lengths per second
    this.armed = true;
    this.lastFlick = 0;
    this.prev = null;
    this.landmarks = null;
  }
  // `marks` is one hand's 21 landmarks (or null), `t` is time in seconds.
  // Returns true on the frame a flick happens.
  update(marks, t) {
    this.landmarks = marks;
    if (!marks) {
      if (this.present) { this.fx.reset(); this.fy.reset(); this.prev = null; }
      this.present = false;
      return false;
    }
    const dt = this.prev ? t - this.prev.t : 0;
    // The camera is a mirror: flip x so moving right moves right.
    // Most people use the middle 70% of the frame, so stretch that to 0..1.
    const tip = marks[8];
    const stretch = (v) => Math.min(1, Math.max(0, (v - .15) / .7));
    this.x = this.fx.filter(stretch(1 - tip.x), dt);
    this.y = this.fy.filter(stretch(tip.y), dt);
    this.present = true;
    const wrist = marks[0], palm = marks[9];
    this.angle = Math.atan2(-(palm.x - wrist.x), -(palm.y - wrist.y));

    // Flick = the palm moves up fast. Dividing by the hand's own length
    // makes the threshold the same whether you sit close or far away.
    const size = Math.hypot(palm.x - wrist.x, palm.y - wrist.y) || .1;
    const y = palm.y / size;
    let flick = false;
    if (this.prev && dt > 0) {
      const speed = -(y - this.prev.y) / dt;
      this.lift += (speed - this.lift) * Math.min(1, dt * 30);
      if (this.armed && this.lift > 5.5 && t - this.lastFlick > .28) {
        flick = true;
        this.armed = false;
        this.lastFlick = t;
      }
      // Re-arm once the hand has slowed down or started back down.
      if (!this.armed && this.lift < 1.2) this.armed = true;
    }
    this.prev = { y, t };
    return flick;
  }
}

export async function startCamera(video, onStatus) {
  onStatus("Asking for the camera…");
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }, audio: false,
  });
  video.srcObject = stream;
  await video.play();
  onStatus("Loading the hand model…");
  const { FilesetResolver, HandLandmarker } = await import(`${LIB}/vision_bundle.mjs`);
  const fileset = await FilesetResolver.forVisionTasks(`${LIB}/wasm`);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: .5,
    minTrackingConfidence: .5,
  });
  let landmarker;
  try {
    landmarker = await HandLandmarker.createFromOptions(fileset, options("GPU"));
  } catch {
    landmarker = await HandLandmarker.createFromOptions(fileset, options("CPU"));
  }
  let lastTime = -1, last = null;
  return {
    // Only run the network when the camera has a new frame.
    detect(now) {
      if (video.readyState < 2 || video.currentTime === lastTime) return last;
      lastTime = video.currentTime;
      const result = landmarker.detectForVideo(video, now);
      // Two hands can be in view (your other hand, someone behind you).
      // The player's hand is the biggest one: the one closest to the camera.
      const size = (m) => Math.hypot(m[0].x - m[9].x, m[0].y - m[9].y);
      const hands = result.landmarks ?? [];
      return (last = hands.reduce((a, m) => (!a || size(m) > size(a) ? m : a), null));
    },
    stop() {
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      landmarker.close();
    },
  };
}
