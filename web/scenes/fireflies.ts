// Fireflies: eight of them over a meadow, each with a light and a note of its
// own, and a clock that is nobody else's (docs/voices-case-studies.md). One
// rule brings them into time: seeing another flash hurries your own a little,
// the more so the nearer you were to it. At first they are a scatter of notes;
// after a while a run; then all eight at once, a chord, and the meadow lights.
//
//   a tap       scatters them: dark for a moment, then each by itself again
//   a hold      they come to the finger, and take more notice of one another
//   together    a low bowl under every flash, until they are scattered
//
// None of them is told the beat, and there is none until they find it.

import { soundNumber } from "../../src/library/index.ts";
import type { ComponentUse, EntityDefinition, NodeDefinition, RackDefinition } from "../../src/scene/index.ts";
import { after, chartBy, colour, FOLLOWS, looks } from "./build.ts";
import { backdrop, everywhere, ridge, sceneOf, sounding } from "./pictured.ts";

/** Where each is, its note, and seconds between its flashes when it is alone. */
const FLIES = [
  { x: -128, y: 28, note: 50, every: 1.5 },
  { x: -74, y: -58, note: 57, every: 1.45 },
  { x: -34, y: 62, note: 62, every: 1.55 },
  { x: -12, y: -118, note: 65, every: 1.47 },
  { x: 38, y: -22, note: 69, every: 1.53 },
  { x: 66, y: -104, note: 72, every: 1.43 },
  { x: 104, y: 44, note: 76, every: 1.5 },
  { x: 136, y: -48, note: 81, every: 1.56 },
] as const;
const HUES = [110, 95, 130, 80, 120, 70, 100, 140] as const;
/** How far one flash hurries another that is about to; and more, held. */
const NOTICE = 0.035;

