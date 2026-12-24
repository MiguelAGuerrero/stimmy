// Five textures: abstract, edge to edge and with no middle, each one or two
// shapes repeated a hundred times or so and moved by formulas of where each
// copy is, so that what looks alive is one field read in many places (step 351).
//
//   current   black and white bands, folded like cloth: a tap sends waves out
//             along them, a hold deepens the folds and splits off a red edge,
//             a finger parts them
//   pelt      a coat of hairs that takes its colour from the way it lies: a
//             tap turns them over in a ring, a hold bristles it and warms it,
//             a finger combs it
//   tissue    a sheet of cells whose neighbours share their corners: a tap
//             swells it like a lens, a hold rounds the cells and lights their
//             cores, which look to the finger
//   loom      cords over and under each other: a tap plucks them, a hold draws
//             them thin, a finger snags them
//   fault     hard pleats in slabs that slip, and shards that turn what they
//             cross to its opposite: a tap jolts it, a hold grinds the pleats
//             through each other, a finger drags the rows and flattens them
//
// Nothing here flashes: what repeats quickly is where a thing is, never how
// light a large part of the screen is.

import type { ArrangementRoot, BehaviourUse, ComponentUse, EntityDefinition, NodeDefinition, OwnFunctions, SceneDefinition, Step } from "../../src/scene/index.ts";
import { evenCorner } from "../../src/library/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { FOLLOWS, HELD, played, TAPPED } from "./build.ts";

type Formulas = Record<string, number | string>;

// A formula reads a copy's numbers and what its layout's steps hand down, and
// no other property, node or clock. So each number of the scene's own these
// designs need (how far a wave has gone, where a tap landed, how long ago) is
// a step `colour` whose hue a motion plays, handed on under a name of its own:
// a hue goes round, so it is held to no range.
const number = (name: string, rest = 0): Step[] => [{ use: "colour", id: name, knobs: { hue: rest } }, { set: { [name]: "fill.h" } }];
const numbers = (...names: string[]): Step[] => names.flatMap((name) => number(name));
const of = (group: string, name: string) => `${group} (path).${name}.hue`;

/** Somewhere from a shape's place, in pixels: a number, and what moves it. */
type Spot = number | readonly [at: number, moved: string];
/** Where the corners of a free shape of `radius` are, clockwise from the lower left. */
const cornersAt = (radius: number, at: readonly (readonly [x: Spot, y: Spot])[]): Formulas => {
  // Its shares of the radius are worked out apart from what is only its own: corners that move alike share that.
  const one = (spot: Spot, even: number) => (typeof spot === "number" ? +(spot / radius - even).toFixed(5) : `(${spot[1]}) * ${(1 / radius).toFixed(6)} + ${(spot[0] / radius - even).toFixed(5)}`);
  return Object.fromEntries([["radius", radius], ["corners", at.length], ...at.flatMap(([x, y], k): [string, number | string][] => {
    const even = evenCorner(at.length, k + 1);
    return [[`x${k + 1}`, one(x, even.x)], [`y${k + 1}`, one(y, even.y)]];
  })]);
};

/** A point far out, with nothing to see: where a touch is comes as a share of how far the farthest part is, which must not move with the rest. */
const REACH = 440;
const FAR_OUT: ComponentUse = { kind: "disc", properties: { radius: { rest: 0 }, x: { rest: REACH }, opacity: { rest: 0 } } };

