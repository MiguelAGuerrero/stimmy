// Five simple scenes made of images (docs/images-plan.md), all from Kenney's
// Particle Pack: each is a few pictures, coloured, thrown, blended and moved,
// where shapes would need hundreds of points to look as rich. Each tries a
// different use of them.
//
//   Storm      cloud and lightning: states that change what is thrown
//   Candles    three flames, each its own thing with its own states and voice
//   Sigil      line work that turns through itself, blended to cancel and to glow
//   Afternoon  light laid on a wall by its blend, in the colours of four hours
//   Heart      one picture beating, in the states of a pulse

import { imageOf, soundNumber, type ImageName, type Sound } from "../../src/library/index.ts";
import type { Arrangement, EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { after, chartBy, colour, HELD, heldFor, HOLDS, IN_TIME, LETS_GO, looks, MUSES, played, TAPPED, TAPPED_ONLY, TAPS } from "./build.ts";

export type Lch = readonly [number, number, number];
/** A picture standing by itself, its light side and its dark, and what else it rests at. */
export const picture = (name: ImageName, light: Lch, dark: Lch, rests: Readonly<Record<string, number>>) =>
  ({ kind: "image", properties: { picture: { rest: imageOf(name) }, ...colour("fill", ...light), ...colour("shade", ...dark), ...Object.fromEntries(Object.entries(rests).map(([key, rest]) => [key, { rest }])) } });
/** The same as one a layout's copies hold, whose values may be formulas. */
export const each = (name: ImageName, light: readonly (number | string)[], dark: readonly (number | string)[], values: Readonly<Record<string, number | string>>) => ({
  kind: "image",
  properties: { picture: imageOf(name), "fill.l": light[0]!, "fill.c": light[1]!, "fill.h": light[2]!, "shade.l": dark[0]!, "shade.c": dark[1]!, "shade.h": dark[2]!, ...values },
});
/** Seen by no one, and as wide as the scene: a touch anywhere is a touch on it. */
export const everywhere = { kind: "ring", properties: { radius: { rest: 300 }, alpha: { rest: 0 } } } as const;
/** A sound that goes on by itself, as loud as its level. */
export const sounding = (name: Sound, level: number, bright: number, note = 57) =>
  ({ kind: "voice", properties: { level: { rest: level }, wave: { rest: soundNumber(name) }, note: { rest: note }, bright: { rest: bright } } });
/** What is behind it all, wider than any window. */
export const backdrop = (l: number, c: number, h: number) =>
  ({ kind: "free", properties: { radius: { rest: 700 }, corners: { rest: 4 }, stretch: { rest: 5 }, tall: { rest: 1.4 }, ...colour("fill", l, c, h) } } as const);
/** A surface as wide as that, repeated. */
export const surface = (name: ImageName, light: Lch, dark: Lch, rests: Readonly<Record<string, number>>) => picture(name, light, dark, { radius: 700, stretch: 5, ...rests });
/** Hills one beside another as far as any window goes, their tops about `y` down: `seed` makes them others. */
export const ridge = (seed: number, y: number, high: number, l: number, c: number, h: number): Arrangement => ({
  count: 11,
  path: { y },
  steps: [{ set: { x: `260 * (i - 5) + 90 * hash(i + ${seed})`, y: `460 + ${high} * hash(i + ${seed + 20})` } }],
  each: { hill: { kind: "disc", properties: { radius: 460, stretch: `0.62 + 0.5 * hash(i + ${seed + 40})`, "fill.l": l, "fill.c": c, "fill.h": h } } },
});
const VERSION = "floor(4 * hash(throw * 7 + 8))";
export const sceneOf = (name: string, definition: EntityDefinition): SceneDefinition => ({
  inputs: DEFAULT_INPUTS,
  entities: { [name]: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } },
});

// ---------------------------------------------------------------- Storm
//
//   at rest   cloud drifts by
//   a tap     lightning
//   a hold    it gathers: darker, lower. Let go, and it breaks: rain, and
//             lightning of its own, until it has blown over

