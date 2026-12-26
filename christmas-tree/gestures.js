// The gesture guide: small looping drawings of a hand doing each move.
// The hand is drawn from two real poses, open and closed (21 points each, the same
// points the tracker uses), blended together. So what you see is what it looks for.

const OPEN_HAND = [[0,0],[.4,-.25],[.64,-.6],[.77,-.96],[.91,-1.23],[.28,-1],[.32,-1.52],[.3,-1.82],[.27,-2.07],[0,-1],[-.07,-1.55],[-.13,-1.89],[-.2,-2.15],[-.24,-.92],[-.4,-1.39],[-.5,-1.69],[-.58,-1.93],[-.42,-.81],[-.6,-1.15],[-.72,-1.36],[-.81,-1.55]];
const FIST = [[0,0],[.38,-.25],[.68,-.65],[.56,-1],[.2,-1.05],[.28,-1.04],[.38,-1.35],[.38,-.96],[.32,-.88],[0,-1],[.1,-1.27],[.16,-.83],[.06,-.8],[-.25,-.92],[-.17,-1.2],[-.08,-.79],[-.16,-.72],[-.53,-.82],[-.4,-1.03],[-.3,-.76],[-.37,-.68]];
const INK = "#4a2f4e", SKIN = "#fff6f1", CORAL = "#ff9f8c", PINK = "#f3a4bb";
const mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
const during = (t, from, to) => ease(Math.min(1, Math.max(0, (t - from) / (to - from))));      // 0 before, 1 after, smooth between

function hand(x, cx, cy, size, closed, flip = 1, tilt = 0) {
  // (cx, cy) is the hollow of the hand, where an ornament sits.
  const p = OPEN_HAND.map(([a, b], i) => [mix(a, FIST[i][0], closed), mix(b, FIST[i][1], closed)]), path = (ids) => { x.beginPath(); ids.forEach((i, k) => x[k ? "lineTo" : "moveTo"](...p[i])); };
  x.save(); x.translate(cx, cy); x.rotate(tilt); x.scale(size * flip, size); x.translate(0, 1.08); x.lineCap = x.lineJoin = "round";
  const both = (draw, w) => { x.strokeStyle = INK; x.lineWidth = w + .1; draw(); x.stroke(); x.strokeStyle = SKIN; x.lineWidth = w; draw(); x.stroke(); };
  const cuff = () => { x.beginPath(); x.moveTo(-.24, .3); x.lineTo(.3, .3); }; x.strokeStyle = INK; x.lineWidth = .5; cuff(); x.stroke(); x.strokeStyle = CORAL; x.lineWidth = .4; cuff(); x.stroke();
  const palm = () => { path([0, 1, 5, 9, 13, 17]); x.closePath(); }; both(palm, .34); x.fillStyle = SKIN; palm(); x.fill();
  for (const f of [[17, 18, 19, 20], [13, 14, 15, 16], [9, 10, 11, 12], [5, 6, 7, 8]]) both(() => path(f), .27);
  both(() => path([1, 2, 3, 4]), .3); x.strokeStyle = SKIN; x.lineWidth = .3; path([0, 1, 2]); x.stroke();
  x.restore();
}
function ball(x, cx, cy, r, glow = 0) {
  if (glow > .02) { const g = x.createRadialGradient(cx, cy, r * .6, cx, cy, r * 2.6); g.addColorStop(0, `rgba(255,150,110,${.8 * glow})`); g.addColorStop(1, "rgba(255,150,110,0)"); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * 2.6, 0, 7); x.fill(); r *= 1 + .15 * glow; }
  x.strokeStyle = "#b98a4e"; x.lineWidth = r * .16; x.beginPath(); x.arc(cx, cy - r * 1.22, r * .22, 0, 7); x.stroke();
  const g = x.createRadialGradient(cx - r * .35, cy - r * .4, 0, cx, cy, r * 1.1); g.addColorStop(0, "#ffe3dc"); g.addColorStop(.35, "#ff8f8a"); g.addColorStop(1, "#c9466d"); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
}
function tree(x, cx, base, h, turn = 0, dip = 0) {
  x.lineJoin = "round"; for (const [y, w, tall] of [[0, .4, .46], [.26, .31, .42], [.52, .21, .44]]) {
    const b = base - y * h, g = x.createLinearGradient(0, b - tall * h, 0, b); g.addColorStop(0, "#fbc9d7"); g.addColorStop(1, PINK); x.fillStyle = x.strokeStyle = g; x.lineWidth = h * .07;
    x.beginPath(); x.moveTo(cx, b - tall * h); x.lineTo(cx + w * h, b + dip * (y ? .4 : 1)); x.quadraticCurveTo(cx, b + h * .06, cx - w * h, b); x.closePath(); x.fill(); x.stroke();
  }
  for (const [a, y, w, c] of [[.2, .12, .33, "#c9466d"], [1.7, .2, .3, "#a98be0"], [3.1, .1, .33, "#ff9f8c"], [4.6, .22, .3, "#c9466d"], [.9, .42, .22, "#ff9f8c"], [2.9, .46, .22, "#a98be0"], [5, .4, .22, "#fff6f1"]]) if (Math.cos(a + turn) > -.1) { x.fillStyle = c; x.beginPath(); x.arc(cx + Math.sin(a + turn) * w * h, base - y * h, h * .042, 0, 7); x.fill(); }
}

