// Choir: six singers by candlelight under a rose window (docs/voices-case-studies.md).
// They sing one song in six parts, and each knows only its own and whether the
// two beside it are singing. That is all the scene is told; how a song starts,
// goes along them both ways, meets, dies out and comes round again is theirs.
//
//   quiet      until it is touched, or hears one beside it for a while
//   singing    its part, until it runs out of breath
//   breathing  a few seconds in which nothing makes it sing
//   all six    the window blazes, and its light comes down on them
//   left alone the soprano begins by herself
//
// A tap is one note of its part, a hold sings it for as long as it lasts, a
// drag across takes it up and down the chord, and up opens its mouth. The song
// is a clock and a list of notes a part (`tune`), in a harmony of its own, so a
// voice led anywhere is still in it. What is seen is what is heard: mouths,
// candles and panes go by the loudness of their voices.

import { soundNumber } from "../../src/library/index.ts";
import { chartRef, type Chart, type ChartArrow, type ComponentUse, type Condition, type EntityDefinition, type NodeDefinition, type RackDefinition, type SceneDefinition } from "../../src/scene/index.ts";
import type { Harmony } from "../sources/harmony.ts";
import type { Behaviour } from "../sources/voice.ts";
import { DEFAULT_INPUTS, HARMONY } from "../vocabulary.ts";
import { after, chartBy, colour, looks, played, soundOf, TAPPED, turning } from "./build.ts";
import { backdrop, everywhere } from "./pictured.ts";

type Link = EntityDefinition["links"][number];

/** Seconds a note of the song lasts, and how many there are before it comes round: eight chords of four. */
const NOTE = 0.8;
const NOTES = 32;

interface Singer {
  /** Where it stands, and how tall it is against the others. */
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly hue: number;
  /** Its part, a MIDI note for each of the song's: one written once holds for all four of its chord. */
  readonly part: readonly (number | readonly [number, number, number, number])[];
}
const SINGERS: Readonly<Record<string, Singer>> = {
  bass: { x: -157, y: 128, size: 1.1, hue: 262, part: [41, 40, 38, 46, 45, 46, [43, 43, 48, 48], 41] },
  tenor: { x: -96, y: 110, size: 1.02, hue: 205, part: [57, 55, 57, 58, 53, 58, [55, 55, 58, 58], 57] },
  alto: { x: -33, y: 101, size: 0.94, hue: 330, part: [60, 60, 62, 62, 60, 62, [65, 65, 64, 64], 60] },
  soprano: { x: 33, y: 101, size: 0.9, hue: 25, part: [[69, 69, 70, 72], [72, 72, 67, 67], [69, 69, 74, 72], [70, 70, 69, 67], [69, 69, 72, 77], [77, 77, 74, 74], [72, 72, 70, 67], [69, 67, 65, 65]] },
  mezzo: { x: 96, y: 110, size: 0.96, hue: 78, part: [65, 64, [65, 65, 69, 69], 65, [65, 65, 69, 69], [70, 70, 65, 65], 67, 65] },
  baritone: { x: 157, y: 128, size: 1.08, hue: 160, part: [48, 48, 53, 53, 48, 53, 48, 48] },
};
const NAMES = Object.keys(SINGERS);

/** The song's chords, in F: what a voice led out of its part is drawn to. */
const SONG: Harmony = {
  key: 53,
  beats: 4 * NOTE,
  chords: [
    { root: 0, tones: [0, 2, 4, 5, 7, 9], lean: 0 },
    { root: 7, tones: [0, 2, 4, 7, 9], lean: 0.4 },
    { root: 9, tones: [0, 3, 5, 7, 10], lean: -0.7 },
    { root: 5, tones: [0, 2, 4, 7, 9, 11], lean: -0.3 },
    { root: 0, tones: [0, 2, 4, 5, 7, 9], lean: 0.3 },
    { root: 5, tones: [0, 2, 4, 7, 9], lean: 0.7 },
    { root: 7, tones: [0, 2, 4, 5, 7, 10], lean: 1 },
    { root: 0, tones: [0, 2, 4, 7, 9], lean: 0 },
  ],
};

