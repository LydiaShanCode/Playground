import { createSurface, pressedText } from "./relief.js";
import { OneEuro } from "./hands.js";

// Palm dial: the game's controls live on your hand.
//
// Hold up an open palm and a pressed dial appears around it, pinned to the
// palm wherever it is on screen and scaled to its size, so it stays the same
// size on your hand near or far. Your hand is the knob: tilt it left or
// right (the angle from wrist to middle knuckle) to sweep the needle across
// the options, and pinch thumb and index together to pick one.
//
// Gestures are measured relative to the hand's own size:
//   open  = middle, ring and pinky tips are far from the wrist
//   pinch = thumb tip and index tip are close together
// Each uses two thresholds (hysteresis) so it can't flicker on and off.

const ITEMS = [
  { group: "game", value: "snowball", label: "Snowball" },
  { group: "game", value: "reindeer", label: "Reindeer" },
  { group: "game", value: "cookies", label: "Cookies" },
  { group: "material", value: "pearl", label: "Pearl" },
  { group: "material", value: "cardstock", label: "Card" },
  { group: "material", value: "metal", label: "Chrome" },
  { group: "relief", value: "raised", label: "Raised" },
  { group: "relief", value: "pressed", label: "Pressed" },
];
const SPAN = 1.95;   // the dial covers ±112° around "up"
const GAP = .07;     // extra space between groups
const DWELL = .6;    // seconds to hold a fingertip on the play button

// Lay the items out on the arc with small gaps between groups.
const layout = (() => {
  const groups = ITEMS.map((it) => it.group);
  const gaps = groups.filter((g, i) => i && g !== groups[i - 1]).length;
  const step = (2 * SPAN - gaps * GAP) / ITEMS.length;
  let a = -SPAN;
  return ITEMS.map((it, i) => {
    if (i && it.group !== ITEMS[i - 1].group) a += GAP;
    const slot = { ...it, from: a, to: a + step, mid: a + step / 2 };
    a += step;
    return slot;
  });
})();

