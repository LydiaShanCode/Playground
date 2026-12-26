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