const nodes: Record<string, NodeDefinition> = {
  dt: { op: "age", reset: 1 },
  // Scattered: from the tap's own moment, so never twice alike.
  "tapped now": { op: "compare", a: "hit", test: ">", b: 0.05 },
  "tapped was": { op: "previous", x: "tapped now" },
  scattered: { op: "compare", a: "tapped now", test: ">", b: "tapped was" },
  life: { op: "age", reset: 0 },
  "more notice": { op: "multiply", a: "note", b: 0.05 },
  "some notice": { op: "add", a: "more notice", b: NOTICE },
  // One once found is kept.
  "kept in time": { op: "multiply", a: "* states.together", b: 0.05 },
  notice: { op: "add", a: "some notice", b: "kept in time" },
};
const components: Record<string, ComponentUse> = {};
const racks: Record<string, RackDefinition> = {};
const events: Record<string, { when: string }> = {};
let all: string | number = 0;
let lately: string | number = 0;
FLIES.forEach(({ x, y, note, every }, i) => {
  const name = `fly ${i + 1}`;
  const of = (what: string) => `${name} ${what}`;
  Object.assign(nodes, {
    [of("was")]: { op: "previous", x: of("clock"), initial: (i * 0.618) % 1 },
    [of("goes")]: { op: "multiply", a: "dt", b: 1 / every },
    // Those that flashed a step ago, but itself, each a push as far as it is on.
    [of("own")]: { op: "multiply", a: of("flashed"), b: -1 },
    [of("others")]: { op: "add", a: "all flashed", b: of("own") },
    [of("near")]: { op: "multiply", a: of("was"), b: "notice" },
    [of("pushed")]: { op: "multiply", a: of("others"), b: of("near") },
    // Just after its own flash it sees nothing.
    [of("sees")]: { op: "compare", a: of("was"), test: ">", b: 0.12 },
    [of("push")]: { op: "multiply", a: of("pushed"), b: of("sees") },
    [of("on")]: { op: "add", a: of("was"), b: of("goes") },
    [of("next")]: { op: "add", a: of("on"), b: of("push") },
    [of("flashes")]: { op: "compare", a: of("next"), test: ">=", b: 1 },
    [of("flashed")]: { op: "previous", x: of("flashes") },
    [of("not")]: { op: "compare", a: of("next"), test: "<", b: 1 },
    [of("after")]: { op: "multiply", a: of("next"), b: of("not") },
    [of("chance at")]: { op: "multiply", a: "life", b: 3.7 + 1.93 * i },
    [of("chance")]: { op: "wave", x: of("chance at"), shape: "saw" },
    [of("clock")]: { op: "mix", a: of("after"), b: of("chance"), t: "scattered" },
    [of("since")]: { op: "age", reset: of("flashes"), limit: 5 },
    [of("lately")]: { op: "compare", a: of("since"), test: "<", b: 0.14 },
    // Not while it is frightened.
    [of("rings")]: { op: "multiply", a: of("flashes"), b: "calm enough" },
  } satisfies Record<string, NodeDefinition>);
  nodes[`all to ${i + 1}`] = { op: "add", a: all, b: of("flashed") };
  nodes[`lately to ${i + 1}`] = { op: "add", a: lately, b: of("lately") };
  [all, lately] = [`all to ${i + 1}`, `lately to ${i + 1}`];
  events[name] = { when: of("rings") };
  Object.assign(components, {
    [name]: { kind: "pivot", properties: { x: { rest: x }, y: { rest: y } } },
    [of("light")]: { kind: "glow", parent: name, properties: { spread: { rest: 13 }, strength: { rest: 0.05 }, ...colour("fill", 0.9, 0.17, HUES[i]!) } },
    [of("wing")]: { kind: "form", parent: name, properties: { radius: { rest: 8 }, points: { rest: 2 }, pinch: { rest: 0.7 }, round: { rest: 0.7 }, stretch: { rest: 0.6 }, x: { rest: -5 }, y: { rest: -6 }, angle: { rest: -38 }, alpha: { rest: 0.4 }, ...colour("fill", 0.7, 0.04, 200) } },
    [of("wing 2")]: { kind: "form", parent: name, properties: { radius: { rest: 8 }, points: { rest: 2 }, pinch: { rest: 0.7 }, round: { rest: 0.7 }, stretch: { rest: 0.6 }, x: { rest: 5 }, y: { rest: -6 }, angle: { rest: 38 }, alpha: { rest: 0.4 }, ...colour("fill", 0.7, 0.04, 200) } },
    [of("body")]: { kind: "disc", parent: name, properties: { radius: { rest: 5 }, stretch: { rest: 0.62 }, y: { rest: 0 }, ...colour("fill", 0.3, 0.05, 60) } },
    [of("lamp")]: { kind: "disc", parent: name, properties: { radius: { rest: 4 }, y: { rest: 5 }, ...colour("fill", 0.55, 0.13, HUES[i]!) } },
    [of("voice")]: { kind: "voice", strikes: [name], properties: { level: { rest: 0 }, note: { rest: note }, wave: { rest: soundNumber("kalimba") }, bright: { rest: 5200 }, strike: { rest: 0.52 }, ring: { rest: 1.9 }, space: { rest: 0.55 }, echo: { rest: 0.12 } } },
  } satisfies Record<string, ComponentUse>);
  racks[of("shines")] = { behaviour: "pulse", on: name, in: { beat: of("rings") }, knobs: { rise: 0.04, fall: 0.5 }, moves: [{ to: `${of("light")}.strength`, scale: 0.9 }, { to: `${of("light")}.spread`, scale: 26 }, { to: `${of("lamp")}.fill.l`, scale: 0.42 }, { to: `${of("lamp")}.scale`, scale: 0.4 }] };
  racks[of("wanders")] = { behaviour: "drifts", on: name, moves: [{ to: `${name}.x`, from: "across", scale: 26 }, { to: `${name}.y`, from: "up", scale: -22 }] };
  racks[of("comes")] = { ...FOLLOWS, on: name, moves: [{ to: `${name}.x`, from: "across", scale: 210 + 20 * (i % 3) }, { to: `${name}.y`, from: "up", scale: -(210 + 20 * (i % 4)) }] };
});
nodes["all flashed"] = { op: "add", a: all, b: 0 };
nodes["seven at once"] = { op: "compare", a: lately, test: ">", b: 6.5 };
nodes["calm enough"] = { op: "compare", a: "* states.hiding", test: "<", b: 0.5 };
// Heard under them once they are one.
nodes["one flash"] = { op: "multiply", a: "seven at once", b: "* states.together" };
nodes["one flash was"] = { op: "previous", x: "one flash" };
nodes["as one"] = { op: "compare", a: "one flash", test: ">", b: "one flash was" };
events["all of them"] = { when: "as one" };

const grass = (seed: number, y: number, high: number, light: number) => ({
  count: 72,
  path: { y },
  steps: [{ set: { x: `18 * (i - 35.5) + 14 * hash(i + ${seed})`, angle: `26 * (hash(i + ${seed + 9}) - 0.5) + 3 * sin(time * 0.7 + i * 0.4)` } }],
  each: { blade: { kind: "form", properties: { radius: `${high} * (0.6 + 0.7 * hash(i + ${seed + 4}))`, points: 2, pinch: 0.7, round: 0.7, stretch: 0.13, "fill.l": `${light} + 0.05 * hash(i + ${seed + 2})`, "fill.c": 0.06, "fill.h": `150 + 25 * hash(i + ${seed})` } } },
});
const tree = (x: number, size: number) => ({ kind: "form", properties: { radius: { rest: size }, points: { rest: 7 }, pinch: { rest: 5 }, round: { rest: 3 }, x: { rest: x }, y: { rest: 92 - size * 0.6 }, ...colour("fill", 0.14, 0.035, 190) } }) as const;

