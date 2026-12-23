// Moiré: two sets of the same rings, one laid on the other as Difference
// (docs/layers-plan.md). Where they agree they cancel to black, and where they
// do not, they show: bands that are in neither, and that sweep a long way for
// a small move. Each set is one picture, discs light and dark by turns, so all
// of it is a single blend.
//
//   at rest   one set circles the other, very slowly
//   a drag    leads it by the finger
//   a hold    it grows, and the bands go round into rings
//   a tap     a wave goes out through both

import type { ArrangementRoot, EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { HELD, played, TAPPED } from "./build.ts";

const RINGS = 24;
/** Discs from the widest in to the middle, every other one black. */
const rings = (from: number, to: number, blend?: string): ArrangementRoot => ({
  count: RINGS,
  ...(blend === undefined ? {} : { path: { blend } }),
  each: { disc: { kind: "disc", properties: { radius: `${RINGS} * 6.6 - i * 6.6`, "fill.l": "0.8 * ((i + 1) % 2)", "fill.c": "0.15 * ((i + 1) % 2)" } } },
  gives: { hue: { along: "order", points: [{ at: 0, value: from }, { at: 1, value: to }] } },
  // From the middle, the last, out.
  reach: { hit: { delay: { along: "order", points: [{ at: 0, value: 0.6 }, { at: 1, value: 0 }] } } },
});

const SETS = {
  components: {
    voice: played(BEHAVIOURS.Tremble!, undefined, { level: 0.55, note: 57, wave: 0, bright: 5000 }),
  },
  order: ["still", "led"],
  arrangements: {
    still: rings(200, 290),
    led: rings(330, 250, "difference"),
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    // Two breaths of different lengths: never the same way round twice.
    sway: { behaviour: "breathes", on: "led (path)", knobs: { period: 11 }, moves: [{ to: "led (path).x", scale: 26 }] },
    bob: { behaviour: "breathes", on: "led (path)", knobs: { period: 17 }, moves: [{ to: "led (path).y", scale: -22 }] },
    grow: { ...HELD, on: "led (path)", knobs: { build: 2.4, release: 1.8 }, moves: [{ to: "led (path).scale", scale: 0.24 }, { to: "still (path).scale", scale: -0.1 }] },
    wave: { ...TAPPED, on: "led (path)", knobs: { rise: 0.1, fall: 0.5 }, moves: [{ to: "led › disc (each).radius", scale: 7 }, { to: "still › disc (each).radius", scale: -4 }] },
    across: { behaviour: "eases", on: "led (path)", in: { to: "dragAcross" }, knobs: { time: 0.18 }, moves: [{ to: "led (path).x", scale: 90 }] },
    up: { behaviour: "eases", on: "led (path)", in: { to: "dragUp" }, knobs: { time: 0.18 }, moves: [{ to: "led (path).y", scale: -90 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const MOIRE = {
  inputs: DEFAULT_INPUTS,
  entities: { rings: { definition: SETS, racks: ["sway", "bob", "grow", "wave", "across", "up"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
