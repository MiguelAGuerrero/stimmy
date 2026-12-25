// Four scenes in which an image is a place, a surface or what a shape is made
// of, not a particle (docs/images-plan.md): and in each a group whose copies
// go by a rule about the ones beside them (`spreads`), so that what is seen,
// waves that meet and rings that close, is written nowhere.
//
//   Moonrise  a whole sky: stars that light one another, and with enough of them the moon
//   Ink       paper: drops that creep from place to place, but only where it is wet
//   Tide      light on the sea's floor, and a bed of small lights in it
//   Gilt      stone, opal and foil, each inside a ring of petals

import { FORMS, soundNumber } from "../../src/library/index.ts";
import { chartRef, type Chart, type EntityDefinition } from "../../src/scene/index.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { after, chartBy, colour, HELD, heldFor, HOLDS, LETS_GO, looks, played, spreads, TAPPED, TAPS } from "./build.ts";
import { backdrop, each, everywhere, picture, ridge, sceneOf, sounding, surface } from "./pictured.ts";

/** Goes by, one repeat of itself every `seconds`. */
const slides = (to: string, repeat: number, seconds: number) => ({ behaviour: "spins", on: to.split(".")[0]!, in: { speed: 1 / seconds }, moves: [{ to, scale: repeat }] }) as const;
/** Enough of `path` has been lit at once. */
const charged = (path: string, by: number) => ({ read: chartRef(path, "charge"), test: ">", at: by }) as const;

// ---------------------------------------------------------------- Moonrise
//
//   a tap     lights a star, and the stars light one another; one falls
//   a hold    the moon comes up, as long as it is held
//   enough    stars lit within a while, and it stays up, whole, with the night awake under it

