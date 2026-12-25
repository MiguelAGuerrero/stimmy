// Four simple scenes made of films (docs/images-plan.md): Unity's filmed fire,
// smoke and cloud, whose frames are played by a formula or a state like any
// other value, and coloured, blended and thrown as the still images are.
//
//   Campfire  fire that burns up and dies down by its states, and is heard to
//   Blast     an explosion played on by a state, and back again as it is left
//   Incense   one thread of smoke, bent by a finger
//   Cloud     a cloud pressed until it rains, and what comes after

import { FILMS, soundNumber, type ImageName } from "../../src/library/index.ts";
import type { EntityDefinition } from "../../src/scene/index.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { after, chartBy, colour, HELD, heldFor, LETS_GO, looks, played, TAPPED, TAPS } from "./build.ts";
import { backdrop, each, everywhere, picture, ridge, sceneOf, sounding } from "./pictured.ts";

/** A film going round at `pace` times the pace it was made, `from` so far in. */
const rolling = (name: ImageName, pace = 1, from: number | string = 0) => `time * ${pace / FILMS[name]!.lasts} + ${from}`;
// ---------------------------------------------------------------- Campfire
//
//   a tap     flares up under the finger and throws sparks, and wakes it from its embers
//   a hold    it roars
//   a drag    the wind takes it

const log = (angle: number, light: number) =>
  ({ kind: "free", properties: { radius: { rest: 84 }, corners: { rest: 4 }, stretch: { rest: 1.4 }, tall: { rest: 0.24 }, rounding: { rest: 9 }, angle: { rest: angle }, y: { rest: 162 }, ...colour("fill", light, 0.05, 40) } });
