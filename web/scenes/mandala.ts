// Mandala: rings within rings, seen from the middle out. Every ring is a layout
// round one middle, and the same few motions go through all of them, each ring
// a little after the one inside it (`ago`): a breath, a tap's light, a hold.
// What a hold does is to the shapes and not to their places: its petals fill
// out from leaves to circles, and the flower becomes a figure of circles that
// cross. Where petals of a ring overlap they light each other (Screen).
//
//   a tap     a ring of light goes out through it, ring by ring
//   a hold    the petals round out until they are circles; let go, leaves again
//   a drag    turns the rings against each other
//   in time   four even taps and all of it opens, until they stop

import type { ArrangementRoot, EntityDefinition, Made, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { colour, HELD, played, TAPPED } from "./build.ts";

const LEAF = { points: 2, pinch: 0.7, round: 0.7 } as const;
/** A ring of `count` at `radius`, its hue going from one to the other and back `waves` times round. */
const ring = (count: number, radius: number, held: Made, hues: readonly [number, number], waves: number, more: Partial<ArrangementRoot> = {}): ArrangementRoot => ({
  parent: "wheel",
  count,
  steps: [{ use: "ring", knobs: { radius, start: 0.75 } }, { use: "face out" }],
  each: { petal: held },
  gives: { hue: { along: "around", points: [{ at: 0, value: hues[0], curve: "wave", waves }, { at: 1, value: hues[1] }] } },
  ...more,
} as ArrangementRoot);
const leaf = (radius: number, l: number, c: number, more: object = {}): Made => ({ kind: "form", properties: { radius, ...LEAF, "fill.l": l, "fill.c": c, ...more } });

/** From the middle out, and how long after the heart each hears all that happens. */
const RINGS = { seeds: 0.05, inner: 0.12, stars: 0.24, lotus: 0.34, dots: 0.46, crown: 0.55, rim: 0.68 } as const;
type Ring = keyof typeof RINGS;
const each = (name: Ring, property: string) => `${name} › petal (each).${property}`;
const path = (name: Ring, property: string) => `${name} (path).${property}`;
/** One move for every ring, each as far as it says and as late as it is out. */
const through = (property: (name: Ring) => string, by: Partial<Record<Ring, number>>) => (Object.entries(by) as [Ring, number][]).map(([name, scale]) => ({ to: property(name), scale, ago: RINGS[name] }));

export const MANDALA_ENTITY = {
  components: {
    // Unseen: what turns and carries all of it.
    wheel: { kind: "pivot" },
    halo: { kind: "glow", parent: "wheel", properties: { radius: { rest: 70 }, spread: { rest: 80 }, strength: { rest: 0.13 }, ...colour("fill", 0.6, 0.16, 305) } },
    heart: { kind: "form", parent: "wheel", properties: { radius: { rest: 17 }, points: { rest: 8 }, pinch: { rest: 1.6 }, round: { rest: 3 }, ...colour("fill", 0.95, 0.09, 90) } },
    light: { kind: "glow", parent: "heart", anchor: "edge", properties: { strength: { rest: 0.25, maxRate: 4 }, spread: { rest: 15 }, ...colour("fill", 0.88, 0.13, 75) } },
    voice: played(BEHAVIOURS.Echo!, undefined, { level: 0.6, note: 57, wave: 1, bright: 4200 }),
  },
  order: ["halo", "rim", "crown", "lotus", "dots", "stars", "inner", "seeds", "heart", "light"],
  arrangements: {
    // Fine and far: a hem of dots, large and small by turns.
    rim: ring(48, 163, { kind: "disc", properties: { radius: 3, "fill.l": 0.86, "fill.c": 0.1 } }, [60, 20], 8, { gives: { hue: { along: "around", points: [{ at: 0, value: 60, curve: "wave", waves: 8 }, { at: 1, value: 330 }] }, scale: { along: "every other", points: [{ at: 0, value: 1 }, { at: 1, value: 0.5 }] } } }),
    crown: ring(24, 132, leaf(25, 0.58, 0.15, { stretch: 0.95, strokeWidth: 1.2, "stroke.l": 0.8, "stroke.c": 0.12, "stroke.h": 200 }), [285, 220], 6),
    lotus: ring(12, 92, { ...leaf(48, 0.55, 0.19, { stretch: 1.25 }), blend: "screen" } as Made, [350, 310], 3),
    dots: ring(12, 118, { kind: "polygon", properties: { radius: 7, sides: 4, "fill.l": 0.9, "fill.c": 0.1 } }, [95, 60], 6, { steps: [{ use: "ring", knobs: { radius: 118, start: 0.75 + 1 / 24 } }, { use: "face out" }] }),
    stars: ring(12, 66, leaf(20, 0.86, 0.12, { stretch: 0.8 }), [200, 165], 3, { steps: [{ use: "ring", knobs: { radius: 66, start: 0.75 + 1 / 24 } }, { use: "face out" }] }),
    inner: ring(8, 40, { ...leaf(25, 0.6, 0.18, { stretch: 1.2 }), blend: "screen" } as Made, [40, 10], 4),
    seeds: ring(16, 23, { kind: "disc", properties: { radius: 2, "fill.l": 0.97, "fill.c": 0.05 } }, [95, 80], 4),
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    turning: { behaviour: "spins", on: "wheel", in: { speed: 0.008 }, adds: { speed: [{ from: "mod", amount: 0.1 }] }, moves: [{ to: path("rim", "angle"), scale: 360 }, { to: path("crown", "angle"), scale: -360 }, { to: path("lotus", "angle"), scale: 360 }, { to: path("dots", "angle"), scale: 360 }, { to: path("stars", "angle"), scale: -720 }, { to: path("inner", "angle"), scale: 720 }, { to: "heart.angle", scale: -720 }] },
    breathing: { behaviour: "breathes", on: "wheel", knobs: { period: 8 }, moves: [{ to: "heart.radius", scale: 3 }, { to: "light.strength", scale: 0.2 }, { to: "halo.strength", scale: 0.08 }, ...through((name) => path(name, "scale"), { seeds: 0.12, inner: 0.1, stars: 0.08, lotus: 0.07, dots: 0.06, crown: 0.05, rim: 0.03 })] },
    // The light a tap sends out.
    lit: { ...TAPPED, on: "wheel", knobs: { rise: 0.07, fall: 0.55 }, moves: [{ to: "heart.radius", scale: 8 }, { to: "light.strength", scale: 0.5 }, ...through((name) => each(name, "scale"), { seeds: 0.8, inner: 0.22, stars: 0.35, lotus: 0.14, dots: 0.7, crown: 0.28, rim: 0.9 }), ...through((name) => each(name, "fill.l"), { inner: 0.2, stars: 0.12, lotus: 0.18, crown: 0.24 })] },
    // Leaves to circles.
    rounds: { ...HELD, on: "wheel", knobs: { build: 2.2, release: 1.4 }, moves: [...(["inner", "stars", "lotus", "crown"] as const).flatMap((name) => [{ to: each(name, "pinch"), scale: 1.3, ago: RINGS[name] }, { to: each(name, "round"), scale: 1.3, ago: RINGS[name] }]), { to: each("lotus", "stretch"), scale: -0.25 }, { to: each("inner", "stretch"), scale: -0.2 }, { to: each("stars", "stretch"), scale: 0.2 }, { to: each("lotus", "fill.h"), scale: 60 }, { to: each("crown", "fill.h"), scale: -60 }, { to: path("lotus", "scale"), scale: -0.12 }, { to: "halo.strength", scale: 0.2 }, { to: "halo.fill.h", scale: -60 }] },
    twist: { behaviour: "eases", on: "wheel", in: { to: "dragAcross" }, knobs: { time: 0.25 }, moves: [{ to: path("rim", "angle"), scale: -30 }, { to: path("crown", "angle"), scale: 45 }, { to: path("lotus", "angle"), scale: -30 }, { to: path("dots", "angle"), scale: -30 }, { to: path("stars", "angle"), scale: 60 }, { to: path("inner", "angle"), scale: -90 }] },
    // Played in time, it opens.
    opens: { behaviour: "state", on: "wheel", in: { tap: "hit" }, knobs: { steady: 1, quiet: 3, ease: 0.9 }, moves: [...(["inner", "stars", "lotus", "crown"] as const).map((name) => ({ to: each(name, "tall"), scale: 0.22, ago: RINGS[name] })), { to: each("dots", "scale"), scale: 0.6 }, { to: each("lotus", "fill.h"), scale: 50 }, { to: "halo.strength", scale: 0.3 }, { to: "light.spread", scale: 14 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const MANDALA = {
  inputs: DEFAULT_INPUTS,
  entities: { mandala: { definition: MANDALA_ENTITY, racks: ["turning", "breathing", "lit", "rounds", "twist", "opens"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
