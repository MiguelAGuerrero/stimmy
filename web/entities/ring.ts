// A ring: an entity made many times, as a template of the scene (see
// web/scene.ts). At rest it is invisible. When woken it starts at the radius
// it was woken with (the input "from"), grows 120 px and fades out over one
// second, then rests invisible again. Its life, 1 s, is also the template's.
// Its colour is the one it was woken with (inputs l, c and h, in OKLCH).
// Plain data, like the circle.

import type { EntityDefinition } from "../../src/scene/index.ts";

export const RING = {
  // One component: a ring, a thin glowing outline (src/library/components.ts).
  // It rests at nothing: no size, invisible, no colour until it is woken.
  components: {
    ring: {
      kind: "ring",
      properties: {
        radius: { rest: 0 },
        alpha: { rest: 0 },
        "fill.l": { rest: 0 },
        "fill.c": { rest: 0 },
        "fill.h": { rest: 0 },
      },
    },
  },
  properties: {},
  nodes: {
    // Where it starts: the "from" value it was woken with.
    origin: { op: "latch", value: "from", when: "wake" },
    // Progress through its life, 0 to 1: 1 while resting, so it is invisible.
    // Written as a group, not states: its play phase counts up from 0 by its
    // own age, where a ramp would start from the value it came from.
    life: {
      op: "group",
      start: "rest",
      phases: {
        rest: { output: 1 },
        play: {
          duration: 1,
          nodes: {
            progress: { op: "divide", a: "@age", b: 1 },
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
    growth: { op: "multiply", a: "grown", b: 120 },
    size: { op: "add", a: "origin", b: "growth" },
    faded: { op: "curve", x: "life", curve: "easeOut" },
    fade: { op: "multiply", a: "faded", b: -1 },
    opacity: { op: "add", a: 1, b: "fade" },
  },
  links: [
    { from: "size", to: "ring.radius", scale: 1 },
    { from: "opacity", to: "ring.alpha", scale: 1 },
    { from: "l", to: "ring.fill.l", scale: 1 },
    { from: "c", to: "ring.fill.c", scale: 1 },
    { from: "h", to: "ring.fill.h", scale: 1 },
  ],
  exposes: {
    properties: [],
    events: {},
    // Given by the pool: "from" and the colour when woken, held for its life;
    // "wake" on its first step.
    parameters: {
      from: { min: 0, max: 400 },
      l: { min: 0, max: 1 },
      c: { min: 0, max: 0.37 },
      h: { min: 0, max: 360 },
      wake: { min: 0, max: 1 },
    },
  },
} as const satisfies EntityDefinition;