const SCENES = {
  grow(x, W, H, t) {
    const closed = during(t, .12, .26) - during(t, .82, .92), apart = during(t, .32, .7) - during(t, .92, 1), s = H * .2;
    tree(x, W / 2, H * mix(.7, .93, apart), H * mix(.3, .86, apart)); const d = mix(H * .36, Math.min(W * .4, H * .72), apart);
    hand(x, W / 2 - d, H * .52, s, closed, 1, .1); hand(x, W / 2 + d, H * .52, s, closed, -1, -.1);
  },
  grab(x, W, H, t) {
    const there = during(t, .05, .32), closed = during(t, .44, .56) - during(t, .93, 1), up = during(t, .62, .8) - during(t, .93, 1), glow = during(t, .28, .36) - during(t, .5, .58), bx = W * .5 + H * .12 * up, by = H * mix(.4, .32, up), r = H * .13;
    const hx = mix(W * .5 + H * .5, bx, there), hy = mix(H * .62, by, there); if (closed < .5) { hand(x, hx, hy, H * .27, closed, -1, -.08); ball(x, bx, by, r, glow); } else { ball(x, bx, by - H * .05, r); hand(x, hx, hy, H * .27, closed, -1, -.08); }
  },
  hang(x, W, H, t) {
    const go = during(t, .06, .4), closed = 1 - during(t, .5, .62), away = during(t, .7, .9), tx = W * .5 - H * .3, on = t > .56, sway = on ? Math.sin((t - .56) * 38) * Math.exp(-(t - .56) * 9) : 0, dip = on ? H * .05 * (1 - Math.exp(-(t - .56) * 20)) + sway * H * .03 : 0;
    tree(x, tx, H * .9, H * .84, 0, dip); const ex = tx + H * .27, ey = H * .7, hx = mix(W * .5 + H * .55, ex, go) + away * H * .42, hy = mix(H * .4, H * .6, go) - away * H * .1, r = H * .1;
    if (!on) ball(x, hx, hy - H * .04, r); else ball(x, ex + sway * H * .05, H * .66 + dip, r); hand(x, hx, hy, H * .24, closed, -1, -.08);
  },
  turn(x, W, H, t) {
    const go = Math.sin(t * Math.PI * 2), d = go * H * .17, right = Math.cos(t * Math.PI * 2) > 0;
    tree(x, W / 2, H * .88, H * .82, go * 1.5); hand(x, W / 2 - H * .5 + d, H * .54, H * .2, 0, 1, .12 + go * .1); hand(x, W / 2 + H * .5 + d, H * .54, H * .2, 0, -1, -.12 + go * .1);
    const s = right ? 1 : -1, rx = H * .42, ax = W / 2 + s * rx * Math.cos(.3), ay = H * .9 + H * .06 * Math.sin(.3); x.strokeStyle = INK; x.lineWidth = 3; x.lineCap = "round"; x.globalAlpha = Math.min(.8, Math.abs(Math.cos(t * Math.PI * 2)) * 2);
    x.beginPath(); x.ellipse(W / 2, H * .9, rx, H * .06, 0, .3, Math.PI - .3); x.stroke(); x.beginPath(); x.moveTo(ax - s * 10, ay - 3); x.lineTo(ax + s, ay - 1); x.lineTo(ax + s, ay + 11); x.stroke(); x.globalAlpha = 1;
  },
};
const STILL = { grow: .6, grab: .4, hang: .3, turn: .08 };                       // one clear pose each, for people who prefer no motion
export function drawGesture(canvas, name, now, still) {
  const r = Math.min(2, devicePixelRatio), W = canvas.clientWidth, H = canvas.clientHeight; if (!W) return; if (canvas.width !== Math.round(W * r) || canvas.height !== Math.round(H * r)) { canvas.width = Math.round(W * r); canvas.height = Math.round(H * r); }
  const x = canvas.getContext("2d"); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, W, H); SCENES[name](x, W, H, still ? STILL[name] : (now / 4200) % 1);
}
export function playGuide(calm) {
  const all = [...document.querySelectorAll("#guide canvas")]; let on = false;
  const step = (now) => { if (!on) return; all.forEach((c) => drawGesture(c, c.dataset.gesture, now, calm.matches)); requestAnimationFrame(step); };
  const api = { play() { if (!on) { on = true; requestAnimationFrame(step); } }, stop() { on = false; } }; api.play(); return api;
}
