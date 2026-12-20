export const finishScore = 15;
export const width = 600,
  height = 320,
  deerX = 98,
  ground = 265;
const obstacles = [
  { kind: "gift", half: 22, height: 54 },
  { kind: "tree", half: 23, height: 85 },
  { kind: "cane", half: 13, height: 64 },
  { kind: "gingerbread", half: 20, height: 54 },
  { kind: "snowman", half: 22, height: 92 },
  { kind: "sled", half: 32, height: 27 },
  { kind: "bauble", half: 15, height: 38 },
  { kind: "house", half: 28, height: 73 },
];

export const paceAt = score => 285 + 18 * score + 60 * score / (score + 1);

// Draw without replacement, preferring a different height after each jump.
function obstacle(run, x) {
  if (!run.bag.length) run.bag = [...obstacles];
  const previous = run.items.at(-1);
  const choices = run.bag.filter(o => !previous || Math.abs(o.height - previous.height) >= 22);
  const pool = choices.length ? choices : run.bag;
  const type = pool[Math.floor(Math.random() * pool.length)];
  run.bag.splice(run.bag.indexOf(type), 1);
  const scale = Math.min(98 / type.height, 0.86 + Math.random() * 0.26);
  return { kind: type.kind, x, scale, height: type.height * scale, half: type.half * scale };
}

const gravity = 1140;
export function fresh() {
  const run = {
    lift: 0,
    speed: 0,
    distance: 0,
    score: 0,
    finishX: null,
    won: false,
    bag: [],
    items: [],
  };
  run.items.push(obstacle(run, 241));
  run.items.push(obstacle(run, 590));
  return run;
}
export function jump(run) {
  if (run.lift === 0) run.speed = 555;
}
export function advance(run, dt) {
  if (run.won) return false;
  const pace = paceAt(run.score);
  run.distance += pace * dt;
  run.lift += run.speed * dt - (gravity * dt * dt) / 2;
  run.speed -= gravity * dt;
  if (run.lift <= 0) run.lift = run.speed = 0;
  for (const item of run.items) {
    item.x -= pace * dt;
    // The crown narrows near the tip. Leave the antlers and tail out of collisions.
    const half =
      item.kind === "tree"
        ? Math.max(3, item.half * (1 - run.lift / item.height))
        : item.half;
    if (Math.abs(item.x - deerX) < half + 21 && run.lift < item.height - 3)
      return false;
    if (!item.passed && item.x + item.half < deerX - 21) {
      item.passed = true;
      run.score++;
    }
  }
  if (run.items[0]?.x < -40) run.items.shift();
  if (run.finishX !== null) {
    run.finishX -= pace * dt;
    run.won = run.finishX <= deerX && run.score === finishScore;
    return !run.won;
  }
  const last = run.items.at(-1);
  // Always allow time to land before the next takeoff, even at full pace.
  if (last.x < width) {
    const nextScore = run.score + run.items.filter(item => !item.passed).length;
    if (nextScore === finishScore) {
      run.finishX = last.x + paceAt(finishScore) * 1.1;
      return true;
    }
    // The next gap runs mostly at the speed reached after passing the last obstacle.
    const seconds = 1.32 - 0.017 * nextScore + Math.random() * 0.05;
    run.items.push(obstacle(run, last.x + paceAt(nextScore) * seconds));
  }
  return true;
}
