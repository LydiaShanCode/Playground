// Small sounds, made on the spot with Web Audio: no files to load.
let ctx, out;
export const muted = { on: false };
export function wake() {
  if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.5; const echo = ctx.createDelay(1), back = ctx.createGain(), soft = ctx.createBiquadFilter(); echo.delayTime.value = 0.19; back.gain.value = 0.32; soft.type = "lowpass"; soft.frequency.value = 2600; out.connect(ctx.destination); out.connect(echo); echo.connect(soft).connect(back).connect(echo); back.connect(ctx.destination); }
  ctx.resume();
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
// A glass ping: a few bell partials that ring for different times.
export function chime(k = Math.random(), loud = 1) {
  if (!ctx || muted.on) return; const t = ctx.currentTime, f = 660 * 2 ** (SCALE[Math.floor(k * 0.999 * SCALE.length)] / 12);
  for (const [m, g, d] of [[1, 0.16, 1.5], [2.76, 0.07, 0.8], [5.4, 0.035, 0.35]]) { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = f * m; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g * loud, t + 0.004); a.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(a).connect(out); o.start(t); o.stop(t + d); }
}
// Needles brushing: a breath of filtered noise.
export function rustle(loud = 1) {
  if (!ctx || muted.on) return; const n = ctx.sampleRate * 0.22 | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; f.type = "bandpass"; f.frequency.value = 4200; f.Q.value = 0.7; g.gain.value = 0.07 * loud; s.connect(f).connect(g).connect(out); s.start();
}
export function tada() { [0, .2, .35, .5, .7, .95].forEach((k, i) => setTimeout(() => chime(k, 0.9), i * 130)); }
