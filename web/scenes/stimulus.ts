// What starts something in a scene, a finger or a sound, as one thing: that it
// struck, how hard, how high and how rough (docs/heard-plan.md). A sound says
// it of itself (`HEARD`, web/vocabulary.ts). A finger says it by where it
// lands: up is high, right is rough. So a scene's rules are written once, a
// place on it is a kind of sound, and a sound has a place of its own.

import type { Arrangement, Condition, EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { FINGER_FAR, soundNumber, type Sound } from "../../src/library/index.ts";
import { DEFAULT_INPUTS, HEARD, TWO_FINGERS } from "../vocabulary.ts";

/** How far from the middle a finger is as high, or as rough, as there is, in scene pixels. */
export const SIDE = 140;
export const TOP = 150;

/**
 * Lines for `written` (./lines.ts):
 *
 *   struck      1 on the step something lands
 *   byFinger    whether it was a finger
 *   hard        0 to 1
 *   high rough  0 to 1, kept until the next
 *
 * A sound's marked hits are given as taps too, as they are to every scene, so
 * a tap is a finger's only where no sound lands with it.
 */
export const STIMULUS: Readonly<Record<string, string>> = {
  tapOn: "hit > 0.05 and heardHit == 0",
  byFinger: "tapOn and not was(tapOn)",
  struck: "byFinger or heardHit > 0",
  hard: "keep(max(hit, heardHit), struck)",
  high: `keep(mix(heardHigh, clamp(0.5 + tapUp * ${FINGER_FAR / 2 / TOP}, 0, 1), byFinger), struck)`,
  rough: `keep(mix(heardRough, clamp(0.5 + tapAcross * ${FINGER_FAR / 2 / SIDE}, 0, 1), byFinger), struck)`,
};

/** A colour as a sound has it: low is violet and dark, high is gold and light. As formulas of `high`. */
export const hueOf = (high: string) => `(285 + 160 * ${high})`;
export const lightOf = (high: string) => `(0.5 + 0.36 * ${high})`;

/** From here up what a finger lands on is rough: a knock, and below it a tone (docs/heard-plan.md). */
export const ROUGH = 0.62;
/** An arrow's line: `read`, a line of the scene's rules, over or under it. */
export const over = (read: string, at: number): Condition => ({ read, test: ">", at });
export const less = (read: string, at: number): Condition => ({ read, test: "<", at });
/** The same of a line that is on or off, named for what it says. */
export const once = (read: string): Condition => over(read, 0.1);
/** What was last heard or touched, as two states (`chartBy`), the second beside the first at `at`: smooth, or rough. */
export const TOUCHES = (at: readonly [number, number], box?: string) => ({
  smooth: { at, ...(box === undefined ? {} : { in: box }), comes: 0.2, goes: [{ to: "rough", when: [over("rough", ROUGH)] }] },
  rough: { at: [at[0] + 240, at[1]] as const, ...(box === undefined ? {} : { in: box }), comes: 0.2, goes: [{ to: "smooth", when: [less("rough", ROUGH)] }] },
});

/** Where the finger is, or was last, how long ago it came down, and whether it is down: for what answers under it (`UNDER`). */
export const HERE: Readonly<Record<string, string>> = {
  tapX: `keep(tapAcross * ${FINGER_FAR}, byFinger)`,
  tapY: `keep(tapUp * ${-FINGER_FAR}, byFinger)`,
  hereX: `keep(mix(tapX, fingerAcross * ${FINGER_FAR}, finger > 0), byFinger or finger > 0)`,
  hereY: `keep(mix(tapY, fingerUp * ${-FINGER_FAR}, finger > 0), byFinger or finger > 0)`,
  hereAgo: "since(byFinger)",
  touched: "was(touched) or byFinger",
  down: "heardLoud < 0.02 and (note > 0.02 or hit > 0.02) or finger > 0",
  pressed: "was(pressed) + (down - was(pressed)) * 0.15",
};
/** What a scene that is a picture of something answers with where it is touched: a light while it is, and bits thrown, spiked if it was rough. */
export const UNDER: Readonly<Record<"light" | "bits", Arrangement>> = {
  light: { count: 1, steps: [{ set: { x: "hereX", y: "hereY" } }], each: { light: { kind: "glow", blend: "add", properties: { radius: 0, spread: "34 + 6 * sin(time * 9)", strength: "0.8 * max(pressed, touched * max(0, 1 - hereAgo / 0.7))", "fill.l": 0.85, "fill.c": 0.13, "fill.h": hueOf("high") } } } },
  bits: {
    count: 12,
    steps: [{ set: { gone: "min(1, hereAgo / 0.75)", way: "tau * i / 12 + hash(i)", far: "10 + (26 + 34 * hash(i + 4)) * sqrt(gone)", x: "tapX + far * cos(way)", y: "tapY + far * sin(way) + 26 * gone * gone", angle: "57.3 * way + 90 + 200 * gone" } }],
    each: { bit: { kind: "form", blend: "add", properties: { points: "2 + 3 * (rough > 0.5)", pinch: 0.7, round: 0.7, stretch: "0.5 + 0.5 * (rough > 0.5)", radius: "15 * (1 - gone * gone)", alpha: "touched and gone < 1", "fill.l": lightOf("high"), "fill.c": 0.15, "fill.h": hueOf("high") } } },
  },
};

/** Notes that sound well in any order, up from middle C: the `k`th, a formula. */
export const scaleOf = (k: string) => `(60 + 12 * floor((${k}) / 5) + 2 * ((${k}) % 5) + ((${k}) % 5 >= 3))`;

/** A scene of one entity that hears fingers anywhere, and what sounds are like. */
export const heardScene = (name: string, definition: EntityDefinition): SceneDefinition => ({
  inputs: { ...DEFAULT_INPUTS, ...HEARD, ...TWO_FINGERS },
  entities: { [name]: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } },
});

/** `n` of something, by which it is. */
export const several = <T>(n: number, of: (k: number) => T): T[] => Array.from({ length: n }, (_, k) => of(k));
/** `to` is what `from` is, whatever it rests at. */
export const set = (from: string, to: string) => ({ from, to, scale: 1, blend: "set", offset: 0 }) as const;
/** A sound of the scene's own: struck by `strikes`, or as loud as its level is moved. */
export const voice = (sound: Sound, strikes: readonly string[], note: number, rests: Readonly<Record<string, number>>) =>
  ({ kind: "voice", ...(strikes.length === 0 ? {} : { strikes }), properties: { level: { rest: 0 }, note: { rest: note }, wave: { rest: soundNumber(sound) }, ...Object.fromEntries(Object.entries(rests).map(([name, rest]) => [name, { rest }])) } }) as const;