/** How long ago a tap is still told apart, in seconds: longer than any of these takes to settle. */
const TAP_LASTS = 6;
/** How long ago the last tap was and where it landed, in pixels: `ago`, `tx` and `ty`, handed to a group by `tapLinks`. */
const tapNodes = (): Record<string, NodeDefinition> => ({
  landed: { preset: "gate", input: "hit" },
  taps: { op: "history", when: "landed.on", size: 1 },
  ago: { op: "recall", from: "taps", index: 0, limit: TAP_LASTS },
  across: { op: "multiply", a: "hitAcross", b: REACH },
  down: { op: "multiply", a: "hitUp", b: -REACH },
  tx: { op: "latch", value: "across", when: "landed.on" },
  ty: { op: "latch", value: "down", when: "landed.on" },
});
const tapLinks = (group: string, names = ["ago", "tx", "ty"]) => names.map((name) => ({ from: name, to: of(group, name), scale: 1 }));
/** Where the finger is, in pixels, as `fx` and `fy`, and how much it is there, as `led`. */
const led = (group: string, knobs = { quick: 9, bounce: 0.25 }): Record<string, BehaviourUse> => ({
  finger: { ...FOLLOWS, on: `${group} (path)`, knobs: { ...knobs, stays: 1 }, moves: [{ to: of(group, "fx"), from: "across", scale: 400 }, { to: of(group, "fy"), from: "up", scale: -400 }] },
  leads: { behaviour: "eases", on: `${group} (path)`, in: { to: "drag" }, knobs: { time: 0.35 }, moves: [{ to: of(group, "led"), scale: 1 }] },
});

/** A hill 1 high at 0, `w` wide. Of two, one by across and one by down, multiplied is round; and each is worked out once for all in a column, or a row. */
const GAUSS: OwnFunctions = { gauss: { params: ["d", "w"], body: "e ^ (0 - (d / w) ^ 2)" } };

const alone = <const T extends EntityDefinition>(name: string, definition: T) => ({
  inputs: DEFAULT_INPUTS,
  entities: { [name]: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } },
}) as const satisfies SceneDefinition;
const NOTHING = { properties: {}, links: [], exposes: { properties: [], events: {} } } as const;
const runs = (group: string, name: string, speed: number): BehaviourUse => ({ behaviour: "spins", on: `${group} (path)`, in: { speed }, moves: [{ to: of(group, name), scale: 2 * Math.PI }] });

// ---------------------------------------------------------------- current

const BAND = { columns: 3, wide: 136, rows: 27, apart: 19 };
const bandAt = [-0.5, -1 / 6, 1 / 6, 0.5].map((share) => +(share * BAND.wide).toFixed(2));
/** How far past its ends a piece goes, as it was going there: two that only met would show a seam. */
const PAST = 0.8;
const thirds = bandAt[1]! - bandAt[0]!;
/** The point `k` of a piece's line `v` rows down, from its place. */
const lineAt = (k: number, v: number): readonly [Spot, Spot] => {
  const here = `line(${bandAt[k]}, ${v})`;
  if (k > 0 && k < 3) return [bandAt[k]!, [0, `${here} - line(0, 0)`]];
  const [way, within] = k === 0 ? [-1, 1] : [1, 2];
  return [bandAt[k]! + way * PAST, [0, `${here} + ${(PAST / thirds).toFixed(4)} * (${here} - line(${bandAt[within]}, ${v})) - line(0, 0)`]];
};
/** How far the arc of a side goes out, in halves of the side: the line's height over the straight one between two of its points. */
const arc = (k: number, v: number, way: 1 | -1) => `${((-way * 2) / thirds).toFixed(5)} * (line(${(bandAt[k]! + bandAt[k + 1]!) / 2}, ${v}) - (line(${bandAt[k]}, ${v}) + line(${bandAt[k + 1]}, ${v})) / 2)`;
const edges: Formulas = {
  y: "line(0, 0)",
  ...cornersAt(BAND.wide, [lineAt(0, 0.25), ...[0, 1, 2, 3].map((k) => lineAt(k, -0.25)), ...[3, 2, 1].map((k) => lineAt(k, 0.25))]),
  bend2: arc(0, -0.25, 1), bend3: arc(1, -0.25, 1), bend4: arc(2, -0.25, 1), bend6: arc(2, 0.25, -1), bend7: arc(1, 0.25, -1), bend8: arc(0, 0.25, -1),
};