const MEADOW: EntityDefinition = {
  components: {
    reach: everywhere,
    sky: backdrop(0.2, 0.065, 265),
    dusk: { kind: "glow", properties: { spread: { rest: 120 }, stretch: { rest: 7 }, strength: { rest: 0.5 }, y: { rest: 120 }, ...colour("fill", 0.55, 0.11, 320) } },
    moon: { kind: "disc", properties: { radius: { rest: 19 }, x: { rest: 112 }, y: { rest: -196 }, ...colour("fill", 0.93, 0.035, 95) } },
    "moon light": { kind: "glow", parent: "moon", anchor: "edge", properties: { spread: { rest: 48 }, strength: { rest: 0.22 }, ...colour("fill", 0.8, 0.06, 95) } },
    "tree 1": tree(-172, 74), "tree 2": tree(-262, 104), "tree 3": tree(196, 88), "tree 4": tree(322, 116), "tree 5": tree(-430, 90), "tree 6": tree(470, 80),
    // All of it lit, as they are.
    lit: { kind: "glow", properties: { spread: { rest: 130 }, stretch: { rest: 2.6 }, strength: { rest: 0 }, y: { rest: 120 }, ...colour("fill", 0.75, 0.16, 115) } },
    ...components,
    bowl: { kind: "voice", strikes: ["all of them"], properties: { level: { rest: 0 }, note: { rest: 38 }, wave: { rest: soundNumber("bowl") }, bright: { rest: 4000 }, strike: { rest: 0.75 }, ring: { rest: 3 }, space: { rest: 0.7 } } },
    night: sounding("crickets", 0.07, 9000),
  },
  order: ["reach", "sky", "dusk", "stars", "moon light", "moon", "tree 2", "tree 5", "tree 4", "tree 6", "tree 1", "tree 3", "land", "back grass", "lit", ...FLIES.flatMap((_, i) => ["light", "wing", "wing 2", "body", "lamp"].map((part) => `fly ${i + 1} ${part}`)), "front grass"],
  arrangements: {
    stars: {
      count: 50,
      path: { y: -130 },
      steps: [{ set: { x: "1100 * (hash(i + 1) - 0.5)", y: "260 * (hash(i + 80) - 0.5)" } }, { use: "twinkle", knobs: { amount: 0.3, period: 4 } }],
      each: { star: { kind: "disc", properties: { radius: "0.6 + 1.1 * hash", "fill.l": 0.88, "fill.c": 0.04, "fill.h": "200 + 100 * hash", opacity: 0.8 } } },
    },
    land: ridge(2, 105, 26, 0.17, 0.05, 165),
    "back grass": grass(1, 150, 44, 0.27),
    "front grass": grass(70, 285, 92, 0.16),
  },
  properties: {},
  nodes,
  charts: {
    "": chartBy({
      apart: { at: [0, 0], comes: 2, goes: [{ to: "hiding", when: [{ read: "hit", test: ">", at: 0.05, rises: true }] }, { to: "together", when: [{ read: "seven at once", test: ">", at: 0.5 }] }] },
      together: { at: [260, 0], comes: 1.2, goes: [{ to: "hiding", when: [{ read: "hit", test: ">", at: 0.05, rises: true }] }] },
      hiding: { at: [130, 180], comes: 0.2, goes: [{ to: "apart", when: [after(1.6)] }] },
    }),
  },
  links: [],
  racks: {
    ...racks,
    glade: { behaviour: "pulse", on: "lit", in: { beat: "as one" }, knobs: { rise: 0.06, fall: 1 }, moves: [{ to: "lit.strength", scale: 0.42 }, { to: "back grass › blade (each).fill.l", scale: 0.22 }, { to: "land › hill (each).fill.l", scale: 0.13 }] },
    settles: looks("", "together", "dusk", [{ to: "front grass › blade (each).fill.l", scale: 0.05 }, { to: "dusk.fill.h", scale: -150 }, { to: "stars (path).opacity", scale: 0.2 }, { to: "back grass › blade (each).fill.l", scale: 0.06 }, { to: "night.level", scale: 0.1 }]),
    hides: looks("", "hiding", "dusk", [{ to: "dusk.strength", scale: -0.25 }, { to: "night.level", scale: -0.07 }]),
  },
  exposes: { properties: [], events },
};
export const FIREFLIES = sceneOf("meadow", MEADOW);
