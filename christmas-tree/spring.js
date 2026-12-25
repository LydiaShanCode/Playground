// The spring: the few lines that make a branch bounce.
//
// A spring only knows three things:
//   x  where the branch is now        v  how fast it's moving
//   target  where it wants to rest
//
// Every tick (1/120 of a second) it does the same three steps:
//   1. acceleration = pull towards the target, minus drag on the speed
//   2. velocity changes by acceleration x time
//   3. position changes by velocity x time
//
// stiffness: how hard it pulls. Higher = quicker, tighter bounce.
// damping:   how much drag. Lower = bounces for longer.

export function builtInSpring(x, v, target, stiffness, damping, dt) {
  const acceleration = (target - x) * stiffness - v * damping;
  v += acceleration * dt;
  x += v * dt;
  return [x, v];
}

// TODO(Lydia): write your own spring here, then open motion.html and switch on
// "Use my spring". Try it without copying the one above: the three steps are
// in the note at the top. Until it returns numbers, the built-in one is used.
export function mySpring(x, v, target, stiffness, damping, dt) {
  // 1. acceleration = ...
  // 2. v = ...
  // 3. x = ...
  // return [x, v];
}

const KEY = "tinsel-spring";
export const DEFAULTS = { weight: 0.4, stiffness: 130, damping: 5.5, mine: false };
export const settings = { ...DEFAULTS, ...JSON.parse(globalThis.localStorage?.getItem(KEY) ?? "{}") };
export const saveSettings = () => localStorage.setItem(KEY, JSON.stringify(settings));

export function spring(x, v, target, stiffness, damping, dt) {
  if (settings.mine) {
    const r = mySpring(x, v, target, stiffness, damping, dt);
    if (Array.isArray(r) && r.every((n) => Number.isFinite(n) && Math.abs(n) < 1e3)) return r;
  }
  return builtInSpring(x, v, target, stiffness, damping, dt);
}
