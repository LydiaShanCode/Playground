// Runs hand tracking in the background, so finding hands never makes the tree stutter.
// A picture comes in; the same picture goes back out with the hands found in it.
import { createModel } from "./hands-model.js";
let model;
self.onmessage = async ({ data }) => {
  try {
    if (data.start) { model = await createModel(data.start, true); postMessage({ ready: true, runsOn: model.runsOn }); }
    else if (data.lookFor) await model.lookFor(data.lookFor);
    else { const found = model.read(data.frame, data.time); postMessage({ found, frame: data.frame, time: data.time }, [data.frame]); }
  } catch (e) { data.frame?.close(); postMessage({ error: String(e?.message ?? e) }); }
};
