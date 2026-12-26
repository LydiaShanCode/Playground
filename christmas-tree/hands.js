// Camera and hand tracking. Video frames stay on this laptop: they go to the
// hand model running in this browser and nowhere else.
//
// Two separate jobs happen here:
//   detection  "there is a hand in this picture"           (hands-model.js)
//   identity   "it's the same hand as a moment ago"        (HandTracker, below)
// What a hand is trying to do is decided in app.js.

const FEW = 2, MANY = 8;                   // Searching for a hand that isn't there is slow, so look for only as many as there are.
const SCOUT_EVERY = 350;                   // A second helper checks this often (milliseconds) whether more hands have joined.
export const CLOSE = 0.66, OPEN = 0.44;    // grip needed to grab, and to let go. Two numbers, so a grab doesn't flicker
const KEEP = 400;                          // how long to remember a hand that vanished, in milliseconds

export async function startCamera(video) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: "user" } });
  video.srcObject = stream; video.muted = true; video.playsInline = true; await video.play();
  return stream;
}

// Start the model in a background worker, or on the page if that fails.
// Either way you get { runsOn, lookFor(n), read(picture, time) -> {found, frame} }.
export async function loadHands() {
  try {
    const main = await inBackground(FEW);
    inBackground(MANY).then((s) => { main.scout = s; }).catch((e) => { console.warn("No second helper, so always look for four hands:", e); main.lookFor(main.least = 4); });
    return main;
  } catch (e) { console.warn("Hand tracking runs on the page instead of in the background:", e); }
  const { createModel } = await import("./hands-model.js"), model = await createModel(4, false);
  return { least: 4, runsOn: model.runsOn, lookFor: model.lookFor, read: async (frame, time) => ({ found: model.read(frame, time), frame }) };
}
function inBackground(howMany) {
  return new Promise((ok, no) => {
    const worker = new Worker(new URL("./hands-worker.js", import.meta.url), { type: "module" }); let waiting = null, ready = false;
    const fail = (e) => { if (ready) { waiting?.no(e); waiting = null; } else { clearTimeout(late); worker.terminate(); no(e); } };
    const late = setTimeout(() => fail(new Error("it took too long to start")), 40000);
    worker.onerror = (e) => fail(new Error(e.message || "the worker didn't start"));
    worker.onmessage = ({ data }) => {
      if (data.error) return fail(new Error(data.error));
      if (data.ready) { ready = true; clearTimeout(late); return ok({ least: FEW, runsOn: data.runsOn, lookFor: (n) => worker.postMessage({ lookFor: n }), read: (frame, time) => new Promise((ok, no) => { waiting = { ok, no }; worker.postMessage({ frame, time }, [frame]); }) }); }
      waiting?.ok(data); waiting = null;
    };
    worker.postMessage({ start: howMany });
  });
}

// One Euro filter: heavy smoothing when still, so the cursor doesn't shake; almost
// none when moving, because smoothing is also delay.
class OneEuro {
  x = null; dx = 0;
  filter(value, dt) {
    if (this.x === null) return this.x = value;
    const a = (hz) => 1 / (1 + 1 / (2 * Math.PI * hz * dt));
    this.dx += a(5) * ((value - this.x) / dt - this.dx);
    return this.x += a(1.3 + 32 * Math.max(0, Math.abs(this.dx) - 0.06)) * (value - this.x);
  }
}

let nextId = 1;
export class HandTracker {
  hands = [];          // {id, x, y (0-1 on screen, mirrored), size, grip 0-1, closed, armed, steady, stale, vx, vy, curls, points, side}
  stats = { found: 0, fps: 30, ms: 0, delay: 0, camera: 30, runsOn: "" };       // delay: from the camera handing over a picture to its hands being known
  busy = false; next = null; lastTime = 0; every = 33; looking = FEW; fewer = 0; scouted = 0; view = null;
  // onPicture(frame) gets the exact picture the hands were found in.
  constructor(engine, video, onPicture) {
    this.engine = engine; this.video = video; this.onPicture = onPicture; this.stats.runsOn = engine?.runsOn ?? ""; this.looking = engine?.least ?? FEW;
    if (video?.requestVideoFrameCallback) this.#listen(); else if (video?.play) this.#poll();
  }

