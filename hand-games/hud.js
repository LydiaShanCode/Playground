import { createSurface, pressedText } from "./relief.js";

// The only thing on screen that isn't the game: a pressed pearl bauble that
// starts it. Point at it (index finger out, the other fingers curled) and
// hold still; a ring of beads fills, then it presses.
//
// Poses are measured relative to the hand's own size (wrist to middle
// knuckle), so they work near or far from the camera.

const DWELL = .6; // seconds to hold a fingertip on the bauble

export function createHud(canvas) {
  const render = createSurface(canvas);
  const heights = document.createElement("canvas");
  const hc = heights.getContext("2d");
  const state = { point: false, dwell: 0, play: 0, tip: null, palm: null };
  let scale = 1, clock = 0;

  function resize() {
    scale = Math.min(1.5, devicePixelRatio || 1);
    const w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = heights.width = w;
      canvas.height = heights.height = h;
    }
  }

  // Video landmark (0..1, unmirrored) -> CSS pixel on the full-screen,
  // mirrored, object-fit: cover video.
  function toScreen(m, video) {
    const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
    const s = Math.max(innerWidth / vw, innerHeight / vh);
    return [(1 - m.x) * vw * s + (innerWidth - vw * s) / 2, m.y * vh * s + (innerHeight - vh * s) / 2];
  }

  // Hangs on a thread from the top edge, to one side of the face. You point
  // up at it, so your whole hand stays in the camera's view (a target low on
  // the screen pushes the palm out of frame and tracking drops). It sways a
  // little, like an ornament on a branch.
  function bauble() {
    const r = Math.max(34, Math.min(innerWidth, innerHeight) * .062);
    const ax = innerWidth * .76, len = innerHeight * .34;
    const a = Math.sin(clock * 1.1) * .035 * (1 - Math.min(1, state.dwell / DWELL));
    return { x: ax + Math.sin(a) * len, y: Math.cos(a) * len, r, ax, a };
  }

  function drawBauble(loading, caption) {
    if (state.play <= 0) return;
    const { x, y, r, ax, a } = bauble();
    const pop = 1 - (1 - state.play) ** 3;
    const push = 1 - .1 * Math.min(1, state.dwell / DWELL);
    // Thread: a line of tiny beads from the top edge down to the loop; it
    // drops in as the bauble appears.
    hc.save();
    hc.fillStyle = "#fff";
    const top = y - r * 1.43 * pop;
    for (let t = 0; t < top * pop; t += 7) {
      const k = t / top;
      hc.beginPath();
      hc.arc(ax + (x - ax) * k, t, 1.3, 0, 7);
      hc.fill();
    }
    hc.restore();
    hc.save();
    hc.translate(x, y);
    hc.rotate(a);
    hc.scale(pop * push, pop * push);
    hc.fillStyle = hc.strokeStyle = "#fff";
    hc.shadowColor = "#fff";
    hc.shadowBlur = 6 * scale;
    // Ornament: sphere, cap and hanging loop.
    hc.beginPath();
    hc.arc(0, 0, r, 0, 7);
    hc.fill();
    hc.beginPath();
    hc.roundRect(-r * .2, -r * 1.16, r * .4, r * .22, r * .05);
    hc.fill();
    hc.lineWidth = Math.max(2, r * .06);
    hc.beginPath();
    hc.arc(0, -r * 1.3, r * .13, 0, 7);
    hc.stroke();
    hc.shadowBlur = 0;
    // Pressed play mark.
    hc.globalCompositeOperation = "destination-out";
    hc.globalAlpha = .5;
    hc.beginPath();
    hc.moveTo(-r * .24, -r * .34);
    hc.lineTo(r * .38, 0);
    hc.lineTo(-r * .24, r * .34);
    hc.closePath();
    hc.fill();
    hc.globalCompositeOperation = "source-over";
    // Ring of beads: fills while you dwell; breathes while the camera loads.
    const beads = 32, lit = Math.round(beads * Math.min(1, state.dwell / DWELL));
    for (let i = 0; i < beads; i++) {
      const a = i / beads * Math.PI * 2 - Math.PI / 2;
      const wave = loading ? .5 + .5 * Math.sin(clock * 4 - i * .45) : 0;
      hc.globalAlpha = i < lit ? 1 : .3 + .5 * wave;
      hc.beginPath();
      hc.arc(Math.cos(a) * r * 1.28, Math.sin(a) * r * 1.28, i < lit ? 2.8 : 1.8, 0, 7);
      hc.fill();
    }
    hc.globalAlpha = 1;
    if (caption) {
      const t = pressedText(caption, 18, 600);
      hc.drawImage(t, -t.unitWidth / 2, r * 1.5, t.unitWidth, t.unitHeight);
    }
    hc.restore();
  }

  return function frame({ marks, video, dt, light, showPlay, loading, caption, onPlay }) {
    resize();
    clock += dt;
    if (marks && video) {
      const P = marks.map((m) => toScreen(m, video));
      const d = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]);
      const size = d(0, 9) || 1;
      const curled = (d(0, 12) + d(0, 16) + d(0, 20)) / 3 / size;
      state.tip = P[8];
      state.palm = [(P[0][0] + P[9][0] * 2) / 3, (P[0][1] + P[9][1] * 2) / 3];
      // Pointing = index straight out while the other fingers are curled.
      state.point = d(0, 8) / size > 1.5 && curled < 1.45;
      const b = bauble();
      const on = showPlay && state.play > .6 && state.point &&
        Math.hypot(P[8][0] - b.x, P[8][1] - b.y) < b.r * 1.3;
      state.dwell = on ? state.dwell + dt : Math.max(0, state.dwell - dt * 3);
      if (state.dwell >= DWELL) {
        state.dwell = 0;
        state.play = 0;
        onPlay?.();
      }
    } else {
      state.point = false;
      state.tip = state.palm = null;
      state.dwell = Math.max(0, state.dwell - dt * 3);
    }
    state.play += ((showPlay ? 1 : 0) - state.play) * Math.min(1, dt * 7);
    if (state.play < .01) state.play = 0;

    const visible = state.play > 0;
    canvas.style.visibility = visible ? "visible" : "hidden";
    if (!visible) return state;
    hc.setTransform(scale, 0, 0, scale, 0, 0);
    hc.clearRect(0, 0, innerWidth, innerHeight);
    drawBauble(loading, caption);
    // The bauble is always iridescent pearl.
    render?.(heights, { light, material: "pearl", raised: true, scale, cutout: true });
    return state;
  };
}