export const CURRENT = alone("current", {
  ...NOTHING,
  components: { edge: FAR_OUT, voice: played(BEHAVIOURS.Tremble!, undefined, { level: 0.5, note: 45, wave: 3, bright: 1400 }) },
  arrangements: {
    bands: {
      count: BAND.columns * BAND.rows,
      functions: {
        ...GAUSS,
        // What only a column reads is worked out once for all its rows.
        flat: { params: ["x"], body: "(16 + 10 * h) * sin(p + (px + x) * 0.021 + 0.8 * sin(q + (px + x) * 0.013))" },
        fold: { params: ["x"], body: "r + (px + x) * 0.011 + 1.6 * sin(q * 0.6 + (px + x) * 0.017)" },
        burst: { params: ["x"], body: "max(0, 1 - ago / 1.7) * 34 * cos((abs(px + x - tx) - 230 * ago) / 34) * gauss(abs(px + x - tx) - 230 * ago, 78)" },
        // A line of the flat pattern, `v` rows down from its band's middle, and where the folds take it.
        line: { params: ["x", "v"], body: `(flat(x) + ${BAND.apart} * v) + 25 * sin(${BAND.apart * 0.034} * v + py * 0.034 + fold(x)) + burst(x) * gauss(py - ty, 80) + parts(x) * (sin((py - fy) / 40) * gauss(py - fy, 75))` },
        parts: { params: ["x"], body: "led * 52 * gauss(px + x - fx, 85)" },
      },
      steps: [
        ...numbers("p", "q", "r", "h", "ago", "tx", "ty", "split", "fx", "fy", "led"),
        { let: { column: `i % ${BAND.columns}`, row: `floor(i / ${BAND.columns})` }, set: { x: `(column - ${(BAND.columns - 1) / 2}) * ${BAND.wide}`, y: `(row - ${(BAND.rows - 1) / 2}) * ${BAND.apart}`, px: "x", py: "y" } },
      ],
      each: {
        band: { kind: "free", properties: { ...edges, "fill.l": 0.97, "fill.c": 0.01, "fill.h": 90, shadowAmount: "clamp(split * 4, 0, 1)", shadowX: 0, shadowY: "split * 9", shadowBlur: 0, "shadow.l": 0.63, "shadow.c": 0.25, "shadow.h": 28 } },
      },
    } as ArrangementRoot,
  },
  nodes: tapNodes(),
  links: tapLinks("bands"),
  racks: {
    flows: runs("bands", "p", 0.05),
    turns: runs("bands", "q", 0.031),
    counters: runs("bands", "r", 0.043),
    ...led("bands"),
    swells: { ...HELD, on: "bands (path)", knobs: { build: 1.6, release: 1.4 }, moves: [{ to: of("bands", "h"), scale: 1 }, { to: of("bands", "split"), scale: 1 }] },
  },
});

// ---------------------------------------------------------------- pelt

const HAIR = { columns: 18, rows: 20, across: 23, down: 20.5 };

export const PELT = alone("pelt", {
  ...NOTHING,
  components: { edge: FAR_OUT, voice: played(BEHAVIOURS.Bow!, undefined, { level: 0.8, note: 50, wave: 3, bright: 1800 }) },
  arrangements: {
    hairs: {
      count: HAIR.columns * HAIR.rows,
      functions: {
        ...GAUSS,
        // Which way the coat lies: two slow waves over the skin, one bent by the other.
        lie: { params: [], body: "sin((p + gx * 0.012) + (gy * 0.008 + 1.5 * sin(q - gy * 0.014)))" },
        ring: { params: [], body: "max(0, 90 - 45 * ago) / (1 + past() * past())" },
        past: { params: [], body: "((gx - tx) ^ 2 + (gy - ty) ^ 2 - (230 * ago) ^ 2) * (1 / (3000 + 14000 * ago))" },
        sheen: { params: [], body: "1 + cos(angle * 0.0349 + 3.9)" },
        near: { params: [], body: "(led * 120 * gauss(gx - fx, 105)) * gauss(gy - fy, 105)" },
      },
      steps: [
        ...numbers("p", "q", "h", "ago", "tx", "ty", "fx", "fy", "led"),
        {
          let: { column: `i % ${HAIR.columns}`, row: `floor(i / ${HAIR.columns})` },
          // Each sits a little off its place, and is worked out for its place: what goes by column, or by row, is worked out once for all in it.
          set: {
            gx: `(column - ${(HAIR.columns - 1) / 2} + (row % 2) / 2) * ${HAIR.across}`, gy: `(row - ${(HAIR.rows - 1) / 2}) * ${HAIR.down}`,
            x: `gx + ${0.7 * HAIR.across} * (hash(i) - 0.5)`, y: `gy + ${0.7 * HAIR.down} * (hash(i + 0.5) - 0.5)`,
            odd: "hash(i * 3 + 1)",
          },
        },
      ],
      each: {
        hair: {
          kind: "disc",
          properties: {
            angle: "(80 + 24 * odd) + (62 + 30 * h) * lie() + ring() + near()",
            radius: "4.8 + 1.7 * odd", stretch: "5 + 1.5 * odd",
            "fill.h": "(195 + 140 * h) + (0.9 - 0.45 * h) * angle", "fill.c": 0.13,
            "fill.l": "(0.18 + 0.1 * odd) + 0.09 * sheen() * sheen() * sheen()",
          },
        },
      },
    } as ArrangementRoot,
  },
  nodes: tapNodes(),
  links: tapLinks("hairs"),
  racks: {
    flows: runs("hairs", "p", 0.06),
    turns: runs("hairs", "q", 0.037),
    ...led("hairs"),
    bristles: { ...HELD, on: "hairs (path)", knobs: { build: 1.6, release: 1.4 }, moves: [{ to: of("hairs", "h"), scale: 1 }] },
  },
});