/** `voice` sings `part`: from its first note, a link for each change as the song comes to it. */
const tune = (voice: string, part: Singer["part"]): Link[] => {
  const notes = part.flatMap((it) => (typeof it === "number" ? [it, it, it, it] : [...it]));
  return notes.flatMap((note, k) => (k === 0 || note === notes[k - 1] ? [] : [{ from: `from note ${k}`, to: `${voice}.note`, scale: note - notes[k - 1]! }]));
};
const firstOf = ([first]: Singer["part"]): number => (typeof first === "number" ? first : first![0]);

/** Sung by a touch: a note of it, the part itself for as long as it is held, and its end let ring. */
const LED: Behaviour = {
  slots: { touch: { how: "Once", spot: "hit" }, hold: { how: "Sustain", spot: "release" }, go: { how: "Once", spot: "release" } },
  bends: { across: [{ to: "pitch", amount: 0.5 }], up: [{ to: "brightness", amount: 0.35 }], strength: [{ to: "loudness", amount: 0.4 }] },
};
/** Sung by itself: as loud as its state says. */
const JOINED: Behaviour = { slots: { rest: { how: "Sustain", spot: "release" } }, bends: {} };
const led = (name: string) => `${name} led`;
const joined = (name: string) => `${name} joins`;

const PANES = 12;
/** How far up the middle of the window is. */
const HIGH = -104;
const components: Record<string, ComponentUse> = {
  reach: everywhere,
  wall: backdrop(0.17, 0.035, 280),
  // The night's light on the stone round the window.
  halo: { kind: "glow", properties: { radius: { rest: 70 }, spread: { rest: 110 }, strength: { rest: 0.2 }, y: { rest: HIGH }, ...colour("fill", 0.5, 0.13, 285) } },
  frame: { kind: "disc", properties: { radius: { rest: 114 }, y: { rest: HIGH }, ...colour("fill", 0.11, 0.03, 285), strokeWidth: { rest: 5 }, ...colour("stroke", 0.36, 0.05, 285) } },
  eye: { kind: "form", properties: { radius: { rest: 19 }, points: { rest: 8 }, pinch: { rest: 1.6 }, round: { rest: 3 }, y: { rest: HIGH }, ...colour("fill", 0.62, 0.13, 85) } },
  "eye light": { kind: "glow", properties: { radius: { rest: 12 }, spread: { rest: 60 }, strength: { rest: 0.08 }, y: { rest: HIGH }, ...colour("fill", 0.88, 0.12, 80) } },
  floor: { kind: "disc", properties: { radius: { rest: 700 }, stretch: { rest: 3 }, tall: { rest: 0.35 }, y: { rest: 425 }, ...colour("fill", 0.13, 0.035, 290) } },
  warmth: { kind: "glow", properties: { spread: { rest: 120 }, stretch: { rest: 2.2 }, tall: { rest: 0.7 }, strength: { rest: 0.1 }, y: { rest: 165 }, ...colour("fill", 0.65, 0.13, 60) } },
};
const racks: Record<string, RackDefinition> = {};
const charts: Record<string, Chart> = {};
const links: Link[] = [];
const front: string[] = [];

/** One beside `name` sings, and has for a while. */
const heard = (name: string): Condition => ({ read: chartRef(name, "singing"), test: ">", at: 0.5, ago: 1.6 });
const isLed = (name: string): Condition => ({ read: soundOf(led(name)), test: ">", at: 0.08 });

