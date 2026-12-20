import { width } from "./flight-physics.js";

const deck = 277;
const muzzle = deck - 40;
function formation() {
  const fleet = [];
  for (let row = 0; row < 4; row++) {
    for (let column = row - 3; column <= 3 - row; column++) {
      fleet.push({ x: width / 2 + column * 66, y: 32 + row * 44 });
    }
  }
  return fleet;
}
export function freshCookies() {
  return { santa: 300, target: 300, score: 0, won: false, direction: 1,
    cookies: formation(), beam: null, drops: [], sparks: [], fire: 0, drop: 1, time: 0 };
}

export function advanceCookies(s, dt) {
  if (s.won) return false;
  s.time += dt;
  s.santa = Math.max(38, Math.min(width - 38,
    s.santa + Math.max(-520 * dt, Math.min(520 * dt, s.target - s.santa))));
  const speed = 55 + 2 * (16 - s.cookies.length);
  const dx = speed * dt * s.direction;
  const turn = s.cookies.some(c => c.x + dx < 28 || c.x + dx > width - 28);
  if (turn) s.direction *= -1;
  for (const c of s.cookies) {
    if (turn) c.y += 14;
    else c.x += dx;
    if (c.y + 17 >= deck - 29) return false;
  }
  s.fire -= dt;
  if (s.fire <= 0) {
    // Resolve the nearest hit once per pulse, then fade the trail in place.
    let hit = null;
    for (const c of s.cookies) {
      if (Math.abs(c.x - s.santa) < 19 && (!hit || c.y > hit.y)) hit = c;
    }
    s.beam = { x: s.santa, y: hit ? hit.y : 10, age: 0 };
    if (hit) {
      s.cookies.splice(s.cookies.indexOf(hit), 1);
      s.sparks.push({...hit, age: 0});
      s.score++;
      if (!s.cookies.length) {
        s.won = true;
        return false;
      }
    }
    s.fire += .34;
  }
  s.drop -= dt;
  if (s.drop <= 0 && s.cookies.length) {
    // Only the bottom cookie in a column can fire a barbed icicle.
    const front = s.cookies.filter(c => !s.cookies.some(b => b.x === c.x && b.y > c.y));
    const from = front.reduce((a,b) => Math.abs(a.x-s.santa) < Math.abs(b.x-s.santa) ? a : b);
    s.drops.push({x: from.x, y: from.y + 20});
    s.drop += 1.35;
  }
  for (const p of s.drops) {
    p.y += dt * 135;
    if (Math.abs(p.y - deck) < 29 && Math.abs(p.x - s.santa) < 30) return false;
  }
  s.drops = s.drops.filter(p => p.y < 320);
  s.sparks = s.sparks.filter(p => (p.age += dt) < .24);
  if (s.beam && (s.beam.age += dt) >= .17) s.beam = null;
  return true;
}

export function cookieArt(die) {
  const ginger = die(
    "M-7 -6A9 9 0 1 1 7 -6L15 -10Q22 -8 17 -2L9 2L15 12Q15 20 7 17L0 9L-7 17Q-15 20 -15 12L-9 2L-17 -2Q-22 -8 -15 -10Z",
    "M-5 -13h3M2 -13h3M-4 -9Q0 -5 4 -9M-2 -2h4M-2 3h4M-13 -8l3 7M13 -8l-3 7M-13 10l7 4M13 10l-7 4");
  // Folded cap, pompom, curled moustache and scalloped beard.
  const santa = die(
    "M-22 -13 Q-22 -19 -18 -19 Q-12 -39 2 -36 Q17 -35 25 -22 A6 6 0 1 1 20 -19 L13 -23 L16 -19 Q23 -19 21 -10 L18 -8 Q24 -4 19 2 Q25 9 19 14 Q20 21 13 22 Q10 30 4 28 Q0 35 -5 29 Q-13 30 -15 22 Q-22 21 -20 14 Q-26 9 -20 2 Q-24 -4 -18 -8 Q-23 -8 -22 -13Z",
    "M-19 -19 Q0 -23 17 -19 M-19 -8 Q0 -12 19 -8 M13 -23 Q8 -28 4 -26 M-16 -9 Q-16 3 -10 3 M16 -9 Q16 3 10 3 M-9 -4h3v2h-3Z M6 -4h3v2h-3Z M-4 2 A4 3 0 1 1 4 2 A4 3 0 1 1 -4 2 M-4 2 Q-9 0 -13 6 L-18 5 Q-12 16 0 7 Q12 16 18 5 L13 6 Q9 0 4 2 M-5 10 Q0 17 5 10 M-13 14 Q-12 20 -7 20 M13 14 Q12 20 7 20 M-4 20 Q-3 24 0 25", 40);
  // Swept horns and reverse-wound eye slits stay legible in relief and ink.
  const icicle = die(
    "M0 -8 L6 -6 L13 -16 L11 -2 L15 -5 L8 8 L6 4 L0 18 L-6 4 L-8 8 L-15 -5 L-11 -2 L-13 -16 L-6 -6 Z " +
    "M-9 -4 L-6 1 L-1 2 L-2 -1 Z M9 -4 L2 -1 L1 2 L6 1 Z",
    "M0 5V13");
  return (ctx,s) => {
    function stamp(sprite,x,y) {ctx.drawImage(sprite,0,0,240,144,x-40,y-24,80,48);}
    if (!s) return stamp(ginger,0,0);
    for (const c of s.cookies) {
      ctx.save();
      ctx.translate(c.x,c.y);
      ctx.rotate(.13 * Math.sin(s.time * 6 + c.y));
      stamp(ginger,0,0);
      ctx.restore();
    }
    ctx.drawImage(santa,0,0,240,240,s.santa-40,deck-40,80,80);
    for (const d of s.drops) stamp(icicle,d.x,d.y);
    function dot(x,y,r) {
      ctx.beginPath();
      ctx.arc(x,y,r,0,2*Math.PI);
      ctx.fill();
    }
    if (s.beam) {
      const { x, y, age } = s.beam;
      const radius = 3.6 * (1 - age / .17);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + radius, muzzle);
      ctx.lineTo(x - radius, muzzle);
      ctx.fill();
      dot(x, y, radius * 1.6);
    }
    for (const p of s.sparks) for (let i=0;i<6;i++)
      dot(p.x+Math.cos(i*1.047)*p.age*110,p.y+Math.sin(i*1.047)*p.age*110,3-p.age*10);
  };
}