// ---------------------------------------------------------------- tissue

/** A sheet of cells: how far apart their middles are, and to a corner. */
const CELL = { columns: 8, rows: 10, across: 56 };
const CORNER = CELL.across / Math.sqrt(3);
const WALL = 3;

/** The sheet's corners as they are stretched: a corner is where its place in the still sheet has gone, so cells that share one share it still. */
const cellCorners = (() => {
  const all = Array.from({ length: 6 }, (_, k) => {
    // Clockwise from the lower left, a point up.
    const a = (Math.PI / 180) * (150 + 60 * k);
    const [x, y] = [+(CORNER * Math.cos(a)).toFixed(2), +(CORNER * Math.sin(a)).toFixed(2)];
    // Drawn in from its walls.
    const share = 1 - WALL / CORNER;
    return [[x * share, `goesX(${x}, ${y})`], [y * share, `goesY(${x}, ${y})`]] as const;
  });
  return cornersAt(CORNER, all);
})();

export const TISSUE = alone("tissue", {
  ...NOTHING,
  components: { edge: FAR_OUT, voice: played(BEHAVIOURS.Freeze!, undefined, { level: 0.5, note: 43, wave: 1, bright: 900 }) },
  arrangements: {
    cells: {
      count: CELL.columns * CELL.rows,
      functions: {
        ...GAUSS,
        // Pushed away from where it was touched, and let back.
        wound: { params: ["x", "y"], body: "(hurt * gauss(cx + x - tx, 80)) * gauss(cy + y - ty, 80)" },
        beat: { params: [], body: "sin((2 * p + cx * 0.02) + (r - cy * 0.016))" },
        flush: { params: [], body: "wound(0, 0) * 0.2" },
        looks: { params: [], body: "(led * 0.16 * gauss(cx - fx, 150)) * gauss(cy - fy, 150)" },
        goesX: { params: ["x", "y"], body: "(9 * sin(p + (cy + y) * 0.021) + 6 * sin(q - (cx + x) * 0.027)) + 7 * sin((r + (cx + x) * 0.03) + (cy + y) * 0.026) + wound(x, y) * (cx + x - tx)" },
        goesY: { params: ["x", "y"], body: "(9 * sin(q + (cx + x) * 0.019) + 6 * sin(r + (cy + y) * 0.023)) + 7 * sin((p - (cx + x) * 0.028) + (cy + y) * 0.031) + wound(x, y) * (cy + y - ty)" },
      },
      steps: [
        ...numbers("p", "q", "r", "h", "tx", "ty", "fx", "fy", "led", "hurt"),
        {
          let: { column: `i % ${CELL.columns}`, row: `floor(i / ${CELL.columns})` },
          set: { x: `(column - ${(CELL.columns - 1) / 2} + (row % 2) / 2 - 0.25) * ${CELL.across}`, y: `(row - ${(CELL.rows - 1) / 2}) * ${(CORNER * 1.5).toFixed(3)}`, cx: "x", cy: "y", odd: "hash(i * 7 + 2)" },
        },
      ],
      each: {
        cell: {
          kind: "free",
          properties: {
            ...cellCorners, curve: 1, bend: "0.13 + 0.12 * h",
            "fill.h": "(8 + 38 * odd) + 14 * h", "fill.c": 0.17, "fill.l": "(0.36 + 0.14 * odd) + 0.07 * beat() + flush()",
            strokeWidth: 2.2, "stroke.h": "20 + 45 * odd", "stroke.c": 0.17, "stroke.l": "(0.6 + 0.12 * odd) + 0.08 * beat() + flush()",
          },
        },
        core: {
          kind: "disc",
          properties: {
            // It looks to the finger.
            x: "goesX(0, 0) + looks() * (fx - cx)", y: "goesY(0, 0) + looks() * (fy - cy)",
            radius: "(7 + 3 * odd) + 2.5 * h", stretch: 1.25, angle: "360 * odd", "fill.l": "0.2 + 0.68 * h", "fill.c": 0.15, "fill.h": "350 + 100 * h",
          },
        },
      },
    } as ArrangementRoot,
  },
  nodes: tapNodes(),
  links: tapLinks("cells", ["tx", "ty"]),
  racks: {
    first: runs("cells", "p", 0.05),
    second: runs("cells", "q", 0.036),
    third: runs("cells", "r", 0.023),
    ...led("cells"),
    opens: { ...TAPPED, on: "cells (path)", knobs: { rise: 0.12, fall: 2.2 }, moves: [{ to: of("cells", "hurt"), scale: 1.35 }] },
    swells: { ...HELD, on: "cells (path)", knobs: { build: 1.6, release: 1.4 }, moves: [{ to: of("cells", "h"), scale: 1 }] },
  },
});