NAMES.forEach((name, i) => {
  const { x, y, size, hue, part } = SINGERS[name]!;
  const at = (dx: number, dy: number) => ({ x: { rest: dx }, y: { rest: dy } });
  const of = (what: string) => `${name} ${what}`;
  Object.assign(components, {
    // Stands on its feet: it leans, and grows, from there.
    [name]: { kind: "pivot", properties: { x: { rest: x }, y: { rest: y + 72 }, scale: { rest: size } } },
    [of("shade")]: { kind: "disc", parent: name, properties: { radius: { rest: 34 }, tall: { rest: 0.2 }, ...at(0, 1), ...colour("fill", 0.07, 0.02, 285) } },
    [of("aura")]: { kind: "glow", parent: name, properties: { radius: { rest: 14 }, spread: { rest: 30 }, strength: { rest: 0 }, ...at(0, -112), ...colour("fill", 0.85, 0.12, hue) } },
    [of("robe")]: { kind: "free", parent: name, properties: { radius: { rest: 50 }, corners: { rest: 4 }, stretch: { rest: 0.82 }, tall: { rest: 1.3 }, x2: { rest: 0.36 }, x3: { rest: -0.36 }, rounding: { rest: 13 }, ...at(0, -45), ...colour("fill", 0.4, 0.11, hue) } },
    // Two folds, and light from the candle down its front.
    [of("fold")]: { kind: "form", parent: of("robe"), clip: "inside", properties: { radius: { rest: 52 }, points: { rest: 2 }, pinch: { rest: 0.7 }, round: { rest: 0.7 }, stretch: { rest: 0.3 }, angle: { rest: 7 }, ...at(-15, 18), ...colour("fill", 0.33, 0.1, hue) } },
    [of("fold 2")]: { kind: "form", parent: of("robe"), clip: "inside", properties: { radius: { rest: 52 }, points: { rest: 2 }, pinch: { rest: 0.7 }, round: { rest: 0.7 }, stretch: { rest: 0.3 }, angle: { rest: -7 }, ...at(17, 20), ...colour("fill", 0.33, 0.1, hue) } },
    [of("lit")]: { kind: "glow", parent: of("robe"), clip: "inside", properties: { spread: { rest: 24 }, strength: { rest: 0.35 }, ...at(0, -16), ...colour("fill", 0.8, 0.14, 65) } },
    [of("head")]: { kind: "pivot", parent: name, properties: at(0, -104) },
    [of("hood")]: { kind: "form", parent: of("head"), properties: { radius: { rest: 25 }, points: { rest: 1 }, pinch: { rest: 3 }, round: { rest: 2 }, ...at(0, 0), ...colour("fill", 0.33, 0.1, hue) } },
    [of("face")]: { kind: "disc", parent: of("head"), properties: { radius: { rest: 17 }, tall: { rest: 1.1 }, ...at(0, 3), ...colour("fill", 0.79, 0.065, 60) } },
    [of("left eye")]: { kind: "disc", parent: of("face"), properties: { radius: { rest: 3.4 }, tall: { rest: 0.32 }, ...at(-6.5, -3), ...colour("fill", 0.3, 0.05, 40) } },
    [of("right eye")]: { kind: "disc", parent: of("face"), properties: { radius: { rest: 3.4 }, tall: { rest: 0.32 }, ...at(6.5, -3), ...colour("fill", 0.3, 0.05, 40) } },
    [of("mouth")]: { kind: "disc", parent: of("face"), properties: { radius: { rest: 2.6 }, tall: { rest: 0.4 }, ...at(0, 7), ...colour("fill", 0.27, 0.09, 20) } },
    [of("candle")]: { kind: "free", parent: name, properties: { radius: { rest: 7 }, corners: { rest: 4 }, stretch: { rest: 0.6 }, tall: { rest: 1.9 }, rounding: { rest: 2 }, ...at(0, -52), ...colour("fill", 0.88, 0.05, 85) } },
    [of("sleeves")]: { kind: "disc", parent: name, properties: { radius: { rest: 13 }, tall: { rest: 0.55 }, ...at(0, -43), ...colour("fill", 0.47, 0.12, hue) } },
    [of("flame")]: { kind: "form", parent: name, properties: { radius: { rest: 7 }, points: { rest: 1 }, pinch: { rest: 0.5 }, round: { rest: 0.5 }, ...at(0, -69), ...colour("fill", 0.94, 0.12, 85) } },
    [of("gleam")]: { kind: "glow", parent: of("flame"), properties: { spread: { rest: 17 }, strength: { rest: 0.45 }, ...colour("fill", 0.82, 0.15, 65) } },
    [led(name)]: played(LED, name, { level: 0.7, note: firstOf(part), wave: soundNumber("choir"), bright: 5200, space: 0.75, wobble: 0.12, rate: 5.2 }),
    [joined(name)]: played(JOINED, name, { level: 0, note: firstOf(part), wave: soundNumber("choir"), bright: 2600, space: 0.85 }),
  } satisfies Record<string, ComponentUse>);
  // Those further out stand nearer, before the others.
  front.push(...["shade", "aura", "robe", "fold", "fold 2", "lit", "hood", "face", "left eye", "right eye", "mouth", "candle", "sleeves", "flame", "gleam"].map(of));
  links.push(...tune(led(name), part), ...tune(joined(name), part));

  const [left, right] = [NAMES[i - 1], NAMES[i + 1]];
  const beside = [left, right].flatMap((one) => (one === undefined ? [] : [heard(one)]));
  const goes: Omit<ChartArrow, "from">[] = [{ to: "singing", when: [isLed(name), ...beside, ...(name === "soprano" ? [after(13)] : [])] }];
  charts[name] = chartBy({
    quiet: { at: [0, 0], comes: 1.6, goes },
    singing: { at: [260, 0], comes: 1.4, goes: [{ to: "breathing", when: [after(12.8), { ...isLed(name), test: "<" }], all: true }] },
    breathing: { at: [130, 180], comes: 2.4, goes: [{ to: "singing", when: [isLed(name)] }, { to: "quiet", when: [after(4)] }] },
  });
  racks[of("sings")] = looks(name, "singing", name, [{ to: `${joined(name)}.level`, scale: 0.42 }, { to: `${of("head")}.y`, scale: -4 }, { to: `${of("robe")}.fill.l`, scale: 0.12 }, { to: `${of("robe")}.fill.c`, scale: 0.03 }, { to: `${of("aura")}.strength`, scale: 0.1 }, { to: `${of("gleam")}.strength`, scale: 0.25 }]);
  racks[of("breathes in")] = looks(name, "breathing", name, [{ to: `${of("head")}.y`, scale: 4 }, { to: `${of("gleam")}.strength`, scale: -0.2 }]);
  // What each voice does to it: by a touch, and by itself, more softly.
  for (const [voice, by] of [[led(name), 1], [joined(name), 0.75]] as const) {
    racks[`${voice}, seen`] = {
      behaviour: "follows", on: name, in: { value: soundOf(voice) },
      moves: [{ to: `${of("mouth")}.tall`, scale: 1.5 * by }, { to: `${of("mouth")}.radius`, scale: 2.8 * by }, { to: `${of("aura")}.strength`, scale: 0.4 * by }, { to: `${of("aura")}.spread`, scale: 16 * by }, { to: `${of("flame")}.scale`, scale: 0.35 * by }, { to: `${name}.scale`, scale: 0.06 * by }, { to: `${of("face")}.fill.l`, scale: 0.08 * by }],
    };
    // Its two panes of the window, one across from the other.
    racks[`${voice}, in the window`] = { behaviour: "follows", on: "window (path)", slots: `(i - ${i}) % 6 == 0`, in: { value: soundOf(voice) }, moves: [{ to: "window › pane (each).fill.l", scale: 0.4 * by }, { to: "window › pane (each).fill.c", scale: 0.08 * by }, { to: "window › pane (each).scale", scale: 0.06 * by }] };
  }
  // Higher, it lifts its head and leans.
  racks[of("reaches")] = { behaviour: "eases", on: name, in: { to: `pitch of voice ${led(name)}` }, knobs: { time: 0.12 }, moves: [{ to: `${of("head")}.angle`, scale: i % 2 === 0 ? 12 : -12 }] };
  racks[of("sways")] = { behaviour: "breathes", on: name, knobs: { period: 6.4 }, moves: [{ to: `${name}.angle`, scale: i % 2 === 0 ? 1.6 : -1.6 }, { to: `${joined(name)}.bright`, scale: 900 }] };
  racks[of("flickers")] = { behaviour: "breathes", on: of("flame"), knobs: { period: 0.9 + 0.13 * i }, moves: [{ to: `${of("flame")}.tall`, scale: 0.12 }, { to: `${of("gleam")}.spread`, scale: 3 }] };
});

