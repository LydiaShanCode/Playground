// The tracking view: draws what the computer thinks your hands are doing, and
// says in plain words what's going wrong. If there's no skeleton on your hand,
// the app can't see that hand, however well you grab.

import { CLOSE, OPEN } from "./hands.js";

const BONES = [[[0, 1], [1, 2], [2, 3], [3, 4]], [[5, 6], [6, 7], [7, 8]], [[9, 10], [10, 11], [11, 12]], [[13, 14], [14, 15], [15, 16]], [[17, 18], [18, 19], [19, 20]]];
const PALM = [[0, 5], [5, 9], [9, 13], [13, 17], [17, 0]];
const canvas = document.querySelector("#tracking"), x = canvas.getContext("2d"), panel = document.querySelector("#status");
const ghosts = new Map(); let lastText = 0;

export function drawTracking({ on, now, tracker, state, brightness, screenFps, doing }) {
  canvas.hidden = panel.hidden = !on; if (!on) return;
  const r = Math.min(2, devicePixelRatio), W = innerWidth, H = innerHeight;
  if (canvas.width !== Math.round(W * r)) { canvas.width = W * r; canvas.height = H * r; } else if (canvas.height !== Math.round(H * r)) canvas.height = H * r;
  x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, W, H); x.lineCap = "round"; x.lineJoin = "round";
  const hands = tracker?.hands ?? [], live = new Set();
  for (const h of hands) { if (!h.points) continue; live.add(h.id); hand(h, h.stale, doing(h.id), W, H); ghosts.set(h.id, { h, t: now }); }
  for (const [id, g] of ghosts) { // where a hand was when it vanished
    if (live.has(id)) continue; const a = 1 - (now - g.t) / 1400; if (a <= 0) { ghosts.delete(id); continue; }
    x.globalAlpha = a; x.strokeStyle = "#e0344f"; x.lineWidth = 4; x.setLineDash([7, 8]); x.beginPath(); x.arc(g.h.palm.x * W, g.h.palm.y * H, g.h.size * H * .9, 0, 7); x.stroke(); x.setLineDash([]); tag("Lost this hand", Math.min(W - 80, Math.max(80, g.h.palm.x * W)), Math.min(H - 110, g.h.palm.y * H), "#e0344f"); x.globalAlpha = 1;
  }
  if (now - lastText < 200) return; lastText = now;
  const s = tracker?.stats; let word, bad = true;
  if (state !== "ready") word = { off: "The camera is off", loading: "Loading the hand tracker…", failed: "The hand tracker didn't load. Check the internet and reload." }[state];
  else if (!hands.length) word = brightness < .16 ? "No hands found. The room looks dark, so add some light." : "No hands found. Hold an open palm up to the camera, fingers visible.";
  else if (s.fps < 9) word = "Tracking is running slowly, so quick moves may get lost.";
  else if (s.camera < 20) word = "The camera is sending pictures slowly. More light usually speeds it up.";
  else if (hands.some((h) => h.size < .055)) word = "A hand is very small. Come closer if it keeps getting lost.";
  else { word = `${hands.length} hand${hands.length > 1 ? "s" : ""} found. ${hands.filter((h) => h.closed).length ? "Holding on." : "Close a hand to grab."}`; bad = false; }
  panel.classList.toggle("bad", bad); panel.replaceChildren(Object.assign(document.createElement("strong"), { textContent: word }), Object.assign(document.createElement("span"), { textContent: s ? `Hands are ${Math.round(s.delay)} ms behind the camera. Camera ${Math.round(s.camera)}, tracking ${Math.round(s.fps)}, drawing ${Math.round(screenFps)} a second.` : "" }));
}

function hand(h, stale, words, W, H) {
  const p = h.points.map((q) => [q.x * W, q.y * H]), wide = Math.max(2.5, h.size * H * .035);
  const line = (list, colour, w) => { x.strokeStyle = colour; x.lineWidth = w; x.beginPath(); for (const [a, b] of list) { x.moveTo(...p[a]); x.lineTo(...p[b]); } x.stroke(); };
  x.globalAlpha = stale ? .4 : 1;
  for (const [w, plum] of [[wide + 4, true], [wide, false]]) {           // dark outline first, so it shows on any background
    line(PALM, plum ? "#4a2f4e" : "#fff6f1", w);
    BONES.forEach((f, i) => { const c = i ? h.curls[i - 1] : h.grip; line(f, plum ? "#4a2f4e" : c > .55 ? "#ff7a5c" : c > .3 ? "#ffd08a" : "#fff6f1", w); });
  }
  // The ring fills as the hand closes. Past the mark, it grabs.
  const cx = h.x * W, cy = h.y * H, R = Math.max(26, h.size * H * .42), top = -Math.PI / 2, mark = top + (h.closed ? OPEN : CLOSE) * Math.PI * 2;
  x.lineWidth = 9; x.strokeStyle = "rgba(74,47,78,.55)"; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke();
  x.lineWidth = 6; x.strokeStyle = h.closed ? "#ff7a5c" : "#fff6f1"; x.beginPath(); x.arc(cx, cy, R, top, top + Math.max(.01, h.grip) * Math.PI * 2); x.stroke();
  x.lineWidth = 4; x.strokeStyle = "#4a2f4e"; x.beginPath(); x.moveTo(cx + Math.cos(mark) * (R - 8), cy + Math.sin(mark) * (R - 8)); x.lineTo(cx + Math.cos(mark) * (R + 8), cy + Math.sin(mark) * (R + 8)); x.stroke();
  const low = Math.max(...p.map((q) => q[1])); tag(`${stale ? "Losing it" : words || (h.closed ? "Closed" : "Open")}  ${Math.round(h.grip * 100)}%`, cx, Math.min(H - 110, low + 30), h.closed ? "#b8402a" : "#4a2f4e"); x.globalAlpha = 1;
}
function tag(text, cx, cy, colour) {
  x.font = "600 16px Figtree, system-ui, sans-serif"; const w = x.measureText(text).width + 24; cx = Math.min(innerWidth - w / 2 - 8, Math.max(w / 2 + 8, cx)); x.fillStyle = "#fff6f1"; x.beginPath(); x.roundRect(cx - w / 2, cy - 16, w, 32, 16); x.fill(); x.fillStyle = colour; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, cx, cy + 1);
}