// ---------------------------------------------------------------- loom

const LOOM = { columns: 7, rows: 9, apart: 58 };
const CROSSINGS = LOOM.columns * LOOM.rows;
const half = LOOM.apart / 2;
const CORD = LOOM.apart * 0.75;
/** How far an arc goes out along a cord's side, in halves of it: its middle, off the straight line between its ends. */
const bows = (moved: string, way: 1 | -1) => `${(way / half).toFixed(5)} * (${moved}(0, 0) - (${moved}(0, ${-half}) + ${moved}(0, ${half})) / 2)`;
/**
 * A cord's piece ends half way to the cords it crosses next, wherever those have gone, so what is over one never lies on another:
 * the end `way` of it, `side` of its middle. The piece beyond has the same end.
 */
const end = (way: 1 | -1, moved: string, other: string, width: string, side: 1 | -1): readonly [along: Spot, off: Spot] => [
  [way * (half + 0.6), `0.5 * (${other}(${way * LOOM.apart}, 0) + ${other}(0, 0))`],
  [0, `${moved}(0, ${way * half}) ${side < 0 ? "-" : "+"} ${width}(${way * half})`],
];
const turned = ([along, off]: readonly [Spot, Spot]): readonly [Spot, Spot] => [off, along];
const warpEnd = (way: 1 | -1, side: 1 | -1) => turned(end(way, "sags", "lifts", "wide", side));
const weftEnd = (way: 1 | -1, side: 1 | -1) => end(way, "lifts", "sags", "high", side);
const warpCord: Formulas = { ...cornersAt(CORD, [warpEnd(1, -1), warpEnd(-1, -1), warpEnd(-1, 1), warpEnd(1, 1)]), bend1: bows("sags", -1), bend3: bows("sags", 1) };
const weftCord: Formulas = { ...cornersAt(CORD, [weftEnd(-1, 1), weftEnd(-1, -1), weftEnd(1, -1), weftEnd(1, 1)]), bend2: bows("lifts", -1), bend4: bows("lifts", 1) };
const WARP = { "fill.l": "0.46 + 0.1 * sin(q + cx * 0.02) + 0.17 * struck()", "fill.c": 0.11, "fill.h": "185 + 0.12 * cx" };
const WEFT = { "fill.l": "0.7 + 0.07 * sin(p + cy * 0.02) + 0.12 * struck()", "fill.c": 0.17, "fill.h": "50 + 0.1 * cy" };
const under = `i < ${CROSSINGS}`;

