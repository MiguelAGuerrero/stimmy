// One short piece of music, as lines of formulas (./lines.ts), and six scenes
// that each draw it another way (docs/visual-grammar.md). The piece is the same
// in all six, note for note, so what differs from one to the next is only how
// the music is seen.
//
//   beat   92 a minute, four to a bar
//   chord  two bars each, four of them: home, away, further, tense, and home
//   parts  ground, once a bar; middle, twice; lead, a figure of five notes said
//          three times and then changed once
//
// What a picture is given, each worked out once a step:
//
//   chord then go        which chord it is, the one after, and how far over it
//                        has gone: it goes in a chord's last beat, and is there
//                        on the bar line
//   hue tense            the chord's, on their way with it
//   groundHit            what is left of a part's last note, 1 at most
//   groundGo             how far on its way to its next, landing as it sounds
//   groundN              how many of its notes there have been, a bar always
//                        as many, on its way as the above
//   groundLands          1 on the step a note of it lands
//
// and the same of `middle` and `lead`. A touch sounds at once, a note of the
// chord of the moment, and is answered under the finger; what comes of it in
// the picture lands on the beat (`settled`: how far there it is).

import { BEATS, type Arrangement, type ArrangementRoot, type EntityDefinition, type SceneDefinition } from "../../src/scene/index.ts";
import { written } from "./lines.ts";
import { everywhere } from "./pictured.ts";
import { heardScene, HERE, set, STIMULUS, voice } from "./stimulus.ts";

const BAR = 4;
/** Each chord: its notes, from the lowest, its hue, and how tense it is. */
export const CHORDS = [
  { notes: [45, 57, 60, 64], hue: 262, tense: 0 },
  { notes: [41, 57, 60, 65], hue: 292, tense: 0.35 },
  { notes: [48, 55, 60, 64], hue: 225, tense: 0.5 },
  { notes: [40, 56, 59, 62], hue: 342, tense: 1 },
] as const;
export const PARTS = ["ground", "middle", "lead"] as const;
export type Part = (typeof PARTS)[number];
/** When each part's notes come in a bar, in beats, and how hard. */
type Landing = readonly [at: number, hard: number];
const GROUND: readonly Landing[] = [[0, 1]];
const MIDDLE: readonly Landing[] = [[0, 0.8], [2, 0.6]];
export const FIGURE: readonly Landing[] = [[0, 1], [0.75, 0.6], [1.5, 0.7], [2.5, 0.6], [3, 0.5]];
export const CHANGED: readonly Landing[] = [[0, 1], [0.5, 0.5], [1, 0.6], [1.5, 0.5], [2, 0.8], [2.5, 0.5], [3, 0.7], [3.5, 0.8]];
/** Which of the chord's notes each of the lead's is. */
export const TURNS = [1, 2, 3, 2, 1, 3, 2, 3] as const;
/** The hue of each part, from the chord's: neighbours of it. */
export const OFF: Readonly<Record<Part, number>> = { ground: -24, middle: 0, lead: 28 };
export const LIGHT: Readonly<Record<Part, number>> = { ground: 0.56, middle: 0.7, lead: 0.88 };
export const COLOUR: Readonly<Record<Part, number>> = { ground: 0.15, middle: 0.14, lead: 0.1 };
/** A part's colour, lit as `up` goes to 1. */
export const tint = (part: Part, up = "0") => ({ "fill.l": `min(0.97, ${LIGHT[part]} + 0.2 * ${up})`, "fill.c": COLOUR[part], "fill.h": `hue + ${OFF[part]}` });

/** `values[k]` where `which` is k. */
export const table = (which: string, values: readonly (number | string)[]): string => `(${values.map((value, k) => `(${value}) * (${which} == ${k})`).join(" + ")})`;
/** What each chord gives, on its way from one to the next. */
export const byChord = (values: readonly (number | string)[]): string => `mix(${table("chord", values)}, ${table("then", values)}, go)`;
/** From 0 to 1 as `x` does, easily. */
export const eased = (x: string): string => `(clamp(${x}, 0, 1) ^ 2 * (3 - 2 * clamp(${x}, 0, 1)))`;