  // Call every frame. view: how the video is cropped to fill the screen.
  update(now, view) { this.view = view; this.#age(now); return this.hands; }

  // The browser says when the camera has really sent a new picture. (video.currentTime keeps
  // ticking in between, so trusting it means studying the same picture twice.)
  #listen() { let last = 0; const got = (now) => { if (last) this.stats.camera += (1000 / Math.max(5, now - last) - this.stats.camera) * 0.06; last = now; this.#arrived(performance.now()); this.video.requestVideoFrameCallback(got); }; this.video.requestVideoFrameCallback(got); }
  #poll() { setInterval(() => this.video.readyState >= 2 && this.#arrived(performance.now()), 33); }
  #arrived(at) { this.next = at; if (!this.busy) this.#work(); }
  async #work() {
    this.busy = true;
    while (this.next !== null) { const at = this.next; this.next = null; try { await this.#look(at); } catch (e) { console.warn("Missed a picture:", e); } }      // straight on to the newest picture, never a backlog
    this.busy = false;
  }
  async #look(at) {
    if (!this.view) return; const { engine, stats } = this, { found, frame } = await engine.read(await createImageBitmap(this.video), at), now = performance.now();
    stats.delay += (now - at - stats.delay) * 0.1; this.onPicture?.(frame, found.ms);
    if (engine.scout && !this.scouting && now - this.scouted > SCOUT_EVERY && this.looking < MANY) this.#scout(frame, now); else frame.close?.();
    this.feed(found, now, this.view); this.#howMany(now);
  }
  // Has anyone else put a hand up?
  async #scout(frame, now) {
    this.scouting = true; this.scouted = now;
    try { const { found, frame: done } = await this.engine.scout.read(frame, now); done.close?.(); const palms = []; for (const p of found.points) if (!palms.some((q) => Math.hypot(p[9].x - q.x, p[9].y - q.y) < 0.05)) palms.push(p[9]); if (palms.length > this.looking) this.#lookFor(palms.length); }
    catch (e) { console.warn(e); } finally { this.scouting = false; }
  }
  #howMany(now) { if (this.stats.found >= this.looking || this.looking <= this.engine.least) this.fewer = now; else if (now - this.fewer > 2500) this.#lookFor(Math.max(this.engine.least, this.stats.found)); }
  #lookFor(n) { this.looking = Math.min(MANY, n); this.fewer = performance.now(); this.engine.lookFor(this.looking); }

  // Work out which hand is which.
  feed(found, now, view) {
    const { stats } = this, dt = Math.min(0.2, Math.max(0.008, (now - this.lastTime) / 1000)); if (this.lastTime) this.every += (Math.min(1000, now - this.lastTime) - this.every) * 0.3; this.lastTime = now;
    stats.ms += (found.ms - stats.ms) * 0.1; stats.fps = 1000 / this.every;
    const apart = (a, b) => Math.hypot((a.x - b.x) * view.aspect, a.y - b.y);
    // The model sometimes reports one hand twice. Two skeletons lying on top of each other are one hand.
    const seen = []; found.points.forEach((lm, i) => { const f = describe(lm, found.world[i], found.aspect, view, found.sides[i]); if (!seen.some((o) => overlap(o, f, apart) < Math.max(o.size, f.size) * 0.35)) seen.push(f); });
    stats.found = seen.length;

    // Match each one to the hand it most likely continues: nearest to where that hand was heading.
    const pairs = [], usedF = new Set(), usedH = new Set();
    this.hands.forEach((h) => { const t = Math.min(0.15, (now - h.seen) / 1000), ahead = { x: h.palm.x + h.vx * t / view.aspect, y: h.palm.y + h.vy * t };
      seen.forEach((f) => { const d = Math.min(apart(f.palm, ahead), apart(f.palm, h.palm)); pairs.push([d + (f.side && h.side && f.side !== h.side ? 0.12 : 0), f, h]); }); });
    pairs.sort((a, b) => a[0] - b[0]);
    const join = (reach) => { for (const [d, f, h] of pairs) if (d < reach && !usedF.has(f) && !usedH.has(h)) { usedF.add(f); usedH.add(h); this.#apply(h, f, dt, now, view); } };
    join(0.25);
    join(0.6);       // someone left over, and a hand just went missing: a fast hand, not a new one
    for (const f of seen) if (!usedF.has(f)) { const h = { id: "hand" + nextId++, fx: new OneEuro(), fy: new OneEuro(), closed: false, armed: false, frames: 0, size: f.size, grip: f.grip, vx: 0, vy: 0, palm: f.palm, seen: now }; this.#apply(h, f, dt, now, view); this.hands.push(h); usedH.add(h); }
    // A remembered hand under a real one is a ghost: forget it now.
    this.hands = this.hands.filter((h) => usedH.has(h) || !this.hands.some((o) => usedH.has(o) && apart(o.palm, h.palm) < o.size));
    this.#age(now); return this.hands;
  }
  #age(now) { // on a slow laptop pictures come less often, so wait longer before calling a hand lost
    const { every } = this; this.hands = this.hands.filter((h) => now - h.seen < Math.max(KEEP, Math.min(1500, every * 3))); for (const h of this.hands) h.stale = now - h.seen > Math.max(120, Math.min(900, every * 2)); }
  #apply(h, f, dt, now, view) {
    const since = Math.max(dt, (now - h.seen) / 1000), k = 1 - Math.exp(-dt * 18);
    if (h.frames) { h.vx += ((f.palm.x - h.palm.x) * view.aspect / since - h.vx) * k; h.vy += ((f.palm.y - h.palm.y) / since - h.vy) * k; }
    h.x = h.fx.filter(f.x, dt); h.y = h.fy.filter(f.y, dt); h.size += (f.size - h.size) * 0.15; h.seen = now; h.frames++;
    h.grip += (f.grip - h.grip) * (1 - Math.exp(-dt * 45));                       // steady the reading a little
    h.steady = h.frames >= 3;                                                     // one odd frame is not a hand
    if (h.grip < 0.55) h.armed = true;                                            // seen open, so closing it now means something
    h.closed = h.armed && h.steady && h.grip > (h.closed ? OPEN : CLOSE);
    h.palm = f.palm; h.curls = f.curls; h.points = f.points; h.side = f.side;
  }
}
function overlap(a, b, apart) { return a.points.reduce((s, p, i) => s + apart(p, b.points[i]), 0) / a.points.length; }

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
  // The cursor sits in the hollow of the hand, between the knuckles and the
  // fingertips: where the ornament would be if you were really holding it.
  const knuckles = mean([5, 9, 13, 17]), tips = mean([4, 8, 12]);
  return { x: knuckles.x * 0.55 + tips.x * 0.45, y: knuckles.y * 0.55 + tips.y * 0.45, palm: mean([0, 9]), size: size / view.h, curls, grip: Math.max(fist, pinch, cup), points, side };
}
