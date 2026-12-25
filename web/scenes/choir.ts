// Choir: six singers by candlelight under a rose window (docs/voices-case-studies.md).
// They are one Singer, a component with its states and its voice
// (singer.ts), the scene's own, held six times by a layout that says by a formula
// where each stands and what its hue and its part are. Each knows only its own
// part and whether the nearest to it are singing. That is all there is; how a
// song starts, goes along them both ways, meets, dies out and comes round
// again is theirs.
//
//   quiet      until it is touched, or hears one beside it for a while
//   singing    its part, until it runs out of breath
//   breathing  a few seconds in which nothing makes it sing
//   all six    the window blazes, and its light comes down on them
//   left alone the soprano begins by herself
//
// A tap is one note of its part, a hold sings it for as long as it lasts, a
// drag across takes it up and down the chord, and up opens its mouth. Each has
// its part as a tune, and all go by the scene's beat, so whoever joins comes in
// where the song has got to; its harmony goes by it too, so a voice led anywhere
// is still in it. What is seen is what is heard: mouths,
// candles and panes go by the loudness of their voices.

import { soundNumber } from "../../src/library/index.ts";
import { shareRef, written, type ComponentUse, type EntityDefinition, type RackDefinition, type SceneDefinition } from "../../src/scene/index.ts";
import type { Harmony } from "../sources/harmony.ts";
import { DEFAULT_INPUTS, HARMONY } from "../vocabulary.ts";
import { colour, played, soundOf, TAPPED } from "./build.ts";
import { backdrop, everywhere } from "./pictured.ts";
import { SINGER } from "./singer.ts";

/** How fast the song goes, in beats a minute: a note a beat, a chord a bar, and round again after eight. */
const TEMPO = 75;

/** Back to front: by pairs from the middle, those further out nearer, and each as tall, and in the hue, its part has here. */
const SINGERS = ["alto", "soprano", "tenor", "mezzo", "bass", "baritone"] as const;
const COUNT = SINGERS.length;
/** The hue of each, and which of the window's panes are its. */
const HUES = [330, 25, 205, 78, 262, 160];
const PANE_OF = [2, 3, 1, 4, 0, 5];
/** What singer `i` sounds by the voice called so. */
const soundOfSinger = (i: number, voice: string) => soundOf(`singers ${i + 1} singer 1 body 1 ${voice}`);
/** The least that any of them is singing: how far on all are. */
const TOGETHER = written({ of: "copies", read: shareRef("singers (path)", "singing"), fold: "least" }, "singers");

/** The song's chords, in F: what a voice led out of its part is drawn to. */
const SONG: Harmony = {
  key: 53,
  beats: 4,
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
// Each voice lights its two panes of the window, one across from the other: as led, and more softly by itself.
SINGERS.forEach((name, i) => {
  for (const [voice, by] of [["led", 1], ["joined", 0.75]] as const) {
    racks[`${name} ${voice}, in the window`] = { behaviour: "follows", on: "window (path)", slots: `(i - ${PANE_OF[i]}) % 6 == 0`, in: { value: soundOfSinger(i, voice) }, moves: [{ to: "window › pane (each).fill.l", scale: 0.4 * by }, { to: "window › pane (each).fill.c", scale: 0.08 * by }, { to: "window › pane (each).scale", scale: 0.06 * by }] };
  }
});

const CHOIRED: EntityDefinition = {
  components: {
    ...components,
    // Rung as all six come to be singing.
    bell: played({ slots: { rest: { how: "Sparkle", spot: "hit" } }, bends: {} }, "eye", { level: 0, note: 77, wave: soundNumber("glass"), bright: 9000, space: 0.95, echo: 0.4, tempo: 0.28 }),
  },
  order: ["reach", "wall", "halo", "stones", "frame", "window", "petals", "tracery", "eye", "eye light", "floor", "pillars", "shafts", "pools", "warmth", "singers", "motes"],
  arrangements: {
    // Six of one Singer (singer.ts), told apart by which each is.
    singers: {
      count: COUNT,
      steps: [{ set: { row: "floor(i / 2)", side: "2 * (i % 2) - 1", x: "side * (33 + 62 * row)", y: "173 + 4.5 * row * (row + 1)", scale: "pick(i + 1, 0.94, 0.9, 1.02, 0.96, 1.1, 1.08, 1, 1)" } }],
      each: { singer: { use: "singer", knobs: { hue: `pick(i + 1, ${HUES.join(", ")}, 0, 0)`, part: "i", sway: "1.6 * side * (2 * (row % 2) - 1)", flicker: "0.9 + 0.13 * i" } } },
    },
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
  nodes: {},
  links: [],
  racks: {
    ...racks,
    // As far as all of them are singing.
    blazes: { behaviour: "follows", on: "window (path)", in: { value: TOGETHER }, moves: [
      { to: "shafts (path).opacity", scale: 1 }, { to: "pools (path).opacity", scale: 1 }, { to: "halo.strength", scale: 0.3 }, { to: "halo.spread", scale: 30 }, { to: "eye.fill.l", scale: 0.32 }, { to: "eye light.strength", scale: 0.35 },
      { to: "petals › petal (each).fill.l", scale: 0.36 }, { to: "tracery › rose (each).fill.l", scale: 0.4 }, { to: "window › pane (each).fill.l", scale: 0.12 }, { to: "warmth.strength", scale: 0.3 }, { to: "stones › stone (each).fill.l", scale: 0.05 },
      { to: "motes (path).rate", scale: 5 }, { to: "bell.level", scale: 0.22 }, { to: "singers › singer › body › joined (each).bright", scale: 2600 },
    ] },
    turns: { behaviour: "spins", on: "petals (path)", in: { speed: 0.006 }, moves: [{ to: "petals (path).angle", scale: 360 }] },
    glints: { behaviour: "follows", on: "eye", in: { value: soundOf("bell") }, moves: [{ to: "eye light.spread", scale: 50 }, { to: "eye.scale", scale: 0.25 }] },
    tapped: { ...TAPPED, on: "warmth", knobs: { rise: 0.05, fall: 1.2 }, moves: [{ to: "warmth.strength", scale: 0.12 }, { to: "eye light.strength", scale: 0.15 }] },
    // The rose keeps time: each bar, in the middle of the window.
    counts: { behaviour: "pulse", on: "eye", in: { beat: "onBar" }, knobs: { rise: 0.05, fall: 1.4 }, moves: [{ to: "eye.fill.l", scale: 0.12 }, { to: "eye light.strength", scale: 0.14 }] },
    // The stone goes with the chord.
    tints: { behaviour: "follows", on: "halo", in: { value: "harmony" }, moves: [{ to: "halo.fill.h", scale: 45 }] },
  },
  exposes: { properties: [], events: {} },
};

const SUNG: typeof HARMONY = { harmony: { ...HARMONY.harmony!, chords: SONG } };
export const CHOIR = {
  inputs: { ...DEFAULT_INPUTS, ...SUNG },
  beat: { bpm: TEMPO },
  components: { singer: SINGER },
  entities: { choir: { definition: CHOIRED, racks: Object.keys(CHOIRED.racks!), position: { x: 0, y: 0 } } },
} satisfies SceneDefinition;
