// Ribbon: a string of beads that follows the finger. No bead knows of the one
// before it: each hears where the finger is for itself, a little later down the
// string (a curve of delay along its slots), and eases there. At rest it is a
// coil, turning over; dragged, the coil draws in and the string runs after the
// finger, and let go, home again one bead after another.
//
//   a drag    leads it, and bows a note: louder the faster, higher to the right
//   a tap     a swell runs down it

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { played, TAPPED } from "./build.ts";

/** Seconds from its head to its tail. */
const LONG = 0.65;
const down = { delay: { along: "order", points: [{ at: 0, value: 0 }, { at: 1, value: LONG }] } } as const;
/** How far the finger leads it, in pixels: the pond's edge, so a bead comes to the finger. */
const POND = 170;

const STRING = {
  components: {
    // How far it goes; and what makes a drag's place the same wherever the beads are.
    pond: { kind: "ring", properties: { radius: { rest: POND }, alpha: { rest: 0.05 } } },
    // A bowed string: nothing but while the finger moves.
    bow: played({
      slots: { touch: { how: "Once", spot: "attack" }, hold: { how: "Freeze", spot: "release" } },
      bends: { speed: [{ to: "loudness", amount: 0.75 }], across: [{ to: "pitch", amount: 0.5 }], up: [{ to: "brightness", amount: 0.5 }] },
    }, undefined, { level: 1, note: 62, wave: 3, bright: 3200 }),
  },
  order: ["pond", "string"],
  arrangements: {
    string: {
      count: 30,
      steps: [{ use: "spiral", knobs: { turn: 27, spread: 2.5, start: 30 } }, { use: "orbit", knobs: { radius: 7, period: 6, ripple: 2 } }],
      // Smaller to its tail by their radius: a scale would shorten how far each goes, too.
      each: { bead: { kind: "disc", properties: { radius: "15 - 12 * u ^ 0.7", "fill.l": 0.8, "fill.c": 0.14 } } },
      gives: {
        hue: { along: "order", points: [{ at: 0, value: 40 }, { at: 0.35, value: 0 }, { at: 0.351, value: 360 }, { at: 1, value: 220 }] },
      },
      reach: { hit: down, dragAcross: down, dragUp: down },
    },
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    across: { behaviour: "eases", on: "string (path)", in: { to: "dragAcross" }, knobs: { time: 0.07 }, moves: [{ to: "string › bead (each).x", scale: POND }] },
    up: { behaviour: "eases", on: "string (path)", in: { to: "dragUp" }, knobs: { time: 0.07 }, moves: [{ to: "string › bead (each).y", scale: -POND }] },
    // Led, the coil draws in to a thread.
    led: { behaviour: "eases", on: "string (path)", in: { to: "drag" }, knobs: { time: 0.18 }, moves: [{ to: "string (path).wide", scale: -0.9 }, { to: "string (path).tall", scale: -0.9 }, { to: "pond.alpha", scale: 0.12 }] },
    swell: { ...TAPPED, on: "string (path)", knobs: { rise: 0.08, fall: 0.45 }, moves: [{ to: "string › bead (each).scale", scale: 0.7, blend: "multiply" }, { to: "string › bead (each).fill.l", scale: 0.12 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const RIBBON = {
  inputs: DEFAULT_INPUTS,
  entities: { ribbon: { definition: STRING, racks: ["across", "up", "led", "swell"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
