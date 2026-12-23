// Quilt: a layout inside a layout (docs/slots-plan.md). A grid of rooms, every
// other one holding a tile, those between a ring of five petals: a layout of
// its own, which takes what the grid gives its slot as a tile does. All that
// tells one slot from another is where it is from the last touch: its size,
// its turn, its hue and how much of it shows are curves along that.
//
//   a tap     the quilt gathers there: large, bright and square on, and a wave
//             goes out from it
//   a hold    a sparkle of notes, and the patches turn on their own while it lasts
//   a drag    the notes go up and down the scale; up is faster

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { HELD, played, TAPPED } from "./build.ts";

/** Seconds a touch takes to the farthest patch. */
const SPREAD = 0.7;
const outward = { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: SPREAD }] } as const;

const PATCHES = {
  components: {
    voice: played(BEHAVIOURS.Sparkle!, "quilt", { level: 0.6, note: 60, wave: 0, bright: 9000 }),
  },
  arrangements: {
    quilt: {
      count: 30,
      steps: [{ use: "cells", knobs: { columns: 6, width: 350, height: 296, gap: 5 } }, { set: { "fill.l": 0.76, "fill.c": 0.16 } }],
      each: {
        tile: { use: "squircle", fit: "fit", where: "(i + floor(i / 6)) % 2 == 0" },
        flower: {
          count: 5,
          fit: "fit",
          where: "(i + floor(i / 6)) % 2 == 1",
          steps: [{ use: "ring", knobs: { radius: 15, start: 0.75 } }, { use: "face out" }],
          each: { petal: { use: "petal", knobs: { size: 15 } } },
        },
      },
      gives: {
        scale: { along: "touch", points: [{ at: 0, value: 1.12, curve: "smooth" }, { at: 1, value: 0.42 }] },
        turn: { along: "touch", points: [{ at: 0, value: 0, curve: "in" }, { at: 1, value: 90 }] },
        // Within one turn of the wheel, so that a hue never goes the long way to its next.
        hue: { along: "touch", points: [{ at: 0, value: 360, curve: "out" }, { at: 1, value: 205 }] },
        opacity: { along: "touch", points: [{ at: 0, value: 1 }, { at: 1, value: 0.55 }] },
      },
      reach: { hit: { delay: outward }, note: { delay: outward } },
    },
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    wave: { ...TAPPED, on: "quilt (path)", knobs: { rise: 0.1, fall: 0.5 }, moves: [{ to: "quilt › tile (each).scale", scale: 0.3, blend: "multiply" }, { to: "quilt › flower (path).scale", scale: 0.3, blend: "multiply" }] },
    turning: { ...HELD, on: "quilt (path)", knobs: { build: 1.4, release: 1.2 }, moves: [{ to: "quilt › tile (each).angle", scale: 90 }, { to: "quilt › flower (path).angle", scale: -144 }] },
    sings: { behaviour: "follows", on: "quilt (path)", in: { value: "level of voice voice" }, moves: [{ to: "quilt (path).scale", scale: 0.04 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const QUILT = {
  inputs: DEFAULT_INPUTS,
  entities: { quilt: { definition: PATCHES, racks: ["wave", "turning", "sings"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