/** What has been come to of `values`, one for each landing. */
const come = (landings: readonly Landing[], values: readonly number[]): string =>
  values.map((value, k) => (k === 0 ? `${value}` : `(${value - values[k - 1]!}) * (q >= ${landings[k]![0]})`)).join(" + ");
const both = (part: Part, of: (landings: readonly Landing[]) => string): string => (part === "lead" ? `mix(${of(FIGURE)}, ${of(CHANGED)}, changed)` : of(part === "ground" ? GROUND : MIDDLE));

/** How many of a part's notes a bar counts as. */
export const PER: Readonly<Record<Part, number>> = { ground: 1, middle: 2, lead: 4 };
function part(name: Part): Record<string, string> {
  const it = (what: string) => `${name}${what}`;
  return {
    [it("Last")]: `4 * bar + ${both(name, (all) => come(all, all.map(([at]) => at)))}`,
    [it("Next")]: `4 * bar + ${both(name, (all) => come(all, all.map((_, k) => all[k + 1]?.[0] ?? BAR)))}`,
    [it("Hard")]: both(name, (all) => come(all, all.map(([, hard]) => hard))),
    [it("Which")]: both(name, (all) => come(all, all.map((_, k) => k))),
    [it("Many")]: both(name, (all) => `${all.length}`),
    [it("Way")]: `min(0.6, 0.9 * (${it("Next")} - ${it("Last")}))`,
    [it("Go")]: eased(`(beat - ${it("Next")}) / ${it("Way")} + 1`),
    [it("Hit")]: `${it("Hard")} * 2.718 ^ (2.6 * (${it("Last")} - beat))`,
    [it("N")]: `${PER[name]} * (bar + (${it("Which")} + ${it("Go")}) / ${it("Many")})`,
    [it("Lands")]: `${it("Last")} > was(${it("Last")}, -1)`,
  };
}
const notes = (which: number) => table("chord", CHORDS.map((chord) => chord.notes[which]!));
/** The chord's note called `which`, 1 to 3. */
const noteOf = (which: string) => [1, 2, 3].map((k) => `(${which} == ${k}) * ${notes(k)}`).join(" + ");

export const SCORE: Readonly<Record<string, string>> = {
  bar: "floor(beat / 4)",
  q: "beat - 4 * bar",
  changed: "bar % 4 == 3",
  chord: "floor(bar / 2) % 4",
  then: "floor((bar + 1) / 2) % 4",
  go: eased("q - 3"),
  hue: byChord(CHORDS.map(({ hue }) => hue)),
  tense: byChord(CHORDS.map(({ tense }) => tense)),
  ...part("ground"),
  ...part("middle"),
  ...part("lead"),
  groundTone: notes(0),
  middleTone: noteOf("(1 + middleWhich)"),
  leadTone: `12 + ${noteOf("leadTurn")}`,
  leadTurn: TURNS.map((turn, k) => `${turn} * (leadWhich == ${k})`).join(" + "),
  // A touch: a note of the chord, by how high it is.
  tapBeat: "keep(beat, struck, -100)",
  sinceTap: "beat - tapBeat",
  settled: eased("(beat - tapBeat) / max(0.25, ceilTap - tapBeat)"),
  ceilTap: "keep(floor(beat + 1.25), struck)",
  step: "floor(high * 5.99)",
  tapTone: `12 + 12 * floor(step / 3) + ${noteOf("(1 + step % 3)")}`,
  tapHue: "hue + 40 * high - 10",
};
export const SCORE_READS: Readonly<Record<string, string>> = { beat: BEATS };

