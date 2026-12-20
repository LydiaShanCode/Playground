// One Euro filter (Casiez, Roussel & Vogel, CHI 2012).
//
// A plain low-pass filter forces a trade-off: smooth it enough to hide the
// tracker's jitter and the pen lags behind fast strokes; make it snappy and the
// line wobbles while you hold still. The One Euro filter adapts its cutoff
// frequency to the speed of the signal:
//
//   cutoff = minCutoff + beta * |speed|
//
// Slow movement → low cutoff → heavy smoothing (no jitter).
// Fast movement → high cutoff → light smoothing (no lag).
//
// minCutoff (Hz) sets how calm the pen is when you move slowly.
// beta sets how quickly the filter loosens up as you speed up.
// dCutoff smooths the speed estimate itself, so one noisy frame can't open the filter.

function alpha(cutoff, dt) {
  // Exponential smoothing factor for a first-order low-pass filter.
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

export class OneEuro {
  constructor({ minCutoff = 1.2, beta = 0.02, dCutoff = 1 } = {}) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.reset();
  }
  reset() {
    this.x = null;
    this.dx = 0;
    this.t = 0;
  }
  // value: the raw sample. t: time in seconds.
  filter(value, t) {
    if (this.x === null) {
      this.x = value;
      this.t = t;
      return value;
    }
    const dt = Math.max(1e-3, t - this.t);
    this.t = t;
    const rawSpeed = (value - this.x) / dt;
    this.dx += alpha(this.dCutoff, dt) * (rawSpeed - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (value - this.x);
    return this.x;
  }
}

// Filters a 2D point with one filter per axis.
export class OneEuro2D {
  constructor(options) {
    this.fx = new OneEuro(options);
    this.fy = new OneEuro(options);
  }
  set(options) {
    for (const f of [this.fx, this.fy]) Object.assign(f, options);
  }
  reset() {
    this.fx.reset();
    this.fy.reset();
  }
  filter(x, y, t) {
    return [this.fx.filter(x, t), this.fy.filter(y, t)];
  }
}
