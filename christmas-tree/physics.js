// How things move: branches that spring, ornaments that swing.

import * as THREE from "three";
import { spring, settings } from "./spring.js";

const STEP = 1 / 120;                    // always the same small step, so motion
const DOWN = new THREE.Vector3(0, -1, 0); // is identical on fast and slow laptops
const tmp = new THREE.Vector3(), dir = new THREE.Vector3(), was = new THREE.Vector3();

// Every branch tip can move up/down, and sideways round the trunk.
export class Branches {
  constructor(tree) {
    this.tree = tree; const n = this.n = tree.branches.length;
    this.y = new Float32Array(n); this.vy = new Float32Array(n); this.s = new Float32Array(n); this.vs = new Float32Array(n); this.load = new Float32Array(n);
    this.side = tree.branches.map((b) => new THREE.Vector3(-Math.sin(b.az), 0, Math.cos(b.az)));
    // Neighbours feel a little of every knock.
    this.near = tree.branches.map((b, i) => tree.branches.map((c, j) => [j, c.at(0.9).distanceTo(b.at(0.9))]).filter(([j, d]) => j !== i && d < 0.36).map(([j, d]) => [j, 0.32 * (1 - d / 0.36)]));
  }
  push(i, y, side = 0) { this.vy[i] += y; this.vs[i] += side; for (const [j, k] of this.near[i]) { this.vy[j] += y * k; this.vs[j] += side * k; } }
  step(dt, spin) {
    const { stiffness, damping } = settings, len = this.tree.branches;
    for (let i = 0; i < this.n; i++) {
      this.vs[i] -= spin * len[i].L * 0.5 * dt;            // tips lag behind when the tree spins up
      [this.y[i], this.vy[i]] = spring(this.y[i], this.vy[i], -this.load[i] * 13 / stiffness, stiffness, damping, dt);
      [this.s[i], this.vs[i]] = spring(this.s[i], this.vs[i], 0, stiffness * 1.2, damping, dt);
    }
  }
  // Movement of a point t of the way along branch i (the same t² the needles use).
  offset(i, t, out) { return out.copy(this.side[i]).multiplyScalar(THREE.MathUtils.clamp(this.s[i], -.3, .3)).setY(THREE.MathUtils.clamp(this.y[i], -.4, .4)).multiplyScalar(t * t); }
  write() {
    const { bend, bendTex } = this.tree;
    for (let i = 0; i < this.n; i++) { this.offset(i, 1, tmp); bend[i * 4] = tmp.x; bend[i * 4 + 1] = tmp.y; bend[i * 4 + 2] = tmp.z; }
    bendTex.needsUpdate = true;
  }
}

// An ornament on its thread: a weight at a fixed distance below a hook. We move
// the hook (hand or branch); gravity and momentum work out the swing.
export class Pendulum {
  bob = new THREE.Vector3(); vel = new THREE.Vector3(); hook = new THREE.Vector3(); yaw = 0; vyaw = 0; ready = false;
  step(hook, length, gravity, drag, dt) {
    if (!this.ready) { this.hook.copy(hook); this.bob.copy(hook).addScaledVector(DOWN, length); this.ready = true; }
    this.hook.copy(hook); was.copy(this.bob);
    this.vel.y -= gravity * dt; this.vel.multiplyScalar(Math.exp(-drag * dt)); this.bob.addScaledVector(this.vel, dt);
    dir.copy(this.bob).sub(hook); if (dir.lengthSq() < 1e-10) dir.copy(DOWN); dir.normalize();
    this.bob.copy(hook).addScaledVector(dir, length);        // the thread never stretches
    this.vel.copy(this.bob).sub(was).divideScalar(dt); if (this.vel.lengthSq() > 64) this.vel.setLength(8);
    this.vyaw += (-this.yaw * 9 - this.vyaw * 0.9) * dt; this.yaw += this.vyaw * dt;   // the thread untwists
  }
  down(out) { return out.copy(this.bob).sub(this.hook).normalize(); }
}

export class Clock {
  left = 0;
  // Calls step(dt) as many times as real time needs. alpha: 0-1 progress through the frame.
  run(seconds, step) { this.left = Math.min(this.left + seconds, STEP * 10); const n = Math.floor(this.left / STEP); for (let i = 0; i < n; i++) step(STEP, (i + 1) / n); this.left -= n * STEP; return n; }
}
