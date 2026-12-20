import { width, height } from "./flight-physics.js";

const radius = 8, half = 51, deck = 279;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
function gifts() {
  return Array.from({ length: 27 }, (_, i) => ({
    x: 300 + (i % 9 - 4) * 62,
    y: 34 + Math.floor(i / 9) * 37,
  }));
}

export function freshSnowball() {
  return { x: 300, y: deck - radius, sled: 300, target: 300, vx: 105, vy: -205,
    score: 0, won: false, gifts: gifts() };
}

export function advanceSnowball(s, dt) {
  if (s.won) return false;
  s.sled = clamp(s.sled + clamp(s.target - s.sled, -760 * dt, 760 * dt), half + 8, width - half - 8);
  const oldY = s.y;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  const edge = 5 + radius;
  if (s.x < edge || s.x > width - edge) {
    s.x = clamp(s.x, edge, width - edge);
    s.vx *= -1;
  }
  if (s.y < edge) {
    s.y = edge;
    s.vy = Math.abs(s.vy);
  }
  if (oldY <= deck - radius && s.y >= deck - radius && Math.abs(s.x - s.sled) <= half + radius) {
    // Edge hits send the snowball sideways, center hits send it up.
    const angle = clamp((s.x - s.sled) / half, -1, 1) * 1.07;
    const speed = Math.min(415, 230 + s.score * 4);
    s.vx = speed * Math.sin(angle);
    s.vy = -speed * Math.cos(angle);
    s.y = deck - radius;
  }
  for (const [i, gift] of s.gifts.entries()) {
    const dx = s.x - gift.x, dy = s.y - gift.y;
    const nx = dx - clamp(dx, -25, 25), ny = dy - clamp(dy, -13, 13);
    if (nx * nx + ny * ny > radius * radius || nx * s.vx + ny * s.vy >= 0) continue;
    if (Math.abs(nx) > Math.abs(ny)) s.vx *= -1;
    else s.vy *= -1;
    s.gifts.splice(i, 1);
    s.score++;
    if (!s.gifts.length) {
      s.won = true;
      return false;
    }
    break;
  }
  return s.y < height + radius;
}

export function snowballArt(die) {
  const box = "M-25 -10H25V-3H23V13H-23V-3H-25Z M0 -10C-21 -10 -14 -24 0 -10C14 -24 21 -10 0 -10";
  const ribbon = "M-23 -3H-3M3 -3H23M-3 -10V13M3 -10V13";
  const parcels = [
    die(box, ribbon + "M-18 2l4 4m-4 0l4 -4M14 2l4 4m-4 0l4 -4"),
    die(box, ribbon + "M-22 8l9 -9M-16 12l11 -11M5 10l10 -10M13 12l9 -9"),
  ];
  const ball = die("M-8 0a8 8 0 1 0 16 0a8 8 0 1 0 -16 0",
    "M-5 0H5M-2.5 -4L2.5 4M-2.5 4L2.5 -4");
  const sled = die("M-32 0H32Q35 0 35 3V6H-35V3Q-35 0 -32 0Z M-24 6H-19V13H-24Z M19 6H24V13H19Z M-38 8Q-35 13 -30 13H30Q35 13 38 8Q39 16 30 16H-30Q-39 16 -38 8Z",
    "M-30 3H30 M-21 7L-10 13M21 7L10 13");
  return (ctx, s) => {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(4, 4, width - 8, height - 8, 12);
    ctx.clip();
    function stamp(sprite, x, y, scale = 1) {
      ctx.drawImage(sprite, 0, 0, 240, 144, x - 40 * scale, y - 24 * scale, 80 * scale, 48 * scale);
    }
    for (const {x,y} of s.gifts) stamp(parcels[(x + y) % 2], x, y);
    stamp(sled, s.sled, deck, half / 35);
    stamp(ball, s.x, s.y);
    ctx.restore();
  };
}
