// The Singer: Choir's own component (choir.ts), with its states and its voice
// (docs/component-props-plan.md). By itself it is one singer; a layout holds
// as many as it likes, each told by a formula of which it is what its hue
// and its part are. What it does beside others is one rule, for
// whoever is nearest: hearing them sing for a while, it joins in.
//
//   quiet      until it is touched, or hears one near for a while; the one
//              with the highest part begins by itself, left alone
//   singing    its part, until it runs out of breath
//   breathing  a few seconds in which nothing near makes it sing

import { chartRef, SELF, shareRef, type BehaviourUse, type Chart, type Condition, type LibraryEntry, type RackDefinition } from "../../src/scene/index.ts";
import { soundNumber } from "../../src/library/index.ts";

/** The parts it knows, of one song: a MIDI note for each of its chords, or one for each of a chord's four beats. */
type Part = readonly (number | readonly [number, number, number, number])[];
const PARTS: readonly Part[] = [
  [60, 60, 62, 62, 60, 62, [65, 65, 64, 64], 60],
  [[69, 69, 70, 72], [72, 72, 67, 67], [69, 69, 74, 72], [70, 70, 69, 67], [69, 69, 72, 77], [77, 77, 74, 74], [72, 72, 70, 67], [69, 67, 65, 65]],
  [57, 55, 57, 58, 53, 58, [55, 55, 58, 58], 57],
  [65, 64, [65, 65, 69, 69], 65, [65, 65, 69, 69], [70, 70, 65, 65], 67, 65],
  [41, 40, 38, 46, 45, 46, [43, 43, 48, 48], 41],
  [48, 48, 53, 53, 48, 53, 48, 48],
];
const firstOf = ([first]: Part): number => (typeof first === "number" ? first : first![0]);
/** A part as a tune (web/sources/tune.ts), from its first note, the voice's own: a note held through a chord for as long as it is the same. */
const tuneOf = (part: Part) => ({
  beats: part.length * 4,
  scale: "Major",
  notes: part.flatMap((it, bar) => {
    const notes = typeof it === "number" ? [it, it, it, it] : it;
    const starts = [0, 1, 2, 3].filter((k) => k === 0 || notes[k] !== notes[k - 1]);
    return starts.map((k, i) => ({ at: bar * 4 + k, note: notes[k]! - firstOf(part), lasts: (starts[i + 1] ?? 4) - k, strength: 1 }));
  }),
});
const TUNES = PARTS.map(tuneOf);
const HEARS = ["hit", "note", "drag", "dragAcross", "dragUp", "dragSpeed"];

const body = `${SELF} › body (path)`;
const head = `${SELF} › body › head (path)`;
const of = (what: string) => `${SELF} › body › ${what} (each)`;
const mouth = `${SELF} › body › head › mouth (each)`;
const face = `${SELF} › body › head › face (each)`;
const sounding = (voice: string) => `level of voice ${of(voice)}`;

const isLed = (test: ">" | "<"): Condition => ({ read: sounding("led"), test, at: 0.08 });
const singing = chartRef(SELF, "singing");
const CHART: Chart = {
  states: { quiet: { name: "quiet", x: 0, y: 0 }, singing: { name: "singing", x: 260, y: 0 }, breathing: { name: "breathing", x: 130, y: 180 } },
  arrows: {
    joins: { from: "quiet", to: "singing", over: 1.4, when: [isLed(">"), { of: "nearest", read: singing, test: ">", at: 0.5, ago: 1.6 }] },
    begins: { from: "quiet", to: "singing", over: 1.4, all: true, when: [{ read: "time", test: ">", at: 13 }, { read: `${of("led")}.note`, test: ">", at: 66 }] },
    tires: { from: "singing", to: "breathing", over: 2.4, all: true, when: [{ read: "time", test: ">", at: 12.8 }, isLed("<")] },
    "is asked": { from: "breathing", to: "singing", over: 1.4, when: [isLed(">")] },
    rests: { from: "breathing", to: "quiet", over: 1.6, when: [{ read: "time", test: ">", at: 4 }] },
  },
};
const whileIn = (state: string, moves: BehaviourUse["moves"]): BehaviourUse => ({ behaviour: "follows", on: body, in: { value: shareRef(SELF, state) }, moves });
/** What each voice does to it: by a touch, and by itself, more softly. */
const seen = (voice: string, by: number): BehaviourUse => ({
  behaviour: "follows", on: body, in: { value: sounding(voice) },
  moves: [{ to: `${mouth}.tall`, scale: 1.5 * by }, { to: `${mouth}.radius`, scale: 2.8 * by }, { to: `${of("aura")}.strength`, scale: 0.4 * by }, { to: `${of("aura")}.spread`, scale: 16 * by }, { to: `${of("flame")}.scale`, scale: 0.35 * by }, { to: `${body}.scale`, scale: 0.06 * by }, { to: `${face}.fill.l`, scale: 0.08 * by }],
});
const RACKS: Readonly<Record<string, RackDefinition>> = {
  sings: whileIn("singing", [{ to: `${of("joined")}.level`, scale: 0.42 }, { to: `${head}.y`, scale: -4 }, { to: `${of("robe")}.fill.l`, scale: 0.12 }, { to: `${of("robe")}.fill.c`, scale: 0.03 }, { to: `${of("aura")}.strength`, scale: 0.1 }, { to: `${of("gleam")}.strength`, scale: 0.25 }]),
  "breathes in": whileIn("breathing", [{ to: `${head}.y`, scale: 4 }, { to: `${of("gleam")}.strength`, scale: -0.2 }]),
  "led, seen": seen("led", 1),
  "joined, seen": seen("joined", 0.75),
  // Higher, it lifts its head and leans.
  reaches: { behaviour: "eases", on: body, in: { to: `pitch of voice ${of("led")}` }, knobs: { time: 0.12 }, moves: [{ to: `${head}.angle`, scale: 12 }] },
  breathes: { behaviour: "breathes", on: body, knobs: { period: 6.4 }, moves: [{ to: `${of("joined")}.bright`, scale: 900 }] },
};