/** Half a ring of stones round it, from `from` degrees: those behind it, or those before. */
const stones = (count: number, from: number) => ({
  count,
  path: { y: 176 },
  steps: [{ set: { way: `rad(${from} + 180 * (i + 0.5) / count)`, x: "134 * cos(way)", y: "42 * sin(way)", angle: "14 * (hash - 0.5)" } }],
  each: {
    stone: { kind: "form", properties: { radius: "21 + 6 * hash", points: 4, pinch: 2.4, round: 2.6, tall: 0.72, "fill.l": from === 0 ? 0.22 : 0.3, "fill.c": 0.035, "fill.h": 35 } },
  },
});
const FIRE = {
  components: {
    reach: everywhere,
    ground: { kind: "glow", properties: { spread: { rest: 90 }, stretch: { rest: 1.5 }, tall: { rest: 0.9 }, strength: { rest: 0.22 }, y: { rest: 150 }, ...colour("fill", 0.55, 0.17, 38) } },
    air: { kind: "glow", properties: { spread: { rest: 130 }, strength: { rest: 0.06 }, y: { rest: 40 }, ...colour("fill", 0.55, 0.17, 45) } },
    bed: { kind: "disc", properties: { radius: { rest: 128 }, tall: { rest: 0.3 }, y: { rest: 176 }, ...colour("fill", 0.13, 0.04, 35) } },
    left: log(17, 0.2),
    right: log(-15, 0.26),
    coals: { kind: "glow", blend: "add", properties: { spread: { rest: 30 }, stretch: { rest: 2.2 }, tall: { rest: 0.7 }, strength: { rest: 0.7 }, y: { rest: 142 }, ...colour("fill", 0.65, 0.22, 35) } },
    crackle: sounding("fire", 0.12, 5000),
    wood: played({ slots: { touch: { how: "Once", spot: "hit" } }, bends: { across: [{ to: "pitch", amount: 0.3 }], strength: [{ to: "loudness", amount: 0.6 }] } }, undefined, { level: 0.45, note: 48, wave: soundNumber("wood"), bright: 4000 }),
  },
  order: ["reach", "ground", "air", "smoke", "bed", "back", "flames", "left", "right", "coals", "front", "sparks", "flares", "thrown"],
  arrangements: {
    back: stones(7, 180),
    front: stones(7, 0),
    smoke: {
      count: 1,
      path: { y: 40, opacity: 0.5 },
      steps: [],
      each: { column: each("column", [0.5, 0.03, 50], [0.16, 0.03, 290], { plays: rolling("column", 0.7), y: -190, radius: 210, stretch: 0.55, alpha: 0.45 }) },
    },
    // One film three times over, each somewhere else in it, so it never comes round.
    flames: {
      count: 3,
      path: { y: 160, scale: 0.35, opacity: 0.15 },
      steps: [{ set: { x: "38 * (i - 1)", scale: "1 - 0.25 * abs(i - 1)" } }],
      each: {
        body: { ...each("fire", [0.74, 0.17, "58 - 5 * i"], [0.38, 0.17, 28], { plays: rolling("fire", 1, "i * 0.37"), y: -115, radius: 135, stretch: 0.62, alpha: 0.8 }), blend: "add" },
        core: { ...each("torch", [0.8, 0.16, 75], [0.45, 0.19, 38], { plays: rolling("torch", 1.2, "i * 0.29"), y: -72, radius: 84, stretch: 0.6, alpha: 0.5 }), blend: "add" },
      },
    },
    sparks: {
      count: 24,
      emits: { life: 2.4, rate: 0.6 },
      path: { y: 110 },
      steps: [{ set: { x: "(hash(throw * 7 + 1) - 0.5) * 90 + 26 * t * sin(3 * age + throw)", y: "-(130 + 90 * hash(throw * 7 + 2)) * age" } }],
      each: { spark: { ...each("glimmer", [0.97, 0.1, 75], [0.7, 0.2, 40], { frame: 2, radius: "9 * (1 - t) + 2", alpha: "min(1, t * 8) * (1 - t)" }), blend: "add" } },
    },
    // Fire where it is touched, gone up in a moment.
    flares: {
      count: 5,
      emits: { life: 1.1, on: "tap", rate: 0 },
      steps: [{ set: { x: "thrown(tap.x)", y: "thrown(tap.y) - 70 * t" } }],
      each: {
        light: { kind: "glow", blend: "add", properties: { spread: "110 * (1 - 0.5 * t)", strength: "0.55 * min(1, t * 12) * (1 - t) ^ 2", "fill.l": 0.7, "fill.c": 0.18, "fill.h": 50 } },
        body: { ...each("fire", [0.8, 0.17, 65], [0.42, 0.19, 30], { plays: rolling("fire", 1.6, "hash(throw * 3)"), y: -34, radius: "95 * min(1, 0.4 + t * 6)", stretch: 0.7, alpha: "min(1, t * 14) * (1 - t)" }), blend: "add" },
      },
    },
    thrown: {
      count: 60,
      emits: { life: 1.2, rate: 0 },
      steps: [{ use: "flies", knobs: { speed: 330, uneven: 0.6, spread: 110, fall: 260 } }, { set: { x: "x + thrown(tap.x)", y: "y + thrown(tap.y)" } }],
      each: { spark: { ...each("glimmer", [0.98, 0.09, 80], [0.7, 0.2, 40], { frame: 2, radius: "15 * (1 - t)", alpha: "1 - t" }), blend: "add" } },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      burning: { at: [0, 0], comes: 1.4, goes: [{ to: "roaring", when: [heldFor(0.35)] }, { to: "embers", when: [after(25)] }] },
      roaring: { at: [240, 0], comes: 0.9, goes: [{ to: "burning", when: [LETS_GO] }] },
      embers: { at: [120, 180], comes: 5, goes: [{ to: "burning", when: [TAPS] }, { to: "roaring", when: [heldFor(0.35)] }] },
    }),
  },
  links: [],
  racks: {
    burns: looks("", "burning", "coals", [{ to: "flames (path).scale", scale: 0.65 }, { to: "flames (path).opacity", scale: 0.8 }, { to: "ground.strength", scale: 0.35 }, { to: "air.strength", scale: 0.2 }, { to: "sparks (path).rate", scale: 3 }, { to: "crackle.level", scale: 0.25 }]),
    roars: looks("", "roaring", "coals", [{ to: "flames (path).scale", scale: 1.15 }, { to: "flames (path).opacity", scale: 0.85 }, { to: "ground.strength", scale: 0.6 }, { to: "ground.spread", scale: 40 }, { to: "air.strength", scale: 0.45 }, { to: "smoke (path).y", scale: -70 }, { to: "sparks (path).rate", scale: 14 }, { to: "back › stone (each).fill.l", scale: 0.12 }, { to: "crackle.level", scale: 0.55 }, { to: "crackle.note", scale: -4 }]),
    struck: { ...TAPPED, on: "coals", knobs: { rise: 0.04, fall: 0.6 }, moves: [{ to: "flames (path).scale", scale: 0.3 }, { to: "ground.strength", scale: 0.4 }, { to: "coals.spread", scale: 24 }, { to: "thrown (path).rate", scale: 70 }] },
    leans: { behaviour: "eases", on: "coals", in: { to: "dragAcross" }, knobs: { time: 0.25 }, moves: [{ to: "flames (path).angle", scale: 24 }, { to: "smoke (path).angle", scale: 14 }, { to: "sparks (path).angle", scale: 28 }] },
    glows: { behaviour: "breathes", on: "coals", knobs: { period: 3.1 }, moves: [{ to: "coals.strength", scale: 0.25 }, { to: "ground.spread", scale: 9 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;
export const CAMPFIRE = sceneOf("fire", FIRE);

// ---------------------------------------------------------------- Blast
//
//   a tap     goes off under the finger
//   a hold    the ball winds up; let go, it goes off, and is drawn back in

const BALL = {
  components: {
    reach: everywhere,
    heat: { kind: "glow", properties: { spread: { rest: 90 }, strength: { rest: 0.22 }, ...colour("fill", 0.55, 0.2, 35) } },
    whole: { ...picture("explosion", [0.88, 0.17, 72], [0.24, 0.08, 330], { radius: 90, alpha: 0 }) },
    ball: { ...picture("fireball", [0.76, 0.18, 55], [0.42, 0.2, 25], { radius: 84, alpha: 0.85 }), blend: "add" },
    inside: { ...picture("fireball", [0.82, 0.16, 80], [0.5, 0.2, 38], { radius: 54, alpha: 0.5 }), blend: "add" },
    burning: sounding("fire", 0.1, 2400, 45),
    drum: played({ slots: { touch: { how: "Once", spot: "hit" }, go: { how: "Fall", spot: "attack" } }, bends: { across: [{ to: "pitch", amount: 0.3 }], strength: [{ to: "loudness", amount: 0.6 }] } }, undefined, { level: 0.65, note: 45, wave: soundNumber("drum"), bright: 3000 }),
  },
  order: ["reach", "heat", "whole", "ball", "inside", "smokes", "blasts"],
  arrangements: {
    smokes: {
      count: 6,
      emits: { life: 3.4, on: "tap", rate: 0 },
      steps: [{ set: { x: "thrown(tap.x)", y: "thrown(tap.y) - 26 * age", angle: "360 * hash(throw)" } }],
      each: { smoke: each("fog", [0.42, 0.05, 320], [0.12, 0.05, 300], { plays: rolling("fog", 0.8, "hash(throw * 3)"), radius: "60 + 70 * sqrt(t)", alpha: "0.75 * min(1, t * 4) * (1 - t)" }) },
    },
    blasts: {
      count: 6,
      emits: { life: 1.3, on: "tap", rate: 0 },
      steps: [{ set: { x: "thrown(tap.x)", y: "thrown(tap.y)", angle: "360 * hash(throw)" } }],
      each: {
        blast: each("explosion", [0.86, 0.17, "35 + 55 * hash(throw * 5)"], [0.3, 0.12, "300 + 60 * hash(throw * 5)"], { plays: "t", radius: "80 + 20 * hash(throw * 3)", alpha: "min(1, 2.4 * (1 - t))" }),
        light: { kind: "glow", blend: "add", properties: { spread: "70 * (1 - t)", strength: "0.7 * (1 - t) ^ 3", "fill.l": 0.8, "fill.c": 0.14, "fill.h": 60 } },
      },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      burning: { at: [0, 0], comes: 1.8, goes: [{ to: "winding", when: [heldFor(0.3)] }] },
      winding: { at: [240, 0], comes: 2.6, goes: [{ to: "blown", when: [LETS_GO] }] },
      blown: { at: [120, 180], comes: 1.5, goes: [{ to: "burning", when: [after(1.9)] }] },
    }),
  },
  links: [],
  racks: {
    rolls: { behaviour: "spins", on: "ball", in: { speed: 0.4 }, adds: { speed: [{ from: "winds.amount", amount: 0.9 }] }, moves: [{ to: "ball.plays", scale: 1 }, { to: "inside.plays", scale: -1 }, { to: "inside.angle", scale: 90 }] },
    winds: looks("", "winding", "ball", [{ to: "ball.radius", scale: 60 }, { to: "ball.fill.h", scale: 20 }, { to: "ball.shade.h", scale: 25 }, { to: "inside.radius", scale: 52 }, { to: "inside.alpha", scale: 0.5 }, { to: "heat.strength", scale: 0.5 }, { to: "heat.spread", scale: 50 }, { to: "burning.level", scale: 0.55 }, { to: "burning.bright", scale: 5000 }, { to: "burning.note", scale: 12 }]),
    // As far through the film as it is into the state: so left, it goes back.
    blows: looks("", "blown", "ball", [{ to: "whole.plays", scale: 1 }, { to: "whole.alpha", scale: 7 }, { to: "whole.radius", scale: 130 }, { to: "ball.alpha", scale: -0.85 }, { to: "inside.alpha", scale: -0.5 }, { to: "heat.fill.h", scale: -60 }, { to: "heat.spread", scale: 60 }]),
    struck: { ...TAPPED, on: "ball", knobs: { rise: 0.04, fall: 0.5 }, moves: [{ to: "ball.radius", scale: -14 }, { to: "heat.strength", scale: 0.3 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;
export const BLAST = sceneOf("ball", BALL);

// ---------------------------------------------------------------- Incense
//
//   a tap     the bowl rings, and a ring of smoke opens from the finger
//   a hold    mist comes in, and stays a while
//   a drag    the smoke leans from the finger

const BOWL = {
  components: {
    reach: everywhere,
    room: { kind: "glow", properties: { spread: { rest: 170 }, strength: { rest: 0.2 }, y: { rest: 60 }, ...colour("fill", 0.42, 0.09, 190) } },
    stick: { kind: "line", properties: { length: { rest: 92 }, width: { rest: 3 }, angle: { rest: -90 }, y: { rest: 174 }, ...colour("fill", 0.5, 0.07, 50) } },
    tip: { kind: "glow", blend: "add", properties: { radius: { rest: 2.5 }, spread: { rest: 9 }, strength: { rest: 0.9 }, y: { rest: 82 }, ...colour("fill", 0.72, 0.2, 40) } },
    bowl: { kind: "form", properties: { radius: { rest: 62 }, points: { rest: 4 }, pinch: { rest: 3 }, round: { rest: 3 }, tall: { rest: 0.6 }, y: { rest: 200 }, ...colour("fill", 0.36, 0.06, 190) } },
    sheen: { kind: "glow", clip: "inside", properties: { spread: { rest: 30 }, tall: { rest: 1.2 }, x: { rest: -26 }, y: { rest: 198 }, strength: { rest: 0.4 }, ...colour("fill", 0.72, 0.08, 180) } },
    ash: { kind: "disc", properties: { radius: { rest: 50 }, tall: { rest: 0.17 }, y: { rest: 172 }, ...colour("fill", 0.24, 0.04, 200) } },
    under: { kind: "glow", properties: { spread: { rest: 70 }, stretch: { rest: 2 }, tall: { rest: 0.24 }, y: { rest: 234 }, strength: { rest: 0.4 }, ...colour("fill", 0.4, 0.08, 195) } },
    rim: { kind: "disc", properties: { radius: { rest: 57 }, tall: { rest: 0.2 }, y: { rest: 171 }, ...colour("fill", 0.5, 0.07, 185) } },
    rings: played({ slots: { touch: { how: "Once", spot: "hit" }, go: { how: "Echo", spot: "hit" } }, bends: { across: [{ to: "pitch", amount: 0.3 }] } }, undefined, { level: 0.55, note: 57, wave: soundNumber("bowl"), bright: 7000 }),
    hush: sounding("wind", 0.05, 2600),
  },
  order: ["reach", "room", "far", "under", "waves", "smoke", "bowl", "sheen", "rim", "ash", "stick", "tip", "rounds", "mist"],
  arrangements: {
    // The same film twice, the one behind wider and turned over.
    smoke: {
      count: 2,
      path: { y: 80 },
      steps: [],
      each: { thread: each("incense", [0.93, 0.04, "190 + 110 * i"], [0.45, 0.09, "220 + 90 * i"], { plays: rolling("incense", 0.6, "i * 0.45"), y: "-205 - 10 * i", radius: "215 + 10 * i", stretch: "0.55 + 0.35 * i", alpha: "0.9 - 0.45 * i" }) },
    },
    waves: {
      count: 6,
      emits: { life: 3, on: "tap", rate: 0 },
      path: { y: 171 },
      steps: [],
      each: { wave: { ...each("ripple", [0.85, 0.08, 185], [0.45, 0.12, 200], { frame: 0, radius: "50 + 260 * sqrt(t)", tall: 0.32, alpha: "0.6 * (1 - t) ^ 2" }), blend: "add" } },
    },
    rounds: {
      count: 6,
      emits: { life: 2.8, on: "tap", rate: 0 },
      steps: [{ set: { x: "thrown(tap.x)", y: "thrown(tap.y) - 34 * age", angle: "360 * hash(throw) + 30 * age" } }],
      each: {
        round: each("smoke ring", [0.95, 0.05, "185 + 130 * hash(throw * 3)"], [0.5, 0.11, "215 + 90 * hash(throw * 3)"], { radius: "26 + 125 * sqrt(t)", alpha: "0.95 * min(1, t * 14) * (1 - t) ^ 1.4" }),
        light: { kind: "glow", blend: "add", properties: { spread: "80 * (1 - t)", strength: "0.4 * (1 - t) ^ 4", "fill.l": 0.7, "fill.c": 0.1, "fill.h": 185 } },
      },
    },
    far: {
      count: 5,
      path: { opacity: 0.25 },
      steps: [{ set: { x: "210 * (i - 2) + 24 * sin(time * 0.2 + 2 * i)", y: "40 * (i % 2) - 60" } }],
      each: { bank: each("fog", [0.5, 0.06, "185 + 40 * i"], [0.2, 0.06, 230], { plays: rolling("fog", 0.3, "i / 3"), radius: 190, stretch: 1.3, alpha: 0.6 }) },
    },
    mist: {
      count: 9,
      path: { y: 260, opacity: 0, blend: "screen" },
      steps: [{ set: { x: "125 * (i - 4) + 30 * sin(time * 0.3 + i)", y: "24 * (i % 2)" } }],
      each: { bank: each("fog", [0.75, 0.05, "180 + 90 * wave(i / 8)"], [0.3, 0.08, 240], { plays: rolling("fog", 0.4, "i * 0.23"), radius: 165, stretch: 1.4, alpha: 0.8 }) },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      clear: { at: [0, 0], comes: 5, goes: [{ to: "misty", when: [heldFor(0.3)] }] },
      misty: { at: [240, 0], comes: 2.8, goes: [{ to: "clear", when: [{ read: "note", test: "<", at: 0.1 }, after(9)], all: true }] },
    }),
  },
  links: [],
  racks: {
    mists: looks("", "misty", "bowl", [{ to: "mist (path).opacity", scale: 0.85 }, { to: "mist (path).y", scale: -110 }, { to: "far (path).opacity", scale: 0.7 }, { to: "room.strength", scale: 0.3 }, { to: "room.fill.h", scale: 90 }, { to: "hush.level", scale: 0.4 }]),
    rung: { ...TAPPED, on: "bowl", knobs: { rise: 0.03, fall: 1.6 }, moves: [{ to: "rim.fill.l", scale: 0.4 }, { to: "room.strength", scale: 0.3 }, { to: "smoke (path).scale", scale: 0.08 }] },
    draws: { ...HELD, on: "bowl", moves: [{ to: "tip.spread", scale: 16 }, { to: "smoke (path).scale", scale: 0.12 }] },
    leans: { behaviour: "eases", on: "bowl", in: { to: "dragAcross" }, knobs: { time: 0.5 }, moves: [{ to: "smoke (path).angle", scale: 30 }, { to: "far (path).x", scale: 60 }, { to: "mist (path).x", scale: 90 }] },
    glows: { behaviour: "breathes", on: "bowl", knobs: { period: 5 }, moves: [{ to: "tip.strength", scale: 0.3 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;
export const INCENSE = sceneOf("bowl", BOWL);

// ---------------------------------------------------------------- Cloud
//
//   a tap     it springs and sheds drops, and a puff of it comes off at the finger
//   a hold    it is wrung: dark, and raining
//   let go    the sky clears, and there is a rainbow

const WRUNG = {
  components: {
    reach: everywhere,
    sky: backdrop(0.6, 0.095, 240),
    // Paler toward the land.
    low: { kind: "glow", properties: { spread: { rest: 150 }, stretch: { rest: 8 }, strength: { rest: 0.75 }, y: { rest: 200 }, ...colour("fill", 0.88, 0.06, 215) } },
    sun: { kind: "glow", blend: "screen", properties: { spread: { rest: 170 }, strength: { rest: 0.3 }, x: { rest: 110 }, y: { rest: -230 }, ...colour("fill", 0.9, 0.09, 85) } },
    behind: picture("cloud", [0.97, 0.015, 80], [0.72, 0.05, 260], { radius: 92, stretch: 1.35, x: 72, y: -110 }),
    cloud: picture("cloud", [0.99, 0.012, 85], [0.68, 0.06, 265], { radius: 128, stretch: 1.25, x: -18, y: -60 }),
    rain: sounding("rain", 0, 10000),
    birds: sounding("birds", 0.1, 10000),
    note: played({ slots: { touch: { how: "Once", spot: "hit" }, go: { how: "Arp", spot: "hit" } }, bends: { across: [{ to: "pitch", amount: 0.4 }] } }, undefined, { level: 0.4, note: 69, wave: soundNumber("kalimba"), bright: 6000 }),
  },
  order: ["reach", "sky", "low", "sun", "wisps", "bow", "away", "beyond", "hill", "behind", "pours", "drops", "cloud", "puffs"],
  arrangements: {
    away: ridge(3, 128, 50, 0.7, 0.07, 180),
    beyond: ridge(9, 165, 60, 0.61, 0.1, 158),
    hill: ridge(14, 215, 60, 0.52, 0.12, 145),
    // More of the same sky, a long way off, going by.
    wisps: {
      count: 9,
      steps: [{ set: { x: "(230 * i + 6 * time) % 2070 - 1035", y: "-30 - 250 * hash" } }],
      each: { wisp: each("cloud", [0.97, 0.02, 90], [0.78, 0.05, 240], { plays: "hash(i + 3)", radius: "34 + 34 * hash(i + 7)", stretch: 1.9, alpha: 0.6 }) },
    },
    bow: {
      count: 7,
      path: { y: 190, opacity: 0 },
      steps: [],
      each: { band: { kind: "ring", properties: { radius: "118 + 9 * i", width: 9.5, alpha: 0.6, "fill.l": 0.5, "fill.c": 0.13, "fill.h": "300 - 46 * i" } } },
    },
    pours: {
      count: 60,
      emits: { life: 0.85, rate: 0 },
      path: { x: -20, y: 10 },
      steps: [{ set: { x: "(hash(throw * 7 + 1) - 0.5) * 250", y: "200 * age + 330 * age * age" } }],
      each: { drop: each("streak", [0.95, 0.03, 230], [0.8, 0.07, 240], { frame: 3, radius: 24, stretch: 0.4, alpha: "0.75 * min(1, t * 8) * min(1, (1 - t) * 5)" }) },
    },
    // Several to a puff, each gone its own way, so it opens as it goes.
    puffs: {
      count: 4,
      emits: { life: 2.2, on: "tap", rate: 0 },
      steps: [{ set: { x: "thrown(tap.x)", y: "thrown(tap.y) - 26 * t", out: "1 - (1 - t) ^ 2.5" } }],
      each: Object.fromEntries(Array.from({ length: 7 }, (_, k) => {
        const way = `(rad(${51 * k} + 30 * hash(throw * 7 + ${k})))`;
        const far = `(${k === 0 ? 0 : 22} + ${k === 0 ? 12 : 62} * out)`;
        return [`puff ${k + 1}`, each("cloud", [0.99, 0.012, 85], [0.8, 0.045, 260], { plays: `hash(throw * 7 + ${k + 20})`, x: `${far} * cos${way}`, y: `0.65 * ${far} * sin${way}`, radius: `${k === 0 ? 44 : 26} + 16 * hash(throw * 7 + ${k + 40}) + 14 * out`, stretch: 1.3, alpha: "min(1, t * 14) * (1 - t) ^ 1.2" })];
      })),
    },
    drops: {
      count: 60,
      emits: { life: 1, rate: 0 },
      path: { x: -20, y: 10 },
      steps: [{ set: { x: "(hash(throw * 7 + 1) - 0.5) * 210", y: "60 * hash(throw * 7 + 2) + 330 * age * age" } }],
      each: { drop: each("streak", [0.95, 0.03, 230], [0.8, 0.07, 240], { frame: 3, radius: 22, stretch: 0.45, alpha: "0.8 * min(1, t * 8) * min(1, (1 - t) * 4)" }) },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      fair: { at: [0, 0], comes: 4, goes: [{ to: "raining", when: [heldFor(0.3)] }] },
      raining: { at: [240, 0], comes: 1.2, goes: [{ to: "after", when: [LETS_GO] }] },
      after: { at: [120, 180], comes: 2.4, goes: [{ to: "raining", when: [heldFor(0.3)] }, { to: "fair", when: [after(9)] }] },
    }),
  },
  links: [],
  racks: {
    turns: { behaviour: "spins", on: "cloud", in: { speed: 0.06 }, moves: [{ to: "cloud.plays", scale: 1 }, { to: "behind.plays", scale: 1 }] },
    rains: looks("", "raining", "cloud", [{ to: "pours (path).rate", scale: 65 }, { to: "cloud.fill.l", scale: -0.28 }, { to: "cloud.shade.l", scale: -0.32 }, { to: "cloud.tall", scale: -0.2 }, { to: "cloud.stretch", scale: 0.12 }, { to: "behind.fill.l", scale: -0.32 }, { to: "behind.shade.l", scale: -0.3 }, { to: "sky.fill.l", scale: -0.27 }, { to: "sky.fill.c", scale: -0.04 }, ...["hill", "beyond", "away"].flatMap((it) => [{ to: `${it} › hill (each).fill.l`, scale: -0.24 }, { to: `${it} › hill (each).fill.c`, scale: -0.05 }]), { to: "low.strength", scale: -0.45 }, { to: "wisps (path).opacity", scale: -0.75 }, { to: "sun.strength", scale: -0.3 }, { to: "rain.level", scale: 0.6 }, { to: "birds.level", scale: -0.1 }]),
    clears: looks("", "after", "cloud", [{ to: "bow (path).opacity", scale: 0.9 }, { to: "bow (path).scale", scale: 0.08 }, { to: "sun.strength", scale: 0.3 }, { to: "sky.fill.l", scale: 0.05 }, { to: "hill › hill (each).fill.l", scale: 0.07 }, { to: "beyond › hill (each).fill.l", scale: 0.05 }, { to: "cloud.fill.h", scale: -20 }, { to: "cloud.shade.h", scale: 50 }, { to: "birds.level", scale: 0.15 }]),
    springs: { ...TAPPED, on: "cloud", knobs: { rise: 0.08, fall: 0.9 }, moves: [{ to: "cloud.scale", scale: 0.2 }, { to: "behind.scale", scale: 0.13 }, { to: "drops (path).rate", scale: 60 }, { to: "sun.strength", scale: 0.25 }] },
    wrung: { ...HELD, on: "cloud", moves: [{ to: "cloud.scale", scale: -0.1 }] },
    pushed: { behaviour: "eases", on: "cloud", in: { to: "dragAcross" }, knobs: { time: 0.35 }, moves: [{ to: "cloud.x", scale: 70 }, { to: "behind.x", scale: 30 }, { to: "pours (path).x", scale: 70 }, { to: "drops (path).x", scale: 70 }] },
    drifts: { behaviour: "breathes", on: "cloud", knobs: { period: 8 }, moves: [{ to: "cloud.y", scale: 9 }, { to: "behind.y", scale: -6 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;
export const CLOUD = sceneOf("cloud", WRUNG);
