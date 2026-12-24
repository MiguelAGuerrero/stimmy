// Five textures: abstract, edge to edge and with no middle, each a layout, a
// shape or two, steps of the library and formulas that read the time, the hold,
// the tap and the finger. All of it can be made in Edit.
//
//   current   black and white bands, folded like cloth: a tap sends waves out
//             along them, a hold deepens the folds and splits off a red edge,
//             a finger parts them
//   pelt      a coat of hairs that takes its colour from the way it lies: a
//             tap turns them over in a ring, a hold lengthens and warms it, a
//             finger parts it
//   tissue    a sheet of cells, always shifting: a tap opens it, a hold swells
//             the cells and lights their cores, which look to the finger
//   loom      cords over and under each other: a tap plucks them, a hold draws
//             them thin, a finger snags them
//   fault     hard pleats in slabs that slip, and shards that turn what they
//             cross to its opposite: a tap parts it, a hold stands the pleats
//             up through each other, a finger draws them in
//
// Nothing here flashes: what repeats quickly is where a thing is, never how
// light a large part of the screen is.

import type { ArrangementRoot, EntityDefinition, OwnFunctions, SceneDefinition } from "../../src/scene/index.ts";
import { cornersTo } from "../../src/library/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS, type Behaviour } from "../sources/voice.ts";
import { played } from "./build.ts";

const texture = (name: string, plays: Behaviour, note: number, bright: number, arrangements: Readonly<Record<string, ArrangementRoot>>): SceneDefinition => {
  const definition: EntityDefinition = {
    components: { voice: played(plays, Object.keys(arrangements)[0], { level: 0.6, note, wave: 3, bright }) },
    properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} },
    order: Object.keys(arrangements), arrangements,
  };
  return { inputs: DEFAULT_INPUTS, entities: { [name]: { definition, racks: [], position: { x: 0, y: 0 } } } };
};
/** A hill 1 high at 0, `w` wide. */
const HILL = { hill: { params: ["d", "w"], body: "e ^ (0 - (d / w) ^ 2)" } };

export const CURRENT = texture("current", BEHAVIOURS.Tremble!, 45, 1400, {
  bands: {
    count: 28,
    functions: {
      ...HILL,
      across: { params: [], body: "(along - 0.5) * 420" },
      swell: { params: [], body: "(16 + 14 * hold) * sin(time * 0.3 + across() / 48 + sin(time * 0.2 + across() / 77))" },
      fold: { params: [], body: "25 * sin(y / 29 + time * 0.27 + across() / 90 + 1.6 * sin(time * 0.12 + across() / 59))" },
      from: { params: [], body: "abs(across() - tap.x) - 230 * tap.ago" },
      splash: { params: [], body: "max(0, 1 - tap.ago / 1.7) * 34 * cos(from() / 34) * hill(from(), 78) * hill(y - tap.y, 90)" },
      part: { params: [], body: "finger.on * 52 * sin((y - finger.y) / 40) * hill(y - finger.y, 75) * hill(across() - finger.x, 85)" },
    },
    steps: [{ use: "grid", knobs: { columns: 1, gap: 19 } }],
    each: {
      band: {
        kind: "ribbon",
        properties: { radius: 210, width: 9.5, rise: "swell() + fold() + splash() + part()", "fill.l": 0.97, "fill.c": 0.01, "fill.h": 90, shadowAmount: "min(1, hold * 4)", shadowX: 0, shadowY: "hold * 9", shadowBlur: 0, "shadow.l": 0.63, "shadow.c": 0.25, "shadow.h": 28 },
      },
    },
  },
});

export const PELT = texture("pelt", BEHAVIOURS.Bow!, 50, 1800, {
  hairs: {
    count: 324,
    steps: [
      { use: "grid", knobs: { columns: 18, gap: 23 } },
      { use: "jitter", knobs: { amount: 16 } },
      { set: { angle: 80 } },
      { use: "flow", knobs: { degrees: 64, size: 85, speed: 0.38 } },
      { use: "tap turn" },
      { use: "sheen", knobs: { light: 68, from: 0.2, to: 0.86 } },
      { set: { "fill.h": "195 + 140 * hold + (0.9 - 0.45 * hold) * angle" } },
      { use: "finger push" },
    ],
    each: { hair: { kind: "disc", properties: { radius: "4.8 + 1.7 * hash(index)", stretch: "5 + 2 * hold", "fill.c": 0.13 } } },
  },
});

export const TISSUE = texture("tissue", BEHAVIOURS.Freeze!, 43, 900, {
  cells: {
    count: 91,
    functions: HILL,
    steps: [{ use: "hex", knobs: { gap: 55 } }, { use: "billow", knobs: { amount: 13, size: 50, speed: 0.4 } }, { use: "tap push", knobs: { amount: 60, seconds: 2.2 } }],
    each: {
      cell: {
        kind: "polygon",
        properties: {
          sides: 6, angle: 0, radius: "30 + 2 * sin(time * 0.6 + index)", rounding: "9 + 8 * hold",
          "fill.h": "8 + 38 * hash(index) + 14 * hold", "fill.c": 0.17, "fill.l": "0.36 + 0.14 * hash(index) + 0.07 * sin(time * 0.6 + x / 50)",
          strokeWidth: 2.2, "stroke.h": "20 + 45 * hash(index)", "stroke.c": 0.17, "stroke.l": "0.62 + 0.12 * hash(index)",
        },
      },
      core: {
        kind: "disc",
        properties: {
          x: "finger.on * 0.16 * hill(finger.far, 150) * (finger.x - x)", y: "finger.on * 0.16 * hill(finger.far, 150) * (finger.y - y)",
          radius: "7 + 3 * hash(index) + 2.5 * hold", stretch: 1.25, angle: "360 * hash(index)", "fill.l": "0.2 + 0.68 * hold", "fill.c": 0.15, "fill.h": "350 + 100 * hold",
        },
      },
    },
  },
});

