// Moments that went wrong on a real camera, replayed as numbers.
//   node --test christmas-tree/tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { HandTracker } from "../hands.js";
import { fakeHand, view } from "./fake-hand.mjs";

const run = (frames) => { const t = new HandTracker(null, null); frames.forEach((hands, i) => { if (hands) t.feed(fakeHand(hands), 1000 + i * 33, view); }); return t; };
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test("one hand reported twice is one hand", () => {
  assert.equal(run(times(10, () => [{ x: .8, y: .8 }, { x: .815, y: .81 }])).hands.length, 1);
});
test("two real hands side by side stay two", () => {
  assert.equal(run(times(10, () => [{ x: .45, y: .5, side: "Left" }, { x: .57, y: .5, side: "Right" }])).hands.length, 2);
});
test("a fast hand keeps its identity and leaves no ghost", () => {
  const ids = new Set(), t = new HandTracker(null, null);
  times(16, (i) => { const x = i < 6 ? .25 : Math.min(.85, .25 + (i - 6) * .12); if (i !== 7) t.feed(fakeHand([{ x, y: .5 }]), 1000 + i * 33, view); t.hands.forEach((h) => ids.add(h.id)); assert.equal(t.hands.length, 1); });
  assert.equal(ids.size, 1);
});
test("a hand that arrives already closed doesn't count until it opens", () => {
  assert.equal(run(times(12, () => [{ x: .5, y: .5, closed: 1 }])).hands[0].closed, false);
  assert.equal(run([...times(8, () => [{ x: .5, y: .5 }]), ...times(8, () => [{ x: .5, y: .5, closed: 1 }])]).hands[0].closed, true);
});
test("a lost hand is forgotten", () => {
  const t = run(times(6, () => [{ x: .5, y: .5 }])), empty = (from, to) => { for (let ms = from; ms < to; ms += 33) t.feed(fakeHand([]), ms, view); };
  empty(1198, 1340); assert.equal(t.hands[0].stale, true); empty(1340, 1640); assert.equal(t.hands.length, 0);
});
test("the cursor keeps up with a hand moving at a normal pace, and is still when the hand is", () => {
  const t = new HandTracker(null, null), at = (s) => .5 + .18 * Math.sin(2 * Math.PI * s / 2); let late = 0, speed = 0, still = [];
  const aim = (h) => { const mean = (ids) => ids.reduce((s, i) => s + h.points[i].x / ids.length, 0); return mean([5, 9, 13, 17]) * .55 + mean([4, 8, 12]) * .45; };
  times(200, (i) => { const s = i / 30; t.feed(fakeHand([{ x: at(s), y: .5 }]), 1000 + s * 1000, view); if (i < 40) return; const v = .18 * Math.PI * Math.cos(Math.PI * s), h = t.hands[0]; late += (aim(h) - h.x) * v; speed += v * v; });
  assert.ok(late / speed < .012, `${Math.round(late / speed * 1000)} ms behind`);
  times(120, (i) => { t.feed(fakeHand([{ x: .5 + Math.sin(i * 12.9) * .0015, y: .5 }]), 8000 + i * 33, view); if (i > 60) still.push(t.hands[0].x); });
  assert.ok(Math.max(...still) - Math.min(...still) < .0018, `shakes by ${Math.max(...still) - Math.min(...still)}`);
});