/** Cloud crossing from the left, a bank of it `y` down. */
const bank = (y: number, high: number, size: number, speed: number, light: Lch, dark: Lch, shows: number): Arrangement => ({
  count: 26,
  emits: { life: 18, rate: 1.4 },
  path: { y },
  steps: [{ set: { x: `${speed} * (age - 9) + 1100 * (hash(throw * 7 + 2) - 0.5)`, y: `(hash(throw * 7 + 1) - 0.5) * ${high}`, angle: "40 * (hash(throw * 7 + 3) - 0.5) + 2 * age", version: VERSION } }],
  each: { cloud: each("plume", light, dark, { frame: "version", radius: `${size} * (0.8 + 0.5 * hash(throw * 7 + 5))`, alpha: `${shows} * min(1, t * 5) * min(1, (1 - t) * 5)` }) },
});
const flicker = "(1 - t) * (0.35 + 0.65 * wave(age * 11))";
const SKY = {
  components: {
    reach: everywhere,
    dusk: { kind: "glow", properties: { spread: { rest: 190 }, stretch: { rest: 3 }, strength: { rest: 0.4 }, y: { rest: 190 }, ...colour("fill", 0.45, 0.1, 285) } },
    flash: { kind: "glow", properties: { spread: { rest: 180 }, stretch: { rest: 2.4 }, strength: { rest: 0 }, y: { rest: -110 }, ...colour("fill", 0.8, 0.09, 280) } },
    thunder: played({ slots: { rest: { how: "Breathe", spot: "release" }, touch: { how: "Fall", spot: "attack" }, hold: { how: "Freeze", spot: "release" } }, bends: { held: [{ to: "pitch", amount: -0.3 }] } }, undefined, { level: 0.4, note: 31, wave: 2, bright: 420 }),
    wind: sounding("wind", 0.08, 2200, 52),
    showers: sounding("rain", 0, 10000),
  },
  order: ["reach", "dusk", "far", "flash", "strikes", "near", "hills", "land", "rain"],
  arrangements: {
    hills: ridge(1, 165, 60, 0.2, 0.05, 285),
    land: ridge(5, 215, 50, 0.12, 0.035, 285),
    far: bank(-120, 130, 125, 22, [0.62, 0.05, 280], [0.2, 0.06, 285], 0.75),
    near: bank(-190, 70, 150, 34, [0.4, 0.05, 275], [0.09, 0.04, 285], 0.95),
    strikes: {
      count: 5,
      emits: { life: 0.75, on: "tap", rate: 0 },
      path: { y: 10 },
      steps: [{ set: { x: "(hash(throw * 7 + 1) - 0.5) * 230", angle: "24 * (hash(throw * 7 + 2) - 0.5)", version: VERSION } }],
      each: {
        bolt: { ...each("bolt", [0.98, 0.03, 290], [0.6, 0.2, 290], { frame: "version % 2", radius: 150, alpha: flicker }), blend: "add" },
        fork: { ...each("lightning", [0.97, 0.04, 280], [0.5, 0.2, 295], { frame: "version % 2", y: -110, radius: 135, angle: "360 * hash(throw * 7 + 4)", alpha: flicker }), blend: "add" },
      },
    },
    rain: {
      count: 90,
      emits: { life: 0.9, rate: 0 },
      path: { y: -40 },
      steps: [{ set: { x: "(hash(throw * 7 + 1) - 0.5) * 900 - 50 * age", y: "520 * age - 120 * hash(throw * 7 + 2)", angle: 6 } }],
      each: { drop: { ...each("streak", [0.8, 0.05, 260], [0.5, 0.08, 270], { frame: 3, radius: 32, stretch: 0.35, alpha: "0.4 * min(1, t * 8) * min(1, (1 - t) * 5)" }), blend: "add" } },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      still: { at: [0, 0], comes: 4, goes: [{ to: "gathering", when: [heldFor(0.4)] }] },
      gathering: { at: [260, 0], comes: 2, goes: [{ to: "breaking", when: [LETS_GO] }] },
      breaking: { at: [260, 200], comes: 0.4, goes: [{ to: "gathering", when: [heldFor(0.8)] }, { to: "still", when: [after(11)] }] },
    }),
  },
  links: [],
  racks: {
    strikes: { ...TAPPED, on: "flash", knobs: { rise: 0.03, fall: 0.7 }, moves: [{ to: "flash.strength", scale: 0.75 }, { to: "hills › hill (each).fill.l", scale: 0.2 }, { to: "land › hill (each).fill.l", scale: 0.07 }] },
    gathers: looks("", "gathering", "flash", [{ to: "near (path).y", scale: 55 }, { to: "far (path).y", scale: 35 }, { to: "dusk.fill.l", scale: -0.2 }, { to: "far › cloud (each).fill.l", scale: -0.2 }, { to: "thunder.bright", scale: 500 }, { to: "wind.level", scale: 0.4 }, { to: "wind.note", scale: 5 }]),
    breaks: looks("", "breaking", "flash", [{ to: "strikes (path).rate", scale: 1.5 }, { to: "rain (path).rate", scale: 100 }, { to: "near (path).y", scale: 30 }, { to: "flash.strength", scale: 0.16 }, { to: "dusk.fill.h", scale: -40 }, { to: "thunder.level", scale: 0.25 }, { to: "showers.level", scale: 0.6 }, { to: "wind.level", scale: 0.2 }]),
    leans: { behaviour: "eases", on: "flash", in: { to: "dragAcross" }, knobs: { time: 0.4 }, moves: [{ to: "far (path).x", scale: 40 }, { to: "near (path).x", scale: 90 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;
export const STORM = sceneOf("sky", SKY);

// ---------------------------------------------------------------- Candles
//
//   a tap     lights one; lit, blows it out, and it smokes
//   a hold    it burns tall
//   a drag    it leans away

const LIGHTS = [{ to: "lit", when: TAPPED_ONLY, all: true }, { to: "lit", when: [heldFor(0.3)] }] as const;
const OUT = { at: [0, 0], comes: 0.5, goes: LIGHTS } as const;
const LIT = { at: [240, 0], comes: 0.5, goes: [{ to: "smoking", when: TAPPED_ONLY, all: true }] } as const;
/** `lit`: as the scene opens. */
const candle = (note: number, tall: number, hue: number, lit = false) => ({
  components: {
    reach: { kind: "ring", properties: { radius: { rest: 62 }, tall: { rest: 2.6 }, alpha: { rest: 0 } } },
    pool: { kind: "glow", properties: { spread: { rest: 70 }, strength: { rest: 0.07 }, y: { rest: -tall / 2 - 34 }, ...colour("fill", 0.6, 0.16, hue) } },
    wax: { kind: "free", properties: { radius: { rest: 34 }, corners: { rest: 4 }, stretch: { rest: 0.95 }, tall: { rest: tall / 48 }, rounding: { rest: 7 }, ...colour("fill", 0.22, 0.055, hue - 30) } },
    // Lit from within, near its flame.
    melt: { kind: "glow", clip: "inside", properties: { spread: { rest: 34 }, tall: { rest: 1.3 }, strength: { rest: 0 }, y: { rest: -tall / 2 + 2 }, ...colour("fill", 0.8, 0.15, hue) } },
    spill: { kind: "glow", properties: { spread: { rest: 58 }, stretch: { rest: 1.5 }, tall: { rest: 0.3 }, strength: { rest: 0.05 }, y: { rest: tall / 2 + 6 }, ...colour("fill", 0.6, 0.15, hue) } },
    dish: { kind: "disc", properties: { radius: { rest: 44 }, tall: { rest: 0.26 }, y: { rest: tall / 2 + 1 }, ...colour("fill", 0.2, 0.035, hue - 20) } },
    hollow: { kind: "disc", properties: { radius: { rest: 38 }, tall: { rest: 0.24 }, y: { rest: tall / 2 - 1 }, ...colour("fill", 0.13, 0.03, hue - 20) } },
    lip: { kind: "disc", properties: { radius: { rest: 22 }, tall: { rest: 0.26 }, y: { rest: -tall / 2 + 5 }, ...colour("fill", 0.29, 0.07, hue - 25) } },
    wick: { kind: "line", properties: { length: { rest: 13 }, width: { rest: 2 }, angle: { rest: -90 }, alpha: { rest: 0.35 }, y: { rest: -tall / 2 + 3 }, ...colour("fill", 0.6, 0.12, hue) } },
    voice: played({ ...BEHAVIOURS.Pluck!, slots: { ...BEHAVIOURS.Pluck!.slots, hold: { how: "Freeze", spot: "release" } } }, undefined, { level: 0.5, note, wave: 1, bright: 1800 }),
  },
  order: ["reach", "pool", "spill", "dish", "hollow", "wax", "melt", "lip", "wick", "smoke", "flame"],
  arrangements: {
    smoke: {
      count: 12,
      emits: { life: 3.4, rate: 0 },
      path: { y: -tall / 2 - 10 },
      steps: [{ use: "flies", knobs: { speed: 48, spread: 14 } }, { set: { x: "x + 14 * t * sin(3 * age + throw)", angle: "360 * hash(throw * 7 + 3)", version: VERSION } }],
      each: { puff: each("puff", [0.75, 0.02, 270], [0.35, 0.03, 280], { frame: "version", radius: "8 + 44 * t", alpha: "0.4 * min(1, t * 8) * (1 - t)" }) },
    },
    // Two flames of one, crossing in and out of each other, so its tip is never still.
    flame: {
      count: 2,
      path: { y: -tall / 2 - 34, opacity: 0 },
      steps: [{ set: { gust: `wave(time * 0.7 + i / 2 + ${note} / 7)` } }],
      each: {
        body: { ...each("candle", [0.8, 0.16, hue + 18], [0.42, 0.18, hue - 14], { frame: "i", radius: 52, tall: "0.92 + 0.16 * wave(time * 2.3 + i / 2)", angle: "7 * (wave(time * 0.9 + i / 3) - 0.5)", alpha: "0.35 + 0.5 * gust" }), blend: "add" },
        core: { ...each("candle", [0.88, 0.12, 88], [0.5, 0.16, hue + 12], { frame: "i", y: 11, radius: 28, alpha: "0.3 + 0.5 * gust" }), blend: "add" },
      },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      ...(lit ? { lit: LIT, out: OUT } : { out: OUT, lit: LIT }),
      smoking: { at: [120, 180], comes: 0.15, goes: [...LIGHTS, { to: "out", when: [after(1.6)] }] },
    }),
  },
  links: [],
  racks: {
    burns: looks("", "lit", "wax", [{ to: "flame (path).opacity", scale: 1 }, { to: "pool.strength", scale: 0.5 }, { to: "wax.fill.l", scale: 0.13 }, { to: "wax.fill.c", scale: 0.05 }, { to: "melt.strength", scale: 0.75 }, { to: "spill.strength", scale: 0.4 }, { to: "dish.fill.l", scale: 0.14 }, { to: "dish.fill.c", scale: 0.05 }, { to: "lip.fill.l", scale: 0.45 }, { to: "lip.fill.c", scale: 0.07 }, { to: "wick.alpha", scale: 0.65 }]),
    smokes: looks("", "smoking", "wax", [{ to: "smoke (path).rate", scale: 6 }]),
    swells: { ...HELD, on: "wax", moves: [{ to: "flame (path).scale", scale: 0.35 }, { to: "flame (path).y", scale: -14 }, { to: "pool.spread", scale: 34 }] },
    leans: { behaviour: "eases", on: "wax", in: { to: "dragAcross" }, knobs: { time: 0.12 }, moves: [{ to: "flame (path).angle", scale: 26 }, { to: "flame (path).x", scale: 9 }] },
    wavers: { behaviour: "breathes", on: "wax", knobs: { period: 2 + (note % 5) * 0.3 }, moves: [{ to: "pool.spread", scale: 8 }] },
  },
  exposes: { properties: [], events: {} },
}) as const satisfies EntityDefinition;
const CANDLE = { low: candle(57, 90, 45), high: candle(64, 170, 55, true), middle: candle(69, 125, 35) };
export const CANDLES: SceneDefinition = {
  inputs: DEFAULT_INPUTS,
  entities: Object.fromEntries(([["low", -118], ["high", 0], ["middle", 118]] as const).map(([name, x]) => {
    const definition = CANDLE[name];
    const tall = { low: 90, high: 170, middle: 125 }[name];
    return [name, { definition, racks: Object.keys(definition.racks), position: { x, y: 120 - tall / 2 } }];
  })),
};

// ---------------------------------------------------------------- Sigil
//
//   a tap     wakes it, a ring at a time
//   a hold    once awake, opens it; let go, it closes
//   a drag    turns it

const line = (name: ImageName, frame: number, hue: number, radius: number, rests: Readonly<Record<string, number>> = {}) => picture(name, [0.95, 0.06, hue], [0.6, 0.2, hue], { frame, radius, ...rests });
const SEAL = {
  components: {
    reach: everywhere,
    deep: { kind: "glow", properties: { spread: { rest: 90 }, strength: { rest: 0.14 }, ...colour("fill", 0.5, 0.2, 290) } },
    // Where it covers the others it takes them away: the gaps in it are those of what is beneath.
    outer: { ...line("sigil", 1, 300, 168, { alpha: 0.55 }), blend: "add" },
    inner: { ...line("sigil", 0, 200, 112, { alpha: 0 }), blend: "add" },
    compass: { ...line("sigil", 2, 80, 84, { alpha: 0 }), blend: "difference" },
    portal: { ...picture("halo", [0.92, 0.1, 200], [0.4, 0.2, 290], { frame: 1, radius: 40, alpha: 0 }), blend: "screen" },
    voice: played({ slots: { rest: MUSES, touch: { how: "Echo", spot: "hit" }, hold: { how: "Arp", spot: "release" } }, bends: { across: [{ to: "pitch", amount: 0.4 }] } }, undefined, { level: 0.4, note: 62, wave: 0, bright: 4200 }),
  },
  order: ["reach", "deep", "arms", "outer", "inner", "portal", "sparks", "compass"],
  arrangements: {
    arms: {
      count: 3,
      path: { opacity: 0 },
      steps: [{ set: { angle: "120 * i" } }],
      each: { arm: { ...each("twirl", [0.9, 0.12, "200 + 45 * i"], [0.4, 0.2, "270 + 20 * i"], { frame: "i", radius: 150, alpha: 0.8 }), blend: "add" } },
    },
    sparks: {
      count: 26,
      emits: { life: 1.8, rate: 0 },
      steps: [{ use: "flies", knobs: { speed: 130, uneven: 0.5 } }],
      each: { star: { ...each("glimmer", [1, 0.03, 90], [0.7, 0.18, "200 + 120 * hash(throw)"], { frame: "3 * hash(throw * 5)", radius: "20 * (1 - t)", alpha: "min(1, t * 6)" }), blend: "add" } },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      asleep: { at: [0, 0], comes: 2, goes: [{ to: "stirring", when: [TAPS] }] },
      stirring: { at: [240, 0], comes: 0.8, goes: [{ to: "awake", when: [TAPS] }, { to: "asleep", when: [after(9)] }] },
      awake: { at: [240, 180], comes: 0.9, goes: [{ to: "open", when: [heldFor(0.5)] }, { to: "asleep", when: [after(16)] }] },
      open: { at: [0, 180], comes: 1.4, goes: [{ to: "awake", when: [LETS_GO] }] },
    }),
  },
  links: [],
  racks: {
    turning: { behaviour: "spins", on: "deep", in: { speed: 0.02 }, adds: { speed: [{ from: "opens.amount", amount: 0.22 }] }, moves: [{ to: "outer.angle", scale: 360 }, { to: "inner.angle", scale: -720 }, { to: "compass.angle", scale: 360 }, { to: "arms (path).angle", scale: 1080 }] },
    stirs: looks("", "stirring", "deep", [{ to: "outer.alpha", scale: 0.45 }, { to: "inner.alpha", scale: 1 }, { to: "deep.strength", scale: 0.14 }]),
    wakes: looks("", "awake", "deep", [{ to: "outer.alpha", scale: 0.45 }, { to: "inner.alpha", scale: 1 }, { to: "compass.alpha", scale: 1 }, { to: "arms (path).opacity", scale: 0.5 }, { to: "deep.strength", scale: 0.26 }, { to: "sparks (path).rate", scale: 4 }]),
    opens: looks("", "open", "deep", [{ to: "outer.alpha", scale: 0.45 }, { to: "outer.radius", scale: 22 }, { to: "inner.alpha", scale: 1 }, { to: "inner.radius", scale: 34 }, { to: "compass.alpha", scale: 1 }, { to: "compass.radius", scale: 60 }, { to: "arms (path).opacity", scale: 1 }, { to: "portal.alpha", scale: 1 }, { to: "portal.radius", scale: 95 }, { to: "deep.strength", scale: 0.5 }, { to: "sparks (path).rate", scale: 14 }]),
    struck: { ...TAPPED, on: "deep", knobs: { rise: 0.05, fall: 0.6 }, moves: [{ to: "deep.strength", scale: 0.45 }, { to: "outer.scale", scale: 0.07 }, { to: "inner.scale", scale: -0.1 }] },
    turned: { behaviour: "eases", on: "deep", in: { to: "dragAcross" }, knobs: { time: 0.2 }, moves: [{ to: "outer.angle", scale: 70 }, { to: "inner.angle", scale: -110 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;
export const SIGIL = sceneOf("seal", SEAL);

// ---------------------------------------------------------------- Afternoon
//
// Nothing in the room is seen but its light: a window's on the wall, and in it
// the shadow of a vase of leaves.
//
//   a tap     wind in the leaves, and the hour goes on: evening, night, morning
//   a hold    a cloud goes over the sun
//   a drag    the light slides along the wall

/** The wall with no light on it, which is what a shadow is: where two cross it is no darker. */
const UNLIT: Lch = [0.37, 0.065, 46];
const shadow = { "fill.l": UNLIT[0], "fill.c": UNLIT[1], "fill.h": UNLIT[2] };
const CAST = ["vase › body (each)", "vase › neck (each)", "leaves › leaf (each)", "leaves › soft (each)", "stems › stem (each)"] as const;
/** An hour: what it adds to the wall, and to the light on it, each a lightness, a colourfulness and a hue. */
const hour = (state: string, wall: Lch, light: Lch, more: readonly { readonly to: string; readonly scale: number }[]) =>
  looks("", state, "light", [
    ...(["l", "c", "h"] as const).flatMap((part, k) => [
      ...["wall", "warm", ...CAST].map((it) => ({ to: `${it}.fill.${part}`, scale: wall[k]! })),
      ...["light.fill", "light.shade", "haze.fill", "haze.shade"].map((it) => ({ to: `${it}.${part}`, scale: light[k]! })),
    ]),
    ...more,
  ]);
/** The light goes along the wall, and the shadows in it. */
const along = (scale: number) => ["light.x", "haze.x", "vase (path).x", "leaves (path).x", "stems (path).x"].map((to) => ({ to, scale }));
// Three branches of nine leaves: which branch, how far up it, how far it leans.
const BRANCH = "-30 + 30 * branch + 2.6 * sin(0.8 * time + 1.7 * branch)";
const ROOM = {
  components: {
    reach: everywhere,
    wall: backdrop(0.4, 0.065, 48),
    warm: { kind: "glow", blend: "screen", properties: { spread: { rest: 240 }, strength: { rest: 0.3 }, y: { rest: -30 }, ...colour("fill", 0.5, 0.09, 55) } },
    // The light twice, the wider fainter: its edge is as soft as a far window's.
    haze: { ...picture("window", [0.89, 0.1, 82], [0.89, 0.1, 82], { frame: 0, radius: 236, angle: 8, y: -14, alpha: 0.12 }), blend: "screen" },
    light: picture("window", [0.89, 0.1, 82], [0.89, 0.1, 82], { frame: 0, radius: 228, angle: 8, y: -14, alpha: 0.88 }),
    voice: played({ slots: { rest: MUSES, touch: { how: "Once", spot: "hit" }, hold: { how: "Sustain", spot: "release" } }, bends: { up: [{ to: "brightness", amount: 0.5 }] } }, undefined, { level: 0.4, note: 65, wave: soundNumber("keys"), bright: 4200, space: 0.5 }),
    outside: sounding("birds", 0.06, 9000),
    dark: sounding("crickets", 0, 9000),
  },
  order: ["reach", "wall", "warm", "haze", "light", "stems", "leaves", "vase", "clouds", "dust"],
  arrangements: {
    vase: {
      count: 1,
      path: { y: 116, scale: 0.88, blend: "darken", opacity: 0.94 },
      steps: [],
      each: {
        body: { kind: "form", properties: { radius: 52, points: 4, pinch: 3, round: 3, tall: 1.05, ...shadow } },
        neck: { kind: "free", properties: { radius: 24, corners: 4, stretch: 0.8, tall: 1.5, y: -54, rounding: 5, ...shadow } },
      },
    },
    leaves: {
      count: 27,
      path: { y: 60, scale: 0.88, blend: "darken", opacity: 0.94 },
      steps: [
        { set: { branch: "floor(i / 9)", up: "i % 9" } },
        { set: { out: "44 + 21 * up", lean: `${BRANCH} + 1.4 * (branch - 1) * up`, side: "(2 * (i % 2) - 1) * (up < 7.5)" } },
        { set: { x: "out * sin(rad(lean))", y: "-1 * out * cos(rad(lean))", angle: "lean - 90 + 48 * side + 5 * sin(1.6 * time + 2.1 * i)", size: "24 - 1.1 * up + 5 * hash" } },
      ],
      each: {
        // Its edge soft, as the light's: the leaf again, wider and fainter.
        soft: { kind: "ribbon", properties: { radius: "size * 1.08", x: "size", width: "size * sin(pi * along) + 4", rise: "size * 0.16 * sin(pi * along)", alpha: 0.4, ...shadow } },
        leaf: { kind: "ribbon", properties: { radius: "size", x: "size", width: "size * 0.85 * sin(pi * along)", rise: "size * 0.16 * sin(pi * along)", ...shadow } },
      },
    },
    stems: {
      count: 3,
      path: { y: 60, scale: 0.88, blend: "darken", opacity: 0.94 },
      steps: [
        { set: { branch: "i" } },
        { set: { angle: `${BRANCH} - 90` } },
      ],
      each: { stem: { kind: "ribbon", properties: { radius: 112, x: 100, width: "5 - 3 * along", rise: "40 * (i - 1) * along ^ 2", ...shadow } } },
    },
    // Their shadows: multiplied, as shadows are, all as one, and gone where there is none.
    clouds: {
      count: 9,
      path: { x: -170, blend: "multiply", opacity: 0 },
      steps: [{ set: { x: "190 * (i - 4) + 14 * sin(0.3 * time + i)", y: "90 * (i % 2) - 60", angle: "70 * i" } }],
      each: { cloud: each("plume", [0.5, 0.05, 270], [0.25, 0.06, 280], { frame: "i % 4", radius: 260, alpha: 0.8 }) },
    },
    dust: {
      count: 30,
      emits: { life: 9, rate: 3.2 },
      steps: [{ set: { x: "(hash(throw * 7 + 1) - 0.5) * 290 + 20 * sin(0.4 * age + throw)", y: "(hash(throw * 7 + 2) - 0.6) * 380 + 8 * age" } }],
      each: { mote: { kind: "glow", blend: "add", properties: { spread: "2 + 2.5 * hash(throw * 5)", strength: "0.75 * min(1, t * 4) * min(1, (1 - t) * 4) * wave(0.3 * age + hash(throw))", "fill.l": 0.95, "fill.c": 0.07, "fill.h": 85 } } },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      afternoon: { at: [0, 0], comes: 3, goes: [{ to: "evening", when: TAPPED_ONLY, all: true }] },
      evening: { at: [240, 0], comes: 3, goes: [{ to: "night", when: TAPPED_ONLY, all: true }] },
      night: { at: [240, 180], comes: 3, goes: [{ to: "morning", when: TAPPED_ONLY, all: true }] },
      morning: { at: [0, 180], comes: 3, goes: [{ to: "afternoon", when: TAPPED_ONLY, all: true }] },
    }),
  },
  links: [],
  racks: {
    evening: hour("evening", [-0.09, 0.025, -34], [-0.11, 0.055, -40], [...along(34), { to: "light.angle", scale: 10 }, { to: "haze.angle", scale: 10 }, { to: "voice.note", scale: -5 }, { to: "outside.level", scale: -0.04 }]),
    night: hour("night", [-0.2, 0.0, -136], [-0.27, -0.03, -190], [...along(-26), { to: "light.angle", scale: -17 }, { to: "haze.angle", scale: -17 }, { to: "voice.note", scale: -12 }, { to: "voice.bright", scale: -2400 }, { to: "outside.level", scale: -0.06 }, { to: "dark.level", scale: 0.12 }]),
    morning: hour("morning", [0.1, -0.03, 32], [0.06, -0.045, 14], [...along(-38), { to: "light.angle", scale: -13 }, { to: "haze.angle", scale: -13 }, { to: "voice.note", scale: 7 }, { to: "outside.level", scale: 0.12 }]),
    clouded: { behaviour: "eases", on: "light", in: { to: "note" }, knobs: { time: 0.9 }, moves: [{ to: "clouds (path).x", scale: 170 }, { to: "clouds (path).opacity", scale: 0.85 }, { to: "light.alpha", scale: -0.55 }, { to: "haze.alpha", scale: -0.08 }] },
    slides: { behaviour: "eases", on: "light", in: { to: "dragAcross" }, knobs: { time: 0.25 }, moves: along(70) },
    // The leaves first, and the branches after them.
    stirs: { ...TAPPED, on: "light", knobs: { rise: 0.18, fall: 1.5 }, moves: [{ to: "leaves › leaf (each).angle", scale: 24 }, { to: "leaves › soft (each).angle", scale: 24 }, { to: "leaves (path).angle", scale: 6 }, { to: "stems (path).angle", scale: 6 }, { to: "dust (path).x", scale: 26 }] },
    sways: { behaviour: "breathes", on: "light", knobs: { period: 9 }, moves: [{ to: "light.angle", scale: 0.8 }, { to: "haze.angle", scale: 1.6 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;
export const AFTERNOON = sceneOf("room", ROOM);

// ---------------------------------------------------------------- Heart
//
//   at rest   it beats, slowly
//   a tap     a beat, and a ring off it; tapped in time, it races, and sheds light
//   a hold    it is held: warm, and slower than at rest

const PULSE = {
  components: {
    reach: everywhere,
    warmth: { kind: "glow", properties: { radius: { rest: 30 }, spread: { rest: 75 }, strength: { rest: 0.26 }, ...colour("fill", 0.55, 0.2, 5) } },
    heart: picture("heart", [0.86, 0.11, 15], [0.42, 0.2, 5], { radius: 92, frame: 0 }),
    // The light on it, from above, and what comes back from under it.
    gloss: { kind: "glow", parent: "heart", clip: "inside", properties: { spread: { rest: 26 }, stretch: { rest: 1.3 }, x: { rest: -34 }, y: { rest: -36 }, angle: { rest: -30 }, strength: { rest: 0.75 }, ...colour("fill", 0.97, 0.04, 40) } },
    under: { kind: "glow", parent: "heart", clip: "inside", properties: { spread: { rest: 34 }, x: { rest: 26 }, y: { rest: 48 }, strength: { rest: 0.4 }, ...colour("fill", 0.7, 0.2, 340) } },
    voice: played(BEHAVIOURS.Heartbeat!, undefined, { level: 0.55, note: 38, wave: 0, bright: 600 }),
  },
  order: ["reach", "warmth", "veils", "rings", "heart", "under", "gloss", "sparks"],
  arrangements: {
    veils: {
      count: 4,
      steps: [{ set: { angle: "90 * i + 9 * time * (1 - 2 * (i % 2))" } }],
      each: { veil: { ...each("veil", [0.75, 0.16, "350 + 20 * i"], [0.3, 0.16, "300 + 25 * i"], { frame: "i", radius: "165 + 22 * wave(time / 7 + i / 4)", alpha: 0.7 }), blend: "add" } },
    },
    rings: {
      count: 6,
      emits: { life: 1.7, on: "tap", rate: 0 },
      steps: [],
      each: { ring: { ...each("ripple", [0.9, 0.1, 15], [0.5, 0.22, 350], { frame: 0, radius: "80 + 190 * sqrt(t)", alpha: "0.8 * (1 - t)" }), blend: "add" } },
    },
    sparks: {
      count: 30,
      emits: { life: 1.6, rate: 0 },
      steps: [{ use: "flies", knobs: { speed: 170, uneven: 0.5 } }],
      each: { star: { ...each("star", [1, 0.04, 60], [0.65, 0.2, "340 + 60 * hash(throw)"], { frame: "4 * hash(throw * 5)", radius: "26 * (1 - t)", angle: "120 * t", alpha: "min(1, t * 8)" }), blend: "add" } },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      resting: { at: [0, 0], comes: 1.6, goes: [{ to: "racing", when: [IN_TIME] }, { to: "held", when: [HOLDS] }] },
      racing: { at: [240, 0], comes: 0.5, goes: [{ to: "held", when: [heldFor(0.4)] }, { to: "resting", when: [{ read: "tapRecent(hit)", test: "<", at: 0.3 }] }] },
      held: { at: [120, 180], comes: 1.2, goes: [{ to: "resting", when: [LETS_GO] }] },
    }),
  },
  links: [],
  racks: {
    beats: { behaviour: "breathes", on: "heart", knobs: { period: 1.2 }, moves: [{ to: "heart.scale", scale: 0.035 }] },
    struck: { ...TAPPED, on: "heart", knobs: { rise: 0.06, fall: 0.45 }, moves: [{ to: "heart.scale", scale: 0.24 }, { to: "warmth.spread", scale: 40 }] },
    sounds: { behaviour: "follows", on: "heart", in: { value: "level of voice voice" }, moves: [{ to: "heart.scale", scale: 0.1 }, { to: "warmth.strength", scale: 0.25 }] },
    races: looks("", "racing", "heart", [{ to: "sparks (path).rate", scale: 16 }, { to: "rings (path).rate", scale: 1.5 }, { to: "heart.fill.h", scale: 40 }, { to: "heart.shade.h", scale: 22 }, { to: "warmth.fill.h", scale: 35 }, { to: "warmth.strength", scale: 0.25 }, { to: "voice.tempo", scale: 0.8 }]),
    held: looks("", "held", "heart", [{ to: "heart.scale", scale: 0.2 }, { to: "heart.fill.h", scale: -35 }, { to: "heart.shade.h", scale: -55 }, { to: "warmth.fill.h", scale: -60 }, { to: "warmth.spread", scale: 45 }, { to: "gloss.strength", scale: 0.2 }, { to: "veils (path).scale", scale: -0.25 }, { to: "voice.tempo", scale: -0.35 }]),
    follows: { behaviour: "eases", on: "heart", in: { to: "dragAcross" }, knobs: { time: 0.15 }, moves: [{ to: "heart.angle", scale: 16 }, { to: "heart.x", scale: 30 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;
export const HEART = sceneOf("heart", PULSE);