const song: Record<string, NodeDefinition> = {
  ...turning("song", 1 / (NOTE * NOTES)),
  // A saw starts half way up: put back, it is how far through the song it is.
  "song half": { op: "add", a: "song", b: 0.5 },
  "song at": { op: "wave", x: "song half", shape: "saw" },
  ...Object.fromEntries(Array.from({ length: NOTES - 1 }, (_, k) => [`from note ${k + 1}`, { op: "compare", a: "song at", test: ">=", b: (k + 1) / NOTES } as const])),
};

const CHOIRED: EntityDefinition = {
  components: {
    ...components,
    // Rung as all six come to be singing.
    bell: played({ slots: { rest: { how: "Sparkle", spot: "hit" } }, bends: {} }, "eye", { level: 0, note: 77, wave: soundNumber("glass"), bright: 9000, space: 0.95, echo: 0.4, tempo: 0.35 }),
  },
  order: ["reach", "wall", "halo", "stones", "frame", "window", "petals", "tracery", "eye", "eye light", "floor", "pillars", "shafts", "pools", "warmth", ...["alto", "soprano", "tenor", "mezzo", "bass", "baritone"].flatMap((name) => front.filter((part) => part.startsWith(`${name} `))), "motes"],
  arrangements: {
    // Courses of stone, barely there.
    stones: {
      count: 70,
      path: { y: -60 },
      steps: [{ set: { row: "floor(i / 10)", x: "150 * (i % 10 - 4.5) + 75 * (row % 2)", y: "70 * (row - 4)" } }],
      each: { stone: { kind: "free", properties: { radius: 50, corners: 4, stretch: 2.05, tall: 0.94, rounding: 5, "fill.l": "0.175 + 0.03 * hash", "fill.c": 0.035, "fill.h": "275 + 14 * hash(i + 9)", alpha: 0.75 } } },
    },
    window: {
      count: PANES,
      path: { y: HIGH },
      steps: [{ use: "ring", knobs: { radius: 75, start: 0.0417 } }, { use: "face out" }],
      each: { pane: { kind: "form", properties: { radius: 32, points: 1, pinch: 2.2, round: 1.8, stretch: 0.62, angle: 180, "fill.l": 0.3, "fill.c": 0.11, "fill.h": "pick(i % 6 + 1, 262, 205, 330, 25, 78, 160, 0, 0)" } } },
    },
    petals: {
      count: 12,
      path: { y: HIGH },
      steps: [{ use: "ring", knobs: { radius: 34 } }, { use: "face out" }],
      each: { petal: { kind: "form", properties: { radius: 12.5, points: 2, pinch: 0.8, round: 0.8, stretch: 0.8, "fill.l": 0.36, "fill.c": 0.11, "fill.h": "20 + 60 * (i % 2)" } } },
    },
    tracery: {
      count: 12,
      path: { y: HIGH },
      steps: [{ use: "ring", knobs: { radius: 101 } }],
      each: { rose: { kind: "disc", properties: { radius: 6, "fill.l": 0.42, "fill.c": 0.12, "fill.h": "250 + 80 * (i % 2)" } } },
    },
    // The window's light, down through the air.
    shafts: {
      count: 6,
      path: { y: HIGH, opacity: 0 },
      steps: [{ set: { angle: "-13 * (i - 2.5)" } }],
      each: { shaft: { kind: "glow", properties: { spread: 38, stretch: 0.4, tall: 2.2, y: 205, strength: "0.13 + 0.08 * wave(time / 9 + i / 6)", "fill.l": 0.72, "fill.c": 0.15, "fill.h": "pick(i + 1, 262, 205, 330, 25, 78, 160, 0, 0)" } } },
    },
    // And where it lands.
    pools: {
      count: 6,
      path: { y: 226, opacity: 0 },
      steps: [{ set: { x: "76 * (i - 2.5)", y: "9 * abs(i - 2.5)" } }],
      each: { pool: { kind: "glow", properties: { spread: 34, tall: 0.4, stretch: 1.2, strength: "0.3 + 0.12 * wave(time / 7 + i / 6)", "fill.l": 0.68, "fill.c": 0.17, "fill.h": "pick(i + 1, 262, 205, 330, 25, 78, 160, 0, 0)" } } },
    },
    // The hall goes on, however wide the window it is seen in.
    pillars: {
      count: 8,
      steps: [{ set: { side: "2 * (i % 2) - 1", x: "side * (238 + 190 * floor(i / 2))" } }],
      each: {
        pillar: { kind: "free", properties: { radius: 60, corners: 4, stretch: 0.8, tall: 12, y: -300, "fill.l": 0.23, "fill.c": 0.04, "fill.h": 285 } },
        shine: { kind: "free", properties: { radius: 60, corners: 4, stretch: 0.22, tall: 12, x: "-18 * side", y: -300, "fill.l": 0.3, "fill.c": 0.05, "fill.h": 290 } },
        base: { kind: "free", properties: { radius: 60, corners: 4, stretch: 1.1, tall: 0.4, y: 186, rounding: 4, "fill.l": 0.26, "fill.c": 0.045, "fill.h": 285 } },
      },
    },
    motes: {
      count: 26,
      emits: { life: 9, rate: 1.2 },
      path: { y: 60 },
      steps: [{ set: { x: "420 * (hash(throw * 7 + 1) - 0.5) + 14 * sin(age + throw)", y: "130 - 26 * age - 120 * hash(throw * 7 + 2)" } }],
      each: { mote: { kind: "glow", properties: { radius: 0.6, spread: "2 + 2 * hash(throw * 7 + 3)", strength: "0.7 * min(1, t * 5) * min(1, (1 - t) * 3)", "fill.l": 0.9, "fill.c": 0.09, "fill.h": 80 } } },
    },
  },
  properties: {},
  nodes: song,
  charts: {
    ...charts,
    "": chartBy({
      parts: { at: [0, 0], comes: 3.5, goes: [{ to: "together", when: NAMES.map((name) => ({ read: chartRef(name, "singing"), test: ">", at: 0.5 })), all: true }] },
      together: { at: [260, 0], comes: 2.2, goes: [{ to: "parts", when: NAMES.map((name) => ({ read: chartRef(name, "singing"), test: "<", at: 0.5 })) }] },
    }),
  },
  links,
  racks: {
    ...racks,
    blazes: looks("", "together", "window (path)", [
      { to: "shafts (path).opacity", scale: 1 }, { to: "pools (path).opacity", scale: 1 }, { to: "halo.strength", scale: 0.3 }, { to: "halo.spread", scale: 30 }, { to: "eye.fill.l", scale: 0.32 }, { to: "eye light.strength", scale: 0.35 },
      { to: "petals › petal (each).fill.l", scale: 0.36 }, { to: "tracery › rose (each).fill.l", scale: 0.4 }, { to: "window › pane (each).fill.l", scale: 0.12 }, { to: "warmth.strength", scale: 0.3 }, { to: "stones › stone (each).fill.l", scale: 0.05 },
      { to: "motes (path).rate", scale: 5 }, { to: "bell.level", scale: 0.22 }, ...NAMES.map((name) => ({ to: `${joined(name)}.bright`, scale: 2600 })),
    ]),
    turns: { behaviour: "spins", on: "petals (path)", in: { speed: 0.006 }, moves: [{ to: "petals (path).angle", scale: 360 }] },
    glints: { behaviour: "follows", on: "eye", in: { value: soundOf("bell") }, moves: [{ to: "eye light.spread", scale: 50 }, { to: "eye.scale", scale: 0.25 }] },
    tapped: { ...TAPPED, on: "warmth", knobs: { rise: 0.05, fall: 1.2 }, moves: [{ to: "warmth.strength", scale: 0.12 }, { to: "eye light.strength", scale: 0.15 }] },
    // The stone goes with the chord.
    tints: { behaviour: "follows", on: "halo", in: { value: "harmony" }, moves: [{ to: "halo.fill.h", scale: 45 }] },
  },
  exposes: { properties: [], events: {} },
};

const SUNG: typeof HARMONY = { harmony: { ...HARMONY.harmony!, chords: SONG } };
export const CHOIR = {
  inputs: { ...DEFAULT_INPUTS, ...SUNG },
  entities: { choir: { definition: CHOIRED, racks: Object.keys(CHOIRED.racks!), position: { x: 0, y: 0 } } },
} satisfies SceneDefinition;