/** Under the finger, at once: a light while it is there, and a ring that goes out over a beat. */
export const TOUCHED: Arrangement = {
  count: 1,
  steps: [{ set: { gone: "min(1, sinceTap)", still: "touched * (1 - gone)" } }],
  each: {
    light: { kind: "glow", blend: "add", properties: { x: "hereX", y: "hereY", radius: 0, spread: "40 + 6 * leadHit", strength: "0.75 * max(pressed, still)", "fill.l": 0.86, "fill.c": 0.1, "fill.h": "tapHue" } },
    ring: { kind: "ring", blend: "add", properties: { x: "tapX", y: "tapY", radius: "10 + 60 * sqrt(gone)", width: "7 * (1 - gone) + 0.5", alpha: "0.9 * still", "fill.l": 0.92, "fill.c": 0.08, "fill.h": "tapHue" } },
  },
};
/** What is behind it, as wide as any window and in the chord's colour. */
export const BEHIND: Arrangement = {
  count: 1,
  each: { dark: { kind: "free", properties: { radius: 700, corners: 4, stretch: 5, tall: 1.4, "fill.l": "0.1 + 0.015 * tense", "fill.c": "0.035 + 0.02 * tense", "fill.h": "hue" } } },
};

export interface Picture {
  /** Lines of its own, over the score's. */
  readonly lines?: Readonly<Record<string, string>>;
  readonly reads?: Readonly<Record<string, string>>;
  /** Back to front. */
  readonly arrangements: Readonly<Record<string, ArrangementRoot>>;
  readonly components?: EntityDefinition["components"];
  readonly order?: readonly string[];
  readonly charts?: EntityDefinition["charts"];
  readonly nodes?: EntityDefinition["nodes"];
  readonly links?: EntityDefinition["links"];
  readonly racks?: EntityDefinition["racks"];
}
/** The piece, seen as `picture`. */
export function seen({ lines = {}, reads = {}, arrangements, components = {}, order, charts, nodes = {}, links = [], racks }: Picture): SceneDefinition {
  const definition: EntityDefinition = {
    components: {
      reach: everywhere,
      ...components,
      ground: voice("harp", ["ground lands"], 45, { bright: 1500, strike: 0.85, ring: 3, space: 0.3 }),
      under: voice("sine", ["ground lands"], 45, { bright: 900, strike: 0.5, ring: 2.4 }),
      middle: voice("keys", ["middle lands"], 57, { bright: 2200, strike: 0.42, ring: 1.8, space: 0.4 }),
      lead: voice("kalimba", ["lead lands"], 72, { bright: 5000, strike: 0.55, ring: 1, space: 0.45, echo: 0.2 }),
      touch: voice("glass", ["touched"], 72, { bright: 7000, strike: 0.7, ring: 1.6, space: 0.5 }),
      // Held, the chord itself.
      pad: voice("strings", [], 57, { bright: 1600, space: 0.5 }),
      fifth: voice("strings", [], 64, { bright: 1600, space: 0.5 }),
    },
    order: ["reach", "behind", ...(order ?? [...Object.keys(arrangements), ...Object.keys(components)]), "touched by"],
    arrangements: { behind: BEHIND, ...arrangements, "touched by": TOUCHED },
    properties: {},
    ...(charts === undefined ? {} : { charts }),
    nodes: { ...nodes, ...written({ ...STIMULUS, ...HERE, ...SCORE, padUp: "0.3 * pressed", padTone: notes(1), fifthTone: notes(3), ...lines }, { ...SCORE_READS, ...reads }) },
    links: [
      ...links,
      set("groundTone", "ground.note"), set("groundTone", "under.note"), set("middleTone", "middle.note"), set("leadTone", "lead.note"), set("tapTone", "touch.note"),
      set("padTone", "pad.note"), set("fifthTone", "fifth.note"), set("padUp", "pad.level"), set("padUp", "fifth.level"),
    ],
    ...(racks === undefined ? {} : { racks }),
    exposes: {
      properties: [],
      events: {
        "ground lands": { when: "groundLands", carry: { strength: "groundHard" } },
        "middle lands": { when: "middleLands", carry: { strength: "middleHard" } },
        "lead lands": { when: "leadLands", carry: { strength: "leadHard" } },
        touched: { when: "struck", carry: { strength: "hard" } },
      },
    },
  };
  return { beat: { bpm: 92, bar: BAR }, ...heardScene("piece", definition) };
}