export const LOOM_SCENE = alone("loom", {
  ...NOTHING,
  components: { edge: FAR_OUT, voice: played(BEHAVIOURS.Arp!, undefined, { level: 0.6, note: 52, wave: 1, bright: 2600 }) },
  arrangements: {
    cords: {
      // Every crossing twice: what goes under all of them, then what goes over.
      count: 2 * CROSSINGS,
      functions: {
        ...GAUSS,
        // How far a warp cord `to` across from here is moved across, `y` down it, and a weft cord `to` down, `x` along it; and half as wide as each is there.
        sags: { params: ["to", "y"], body: "19 * sin((p + (cx + to) * 0.028) + ((cy + y) * 0.024 + 1.1 * sin(q + (cy + y) * 0.011))) + (snag() * (fx - cx - to) * gauss(cx + to - fx, 95)) * gauss(cy + y - fy, 95) + (pluck() * gauss(cx + to - tx, 60)) * gauss(cy + y - ty, 130)" },
        lifts: { params: ["to", "x"], body: "19 * sin((q + (cy + to) * 0.031) + ((cx + x) * 0.022 + 1.1 * sin(p + (cx + x) * 0.013))) + (snag() * (fy - cy - to) * gauss(cy + to - fy, 95)) * gauss(cx + x - fx, 95) + (pluck() * gauss(cy + to - ty, 60)) * gauss(cx + x - tx, 130)" },
        wide: { params: ["y"], body: "(22 - 13 * h) + 4 * sin(r + cx * 0.05 + (cy + y) * 0.037)" },
        high: { params: ["x"], body: "(22 - 13 * h) + 4 * sin(r + cy * 0.045 - (cx + x) * 0.041)" },
        snag: { params: [], body: "led * 0.55" },
        pluck: { params: [], body: "max(0, 1 - ago / 1.8) * 30 * sin(ago * 15)" },
        struck: { params: [], body: "(max(0, 1 - ago / 1.8) * gauss(cx - tx, 85)) * gauss(cy - ty, 85)" },
      },
      steps: [
        ...numbers("p", "q", "r", "h", "ago", "tx", "ty", "fx", "fy", "led"),
        {
          let: { k: `i % ${CROSSINGS}`, column: `k % ${LOOM.columns}`, row: `floor(k / ${LOOM.columns})` },
          set: { x: `(column - ${(LOOM.columns - 1) / 2}) * ${LOOM.apart}`, y: `(row - ${(LOOM.rows - 1) / 2}) * ${LOOM.apart}`, cx: "x", cy: "y", warped: "(column + row) % 2" },
        },
      ],
      each: {
        "warp under": { kind: "free", where: `${under} and warped`, properties: { ...warpCord, ...WARP } },
        "weft under": { kind: "free", where: `${under} and not warped`, properties: { ...weftCord, ...WEFT } },
        // What goes over darkens what goes under it, and not itself further on.
        shade: { kind: "form", where: under, properties: { points: 4, pinch: 6, round: 6, radius: "20 - 8 * h", x: "sags(0, 0)", y: "lifts(0, 0)", "fill.l": 0.1, shadowAmount: 0.85, shadowX: 0, shadowY: 0, shadowBlur: 14, "shadow.l": 0.1, "shadow.c": 0.04 } },
        "warp over": { kind: "free", where: `not (${under}) and not warped`, properties: { ...warpCord, ...WARP } },
        "weft over": { kind: "free", where: `not (${under}) and warped`, properties: { ...weftCord, ...WEFT } },
      },
    } as ArrangementRoot,
  },
  nodes: tapNodes(),
  links: tapLinks("cords"),
  racks: {
    first: runs("cords", "p", 0.045),
    second: runs("cords", "q", 0.032),
    third: runs("cords", "r", 0.06),
    ...led("cords"),
    loosens: { ...HELD, on: "cords (path)", knobs: { build: 1.8, release: 1.4 }, moves: [{ to: of("cords", "h"), scale: 1 }] },
  },
});

// ---------------------------------------------------------------- fault

