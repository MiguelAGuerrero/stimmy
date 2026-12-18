// A ring: a small patch run as pooled instances (see src/pool.ts). At rest it
// is invisible. When woken it starts at the radius it was woken with, grows
// and fades out over its life, then rests invisible again.

import type { Patch } from "../../src/core/index.ts";

/** Seconds a ring takes to grow and fade: also the pool's lifetime. */
export const RING_LIFE = 1;
/** How far a ring grows beyond where it started, in CSS pixels. */
const GROW = 120;

export const ringPatch: Patch = {
  properties: {
    // CSS pixels, and opacity from 0 (invisible) to 1.
    radius: { rest: 0 },
    alpha: { rest: 0, range: { min: 0, max: 1 } },
  },
  nodes: {
    // Where it starts: the "from" value it was woken with.
    origin: { op: "latch", value: "from", when: "wake" },
    // Progress through its life, 0 to 1: 1 while resting, so it is invisible.
    life: {
      op: "group",
      start: "rest",
      phases: {
        rest: { output: 1 },
        play: {
          duration: RING_LIFE,
          nodes: {
            progress: { op: "divide", a: "@age", b: RING_LIFE },
            clamped: { op: "clamp", x: "progress", min: 0, max: 1 },
          },
          output: "clamped",
        },
      },
      switches: [
        // Waking restarts it, even part way through.
        { from: ["rest", "play"], when: "wake", to: "play" },
        { from: "play", when: "done", to: "rest" },
      ],
    },
    grown: { op: "curve", x: "life", curve: "easeOut" },
    growth: { op: "multiply", a: "grown", b: GROW },
    size: { op: "add", a: "origin", b: "growth" },
    faded: { op: "curve", x: "life", curve: "easeOut" },
    fade: { op: "multiply", a: "faded", b: -1 },
    opacity: { op: "add", a: 1, b: "fade" },
  },
  links: [
    { from: "size", to: "radius", scale: 1 },
    { from: "opacity", to: "alpha", scale: 1 },
  ],
};