// A cord is one formula of where it crosses from (`at`) and how far along it is (`to`), so a piece laid over a crossing lies on its cord.
const GAP = 58;
const CORDS: OwnFunctions = {
  ...HILL,
  bend: { params: ["at", "to", "speed"], body: "11 * sin(time * speed + at / 36 + to / 48 + 1.1 * sin(time * 0.24 + to / 90))" },
  pluck: { params: ["off", "beside"], body: "max(0, 1 - tap.ago / 1.8) * 30 * sin(tap.ago * 15) * hill(off, 60) * hill(beside, 130)" },
  snag: { params: ["off", "beside"], body: "0.55 * finger.on * off * hill(off, 95) * hill(beside, 95)" },
  // Turned a quarter, what is down for it is to the left.
  warp: { params: ["at", "to"], body: "0 - bend(at, to, 0.28) - pluck(at - tap.x, to - tap.y) - snag(finger.x - at, to - finger.y)" },
  weft: { params: ["at", "to"], body: "bend(at, to, 0.2) + pluck(at - tap.y, to - tap.x) + snag(finger.y - at, to - finger.x)" },
};
const cord = (hue: number, light: number) => ({ width: "34 - 20 * hold", "fill.h": hue, "fill.l": light, "fill.c": 0.15, shadowAmount: 0.8, shadowX: 0, shadowY: 0, shadowBlur: 10, "shadow.l": 0.08, "shadow.c": 0.03 });
const [COOL, WARM] = [cord(195, 0.52), cord(55, 0.74)];

export const LOOM_SCENE = texture("loom", BEHAVIOURS.Arp!, 52, 2600, {
  warps: { count: 8, functions: CORDS, steps: [{ use: "grid", knobs: { columns: 8, gap: GAP } }], each: { cord: { kind: "ribbon", properties: { ...COOL, angle: 90, radius: 300, rise: "warp(x, (along - 0.5) * 600)" } } } },
  wefts: { count: 11, functions: CORDS, steps: [{ use: "grid", knobs: { columns: 1, gap: GAP } }], each: { cord: { kind: "ribbon", properties: { ...WARM, radius: 235, rise: "weft(y, (along - 0.5) * 470)" } } } },
  // Every other crossing, the cool cord comes back over.
  over: { count: 88, functions: CORDS, steps: [{ use: "grid", knobs: { columns: 8, gap: GAP } }], each: { cord: { kind: "ribbon", where: "(index + floor(index / 8)) % 2 == 0", properties: { ...COOL, shadowAmount: 0, angle: 90, radius: 28, rise: "warp(x, y + (along - 0.5) * 56)" } } } },
});

/** Up to its point and down again, straight. */
const PLEAT = cornersTo([{ x: -1, y: 0.1 }, { x: -1, y: -0.1 }, { x: 0, y: -0.8 }, { x: 1, y: -0.1 }, { x: 1, y: 0.1 }, { x: 0, y: -0.6 }]);

export const FAULT_SCENE = texture("fault", BEHAVIOURS.Skip!, 38, 3200, {
  pleats: {
    count: 140,
    steps: [
      { set: { x: "(i % 5 - 2) * 104", y: "(floor(i / 5) - 13.5) * 19" } },
      { use: "slip", knobs: { amount: 104, height: 57, often: 0.32 } },
      { use: "tap push" },
      { use: "finger push", knobs: { amount: -45, reach: 110 } },
    ],
    each: { pleat: { kind: "free", properties: { radius: 52.6, ...PLEAT, tall: "1 + 1.1 * hold + 0.5 * sin(time * 0.3 + y / 90)", "fill.l": 0.95, "fill.c": 0.2, "fill.h": 112 } } },
  },
  shards: {
    count: 12,
    path: { blend: "difference" },
    functions: { turned: { params: ["v"], body: "floor(v) + min(1, fract(v) * 6)" } },
    steps: [{ use: "grid", knobs: { columns: 3, gap: 130 } }, { use: "jitter", knobs: { amount: 60 } }],
    each: { shard: { kind: "polygon", properties: { sides: 3, radius: "(70 + 80 * hash(index)) * (1 + 0.35 * hold)", stretch: "0.35 + 0.6 * hash(index + 4)", angle: "360 * hash(index) + 60 * turned(time * 0.16 + 3 * hash(index)) + 90 * hold", "fill.l": "0.66 + 0.29 * (index % 3 == 0)", "fill.c": 0.24, "fill.h": "350 - 238 * (index % 3 == 0)" } } },
  },
});
