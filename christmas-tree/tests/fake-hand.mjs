// Builds what the hand model would report for a hand at (x, y) on screen, 0 = open, 1 = fist.
const OPEN_HAND = [[0,0],[.4,-.25],[.64,-.6],[.77,-.96],[.91,-1.23],[.28,-1],[.32,-1.52],[.3,-1.82],[.27,-2.07],[0,-1],[-.07,-1.55],[-.13,-1.89],[-.2,-2.15],[-.24,-.92],[-.4,-1.39],[-.5,-1.69],[-.58,-1.93],[-.42,-.81],[-.6,-1.15],[-.72,-1.36],[-.81,-1.55]];
const FIST = [[0,0],[.38,-.25],[.68,-.65],[.56,-1],[.2,-1.05],[.28,-1.04],[.38,-1.35],[.38,-.96],[.32,-.88],[0,-1],[.1,-1.27],[.16,-.83],[.06,-.8],[-.25,-.92],[-.17,-1.2],[-.08,-.79],[-.16,-.72],[-.53,-.82],[-.4,-1.03],[-.3,-.76],[-.37,-.68]];
export const view = { x0: 0, y0: 0, w: 1, h: 1, aspect: 16 / 9 };
export function fakeHand(hands) {
  const out = { points: [], world: [], sides: [], aspect: 16 / 9, ms: 20 };
  for (const { x, y, closed = 0, size = .2, side = "Right" } of hands) {
    const flip = side === "Left" ? -1 : 1, p = OPEN_HAND.map(([a, b], i) => [(a + (FIST[i][0] - a) * closed) * flip, b + (FIST[i][1] - b) * closed]);
    out.points.push(p.map(([a, b]) => ({ x: 1 - x + a * size / (16 / 9), y: y + (b + 1.1) * size }))); out.world.push(p.map(([a, b]) => ({ x: a * .09, y: b * .09, z: 0 }))); out.sides.push(side);
  }
  return out;
}
