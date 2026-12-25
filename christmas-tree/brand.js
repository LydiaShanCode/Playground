// The brand look: one place for the light, the film finish and the ornament mix.
// Lilac-grey mist, with a peach light blooming through coral and pink.

export const GLOW = {
  tree: "blush", mist: true, wall: "#e6bccb", wallZ: -1.9, lights: 0.8, view: { at: [0, 1.27, 0], from: [0.3, 1.35, 5.8], fov: 28 },
  key: { color: "#fff0e6", power: 1.6, pos: [2.4, 4.2, 4.6], soft: 8 }, hemi: ["#f2eaff", "#d49a9c", 0.95],
  env: { base: "#c7b4cf", floor: "#b87f86", boxes: [[2.6, 3, 4.5, 1.6, "#fff6f0", 9], [-4, 2, 2, 2.2, "#d9c4ff", 4.5], [0, -3, 3, 2, "#ff9f80", 2.2], [4.5, 0, -1, 2, "#ff9db5", 3]] },
  film: { fade: 0.028, tint: "#fff3ee", shadow: "#4c3350", grain: 0.05, sat: 1.08, exposure: 0.86, vig: 0.0, mist: 0.35 }, bloom: [0.30, 1.0, 0.88], mode: "hang", mix: "glow", most: 110,
};

// [type, options, size range, how common]
export const GLOW_MIX = [
  ["bubble", 0, .06, .09, 6], ["pearl", { color: "#f7b4c4" }, .055, .08, 5], ["pearl", { color: "#fbeee6" }, .05, .08, 5], ["pearl", { color: "#cfc0ea" }, .05, .075, 4],
  ["mirror", { color: "#ff9f8c" }, .045, .068, 3], ["mirror", { color: "#c9a9e8" }, .045, .06, 2], ["rose", { color: "#ffb09a" }, .10, .125, 2.4], ["bow", { color: "#f08aa8", sheen: "#ffe0ea" }, .11, .13, 2.2],
  ["quartz", 0, .06, .075, 1.6], ["cluster", 0, .065, .08, 1.6], ["finial", 0, .055, .065, 1.6], ["glitter", { color: "#ffa98c" }, .05, .07, 2],
];
