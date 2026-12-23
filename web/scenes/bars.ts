// Bars: a row that is an instrument (docs/slots-plan.md). One bar is written;
// the row gives each of its thirteen slots the rest, along curves: its hue
// across the row, its height by how near it is to the last touch. A touch is
// heard by each bar for itself, later the farther off it is, so what one tap
// does travels both ways.
//
//   a tap     the row peaks where it lands, and a wave goes out from there
//   a hold    the bars brighten and an arpeggio runs until it is let go
//   a drag    the arpeggio goes up and down the scale, left to right

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { HELD, played, TAPPED } from "./build.ts";

const ROW = {
  components: {
    voice: played(BEHAVIOURS.Arp!, "row", { level: 0.7, note: 60, wave: 1, bright: 7000 }),
  },
  arrangements: {
    row: {
      count: 13,
      steps: [{ use: "row", knobs: { width: 340, height: 330, gap: 8 } }],
      each: { bar: { kind: "free", properties: { radius: 12, corners: 4, rounding: 9, "fill.l": 0.78, "fill.c": 0.14 }, fit: "fill" } },
      gives: {
        height: { along: "touch", points: [{ at: 0, value: 0.78, curve: "smooth" }, { at: 0.45, value: 0.3, curve: "out" }, { at: 1, value: 0.12 }] },
        hue: { along: "across", points: [{ at: 0, value: 170 }, { at: 1, value: 350 }] },
      },
      reach: {
        hit: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.55 }] }, strength: { along: "touch", points: [{ at: 0, value: 1 }, { at: 1, value: 0.45 }] } },
        note: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.8 }] } },
      },
    },
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    jump: { ...TAPPED, on: "row (path)", knobs: { rise: 0.07, fall: 0.6 }, moves: [{ to: "row › bar (each).tall", scale: 0.45, blend: "multiply" }, { to: "row › bar (each).fill.l", scale: 0.14 }] },
    shine: { ...HELD, on: "row (path)", knobs: { build: 0.6, release: 0.7 }, moves: [{ to: "row › bar (each).fill.l", scale: 0.1 }] },
    // The arpeggio, seen: the row beats with each note it plays.
    sings: { behaviour: "follows", on: "row (path)", in: { value: "level of voice voice" }, moves: [{ to: "row (path).tall", scale: 0.1 }, { to: "row › bar (each).tall", scale: 0.12, blend: "multiply" }] },
    breathing: { behaviour: "breathes", on: "row (path)", knobs: { period: 5 }, moves: [{ to: "row › bar (each).tall", scale: 0.1, blend: "multiply" }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const BARS = {
  inputs: DEFAULT_INPUTS,
  entities: { bars: { definition: ROW, racks: ["jump", "shine", "sings", "breathing"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
