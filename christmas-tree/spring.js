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

// The same spring in everyday words, for comparing in motion.html ("Use my spring").
// Change a line here, switch it on there, and watch what happens to the branch.
export function mySpring(x, v, target, stiffness, damping, dt) {
  const distance = target - x;              // how far from where it wants to rest
  const pull = distance * stiffness;        // further away = pulled harder
  const drag = v * damping;                 // moving faster = slowed down more
  const acceleration = pull - drag;         // 1. how the speed is about to change
  v = v + acceleration * dt;                // 2. the new speed
  x = x + v * dt;                           // 3. the new position
  return [x, v];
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
