// Three textures made the short way: a layout, one shape, a formula or two and
// steps and motions of the library, all of which can be made in Edit.
//
//   fur       a grid of hairs, each leaning by a wave that goes through them
//   lace      two sheets of crosses, one turning what it crosses to its opposite
//   warp      stars one inside another, black and white by turns, that twist
//
// In all three what moves is one Sway: each copy rocks a little after the one
// before (`ripple`), and that is what makes it a texture and not a pattern.

import type { ArrangementRoot, EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { HELD, LED, played, TAPPED } from "./build.ts";

const alone = <const T extends EntityDefinition>(name: string, definition: T) => ({
  inputs: DEFAULT_INPUTS,
  entities: { [name]: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } },
}) as const satisfies SceneDefinition;
const NOTHING = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } as const;

/** A tap reaches each copy later the farther it is from the touch. */
const OUTWARD = { hit: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.9 }] } } } as const;

/**
 *   a tap    the hairs turn over, from where it lands and outward
 *   a hold   they bristle
 *   a drag   the whole coat leans with the finger
 */
export const FUR = alone("fur", {
  ...NOTHING,
  components: { voice: played(BEHAVIOURS.Bow!, "hairs", { level: 0.7, note: 50, wave: 3, bright: 1800 }) },
  arrangements: {
    hairs: {
      count: 238,
      steps: [
        { use: "grid", knobs: { columns: 14, gap: 30 } },
        { use: "jitter", knobs: { amount: 16 } },
        { use: "sway", knobs: { degrees: 34, period: 7, ripple: 2 } },
      ],
      each: { hair: { kind: "disc", properties: { radius: 7, stretch: 4.5, angle: "60 + 60 * wave(position * 3)", "fill.h": "190 + 150 * wave(position * 3)", "fill.c": 0.15, "fill.l": "0.35 + 0.4 * wave(index * 0.382)" } } },
      reach: OUTWARD,
    },
  },
  racks: {
    turns: { ...TAPPED, on: "hairs (path)", knobs: { rise: 0.15, fall: 1.1 }, moves: [{ to: "hairs › hair (each).angle", scale: 80 }, { to: "hairs › hair (each).fill.l", scale: 0.2 }] },
    bristles: { ...HELD, on: "hairs (path)", knobs: { build: 1.4, release: 1.2 }, moves: [{ to: "hairs › hair (each).angle", scale: -70 }, { to: "hairs › hair (each).stretch", scale: 2 }] },
    leans: { behaviour: "eases", on: "hairs (path)", in: { to: "dragAcross" }, knobs: { time: 0.25 }, moves: [{ to: "hairs › hair (each).angle", scale: 90 }] },
  },
});

/** Rounded crosses that nearly touch, `size` across: two of these, one laid over the other as Difference, show only where they are not both. */
const crosses = (hue: number, size: number, degrees: number, path: ArrangementRoot["path"] = {}): ArrangementRoot => ({
  count: 48,
  path,
  steps: [{ use: "grid", knobs: { columns: 6, gap: 78 } }, { use: "sway", knobs: { degrees, period: 11, ripple: 1.5 } }, { use: "pulse", knobs: { amount: 0.22, period: 7, ripple: 2 } }],
  each: { cross: { kind: "form", properties: { points: 4, pinch: 0.45, round: 0.8, radius: size, "fill.h": hue, "fill.l": 0.86, "fill.c": 0.12 } } },
  reach: OUTWARD,
});

/**
 *   a tap    the crosses spin, from where it lands and outward
 *   a hold   they swell through each other
 *   a drag   slides one sheet over the other
 */
export const LACE = alone("lace", {
  ...NOTHING,
  components: { voice: played(BEHAVIOURS.Arp!, "over", { level: 0.6, note: 52, wave: 1, bright: 2600 }) },
  order: ["under", "over"],
  arrangements: { under: crosses(25, 50, 40), over: crosses(190, 50, -40, { blend: "difference", x: 39, y: 39 }) },
  racks: {
    spins: { ...TAPPED, on: "over (path)", knobs: { rise: 0.15, fall: 1 }, moves: [{ to: "over › cross (each).angle", scale: 90 }, { to: "under › cross (each).angle", scale: -90 }] },
    swells: { ...HELD, on: "over (path)", knobs: { build: 1.8, release: 1.2 }, moves: [{ to: "over › cross (each).radius", scale: 26 }, { to: "under › cross (each).radius", scale: 26 }] },
    slides: { ...LED, on: "over (path)", knobs: { quick: 8, bounce: 0.1 }, moves: [{ to: "over (path).x", from: "across", scale: 60 }, { to: "over (path).y", from: "up", scale: -60 }] },
  },
});

/**
 *   a tap    a twist goes out through the stars
 *   a hold   their points sharpen
 *   a drag   leads the middle
 */
export const WARP = alone("warp", {
  ...NOTHING,
  components: { voice: played(BEHAVIOURS.Tremble!, "stars", { level: 0.5, note: 45, wave: 3, bright: 1400 }) },
  arrangements: {
    stars: {
      count: 24,
      steps: [{ use: "sway", knobs: { degrees: 13, period: 9, ripple: 2 } }],
      each: { star: { kind: "form", properties: { points: 7, pinch: 0.9, round: 1.1, radius: "21 * (count - index)", "fill.l": "0.97 * (index % 2)", "fill.c": 0 } } },
      reach: { hit: { delay: { along: "order", points: [{ at: 0, value: 0.8 }, { at: 1, value: 0 }] } } },
    },
  },
  racks: {
    twists: { ...TAPPED, on: "stars (path)", knobs: { rise: 0.12, fall: 0.7 }, moves: [{ to: "stars › star (each).angle", scale: 24 }] },
    sharpens: { ...HELD, on: "stars (path)", knobs: { build: 1.6, release: 1.2 }, moves: [{ to: "stars › star (each).pinch", scale: -0.35 }] },
    follows: { ...LED, on: "stars (path)", knobs: { quick: 8, bounce: 0.1 }, moves: [{ to: "stars (path).x", from: "across", scale: 90 }, { to: "stars (path).y", from: "up", scale: -90 }] },
  },
});