const FAULT = { columns: 5, rows: 28, wide: 104, apart: 19 };
/** One pleat of a row: up to its point and down again, straight, its next beginning where it ends (and a hair past, so no seam shows). */
const pleat = ((): Formulas => {
  const [w, t] = [FAULT.wide / 2 + 0.6, FAULT.apart * 0.27];
  return cornersAt(FAULT.wide / 2, [[-w, t], [-w, -t], [0, [-t, "0 - high()"]], [w, -t], [w, t], [0, [t, "0 - high()"]]]);
})();

export const FAULT_SCENE = alone("fault", {
  ...NOTHING,
  components: { edge: FAR_OUT, voice: played(BEHAVIOURS.Skip!, undefined, { level: 0.5, note: 38, wave: 2, bright: 3200 }) },
  order: ["pleats", "shards"],
  arrangements: {
    pleats: {
      count: FAULT.columns * FAULT.rows,
      functions: {
        ...GAUSS,
        high: { params: [], body: "((26 + 34 * h) * (1 + 0.5 * sin(q + row * 0.21)) + 26 * jolt()) * (1 - 1.1 * led * near())" },
        near: { params: [], body: "max(0, 1 - abs(cy - fy) / 110)" },
        jolt: { params: [], body: "max(0, 1 - ago / 1.4) * gauss(cy - ty, 30 + 130 * ago)" },
        // Every few rows are a slab, and each slab slips at a time of its own, all at once.
        slab: { params: [], body: "floor(row / 3 + 0.5 * hash(row))" },
        slips: { params: [], body: "0.5 * hash(floor(p * 0.32 + hash(slab() + 3)) + slab() * 13)" },
        gone: { params: [], body: "0.06 * p + slips() + (row % 2 * 2 - 1) * (0.5 * jolt() + 0.12 * h) + led * fx / 104 * near()" },
      },
      steps: [
        ...numbers("p", "q", "h", "ago", "ty", "fx", "fy", "led"),
        { let: { column: `i % ${FAULT.columns}` }, set: { row: `floor(i / ${FAULT.columns})`, x: `(column - ${(FAULT.columns - 1) / 2}) * ${FAULT.wide}`, y: `(row - ${(FAULT.rows - 1) / 2}) * ${FAULT.apart}`, cx: "x", cy: "y" } },
      ],
      each: { pleat: { kind: "free", properties: { ...pleat, x: `${FAULT.wide} * (fract(gone()) - 0.5)`, "fill.l": 0.95, "fill.c": 0.2, "fill.h": 112 } } },
    } as ArrangementRoot,
    shards: {
      count: 12,
      path: { blend: "difference" },
      functions: { turned: { params: ["v"], body: "floor(v) + min(1, fract(v) * 6)" } },
      steps: [
        ...numbers("q", "h"),
        { set: { x: "(i % 3 - 1) * 135 + 60 * (hash(i) - 0.5)", y: "(floor(i / 3) - 1.5) * 125 + 50 * (hash(i + 0.5) - 0.5)", odd: "hash(i + 9)" } },
      ],
      each: { shard: { kind: "polygon", properties: { sides: 3, radius: "(70 + 80 * odd) * (1 + 0.35 * h)", stretch: "0.35 + 0.6 * hash(i + 4)", angle: "360 * odd + 60 * turned(q * 0.5 + 3 * odd) + 90 * h", "fill.l": "0.66 + 0.29 * (i % 3 == 0)", "fill.c": "0.29 - 0.09 * (i % 3 == 0)", "fill.h": "350 - 238 * (i % 3 == 0)" } } },
    } as ArrangementRoot,
  },
  nodes: tapNodes(),
  links: tapLinks("pleats", ["ago", "ty"]),
  racks: {
    first: runs("pleats", "p", 0.16),
    second: { ...runs("pleats", "q", 0.05), moves: [{ to: of("pleats", "q"), scale: 2 * Math.PI }, { to: of("shards", "q"), scale: 2 * Math.PI }] },
    ...led("pleats"),
    grinds: { ...HELD, on: "pleats (path)", knobs: { build: 1.5, release: 0.9 }, moves: [{ to: of("pleats", "h"), scale: 1 }, { to: of("shards", "h"), scale: 1 }] },
  },
});
