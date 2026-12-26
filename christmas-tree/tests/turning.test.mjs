import { test } from "node:test"; import assert from "node:assert/strict"; import { Turning } from "../turning.js";
const TREE = { x: .5, top: .1, bottom: .95 }, hand = (id, x, more = {}) => ({ id, x, y: .55, size: .2, vy: 0, closed: false, stale: false, busy: false, ...more });
// Plays hands(k), k from 0 to 1, and adds up how far the tree was told to turn.
function play(t, ms, hands) { let sum = 0; for (let i = 0; i <= ms / 16; i++) { t.now = (t.now ?? 1000) + 16; sum += t.update(hands(i * 16 / ms), TREE, 1.6, t.now, .016); } return sum; }
const rest = (t) => play(t, 400, () => [hand("a", .3), hand("b", .7)]);

test("two open hands sliding the same way turn the tree, each way", () => {
  for (const way of [1, -1]) { const t = new Turning(); rest(t); assert.ok(t.ready && !t.on); const d = play(t, 500, (k) => [hand("a", .3 + way * .15 * k), hand("b", .7 + way * .15 * k)]) * way; assert.ok(d > .12, `${d}`); }
});
test("pulling the hands apart, or moving only one, doesn't", () => {
  let t = new Turning(); rest(t); assert.equal(play(t, 500, (k) => [hand("a", .3 - .15 * k), hand("b", .7 + .15 * k)]), 0);
  t = new Turning(); rest(t); assert.equal(play(t, 500, (k) => [hand("a", .3 - .15 * k, { size: .15 }), hand("b", .7 + .15 * k)]), 0);
  t = new Turning(); rest(t); assert.equal(play(t, 500, (k) => [hand("a", .3), hand("b", .7 + .2 * k)]), 0);
});
test("one hand, closed hands, or a hand holding an ornament never turn it", () => {
  for (const [n, more] of [[1, {}], [2, { closed: true }], [2, { busy: true }]]) { const t = new Turning(), two = (s) => [hand("a", .3 + s, more), hand("b", .7 + s)].slice(2 - n); play(t, 400, () => two(0)); assert.equal(play(t, 500, (k) => two(.15 * k)), 0); assert.ok(!t.on); }
});
test("the front hand leads when it crosses in front of the tree", () => {
  const t = new Turning(); rest(t); play(t, 200, (k) => [hand("a", .3 - .06 * k), hand("b", .7 - .06 * k)]); assert.ok(t.on);
  assert.ok(play(t, 400, (k) => [hand("a", .24 + .1 * k, { size: .15 }), hand("b", .64 - .15 * k, { size: .24 })]) < -.08);
});
test("a hand lost for a moment, or that looks closed for a moment, doesn't stop it or make it jump", () => {
  const t = new Turning(); rest(t); play(t, 300, (k) => [hand("a", .3 + .08 * k), hand("b", .7 + .08 * k)]); assert.ok(t.on);
  play(t, 300, (k) => [hand("b", .78 + .02 * k)]); assert.ok(t.on); assert.ok(Math.abs(play(t, 100, () => [hand("new", .45), hand("b", .8)])) < .01);
  play(t, 150, () => [hand("new", .45, { closed: true }), hand("b", .8)]); assert.ok(t.on); play(t, 400, () => [hand("new", .45, { closed: true }), hand("b", .8)]); assert.ok(!t.on);
});
test("lowering your arms or opening them wide lets go", () => {
  for (const end of [() => [hand("a", .38, { vy: 2 }), hand("b", .78, { vy: 2 })], () => [hand("a", .02), hand("b", .98)]]) { const t = new Turning(); rest(t); play(t, 300, (k) => [hand("a", .3 + .08 * k), hand("b", .7 + .08 * k)]); assert.ok(t.on); play(t, 60, end); assert.ok(!t.on); }
});
