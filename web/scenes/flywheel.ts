// Flywheel: one motion that plays all the others. A hold pushes a heavy wheel
// (`drives`, docs/mockups/drives.html), and let go it coasts; everything else
// reads how fast it is going, not the finger: the light in its hub, the beads
// flung outward, its trails, its colour, and its sound, a ratchet whose clicks
// come as fast as the wheel turns and fall quiet as it stops.
//
//   a hold    pushes it, faster the longer
//   a tap     a shove
//   nothing   it slows, and is still

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { FORMS } from "../../src/library/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, played } from "./build.ts";

const gear = FORMS.gear!;

const WHEEL = {
  components: {
    wheel: { kind: "form", properties: { radius: { rest: 100 }, points: { rest: 16 }, pinch: { rest: 6 }, round: { rest: gear.round }, ...colour("fill", 0.5, 0.09, 255) } },
    face: { kind: "disc", parent: "wheel", properties: { radius: { rest: 78 }, ...colour("fill", 0.24, 0.05, 265) } },
    hub: { kind: "disc", parent: "wheel", properties: { radius: { rest: 20 }, ...colour("fill", 0.85, 0.1, 60) } },
    light: { kind: "glow", parent: "hub", anchor: "edge", properties: { spread: { rest: 14 }, strength: { rest: 0.1 }, ...colour("fill", 0.82, 0.15, 55) } },
    // Done to all that is drawn beneath them, and only as it goes fast.
    trails: { kind: "trails", properties: { length: { rest: 0.16 }, opacity: { rest: 0 } } },
    bloom: { kind: "bloom", properties: { amount: { rest: 0.5 }, opacity: { rest: 0 } } },
    // Clicks at rest and held alike: how loud and how fast are the wheel's to say.
    ratchet: played({ slots: { rest: { how: "Roll", spot: "attack" }, hold: { how: "Roll", spot: "attack" } }, bends: {} }, undefined, { level: 0, note: 48, wave: 1, bright: 1800, tempo: 0.4, length: 1.6 }),
  },
  order: ["wheel", "face", "spokes", "hub", "light", "beads", "trails", "bloom"],
  arrangements: {
    // Seven spokes, each a drop, a hue apart.
    spokes: {
      parent: "wheel",
      count: 7,
      steps: [{ use: "ring", knobs: { radius: 46 } }, { use: "face out" }],
      each: { spoke: { use: "drop", knobs: { size: 25 } } },
      gives: { hue: { along: "order", points: [{ at: 0, value: 190 }, { at: 1, value: 300 }] } },
    },
    // Loose beads round it, going the other way.
    beads: {
      count: 24,
      steps: [{ use: "ring", knobs: { radius: 122 } }],
      each: { bead: { kind: "disc", properties: { radius: 4.5, "fill.l": 0.85, "fill.c": 0.12 } } },
      gives: { hue: { along: "order", points: [{ at: 0, value: 40 }, { at: 1, value: 400 }] }, scale: { along: "every other", points: [{ at: 0, value: 1 }, { at: 1, value: 0.55 }] } },
    },
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    push: { behaviour: "drives", on: "wheel", in: { by: "note", tap: "hit", push: 0.8, rise: 1.2, drag: 0.45 }, moves: [{ to: "wheel.angle", scale: 200 }, { to: "beads (path).angle", scale: -90 }] },
    // Its speed, 0 to about 1.8, is what plays the rest.
    speed: {
      behaviour: "follows",
      on: "wheel",
      in: { value: "push.speed" },
      moves: [
        { to: "light.strength", scale: 0.5 }, { to: "light.spread", scale: 22 }, { to: "hub.radius", scale: 5 },
        { to: "beads (path).scale", scale: 0.17 },
        { to: "beads › bead (each).radius", scale: 2 },
        { to: "wheel.fill.h", scale: 70 }, { to: "wheel.fill.l", scale: 0.1 }, { to: "wheel.fill.c", scale: 0.05 },
        { to: "trails.opacity", scale: 0.7 }, { to: "bloom.opacity", scale: 0.6 },
        { to: "ratchet.level", scale: 0.7 }, { to: "ratchet.tempo", scale: 1.5 }, { to: "ratchet.note", scale: 10 }, { to: "ratchet.bright", scale: 3000 },
      ],
    },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const FLYWHEEL = {
  inputs: DEFAULT_INPUTS,
  entities: { flywheel: { definition: WHEEL, racks: ["push", "speed"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
