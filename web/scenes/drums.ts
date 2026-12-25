// Drums: four of them on a rug, seen from above, that learn a beat from
// whoever plays them (docs/voices-case-studies.md). Tapped four times evenly,
// a drum keeps that beat when the hand leaves it, with a pattern of its own;
// and calls the others, who come in one at a time, each with theirs.
//
//   a tap         strikes one, higher toward its rim
//   a hold        a roll, quicker the further up; on one that plays by
//                 itself, a hand laid on the skin: it stops
//   four, evenly  it goes on alone, at that pace, and the others join
//   all four      the rug wakes, and turns with them
//
// The pace is the scene's own beat, which four taps set (src/scene/beat.ts),
// and each drum's pattern a tune on it: so they are together whoever began, a
// new four, on any of them, is a new pace for all, and those who tap along are
// not taken to have begun again.

import { soundNumber, type Sound } from "../../src/library/index.ts";
import { BEATS, type ArrangementRoot, type ComponentUse, type EntityDefinition, type NodeDefinition, type SceneDefinition } from "../../src/scene/index.ts";
import type { Behaviour } from "../sources/voice.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { after, chartBy, colour, heldFor, looks, played, soundOf } from "./build.ts";
import { backdrop, everywhere } from "./pictured.ts";

/** The beat it opens at, that of a drummer waiting. */
const TEMPO = 100;
/** A stroke of its pattern: where in four beats, and how hard. */
type Hit = readonly [number, number];
interface Drum {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly hue: number;
  readonly sound: Sound;
  readonly note: number;
  readonly hits: readonly Hit[];
  readonly petals: number;
}
const DRUMS: Readonly<Record<string, Drum>> = {
  low: { x: -62, y: 92, size: 88, hue: 25, sound: "drum", note: 38, hits: [[0, 1], [1.5, 0.6], [2, 0.85], [3.5, 0.45]], petals: 8 },
  high: { x: 82, y: -46, size: 64, hue: 235, sound: "drum", note: 57, hits: [[1, 0.8], [1.75, 0.4], [3, 0.8], [3.25, 0.4], [3.75, 0.5]], petals: 6 },
  block: { x: -72, y: -122, size: 54, hue: 75, sound: "wood", note: 69, hits: [[0.5, 0.6], [1.25, 0.4], [2, 0.6], [2.75, 0.4], [3.5, 0.6]], petals: 5 },
  gourd: { x: 90, y: 168, size: 50, hue: 150, sound: "shaker", note: 64, hits: [[0, 0.45], [0.5, 0.25], [1, 0.6], [1.5, 0.25], [2, 0.45], [2.5, 0.25], [3, 0.6], [3.5, 0.3]], petals: 7 },
};
const NAMES = Object.keys(DRUMS);

const STRUCK: Behaviour = {
  slots: { touch: { how: "Once", spot: "hit" }, hold: { how: "Roll", spot: "attack" } },
  bends: { strength: [{ to: "loudness", amount: 0.6 }], up: [{ to: "tempo", amount: 0.35 }] },
};

