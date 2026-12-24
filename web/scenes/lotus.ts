// Lotus: a flower to breathe with. Its breath is one clock read three times:
// the heart as it is, the inner petals a little after, the outer ones after
// those (`ago`), so it opens from the middle; and its hum, one held chord of a
// voice, swells with the same breath. Closing and opening go round the petals
// one after another (a curve of delay along each ring's slots).
//
//   breathing   ten seconds: five to open, five to close
//   a hold      the petals close, one after another; let go, they open
//   held long   three seconds or more, and it glows gold for a while (a state)
//   a tap       light goes round the petals from where it lands
//   left alone  a chime now and then, the heart glinting with each
//
// It has a harmony (web/sources/harmony.ts): its hum and its chimes go to the
// chord of the moment, and its petals lean cooler and warmer with it. Both
// sound in the scene's room (web/audio/space.ts).

import type { ArrangementRoot, EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { FORMS } from "../../src/library/index.ts";
import { DEFAULT_INPUTS, HARMONY } from "../vocabulary.ts";
import { colour, HELD, MUSES, played, soundOf, TAPPED } from "./build.ts";

const { points, pinch, round } = FORMS.petal!;
/** One ring of petals: how many, how far out, how large, and its hues from one petal to the next. */
const petals = (count: number, radius: number, size: number, lightness: number, hues: readonly [number, number], start = 0): ArrangementRoot => ({
  parent: "flower",
  count,
  steps: [{ use: "ring", knobs: { radius, start } }, { use: "face out" }],
  each: { petal: { kind: "form", properties: { radius: size, points, pinch, round, stretch: 1.25, "fill.l": lightness, "fill.c": 0.12, alpha: 0.78 } } },
  gives: { hue: { along: "every other", points: [{ at: 0, value: hues[0] }, { at: 1, value: hues[1] }] } },
  reach: {
    note: { delay: { along: "order", points: [{ at: 0, value: 0 }, { at: 1, value: 0.9 }] } },
    hit: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.7 }] } },
  },
});
const RINGS = ["outer", "middle", "inner"] as const;
/** How far each ring's hues are from gold, the short way: what a layout gives stays, and this is over it. */
const GOLDEN = { outer: 122, middle: 102, inner: 72 } as const;
const each = (ring: string, property: string) => `${ring} › petal (each).${property}`;
const path = (ring: string, property: string) => `${ring} (path).${property}`;

const FLOWER = {
  components: {
    // Unseen: what turns and carries all of it.
    flower: { kind: "pivot" },
    halo: { kind: "glow", parent: "flower", properties: { radius: { rest: 40 }, spread: { rest: 90 }, strength: { rest: 0.12 }, ...colour("fill", 0.75, 0.13, 330) } },
    heart: { kind: "disc", parent: "flower", properties: { radius: { rest: 17 }, ...colour("fill", 0.93, 0.08, 85) } },
    light: { kind: "glow", parent: "heart", anchor: "edge", properties: { spread: { rest: 16 }, strength: { rest: 0.25 }, ...colour("fill", 0.88, 0.12, 80) } },
    // It hums at rest, on and on; the breath, not the voice, says how loud.
    hum: played({ slots: { rest: { how: "Freeze", spot: "release" }, hold: { how: "Freeze", spot: "release" }, go: { how: "Once", spot: "hit" } }, bends: { up: [{ to: "brightness", amount: 0.3 }] } }, undefined, { level: 0.12, note: 52, wave: 1, bright: 1500, space: 0.7 }),
    // Nobody plays it: a note of the chord, now and then, far off.
    chime: played({ slots: { rest: MUSES }, bends: {} }, "heart", { level: 0.3, note: 69, wave: 0, bright: 3600, space: 0.9, echo: 0.55 }),
  },
  order: ["halo", "outer", "middle", "inner", "heart", "light"],
  arrangements: {
    outer: petals(12, 90, 58, 0.62, [325, 300]),
    middle: petals(10, 61, 47, 0.72, [345, 320], 0.05),
    inner: petals(7, 36, 36, 0.84, [15, 350]),
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    breathing: {
      behaviour: "breathes",
      on: "flower",
      knobs: { period: 10 },
      moves: [
        { to: "heart.radius", scale: 5 }, { to: "light.strength", scale: 0.35 }, { to: "halo.strength", scale: 0.25 },
        { to: path("inner", "scale"), scale: 0.18 },
        { to: path("middle", "scale"), scale: 0.18, ago: 0.35 },
        { to: path("outer", "scale"), scale: 0.18, ago: 0.7 },
        { to: "hum.level", scale: 0.4 }, { to: "hum.bright", scale: 1800 },
      ],
    },
    turning: { behaviour: "spins", on: "flower", in: { speed: 0.008 }, moves: [{ to: "flower.angle", scale: 360 }] },
    closing: {
      ...HELD,
      on: "flower",
      knobs: { build: 1.8, release: 1.6 },
      // Each petal folds: narrower, and leaning on the next.
      moves: [...RINGS.flatMap((ring) => [{ to: each(ring, "stretch"), scale: -0.6 }, { to: each(ring, "angle"), scale: 48 }]), { to: "flower.scale", scale: -0.25 }, { to: "hum.note", scale: -5 }],
    },
    lit: { ...TAPPED, on: "flower", knobs: { rise: 0.12, fall: 1.1 }, moves: [...RINGS.map((ring) => ({ to: each(ring, "fill.l"), scale: 0.2 })), { to: "light.strength", scale: 0.4 }] },
    glints: { behaviour: "follows", on: "heart", in: { value: soundOf("chime") }, moves: [{ to: "light.strength", scale: 0.5 }, { to: "heart.radius", scale: 2.5 }] },
    // The petals lean with the chord: cooler, warmer.
    tints: { behaviour: "follows", on: "flower", in: { value: "harmony" }, moves: [...RINGS.map((ring) => ({ to: each(ring, "fill.h"), scale: 26 })), { to: "halo.fill.h", scale: 34 }] },
    // Held for three seconds: calm, until eight seconds go by with nothing played.
    calm: {
      behaviour: "state",
      on: "flower",
      in: { hold: "note" },
      knobs: { steady: 0, held: 3, quiet: 8, ease: 1.8 },
      moves: [...RINGS.flatMap((ring) => [{ to: each(ring, "fill.h"), scale: GOLDEN[ring] }, { to: each(ring, "fill.l"), scale: 0.06 }]), { to: "halo.fill.h", blend: "mix" as const, toward: 435 }, { to: "halo.strength", scale: 0.35 }],
    },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const LOTUS = {
  inputs: { ...DEFAULT_INPUTS, ...HARMONY },
  entities: { lotus: { definition: FLOWER, racks: ["breathing", "turning", "closing", "lit", "glints", "tints", "calm"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
