// The hand model itself (MediaPipe Hand Landmarker). Normally hands-worker.js
// runs this in the background; if a browser can't do that, the page runs it.
const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export async function createModel(numHands, inWorker) {
  const { FilesetResolver, HandLandmarker } = await import(`${CDN}/vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${CDN}/wasm`, inWorker);
  const make = (delegate) => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numHands, minHandDetectionConfidence: 0.45, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
  let model, runsOn = "GPU"; try { model = await make("GPU"); } catch { model = await make("CPU"); runsOn = "CPU"; }
  return {
    runsOn,
    lookFor: (n) => model.setOptions({ numHands: n }),
    read(image, time) {
      const start = performance.now(), r = model.detectForVideo(image, time);
      return { points: r.landmarks, world: r.worldLandmarks, sides: r.landmarks.map((_, i) => r.handedness?.[i]?.[0]?.categoryName ?? ""), aspect: image.width / image.height, ms: performance.now() - start };
    },
  };
}