const drum = ({ size, hue, sound, note, hits, petals }: Drum): EntityDefinition => {
  const nodes: Record<string, NodeDefinition> = {
    "tap is": { op: "compare", a: "hit", test: ">", b: 0.05 },
    // The last of the four that set the beat was on this one: it leads.
    leads: { op: "multiply", a: "beatSet", b: "tap is" },
    "called is": { op: "compare", a: "called", test: ">", b: 0 },
    "starts at all": { op: "add", a: "leads", b: "called is" },
    starts: { op: "compare", a: "starts at all", test: ">", b: 0 },
    // Resting, it waits to come in: the leader for nobody, each other a bar longer than the last. Those who play go on.
    rests: { op: "compare", a: "* states.going", test: "<", b: 0.5 },
    joins: { op: "multiply", a: "starts", b: "rests" },
    "waits for": { op: "multiply", a: "called", b: 16 },
    // Told in the last beat of a bar: from the next on.
    "and on": { op: "multiply", a: "called is", b: 0.9 },
    "from now": { op: "add", a: "waits for", b: "and on" },
    "from then": { op: "add", a: BEATS, b: "from now" },
    from: { op: "latch", value: "from then", when: "joins" },
    "come in": { op: "compare", a: BEATS, test: ">=", b: "from" },
    // How far from its middle it was struck: the nearer the rim, the higher.
    "x two": { op: "multiply", a: "hitAcross", b: "hitAcross" },
    "y two": { op: "multiply", a: "hitUp", b: "hitUp" },
    "out two": { op: "add", a: "x two", b: "y two" },
    out: { op: "latch", value: "out two", when: "tap is" },
    plays: { op: "multiply", a: "come in", b: "* states.going" },
    // Each stroke it makes by itself, as it is heard.
    loud: { op: "add", a: soundOf("keeps"), b: 0 },
    "stroke is": { op: "compare", a: "loud", test: ">", b: 0.15 },
    "stroke was": { op: "previous", x: "stroke is" },
    stroke: { op: "compare", a: "stroke is", test: ">", b: "stroke was" },
  };

  const skin = size * 0.84;
  const components: Record<string, ComponentUse> = {
    shadow: { kind: "disc", properties: { radius: { rest: size * 1.08 }, x: { rest: 5 }, y: { rest: 12 }, ...colour("fill", 0.1, 0.03, 20), opacity: { rest: 0.55 } } },
    halo: { kind: "glow", properties: { radius: { rest: size }, spread: { rest: 16 }, strength: { rest: 0 }, ...colour("fill", 0.8, 0.16, hue) } },
    body: { kind: "disc", properties: { radius: { rest: size }, ...colour("fill", 0.4, 0.11, hue), strokeWidth: { rest: 3 }, ...colour("stroke", 0.27, 0.08, hue) } },
    top: { kind: "pivot", properties: {} },
    skin: { kind: "disc", parent: "top", properties: { radius: { rest: skin }, ...colour("fill", 0.9, 0.045, 80), strokeWidth: { rest: 3 }, ...colour("stroke", 0.72, 0.1, 70) } },
    worn: { kind: "glow", parent: "skin", clip: "inside", properties: { spread: { rest: skin * 0.55 }, strength: { rest: 0.3 }, ...colour("fill", 0.75, 0.12, 60) } },
    eye: { kind: "disc", parent: "top", properties: { radius: { rest: size * 0.13 }, ...colour("fill", 0.42, 0.14, hue) } },
    hand: { ...playedOn(note, sound) },
    keeps: played({ slots: { rest: { how: "Tune", spot: "hit" } }, bends: {}, tune: { beats: 4, notes: hits.map(([at, strength]) => ({ at, note: 0, lasts: 1, strength })) } }, "body", { level: 0, note, wave: soundNumber(sound), bright: 6000, space: 0.22 }),
  };
  const arrangements: Record<string, ArrangementRoot> = {
    pegs: { count: petals * 2, steps: [{ use: "ring", knobs: { radius: size * 0.92 } }], each: { peg: { kind: "disc", properties: { radius: size * 0.055, "fill.l": 0.86, "fill.c": 0.11, "fill.h": 80 } } } },
    painted: { count: petals, parent: "top", steps: [{ use: "ring", knobs: { radius: size * 0.36 } }, { set: { angle: "360 * i / count" } }], each: { petal: { kind: "form", properties: { radius: size * 0.2, points: 2, pinch: 0.7, round: 0.7, stretch: 0.62, "fill.l": 0.5, "fill.c": 0.15, "fill.h": hue } } } },
    // Rings out over the skin, from every strike.
    waves: { count: 6, parent: "top", emits: { life: 0.7, rate: 0, on: "kicks + strokes" }, steps: [], each: { wave: { kind: "ring", properties: { radius: `${skin} * (0.1 + 0.9 * t)`, width: "4 * (1 - t) + 0.5", alpha: "0.8 * (1 - t) ^ 2", "fill.l": 0.6, "fill.c": 0.17, "fill.h": hue } } } },
    // Sand, thrown up by it: larger as it is nearer, and down again somewhere else.
    sand: {
      count: 26,
      parent: "top",
      steps: [{ set: {
        far: `${skin} * (0.62 + 0.3 * hash(i + 1))`, turn: "6.283 * (i / count + 0.05 * hash(i + 40))", up: "min(1.3, kicks + strokes)",
        x: "far * cos(turn) * (1 + 0.45 * up * (hash(i + 9) - 0.2))", y: "far * sin(turn) * (1 + 0.45 * up * (hash(i + 9) - 0.2)) - 34 * up * (0.4 + hash(i + 5))",
      } }],
      each: { grain: { kind: "disc", properties: { radius: "1.5 + 1.1 * hash(i + 3)", "fill.l": 0.62, "fill.c": 0.12, "fill.h": `${hue} + 40 * hash(i + 4)` } } },
    },
  };
  return {
    components,
    order: ["shadow", "halo", "body", "pegs", "skin", "worn", "painted", "eye", "waves", "sand"],
    arrangements,
    properties: {},
    nodes,
    charts: {
      "": chartBy({
        resting: { at: [0, 0], comes: 0.5, goes: [{ to: "going", when: [{ read: "starts", test: ">", at: 0.5 }] }] },
        going: { at: [260, 0], comes: 0.05, goes: [{ to: "resting", when: [heldFor(0.8), after(48)] }, { to: "going", when: [{ read: "starts", test: ">", at: 0.5 }] }] },
      }),
    },
    links: [{ from: "plays", to: "keeps.level", scale: 0.75 }, { from: "out", to: "hand.note", scale: 7 }, { from: "out", to: "hand.bright", scale: 2500 }],
    racks: {
      kicks: { behaviour: "follows", on: "skin", in: { value: soundOf("keeps") }, moves: STRIKES(size) },
      strokes: { behaviour: "follows", on: "skin", in: { value: soundOf("hand") }, moves: STRIKES(size) },
      goes: { behaviour: "eases", on: "halo", in: { to: "plays" }, knobs: { time: 0.25 }, moves: [{ to: "halo.strength", scale: 0.28 }, { to: "body.fill.l", scale: 0.1 }, { to: "body.fill.c", scale: 0.04 }] },
    },
    exposes: { properties: [], events: { strokes: { when: "stroke", carry: { strength: "loud" } }, leads: { when: "leads" } } },
  };
};
const STRIKES = (size: number) => [{ to: "top.scale", scale: -0.07 }, { to: "worn.strength", scale: 0.45 }, { to: "eye.scale", scale: 0.6 }, { to: "painted (path).scale", scale: 0.22 }, { to: "halo.strength", scale: 0.5 }, { to: "halo.spread", scale: size * 0.35 }];
const playedOn = (note: number, sound: Sound): ComponentUse => ({
  kind: "voice",
  plays: { ...STRUCK, on: "body" },
  hears: ["hit", "note", "drag", "dragAcross", "dragUp", "dragSpeed"],
  properties: { level: { rest: 0.85 }, note: { rest: note }, wave: { rest: soundNumber(sound) }, bright: { rest: 6500 }, space: { rest: 0.2 }, tempo: { rest: 2 } },
});
/** What the rug hears of each. */
const heard = (name: string) => `${name} heard`;
const woven = (count: number, radius: number, size: number, stretch: number, l: number, c: number, h: number, corners = 4): ArrangementRoot => ({
  count,
  parent: "weave",
  steps: [{ use: "ring", knobs: { radius } }, { set: { angle: "360 * i / count", scale: "1 + 0.3 * thumps * wave(i / 4)" } }],
  each: { knot: { kind: "polygon", properties: { radius: size, sides: corners, stretch, "fill.l": l, "fill.c": c, "fill.h": h } } },
});
const RUG: EntityDefinition = {
  components: {
    reach: everywhere,
    floor: backdrop(0.13, 0.035, 25),
    lamp: { kind: "glow", properties: { spread: { rest: 300 }, strength: { rest: 0.3 }, ...colour("fill", 0.55, 0.13, 45) } },
    // Round, and larger than a phone: what is seen of it is mostly its middle.
    fringe: { kind: "disc", properties: { radius: { rest: 330 }, ...colour("fill", 0.27, 0.1, 20), strokeWidth: { rest: 7 }, ...colour("stroke", 0.62, 0.12, 75) } },
    weave: { kind: "pivot", properties: {} },
    outer: { kind: "disc", properties: { radius: { rest: 262 }, ...colour("fill", 0.22, 0.08, 300), strokeWidth: { rest: 4 }, ...colour("stroke", 0.62, 0.13, 70) } },
    inner: { kind: "disc", properties: { radius: { rest: 168 }, ...colour("fill", 0.32, 0.115, 15), strokeWidth: { rest: 4 }, ...colour("stroke", 0.62, 0.13, 70) } },
    heart: { kind: "disc", properties: { radius: { rest: 66 }, ...colour("fill", 0.24, 0.08, 280), strokeWidth: { rest: 3 }, ...colour("stroke", 0.68, 0.13, 75) } },
    light: { kind: "glow", properties: { spread: { rest: 190 }, strength: { rest: 0 }, ...colour("fill", 0.75, 0.16, 50) } },
    drone: { kind: "voice", properties: { level: { rest: 0 }, note: { rest: 38 }, wave: { rest: soundNumber("strings") }, bright: { rest: 900 }, space: { rest: 0.7 } } },
  },
  order: ["reach", "floor", "lamp", "fringe", "border", "outer", "stars", "diamonds", "inner", "leaves", "beads", "heart", "bloom", "light", "sparks"],
  arrangements: {
    border: woven(56, 298, 13, 0.7, 0.62, 0.14, 60, 3),
    stars: woven(24, 214, 23, 0.62, 0.5, 0.15, 20),
    diamonds: woven(24, 214, 11, 0.62, 0.75, 0.12, 80),
    leaves: { count: 20, parent: "weave", steps: [{ use: "ring", knobs: { radius: 118 } }, { set: { angle: "360 * i / count", scale: "1 + 0.3 * thumps * wave(i / 4)" } }], each: { leaf: { kind: "form", properties: { radius: 36, points: 2, pinch: 0.7, round: 0.7, stretch: 0.5, "fill.l": "0.42 + 0.16 * (i % 2)", "fill.c": 0.12, "fill.h": "200 + 220 * (i % 2)" } } } },
    beads: { count: 40, parent: "weave", steps: [{ use: "ring", knobs: { radius: 157 } }], each: { bead: { kind: "disc", properties: { radius: 3.4, "fill.l": 0.78, "fill.c": 0.12, "fill.h": 80 } } } },
    bloom: { count: 12, parent: "weave", steps: [{ use: "ring", knobs: { radius: 34 } }, { set: { angle: "360 * i / count" } }], each: { petal: { kind: "form", properties: { radius: 23, points: 2, pinch: 0.7, round: 0.7, stretch: 0.5, "fill.l": 0.62, "fill.c": 0.16, "fill.h": "20 + 50 * (i % 2)" } } } },
    sparks: {
      count: 50,
      emits: { life: 2.2, rate: 0 },
      steps: [{ set: { way: "6.283 * hash(throw * 7 + 1)", out: "60 + 250 * hash(throw * 7 + 2) + 70 * t", x: "out * cos(way + 0.7 * t)", y: "out * sin(way + 0.7 * t)" } }],
      each: { spark: { kind: "glow", properties: { radius: 1, spread: "4 + 4 * hash(throw * 7 + 3)", strength: "0.9 * wave(t)", "fill.l": 0.88, "fill.c": 0.14, "fill.h": "30 + 60 * hash(throw * 7 + 4)" } } },
    },
  },
  properties: {},
  nodes: {
    ...Object.fromEntries(NAMES.flatMap((name) => [
      [`${name} ago`, { op: "age", reset: heard(name), limit: 9 }],
      [`${name} on`, { op: "compare", a: `${name} ago`, test: "<", b: 2.2 }],
    ])) as Record<string, NodeDefinition>,
    // Nothing has been heard as it opens.
    clock: { op: "age", reset: 0 },
    begun: { op: "compare", a: "clock", test: ">", b: 2.5 },
    ...Object.fromEntries(NAMES.map((name, k) => [`on to ${k}`, { op: "add", a: k === 0 ? 0 : `on to ${k - 1}`, b: `${name} on` }])) as Record<string, NodeDefinition>,
    "how many": { op: "multiply", a: `on to ${NAMES.length - 1}`, b: "begun" },
    ...Object.fromEntries(NAMES.map((name, k) => [`beat to ${k}`, { op: "add", a: k === 0 ? 0 : `beat to ${k - 1}`, b: heard(name) }])) as Record<string, NodeDefinition>,
    thump: { op: "clamp", x: `beat to ${NAMES.length - 1}`, min: 0, max: 1 },
    share: { op: "multiply", a: "how many", b: 0.25 },
  },
  charts: {
    "": chartBy({
      quiet: { at: [0, 0], comes: 2, goes: [{ to: "dancing", when: [{ read: "how many", test: ">", at: 3.5 }] }] },
      dancing: { at: [260, 0], comes: 1.5, goes: [{ to: "quiet", when: [{ read: "how many", test: "<", at: 2.5 }] }] },
    }),
  },
  links: [],
  racks: {
    thumps: { behaviour: "pulse", on: "light", in: { beat: "thump" }, knobs: { rise: 0.03, fall: 0.35 }, moves: [{ to: "light.strength", scale: 0.16 }] },
    // As many as play, as light as it is.
    fills: { behaviour: "eases", on: "lamp", in: { to: "share" }, knobs: { time: 1 }, moves: [{ to: "light.strength", scale: 0.16 }, { to: "lamp.strength", scale: 0.35 }, { to: "drone.level", scale: 0.12 }] },
    turns: { behaviour: "spins", on: "weave", in: { speed: 0.003 }, adds: { speed: [{ from: "* states.dancing", amount: 0.04 }] }, moves: [{ to: "weave.angle", scale: 360 }] },
    dances: looks("", "dancing", "fringe", [{ to: "fringe.fill.l", scale: 0.1 }, { to: "fringe.fill.h", scale: 25 }, { to: "outer.fill.l", scale: 0.1 }, { to: "inner.fill.l", scale: 0.12 }, { to: "inner.fill.h", scale: 25 }, { to: "heart.fill.l", scale: 0.2 }, { to: "sparks (path).rate", scale: 20 }, { to: "drone.level", scale: 0.1 }, { to: "drone.bright", scale: 900 }]),
  },
  exposes: { properties: [], events: {} },
};

export const DRUMS_SCENE: SceneDefinition = {
  beat: { bpm: TEMPO, setBy: "hit" },
  inputs: {
    ...DEFAULT_INPUTS,
    called: { shape: "level", meaning: "another drum leads, and how long to wait", label: "called" },
    ...Object.fromEntries(NAMES.map((name) => [heard(name), { shape: "level" as const, meaning: `the ${name} drum sounded`, label: heard(name) }])),
  },
  entities: {
    rug: { definition: RUG, racks: Object.keys(RUG.racks!), position: { x: 0, y: 0 } },
    ...Object.fromEntries(NAMES.map((name) => {
      const it = DRUMS[name]!;
      const definition = drum(it);
      return [name, { definition, racks: Object.keys(definition.racks!), position: { x: it.x, y: it.y } }];
    })),
  },
  routes: NAMES.flatMap((name, i) => [
    { from: name, on: "strokes", give: { to: "rug", input: heard(name), value: "strength" } },
    // The next of them joins after a bar, and each after that a bar later.
    ...NAMES.flatMap((to, k) => (to === name ? [] : [{ from: name, on: "leads", give: { to, input: "called", value: ((k - i + 4) % 4) / 4 } }])),
  ]),
};