const colour = (l: number, c: number, h: number | string) => ({ "fill.l": l, "fill.c": c, "fill.h": h });
const eye = (x: number) => ({ kind: "disc", properties: { radius: 3.4, tall: 0.32, x, y: 0, ...colour(0.3, 0.05, 40) } });
const fold = (x: number, y: number, angle: number) => ({ kind: "form", clip: "inside" as const, properties: { radius: 52, points: 2, pinch: 0.7, round: 0.7, stretch: 0.3, angle, x, y: y - 45, ...colour(0.33, 0.1, "hue") } });
const voice = { note: `pick(part + 1, ${PARTS.map(firstOf).join(", ")}, 60, 60)`, part: "part", wave: soundNumber("choir") };

/** Stands on its feet: it leans, and grows, from there. */
export const SINGER: LibraryEntry = {
  group: "component",
  label: "Singer",
  about: "a singer in a robe, with a candle: touched, it sings, and it joins in with whoever is nearest",
  knobs: {
    hue: { default: 25, min: 0, max: 360, about: "the hue of its robe", wraps: true },
    part: { default: 1, min: 0, max: 5, whole: true, about: "which part of the song it sings" },
    sway: { default: 1.6, min: -8, max: 8, about: "how far it leans, and to which side" },
    flicker: { default: 1, min: 0.3, max: 3, about: "seconds for its candle to flicker once" },
  },
  makes: {
    count: 1,
    each: {
      body: {
        count: 1,
        steps: [{ set: { angle: "sway * wave(time / 6.4 + 0.25)" } }],
        each: {
          shade: { kind: "disc", properties: { radius: 34, tall: 0.2, y: 1, ...colour(0.07, 0.02, 285) } },
          aura: { kind: "glow", properties: { radius: 14, spread: 30, strength: 0, y: -112, ...colour(0.85, 0.12, "hue") } },
          robe: { kind: "free", properties: { radius: 50, corners: 4, stretch: 0.82, tall: 1.3, x2: 0.36, x3: -0.36, rounding: 13, y: -45, ...colour(0.4, 0.11, "hue") } },
          // Two folds, and light from the candle down its front.
          "left fold": fold(-15, 18, 7),
          "right fold": fold(17, 20, -7),
          lit: { kind: "glow", clip: "inside", properties: { spread: 24, strength: 0.35, y: -61, ...colour(0.8, 0.14, 65) } },
          candle: { kind: "free", properties: { radius: 7, corners: 4, stretch: 0.6, tall: 1.9, rounding: 2, y: -52, ...colour(0.88, 0.05, 85) } },
          sleeves: { kind: "disc", properties: { radius: 13, tall: 0.55, y: -43, ...colour(0.47, 0.12, "hue") } },
          flame: { kind: "form", properties: { radius: 7, points: 1, pinch: 0.5, round: 0.5, y: -69, tall: "1 + 0.12 * wave(time / flicker + 0.25)", ...colour(0.94, 0.12, 85) } },
          gleam: { kind: "glow", properties: { spread: "17 + 3 * wave(time / flicker + 0.25)", strength: 0.45, y: -69, ...colour(0.82, 0.15, 65) } },
          // Before the candle's light, not in it.
          head: {
            count: 1,
            path: { y: -104 },
            each: {
              hood: { kind: "form", properties: { radius: 25, points: 1, pinch: 3, round: 2, ...colour(0.33, 0.1, "hue") } },
              face: { kind: "disc", properties: { radius: 17, tall: 1.1, y: 3, ...colour(0.79, 0.065, 60) } },
              "left eye": eye(-6.5),
              "right eye": eye(6.5),
              mouth: { kind: "disc", properties: { radius: 2.6, tall: 0.4, y: 10, ...colour(0.27, 0.09, 20) } },
            },
          },
          // Sung by a touch: a note of it, its part for as long as it is held, and its end let ring.
          led: {
            kind: "voice",
            plays: {
              slots: { touch: { how: "Note", spot: "hit" }, hold: { how: "Tune", spot: "release" }, go: { how: "Note", spot: "release" } },
              bends: { across: [{ to: "pitch", amount: 0.5 }], up: [{ to: "brightness", amount: 0.35 }], strength: [{ to: "loudness", amount: 0.4 }] },
              tunes: TUNES,
            },
            hears: HEARS,
            properties: { ...voice, level: 0.7, bright: 5200, space: 0.75, wobble: 0.12, rate: 5.2 },
          },
          // Sung by itself: as loud as its state says.
          joined: { kind: "voice", plays: { slots: { rest: { how: "Tune", spot: "release" } }, bends: {}, tunes: TUNES }, hears: HEARS, properties: { ...voice, level: 0, bright: 2600, space: 0.85 } },
        },
      },
    },
  },
  racks: RACKS,
  charts: { [SELF]: CHART },
};
