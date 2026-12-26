// Turning the tree: hold both OPEN hands either side of it, as if it were a vase,
// and slide them the same way. Closed hands never turn it, so closing a hand can
// only ever mean "grab".
//
// The trick is to add the two hands' sideways moves together:
//   both slide right   ->  right + right = turn right
//   pulled apart       ->  left  + right = nothing (that's how you grow the tree)
// The hand nearer the camera counts for more, because the front of the tree follows it.

const START = 0.045;       // how far the hands slide before the tree starts to follow (screen heights)
const READY = 180;         // hands must rest around the tree this long first (milliseconds)
const LET_GO = 250;        // a hand has to stay closed this long to end a turn; a cupped hand can look closed for a moment
const ALONE = 1000;        // carry on with one hand this long if the camera loses the other
const FALLING = 1.1;       // screen heights a second: an arm being lowered

export class Turning {
  on = false; ready = false; #last = new Map(); #since = 0; #slide = 0; #widen = 0; #width = 0; #shut = 0; #alone = 0;

  // hands: the leader's hands, [{ id, x, y, size, vy, closed, stale, busy }]. tree: { x, top, bottom } on screen.
  // Returns how far the hands slid this time, in screen heights. Right is positive.
  update(hands, tree, aspect, now, dt) {
    const seen = hands.filter((h) => !h.stale), moves = seen.map((h) => ({ h, d: this.#last.has(h.id) ? (h.x - this.#last.get(h.id)) * aspect : 0, w: h.size ** 3 }));
    this.#last = new Map(seen.map((h) => [h.id, h.x]));
    const total = moves.reduce((s, m) => s + m.w, 0), slide = total ? moves.reduce((s, m) => s + m.d * m.w, 0) / total : 0;
    const [a, b] = seen.length === 2 ? [...seen].sort((p, q) => p.x - q.x) : [], width = a ? (b.x - a.x) * aspect : 0;

    if (this.on) {
      if (seen.length === 2) this.#alone = now;
      if (!seen.some((h) => h.closed)) this.#shut = now;
      const over = hands.some((h) => h.busy) || seen.some((h) => h.vy > FALLING) || now - this.#shut > LET_GO || now - this.#alone > ALONE || width > this.#width * 1.6 + 0.1;
      if (over) { this.stop(); return 0; }
      return slide;
    }

    const around = a && !hands.some((h) => h.busy || h.closed || Math.abs(h.vy) > 0.7 || h.y < tree.top - 0.12 || h.y > Math.min(1, tree.bottom)) && a.x < tree.x - 0.02 && b.x > tree.x + 0.02 && Math.abs(a.y - b.y) < 0.35;
    if (!around) { this.stop(); return 0; }
    if (!this.#since) { this.#since = now; this.#width = width; }
    this.ready = now - this.#since > READY;
    const fade = Math.exp(-dt / 0.6); this.#slide = this.#slide * fade + slide; this.#widen = this.#widen * fade + (width - this.#width); this.#width = width;      // slow drifting fades away
    if (this.ready && Math.abs(this.#slide) > START && Math.abs(this.#slide) > Math.abs(this.#widen) * 0.7) { this.on = true; this.#shut = this.#alone = now; }
    return 0;
  }
  stop() { this.on = this.ready = false; this.#since = this.#slide = this.#widen = 0; }
}
