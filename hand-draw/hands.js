// Hand tracking with MediaPipe's Hand Landmarker, running in the browser.
//
// For every video frame the model returns up to two hands, each as 21
// landmarks (x, y in 0–1 of the frame, z = relative depth). The ones used here:
//
//    4 thumb tip      8 index tip      0 wrist
//    9 middle-finger knuckle (base)   5, 13, 17 the other knuckles
//
// Nothing leaves the device: the model and its WebAssembly runtime are
// downloaded once, and the frames are processed locally.

const VERSION = "1.5.0";
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export async function createTracker() {
  const { FilesetResolver, HandLandmarker } = await import(`${CDN}/vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  try {
    return await HandLandmarker.createFromOptions(files, options("GPU"));
  } catch {
    return await HandLandmarker.createFromOptions(files, options("CPU"));
  }
}

const dist = (a, b, aspect) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);

// Turn raw landmarks into what the drawing needs.
// aspect = video width / height, so distances are measured in square units.
export function describeHand(lm, aspect) {
  // Pinch: thumb tip to index tip, divided by the size of the hand
  // (wrist to middle knuckle). Dividing makes it work at any distance from
  // the camera: a far-away hand is small, but so is its pinch gap.
  const size = dist(lm[0], lm[9], aspect) || 1e-6;
  const pinch = dist(lm[4], lm[8], aspect) / size;
  // The pen sits between thumb and index tip. That point barely moves as the
  // fingers close, unlike the index tip, so closing the pinch doesn't jerk the line.
  const pen = { x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 };
  const palm = [0, 5, 9, 13, 17].reduce(
    (s, i) => ({ x: s.x + lm[i].x / 5, y: s.y + lm[i].y / 5 }),
    { x: 0, y: 0 },
  );
  return { pinch, pen, palm, size, landmarks: lm };
}

// Bones to draw in the preview.
export const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];