export function createHud(canvas, onPick) {
  const render = createSurface(canvas);
  const heights = document.createElement("canvas");
  const hc = heights.getContext("2d");
  const turn = new OneEuro(1, .4);
  const state = { open: false, pinch: false, show: 0, hover: -1, flash: 0, point: false, dwell: 0, play: 0, tip: null, palm: null };
  let scale = 1;

  function resize() {
    scale = Math.min(1.5, devicePixelRatio || 1);
    const w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = heights.width = w;
      canvas.height = heights.height = h;
    }
  }

  // Video landmark (0..1, unmirrored) -> CSS pixel on the full-screen video.
  function toScreen(m, video) {
    const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
    const s = Math.max(innerWidth / vw, innerHeight / vh);
    return [(1 - m.x) * vw * s + (innerWidth - vw * s) / 2, m.y * vh * s + (innerHeight - vh * s) / 2];
  }

  function draw(center, R, needle, ui) {
    hc.setTransform(scale, 0, 0, scale, 0, 0);
    hc.clearRect(0, 0, innerWidth, innerHeight);
    if (!center) return;
    const [cx, cy] = center;
    const ease = 1 - (1 - state.show) ** 3;
    if (ease <= 0 || !center) return;
    hc.save();
    hc.translate(cx, cy);
    hc.scale(ease, ease);
    hc.fillStyle = hc.strokeStyle = "#fff";
    // A white glow becomes a soft shoulder once the shader lights it.
    hc.shadowColor = "#fff";
    hc.shadowBlur = 3 * scale;
    const polar = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r];

    // Inner rings: a thin line and a ring of beads.
    hc.globalAlpha = .7;
    hc.lineWidth = 1.6;
    hc.beginPath();
    hc.arc(0, 0, R * .56, 0, 7);
    hc.stroke();
    for (let a = -SPAN; a <= SPAN + 1e-6; a += .09) {
      const [x, y] = polar(a, R * .64);
      hc.beginPath();
      hc.arc(x, y, 1.6, 0, 7);
      hc.fill();
    }

    // Option segments.
    for (const [i, s] of layout.entries()) {
      const chosen = ui[s.group] === s.value, hover = i === state.hover;
      const press = hover && state.flash > 0 ? .9 : 1;
      const outer = R * (hover ? 1.1 : 1) * press;
      hc.globalAlpha = chosen ? 1 : hover ? .8 : .45;
      hc.beginPath();
      hc.arc(0, 0, outer, s.from - Math.PI / 2 + .02, s.to - Math.PI / 2 - .02);
      hc.arc(0, 0, R * .76, s.to - Math.PI / 2 - .02, s.from - Math.PI / 2 + .02, true);
      hc.closePath();
      hc.fill();
      if (chosen) {
        // A pressed dot marks the current choice in each group.
        hc.globalCompositeOperation = "destination-out";
        const [x, y] = polar(s.mid, R * .88);
        hc.beginPath();
        hc.arc(x, y, R * .045, 0, 7);
        hc.fill();
        hc.globalCompositeOperation = "source-over";
      }
      // Upright label outside the segment.
      // Bake the label at the size it is drawn so it stays crisp.
      const px = Math.max(10, 2 * Math.round((hover ? 15 : 12) * R / 230));
      const text = pressedText(s.label, px, hover ? 700 : 600);
      const [lx, ly] = polar(s.mid, R * 1.34);
      hc.globalAlpha = hover || chosen ? 1 : .55;
      hc.drawImage(text, lx - text.unitWidth / 2, ly - text.unitHeight / 2, text.unitWidth, text.unitHeight);
    }

    // Tick ring, longer at each group boundary.
    hc.globalAlpha = .6;
    hc.lineWidth = 1.2;
    hc.beginPath();
    for (let a = -SPAN; a <= SPAN + 1e-6; a += .035) {
      const edge = layout.some((s) => Math.abs(s.from - a) < .018);
      const [x0, y0] = polar(a, R * 1.13), [x1, y1] = polar(a, R * (edge ? 1.21 : 1.16));
      hc.moveTo(x0, y0);
      hc.lineTo(x1, y1);
    }
    hc.stroke();

    // Needle: follows the tilt of your hand.
    hc.globalAlpha = 1;
    const [nx, ny] = polar(needle, R * .7), [bx, by] = polar(needle - .07, R * .6), [ex, ey] = polar(needle + .07, R * .6);
    hc.beginPath();
    hc.moveTo(nx, ny);
    hc.lineTo(bx, by);
    hc.lineTo(ex, ey);
    hc.closePath();
    hc.fill();
    hc.restore();
  }

  // The play button: a pearl disc with a pressed triangle. Point at it and
  // hold still; a ring of beads fills while you dwell, then it presses.
  function button() {
    const r = Math.min(innerWidth, innerHeight) * .085;
    return { x: innerWidth / 2, y: innerHeight / 2, r };
  }
  function drawPlay() {
    if (state.play <= 0) return;
    const { x, y, r } = button();
    const pop = 1 - (1 - state.play) ** 3;
    const push = 1 - .12 * Math.min(1, state.dwell / DWELL);
    hc.save();
    hc.translate(x, y);
    hc.scale(pop * push, pop * push);
    hc.fillStyle = hc.strokeStyle = "#fff";
    hc.shadowColor = "#fff";
    hc.shadowBlur = 6 * scale;
    hc.beginPath();
    hc.arc(0, 0, r, 0, 7);
    hc.fill();
    hc.shadowBlur = 0;
    hc.globalCompositeOperation = "destination-out";
    hc.globalAlpha = .55;
    hc.beginPath();
    hc.moveTo(-r * .28, -r * .4);
    hc.lineTo(r * .45, 0);
    hc.lineTo(-r * .28, r * .4);
    hc.closePath();
    hc.fill();
    hc.globalCompositeOperation = "source-over";
    hc.globalAlpha = 1;
    // Dwell progress: beads around the rim.
    const beads = 36, lit = Math.round(beads * Math.min(1, state.dwell / DWELL));
    for (let i = 0; i < beads; i++) {
      const a = i / beads * Math.PI * 2 - Math.PI / 2;
      hc.globalAlpha = i < lit ? 1 : .35;
      hc.beginPath();
      hc.arc(Math.cos(a) * r * 1.22, Math.sin(a) * r * 1.22, i < lit ? 3.2 : 2, 0, 7);
      hc.fill();
    }
    hc.restore();
  }
  function drawTip() {
    if (!state.point || !state.tip) return;
    hc.save();
    hc.fillStyle = hc.strokeStyle = "#fff";
    hc.shadowColor = "#fff";
    hc.shadowBlur = 3 * scale;
    hc.lineWidth = 2;
    hc.beginPath();
    hc.arc(state.tip[0], state.tip[1], 11, 0, 7);
    hc.stroke();
    hc.beginPath();
    hc.arc(state.tip[0], state.tip[1], 3, 0, 7);
    hc.fill();
    hc.restore();
  }

  return function frame({ marks, video, dt, active, ui, light, material, showPlay, onPlay }) {
    resize();
    let center = state.center, R = state.R, needle = state.needle ?? 0;
    if (marks && video) {
      const P = marks.map((m) => toScreen(m, video));
      const d = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]);
      const size = d(0, 9) || 1;
      const open = (d(0, 12) + d(0, 16) + d(0, 20)) / 3 / size;
      state.open = state.open ? open > 1.35 : open > 1.65;
      const gap = d(4, 8) / size;
      const wasPinch = state.pinch;
      state.pinch = wasPinch ? gap < .5 : gap < .3;
      // Knob angle: wrist -> middle knuckle, 0 when the hand points straight up.
      const tilt = Math.atan2(P[9][0] - P[0][0], -(P[9][1] - P[0][1]));
      needle = Math.max(-SPAN, Math.min(SPAN, turn.filter(tilt * 2.2, dt)));
      center = [(P[0][0] + P[9][0] * 2) / 3, (P[0][1] + P[9][1] * 2) / 3];
      state.tip = P[8];
      state.palm = center;
      // Pointing = index straight out while the other fingers are curled.
      state.point = d(0, 8) / size > 1.5 && open < 1.45;
      const b = button();
      const on = showPlay && state.play > .6 && state.point &&
        Math.hypot(P[8][0] - b.x, P[8][1] - b.y) < b.r * 1.25;
      state.dwell = on ? state.dwell + dt : Math.max(0, state.dwell - dt * 3);
      if (state.dwell >= DWELL) {
        state.dwell = 0;
        state.play = 0;
        onPlay?.();
      }
      R = size * 1.25;
      state.hover = layout.findIndex((s) => needle >= s.from - GAP / 2 && needle <= s.to + GAP / 2);
      if (active && state.show > .6 && state.pinch && !wasPinch && state.hover >= 0) {
        const s = layout[state.hover];
        onPick(s.group, s.value);
        state.flash = .18;
      }
    } else {
      state.open = false;
      state.pinch = false;
      state.point = false;
      state.tip = state.palm = null;
      state.dwell = Math.max(0, state.dwell - dt * 3);
      turn.reset();
    }
    const want = active && marks && !state.point && (state.open || state.pinch) ? 1 : 0;
    const wantPlay = showPlay && state.show < .3 ? 1 : 0;
    state.play += (wantPlay - state.play) * Math.min(1, dt * 7);
    if (state.play < .01) state.play = 0;
    state.show += (want - state.show) * Math.min(1, dt * 9);
    if (state.show < .01) state.show = 0;
    state.flash = Math.max(0, state.flash - dt);
    Object.assign(state, { center, R, needle });

    const visible = (state.show > 0 && center) || state.play > 0 || state.point;
    canvas.style.visibility = visible ? "visible" : "hidden";
    if (!visible) return state;
    draw(center, R, needle, ui);
    drawPlay();
    drawTip();
    // The play button is always iridescent pearl; the dial wears the
    // chosen material while it is open.
    render?.(heights, { light, material: state.show > .5 ? material : "pearl", raised: true, scale, cutout: true });
    return state;
  };
}