const STARS = "stars (path)";
const NIGHT = {
  components: {
    reach: everywhere,
    sky: backdrop(0.19, 0.06, 268),
    dusk: { kind: "glow", properties: { spread: { rest: 170 }, stretch: { rest: 7 }, strength: { rest: 0.75 }, y: { rest: 190 }, ...colour("fill", 0.42, 0.11, 315) } },
    heavens: { ...surface("stars", [0.93, 0.04, 80], [0.5, 0.13, 290], { repeat: 360, alpha: 0.85 }), blend: "add" },
    halo: { kind: "glow", properties: { radius: { rest: 40 }, spread: { rest: 90 }, strength: { rest: 0.25 }, x: { rest: 40 }, y: { rest: 96 }, ...colour("fill", 0.7, 0.08, 70) } },
    moon: picture("moon", [0.93, 0.05, 80], [0.2, 0.05, 280], { radius: 66, x: 40, y: 96, angle: -14 }),
    cirrus: surface("high cloud", [0.75, 0.05, 330], [0.4, 0.07, 285], { repeat: 620, alpha: 0.42 }),
    lake: { kind: "free", properties: { radius: { rest: 700 }, corners: { rest: 4 }, stretch: { rest: 5 }, tall: { rest: 0.6 }, y: { rest: 489 }, ...colour("fill", 0.17, 0.055, 275) } },
    glass: played({ slots: { touch: { how: "Once", spot: "hit" }, go: { how: "Echo", spot: "hit" } }, bends: { across: [{ to: "pitch", amount: 0.5 }], up: [{ to: "brightness", amount: 0.4 }] } }, undefined, { level: 0.4, note: 72, wave: soundNumber("glass"), bright: 9000, space: 0.8, echo: 0.4 }),
    crickets: sounding("crickets", 0.07, 9000),
    choir: sounding("choir", 0, 2600, 50),
  },
  order: ["reach", "sky", "dusk", "heavens", "stars", "halo", "moon", "cirrus", "falling", "far", "lake", "path", "near"],
  arrangements: {
    far: ridge(2, 150, 45, 0.2, 0.06, 285),
    near: ridge(8, 262, 45, 0.09, 0.03, 280),
    stars: {
      count: 37,
      path: { y: -62 },
      steps: [{ use: "hex", knobs: { gap: 56 } }],
      each: {
        star: { ...each("glimmer", [0.99, 0.03, "60 + 180 * hash"], [0.6, 0.15, 270], { frame: "4 * hash(i + 9)", x: "34 * (hash(i + 3) - 0.5)", y: "34 * (hash(i + 5) - 0.5)", radius: "13 + 9 * hash", alpha: "0.18 + 0.22 * wave(time * (0.1 + 0.2 * hash) + hash(i + 7))" }), blend: "add" },
      },
    },
    // The moon in the lake, broken by the water: the nearer, the wider.
    path: {
      count: 34,
      path: { x: 40, y: 192, opacity: 0.3, blend: "add" },
      steps: [{ set: { far: "i / count", x: "(hash - 0.5) * (30 + 130 * far) + 5 * sin(0.8 * time + i)", y: "150 * far * far + 7 * far" } }],
      each: { gleam: { kind: "disc", properties: { radius: "(1.2 + 2.6 * i / count) * wave(time * (0.2 + 0.25 * hash) + hash(i + 6))", stretch: "6 + 9 * hash(i + 2)", "fill.l": 0.88, "fill.c": 0.08, "fill.h": 78 } } },
    },
    falling: {
      count: 4,
      emits: { life: 1.1, on: "tap", rate: 0 },
      steps: [{ set: { x: "170 - 330 * t - 80 * hash(throw)", y: "-250 + 170 * t + 60 * hash(throw + 2)" } }],
      each: { tail: { ...each("streak", [1, 0.03, 90], [0.7, 0.12, 270], { frame: 3, angle: 63, radius: "44 * min(1, 5 * t)", stretch: 0.5, alpha: "min(1, 8 * t) * (1 - t)" }), blend: "add" } },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      waiting: { at: [0, 0], comes: 5, goes: [{ to: "rising", when: [heldFor(0.3)] }, { to: "awake", when: [charged(STARS, 0.8)] }] },
      rising: { at: [260, 0], comes: 3, goes: [{ to: "waiting", when: [LETS_GO] }, { to: "awake", when: [charged(STARS, 0.8)] }] },
      awake: { at: [130, 190], comes: 3.5, goes: [{ to: "waiting", when: [after(16)] }] },
    }),
    [STARS]: spreads(STARS, { every: 0.12, lit: 0.55, spent: 1.8, gains: 0.03, leaks: 0.05 }),
  },
  links: [],
  racks: {
    lights: looks(STARS, "lit", "stars › star (each)", [{ to: "stars › star (each).alpha", scale: 1 }, { to: "stars › star (each).radius", scale: 14 }]),
    rises: looks("", "rising", "moon", [...["moon.y", "halo.y"].map((to) => ({ to, scale: -105 })), { to: "halo.strength", scale: 0.25 }, { to: "path (path).opacity", scale: 0.35 }, { to: "cirrus.fill.l", scale: 0.1 }, { to: "sky.fill.l", scale: 0.03 }, { to: "choir.level", scale: 0.16 }]),
    wakes: looks("", "awake", "moon", [...["moon.y", "halo.y"].map((to) => ({ to, scale: -170 })), { to: "moon.scale", scale: 0.22 }, { to: "halo.strength", scale: 0.45 }, { to: "halo.spread", scale: 60 }, { to: "path (path).opacity", scale: 0.7 }, { to: "cirrus.fill.l", scale: 0.17 }, { to: "cirrus.fill.h", scale: 60 }, { to: "sky.fill.l", scale: 0.07 }, { to: "lake.fill.l", scale: 0.06 }, { to: "far › hill (each).fill.l", scale: 0.06 }, { to: "heavens.alpha", scale: -0.35 }, { to: "choir.level", scale: 0.3 }, { to: "crickets.level", scale: 0.08 }]),
    turns: { behaviour: "spins", on: "moon", in: { speed: 0.004 }, moves: [{ to: "stars (path).angle", scale: 360 }] },
    drifts: slides("cirrus.slideX", 620, 110),
    looksRound: { behaviour: "eases", on: "sky", in: { to: "dragAcross" }, knobs: { time: 0.4 }, moves: [{ to: "heavens.slideX", scale: 30 }, { to: "stars (path).x", scale: 22 }, { to: "cirrus.slideX", scale: 60 }, { to: "far (path).x", scale: 50 }, { to: "near (path).x", scale: 100 }, { to: "moon.x", scale: 14 }, { to: "halo.x", scale: 14 }, { to: "path (path).x", scale: 30 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;
export const MOONRISE = sceneOf("night", NIGHT);

// ---------------------------------------------------------------- Ink
//
//   a tap     a drop of ink, where it lands
//   a hold    wets the paper; while it is wet, ink creeps to what is beside it, taking its turn of colour
//   enough    and it lifts into a flower, goes, and leaves the paper clean

const BLOTS = "blots (path)";
const BLOT = "blots › blot (each)";
const washed = { read: chartRef("", "washed"), test: ">", at: 0.5 } as const;
/** Inked by a drop, or while the paper is wet from beside; and clean once it is washed. */
const CREEPS: Chart = (() => {
  const chart = chartBy({
    all: { at: [0, 0] },
    clean: { at: [0, 0], in: "all", comes: 2.5, goes: [
      { to: "inked", when: [TAPS] },
      { to: "inked", when: [{ of: "nearest", read: chartRef(BLOTS, "inked"), test: ">", at: 0.5, ago: 0.7 }, { read: chartRef("", "wet"), test: ">", at: 0.5 }], all: true },
    ] },
    inked: { at: [240, 0], in: "all", comes: 1.6, goes: [{ to: "clean", when: [washed] }] },
  });
  return { ...chart, states: { ...chart.states, all: { ...chart.states.all!, does: { charge: -0.06 } }, inked: { ...chart.states.inked!, does: { charge: 0.013 } } }, values: { charge: { name: "charge", start: 0 } } };
})();
const PAPER = {
  components: {
    reach: everywhere,
    sheet: backdrop(0.9, 0.022, 85),
    grain: { ...surface("paper", [1, 0.01, 90], [0.62, 0.035, 75], { repeat: 230, alpha: 0.75 }), blend: "multiply" },
    // What is wet is darker, and shines a little.
    damp: { kind: "glow", blend: "multiply", properties: { spread: { rest: 190 }, stretch: { rest: 1.2 }, strength: { rest: 0 }, ...colour("fill", 0.75, 0.05, 240) } },
    drip: played({ slots: { touch: { how: "Once", spot: "hit" }, hold: { how: "Sustain", spot: "release" }, go: { how: "Once", spot: "hit" } }, bends: { across: [{ to: "pitch", amount: 0.5 }] } }, undefined, { level: 0.5, note: 60, wave: soundNumber("harp"), bright: 5000, space: 0.5 }),
    water: sounding("water", 0, 6000),
    bowed: sounding("strings", 0, 2400, 50),
  },
  order: ["reach", "sheet", "grain", "damp", "washes", "blots", "drops"],
  arrangements: {
    washes: {
      count: 5,
      path: { blend: "multiply", opacity: 0 },
      steps: [{ set: { x: "120 * cos(tau * i / 5 + 0.05 * time)", y: "130 * sin(tau * i / 5 + 0.05 * time)", angle: "72 * i + 3 * time" } }],
      each: { wash: each("plume", [0.86, 0.07, "200 + 40 * i"], [0.72, 0.1, "250 + 30 * i"], { frame: "i % 4", radius: 170, alpha: 0.6 }) },
    },
    blots: {
      count: 37,
      path: { blend: "multiply" },
      steps: [{ use: "hex", knobs: { gap: 62 } }, { set: { far: "sqrt(x * x + y * y) / 186" } }],
      each: {
        blot: each("ink", [0.8, 0.09, "265 + 130 * far + 20 * hash"], [0.42, 0.17, "255 + 130 * far + 20 * hash"], { frame: "4 * hash(i + 4)", x: "22 * (hash(i + 3) - 0.5)", y: "22 * (hash(i + 5) - 0.5)", angle: "360 * hash(i + 8) + 5 * sin(0.2 * time + i)", radius: "14 + 12 * hash", alpha: 0, dissolve: 0.9 }),
      },
    },
    drops: {
      count: 7,
      emits: { life: 6, on: "tap", rate: 0 },
      path: { blend: "multiply" },
      steps: [{ set: { x: "thrown(tap.x)", y: "thrown(tap.y)", angle: "360 * hash(throw) + 6 * age" } }],
      each: { drop: each("ink", [0.78, 0.1, "250 + 140 * hash(throw * 3)"], [0.35, 0.19, "245 + 140 * hash(throw * 3)"], { frame: "4 * hash(throw * 5)", radius: "28 + 105 * sqrt(t)", alpha: "min(1, 14 * t) * (1 - t)", dissolve: "0.7 * t" }) },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      dry: { at: [0, 0], comes: 3, goes: [{ to: "wet", when: [heldFor(0.3)] }] },
      wet: { at: [260, 0], comes: 1.2, goes: [{ to: "flower", when: [charged(BLOTS, 0.9)] }, { to: "dry", when: [{ read: "note", test: "<", at: 0.1 }, after(4)], all: true }] },
      flower: { at: [260, 190], comes: 2.6, goes: [{ to: "washed", when: [after(7)] }] },
      washed: { at: [0, 190], comes: 2, goes: [{ to: "dry", when: [after(4)] }] },
    }),
    [BLOTS]: CREEPS,
  },
  links: [],
  racks: {
    inks: looks(BLOTS, "inked", BLOT, [{ to: `${BLOT}.alpha`, scale: 0.95 }, { to: `${BLOT}.radius`, scale: 42 }, { to: `${BLOT}.dissolve`, scale: -0.75 }]),
    wets: looks("", "wet", "sheet", [{ to: "damp.strength", scale: 0.8 }, { to: "washes (path).opacity", scale: 0.55 }, { to: `${BLOT}.fill.c`, scale: 0.03 }, { to: "water.level", scale: 0.32 }]),
    flowers: looks("", "flower", "sheet", [{ to: "damp.strength", scale: 0.5 }, { to: "washes (path).opacity", scale: 1 }, { to: "blots (path).angle", scale: 60 }, { to: "blots (path).scale", scale: 0.12 }, { to: `${BLOT}.radius`, scale: 14 }, { to: `${BLOT}.fill.h`, scale: -60 }, { to: `${BLOT}.shade.h`, scale: -60 }, { to: `${BLOT}.shade.c`, scale: 0.03 }, { to: "bowed.level", scale: 0.4 }, { to: "water.level", scale: 0.12 }]),
    washes: looks("", "washed", "sheet", [{ to: "blots (path).angle", scale: 95 }, { to: "blots (path).scale", scale: 0.5 }, { to: "sheet.fill.l", scale: 0.04 }, { to: "water.level", scale: 0.4 }]),
    pressed: { ...HELD, on: "sheet", moves: [{ to: "damp.spread", scale: 50 }, { to: "blots (path).scale", scale: 0.04 }] },
    drawn: { behaviour: "eases", on: "sheet", in: { to: "dragAcross" }, knobs: { time: 0.6 }, moves: [{ to: "blots (path).angle", scale: 14 }, { to: "washes (path).x", scale: 50 }, { to: "drops (path).x", scale: 24 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;
export const INK = sceneOf("paper", PAPER);

// ---------------------------------------------------------------- Tide
//
//   a tap     one of the small lights, and they pass it on
//   a hold    the sun comes out over the water
//   enough    of them lit, and it is night down there: they are all the light there is

const BED = "bed (path)";
const POLYP = "bed › glow (each)";
const FLOOR = {
  components: {
    reach: everywhere,
    deep: backdrop(0.34, 0.085, 228),
    above: { kind: "glow", properties: { spread: { rest: 190 }, stretch: { rest: 6 }, strength: { rest: 0.6 }, y: { rest: -330 }, ...colour("fill", 0.7, 0.1, 200) } },
    // Two of the same light sliding over each other: it is never the same twice.
    dapple: { ...surface("pool light", [0.75, 0.1, 195], [0.1, 0.03, 225], { repeat: 330, alpha: 0.42 }), blend: "add" },
    ripple: { ...surface("pool light", [0.7, 0.11, 175], [0.08, 0.03, 225], { repeat: 236, alpha: 0.3, angle: 34, stretch: 3 }), blend: "add" },
    rays: { ...picture("rays", [0.85, 0.07, 195], [0.6, 0.1, 200], { radius: 470, stretch: 1.5, y: 60, alpha: 0.3 }), blend: "screen" },
    glass: played({ ...BEHAVIOURS.Pluck!, slots: { touch: { how: "Once", spot: "hit" }, go: { how: "Echo", spot: "hit" } } }, undefined, { level: 0.45, note: 67, wave: soundNumber("kalimba"), bright: 6000, space: 0.7, echo: 0.3 }),
    sea: sounding("sea", 0.16, 3000),
    choir: sounding("choir", 0, 2200, 45),
  },
  order: ["reach", "deep", "above", "dapple", "ripple", "rays", "bed", "bubbles"],
  arrangements: {
    bed: {
      count: 37,
      path: { y: 20 },
      steps: [{ use: "hex", knobs: { gap: 60 } }, { set: { sway: "5 * sin(0.7 * time + 0.03 * x + hash)" } }],
      each: {
        glow: { kind: "glow", blend: "add", properties: { x: "sway + 24 * (hash(i + 3) - 0.5)", y: "24 * (hash(i + 5) - 0.5)", spread: "9 + 7 * hash", strength: "0.16 + 0.1 * wave(0.12 * time + hash)", "fill.l": 0.78, "fill.c": 0.15, "fill.h": "165 + 130 * hash(i + 2)" } },
        skin: each("bubble", [0.95, 0.03, 190], [0.55, 0.1, "165 + 130 * hash(i + 2)"], { x: "sway + 24 * (hash(i + 3) - 0.5)", y: "24 * (hash(i + 5) - 0.5)", radius: "11 + 8 * hash", alpha: 0.75 }),
      },
    },
    bubbles: {
      count: 26,
      emits: { life: 7, rate: 2.4 },
      steps: [{ set: { x: "760 * (hash(throw) - 0.5) + 12 * sin(2 * age + throw)", y: "320 - 95 * age" } }],
      each: { bubble: each("bubble", [1, 0.01, 200], [0.6, 0.08, 210], { radius: "4 + 11 * hash(throw * 3)", alpha: "min(1, 6 * t) * min(1, 6 * (1 - t))" }) },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      day: { at: [0, 0], comes: 4, goes: [{ to: "sunlit", when: [heldFor(0.3)] }, { to: "night", when: [charged(BED, 0.75)] }] },
      sunlit: { at: [260, 0], comes: 1.8, goes: [{ to: "day", when: [LETS_GO] }] },
      night: { at: [130, 190], comes: 2.4, goes: [{ to: "sunlit", when: [heldFor(0.8)] }, { to: "day", when: [after(18)] }] },
    }),
    [BED]: spreads(BED, { every: 0.16, lit: 0.5, spent: 2.2, gains: 0.03, leaks: 0.05 }),
  },
  links: [],
  racks: {
    lights: looks(BED, "lit", POLYP, [{ to: `${POLYP}.strength`, scale: 0.34 }, { to: `${POLYP}.spread`, scale: 13 }, { to: "bed › skin (each).radius", scale: 7 }]),
    // Those that have just been are the darker for it.
    rests: looks(BED, "spent", POLYP, [{ to: `${POLYP}.strength`, scale: -0.12 }, { to: "bed › skin (each).radius", scale: -4 }]),
    sun: looks("", "sunlit", "deep", [{ to: "deep.fill.l", scale: 0.12 }, { to: "above.strength", scale: 0.35 }, { to: "dapple.alpha", scale: 0.4 }, { to: "ripple.alpha", scale: 0.3 }, { to: "rays.alpha", scale: 0.6 }, { to: "bubbles (path).scale", scale: 0.15 }, { to: "sea.level", scale: 0.2 }, { to: "sea.bright", scale: 4000 }]),
    night: looks("", "night", "deep", [{ to: "deep.fill.l", scale: -0.2 }, { to: "deep.fill.h", scale: 40 }, { to: "above.strength", scale: -0.5 }, { to: "dapple.alpha", scale: -0.34 }, { to: "ripple.alpha", scale: -0.24 }, { to: "rays.alpha", scale: -0.26 }, { to: `${POLYP}.strength`, scale: 0.4 }, { to: `${POLYP}.spread`, scale: 9 }, { to: "bed (path).scale", scale: 0.1 }, { to: "sea.bright", scale: -1800 }, { to: "choir.level", scale: 0.3 }]),
    slidesOne: slides("dapple.slideX", 330, 46),
    slidesOther: slides("ripple.slideY", 236, 37),
    sways: { behaviour: "breathes", on: "rays", knobs: { period: 11 }, moves: [{ to: "rays.angle", scale: 7 }, { to: "rays.stretch", scale: 0.12 }] },
    stirred: { ...TAPPED, on: "deep", knobs: { rise: 0.12, fall: 1.4 }, moves: [{ to: "dapple.slideY", scale: 26 }, { to: "ripple.slideX", scale: -22 }] },
    pulled: { behaviour: "eases", on: "deep", in: { to: "dragAcross" }, knobs: { time: 0.5 }, moves: [{ to: "dapple.slideX", scale: 60 }, { to: "ripple.slideX", scale: 90 }, { to: "bed (path).angle", scale: 9 }, { to: "bubbles (path).x", scale: 50 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;
export const TIDE = sceneOf("sea", FLOOR);

// ---------------------------------------------------------------- Gilt
//
//   a tap     a gold petal, and it goes round both ways until it meets itself
//   a hold    the petals close
//   a drag    the light moves, and the foil and the opal with it
//   enough    petals lit, and it is crowned: it turns, and light stands behind it

const GOLD = "gold (path)";
const LEAF = "gold › petal (each)";
const { points, pinch, round } = FORMS.petal!;
const petals = (count: number, radius: number, size: number, l: number, c: number, h: number, start = 0) => ({
  count,
  steps: [{ use: "ring", knobs: { radius, start } }, { use: "face out" }],
  each: { petal: { kind: "form", properties: { radius: size, points, pinch, round, stretch: 1.2, "fill.l": `${l} + 0.12 * (i % 2)`, "fill.c": c, "fill.h": h, strokeWidth: 1.6, "stroke.l": Math.min(0.97, l + 0.25), "stroke.c": c, "stroke.h": h } } },
}) as const;
/** A shadow under a whole ring, seen past its petals' edges: one under each petal is ten times the drawing. */
const under = (radius: number) => ({ kind: "disc", properties: { radius: { rest: radius }, shadowAmount: { rest: 0.8 }, shadowY: { rest: 5 }, shadowBlur: { rest: 26 }, "shadow.l": { rest: 0.08 }, "shadow.c": { rest: 0.05 }, ...colour("fill", 0.2, 0.05, 285) } }) as const;
const MANDALA = {
  components: {
    reach: everywhere,
    stone: surface("marble", [0.36, 0.06, 285], [0.1, 0.03, 280], { repeat: 520 }),
    hollow: { kind: "glow", properties: { radius: { rest: 60 }, spread: { rest: 110 }, strength: { rest: 0.22 }, ...colour("fill", 0.55, 0.12, 60) } },
    crown: { ...picture("halo", [0.95, 0.1, 85], [0.6, 0.18, 45], { frame: 2, radius: 150, alpha: 0 }), blend: "add" },
    underOuter: under(140),
    underGold: under(100),
    underInner: under(54),
    opal: { ...picture("opal", [0.88, 0.1, 185], [0.42, 0.13, 295], { radius: 200, repeat: 260, alpha: 0.6 }), clip: "inside", blend: "normal" },
    foil: { ...picture("foil", [0.93, 0.1, 92], [0.42, 0.11, 58], { radius: 170, repeat: 210, alpha: 0.72 }), clip: "inside", blend: "normal" },
    pearl: { ...picture("opal", [0.95, 0.05, 60], [0.62, 0.14, 5], { radius: 90, repeat: 170, alpha: 0.55 }), clip: "inside", blend: "normal" },
    seal: { kind: "disc", properties: { radius: { rest: 17 }, ...colour("fill", 0.8, 0.14, 82) } },
    face: { ...picture("foil", [1, 0.05, 98], [0.45, 0.12, 60], { radius: 30, repeat: 70 }), clip: "inside", blend: "hard" },
    bell: played({ slots: { touch: { how: "Once", spot: "hit" }, go: { how: "Echo", spot: "hit" } }, bends: { across: [{ to: "pitch", amount: 0.4 }] } }, undefined, { level: 0.45, note: 62, wave: soundNumber("bowl"), bright: 9000, space: 0.8 }),
    drone: sounding("hum", 0.08, 1800, 38),
    chimes: sounding("chimes", 0, 9000),
  },
  order: ["reach", "stone", "hollow", "crown", "underOuter", "outer", "opal", "underGold", "gold", "foil", "underInner", "inner", "pearl", "seal", "face", "glints"],
  arrangements: {
    outer: petals(16, 116, 62, 0.5, 0.13, 260),
    gold: petals(12, 76, 50, 0.7, 0.13, 78),
    inner: petals(8, 38, 34, 0.72, 0.14, 15),
    glints: {
      count: 22,
      emits: { life: 1.1, rate: 3 },
      steps: [{ set: { way: "360 * hash(throw)", out: "30 + 120 * hash(throw * 3)", x: "out * cos(rad(way))", y: "out * sin(rad(way))", angle: "30 * t" } }],
      each: { glint: { ...each("glimmer", [1, 0.04, 92], [0.8, 0.14, 75], { frame: "4 * hash(throw * 5)", radius: "(8 + 16 * hash(throw * 7)) * wave(t)", alpha: "wave(t)" }), blend: "add" } },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      open: { at: [0, 0], comes: 2.4, goes: [{ to: "closed", when: [heldFor(0.3)] }, { to: "crowned", when: [charged(GOLD, 0.55)] }] },
      closed: { at: [260, 0], comes: 1.6, goes: [{ to: "open", when: [LETS_GO] }] },
      crowned: { at: [130, 190], comes: 2, goes: [{ to: "closed", when: [heldFor(0.8)] }, { to: "open", when: [after(14)] }] },
    }),
    [GOLD]: spreads(GOLD, { every: 0.1, lit: 0.45, spent: 1.1, gains: 0.07, leaks: 0.06 }),
  },
  links: [],
  racks: {
    lifts: looks(GOLD, "lit", LEAF, [{ to: `${LEAF}.scale`, scale: 0.34 }, { to: `${LEAF}.fill.l`, scale: 0.09 }, { to: `${LEAF}.stroke.l`, scale: 0.05 }]),
    closes: looks("", "closed", "seal", [{ to: "outer (path).scale", scale: -0.42 }, { to: "underOuter.scale", scale: -0.42 }, { to: "gold (path).scale", scale: -0.34 }, { to: "underGold.scale", scale: -0.34 }, { to: "inner (path).scale", scale: -0.2 }, { to: "underInner.scale", scale: -0.2 }, { to: "outer (path).angle", scale: 45 }, { to: "gold (path).angle", scale: -60 }, { to: "inner (path).angle", scale: 90 }, { to: "hollow.strength", scale: 0.35 }, { to: "stone.fill.l", scale: -0.1 }, { to: "drone.level", scale: 0.3 }]),
    crowns: looks("", "crowned", "seal", [{ to: "outer (path).scale", scale: 0.12 }, { to: "gold (path).scale", scale: 0.08 }, { to: "crown.alpha", scale: 0.85 }, { to: "crown.radius", scale: 70 }, { to: "hollow.strength", scale: 0.4 }, { to: "hollow.spread", scale: 70 }, { to: "seal.radius", scale: 7 }, { to: "opal.fill.h", scale: 40 }, { to: "opal.shade.h", scale: 60 }, { to: "glints (path).rate", scale: 12 }, { to: "chimes.level", scale: 0.35 }, { to: "drone.level", scale: 0.16 }]),
    // The light goes round by itself, slowly, and with it what each surface gives back.
    light: { behaviour: "spins", on: "stone", in: { speed: 0.05 }, adds: { speed: [{ from: "crowns.amount", amount: 0.12 }] }, moves: [{ to: "foil.shine", scale: 1 }, { to: "face.shine", scale: -2 }, { to: "opal.shine", scale: 1 }, { to: "pearl.shine", scale: -1 }, { to: "outer (path).angle", scale: 45 }, { to: "gold (path).angle", scale: -30 }, { to: "crown.angle", scale: 90 }] },
    moved: { behaviour: "eases", on: "stone", in: { to: "dragAcross" }, knobs: { time: 0.3 }, moves: [{ to: "foil.shine", scale: 0.6 }, { to: "opal.shine", scale: 0.8 }, { to: "pearl.shine", scale: 0.8 }, { to: "foil.slideX", scale: 30 }, { to: "opal.slideX", scale: -40 }, { to: "stone.slideX", scale: 16 }] },
    struck: { ...TAPPED, on: "seal", knobs: { rise: 0.05, fall: 0.9 }, moves: [{ to: "seal.radius", scale: 5 }, { to: "hollow.strength", scale: 0.25 }, { to: "foil.shine", scale: 0.35 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;
export const GILT = sceneOf("mandala", MANDALA);
