// Reed: one instrument with one movement, after a flute
// (docs/visual-grammar.md). In Weave a finger set where a thing was, how close
// its lines, how sharp and how bright, and all of them met; none could be
// followed. Here there is one thing, in one place, of one shape and one
// colour, and a finger says two things of it only:
//
//   down or up     whether it sounds
//   how high       which of eight notes, a step of the finger a step of the scale
//
// A note is how far round the shape is turned. It has three lobes, so a third
// of a turn is an octave: there it lies on itself again. A step of the scale
// is a small turn, so notes beside one another look nearly alike.
//
// What is sounded leaves the middle, always as fast, so how far out it is is
// how long ago it was: a note is a band as wide as it was long, a rest the
// dark between, an even beat even bands, and what is played again is seen
// again. No line here says what a rhythm or a tune is.

import type { ComponentUse, EntityDefinition } from "../../src/scene/index.ts";
import { written } from "./lines.ts";
import { everywhere } from "./pictured.ts";
import { heardScene, HERE, set, several, STIMULUS, voice } from "./stimulus.ts";

/** How many notes there are, and how much of the scene's height each has, in pixels. */
export const [NOTES, EACH] = [8, 72];
/** The lowest. */
export const LOWEST = 60;
/** How big the shape is, and how fast what it sounded leaves it, in pixels and pixels a second. */
export const [BODY, LEAVES] = [34, 48];
const LOBES = 3;
/** Degrees round for a semitone. */
export const TURN = 360 / LOBES / 12;
/** How many beginnings and ends of notes are still seen: four seconds of the fastest playing. */
const SEEN = 48;
/** Where they have faded out. */
const FAR = 460;
/** Where the marks of the notes are. */
const MARKS = -166;

const GROUND = { l: 0.13, c: 0.02, h: 215 };
const LIT = { l: 0.76, c: 0.11, h: 215 };
const semitones = (k: string) => `(2 * ${k} - (${k} >= 3) - (${k} >= 7))`;

const LINES: Record<string, string> = {
  ...STIMULUS,
  ...HERE,
  // A press becoming a hold is no breath taken.
  up: "mix(was(up, 1) + 1 / 120, 0, down)",
  blows: "touched and up < 0.03",
  aimed: `${NOTES / 2} - hereY / ${EACH}`,
  // A little past the edge between two before it changes, so a finger on it does not flutter.
  hole: `mix(clamp(floor(aimed), 0, ${NOTES - 1}), was(hole, 0), was(blows) and not byFinger and abs(aimed - was(hole, 0) - 0.5) < 0.62)`,
  tone: `${LOWEST} + ${semitones("hole")}`,
  begins: "blows and (byFinger or not was(blows) or hole != was(hole, 0))",
  ends: "was(blows) and not blows",
  changes: "begins or ends",
  turned: `${TURN} * ${semitones("hole")}`,
  // The last begun or ended first: each change moves all the others along by one.
  ...Object.assign({}, ...several(SEEN, (k) => k === 0
    ? { ago0: "mix(was(ago0, 99) + 1 / 120, 0, changes)", on0: "mix(was(on0), begins, changes)", way0: "mix(was(way0), turned, begins)" }
    : { [`ago${k}`]: `mix(was(ago${k}, 99), was(ago${k - 1}, 99), changes) + 1 / 120`, [`on${k}`]: `mix(was(on${k}), was(on${k - 1}), changes)`, [`way${k}`]: `mix(was(way${k}), was(way${k - 1}), changes)` })),
  lit: "was(lit) + (blows - was(lit)) * 0.12",
  loud: "0.34 * lit",
  leans: "was(leans) + (turned - was(leans)) * 0.2",
};

const shape = (properties: ComponentUse["properties"] | Readonly<Record<string, number | string>>) => ({ kind: "form", properties: { points: LOBES, pinch: 6, round: 10, ...properties } }) as never;
/** From `GROUND` to `LIT`, as `much` says. */
const lit = (much: string, part = "fill") => Object.fromEntries((["l", "c", "h"] as const).map((key) => [`${part}.${key}`, key === "h" ? LIT.h : `${GROUND[key]} + ${+(LIT[key] - GROUND[key]).toFixed(3)} * ${much}`]));

const DEFINITION: EntityDefinition = {
  components: {
    reach: everywhere,
    sound: voice("flute", [], LOWEST, { bright: 2600, space: 0.35 }),
  },
  order: ["reach", "ground", "played", "body", "marks"],
  arrangements: {
    ground: { count: 1, each: { dark: { kind: "free", properties: { radius: 700, corners: 4, stretch: 5, tall: 1.4, "fill.l": GROUND.l, "fill.c": GROUND.c, "fill.h": GROUND.h } } } },
    // Dim, as bands that go by one after another are flashes where they pass; its edge is what is bright.
    // A note is laid down as it begins and what is dark over it as it ends, the newest on top.
    played: { count: 1, each: Object.fromEntries(several(SEEN, (n) => {
      const k = SEEN - 1 - n;
      const out = `(${BODY} + ${LEAVES} * ago${k})`;
      const shows = `(on${k} * clamp(1 - ${out} / ${FAR}, 0, 1))`;
      return [`change ${k + 1}`, shape({ radius: `${out} * (${out} < ${FAR + 60})`, angle: `way${k}`, ...lit(`0.5 * ${shows}`), strokeWidth: `2.5 * on${k}`, ...lit(`1.2 * ${shows} ^ 2`, "stroke") })];
    })) },
    body: { count: 1, each: { body: shape({ radius: BODY, angle: "leans", ...lit("(0.3 + 0.05 * sin(time * 1.6) + 0.8 * lit)"), strokeWidth: 2.5, ...lit("(0.75 + 0.45 * lit)", "stroke") }) } },
    // Where each note is, as the shape will be turned.
    marks: { count: NOTES, steps: [{ set: { now: "(hole == i) * max(lit, 0.4 * touched)" } }], each: { mark: shape({ x: MARKS, y: `${EACH} * (${(NOTES - 1) / 2} - i)`, radius: "9 + 3 * now", angle: `${TURN} * ${semitones("i")}`, ...lit("(0.55 + 0.6 * now)") }) } },
  },
  properties: {},
  nodes: written(LINES),
  links: [set("tone", "sound.note"), set("loud", "sound.level")],
  exposes: { properties: [], events: {} },
};
export const REED = heardScene("reed", DEFINITION);
