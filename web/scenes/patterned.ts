// Ten scenes made of the library's moving layouts (docs/patterns.md), each of
// one or two of them and one rule that acts on what is in them. All are drawn
// alike (./grammar.ts), so what an outline, a fill and a colour say is the
// same in each.
//
//   scene       layout                     rule
//   nest        orbits in a droste         one that plays sets off those beside it
//   facets      a honeycomb in a mirror    the same, with some missing
//   negative    a droste and orbits        what overlaps cancels
//   sliced      strips of a droste         each strip sees it a little later
//   bouquet     orbits in orbits, thrown   everything by its age
//   rounds      rings, one bead on each    the beat, and which of them play
//   epicycle    orbits on orbits           two speeds, and what is left behind
//   standpoint  depth                      it is whole from one place only
//   maze        a grid                     each goes on to what the one beside it is
//   crystal     none: they find one        what each is, is how many it touches

import { BEATS, chartRef, shareRef, type Arrangement, type ArrangementRoot, type Chart, type ComponentUse, type EntityDefinition, type LibraryEntry, type Made, type SceneDefinition } from "../../src/scene/index.ts";
import { FINGER_FAR } from "../../src/library/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { after, chartBy, looks, TAPS } from "./build.ts";
import { came, crowd } from "./crowd.ts";
import { BONE, cell, ground, solid, THEIRS, waits, YOURS } from "./grammar.ts";
import { everywhere } from "./pictured.ts";
import { scaleOf, set, several, voice } from "./stimulus.ts";

export const made = (use: string, knobs: Readonly<Record<string, number | string>>, it?: Made): Made => ({ use, knobs, ...(it === undefined ? {} : { fill: { it } }) });
export const at = (made: Made): ArrangementRoot => made as ArrangementRoot;

/** What a scene calls its one component by: as those made in the editor are, so it is opened there as they are. */
export const PART = "part-1";
/** A straight stroke from the middle of its copy to its right, with no light round it, as the library's line has. */
export const bar = (long: string, thick: number, looks: object = {}): Made => ({ kind: "free", properties: { corners: 4, radius: `(${long}) / 11.3137`, stretch: 8, tall: `clamp(${8 * thick} / max(1, ${long}), 0.05, 20)`, x: `(${long}) / 2`, ...solid(), ...looks } });

/** Where a tap lands and whether it did, for every scene's rules: once, on the step it lands. */
export const TAP = {
  taps: "tap.lands > 0",
  // Higher up, a higher note, all of them of one scale.
  tapNote: `${scaleOf(`keep(clamp(round(6 - tap.y / 45), 0, 12), taps, 5)`)} - 12`,
} as const;
/** The two sounds of every one of them: what a touch began, and what one of them did in answer. */
const YOU = voice("harp", ["you"], 60, { level: 0, bright: 4600, strike: 0.5, ring: 1.4, space: 0.4 });
const THEM = voice("glass", ["them"], 72, { level: 0, bright: 5200, strike: 0.28, ring: 1.2, space: 0.6 });

interface Parts {
  readonly components?: Readonly<Record<string, ComponentUse>>;
  readonly arrangements: Readonly<Record<string, ArrangementRoot>>;
  /** Its rules, as lines (./lines.ts), and what they read by a word. */
  readonly lines?: Readonly<Record<string, string>>;
  readonly reads?: Readonly<Record<string, string>>;
  /** The line that says one of them answered, and the line of its note. */
  readonly answers?: string;
  readonly note?: string;
  readonly own?: Readonly<Record<string, LibraryEntry>>;
  readonly beat?: SceneDefinition["beat"];
  readonly more?: Partial<EntityDefinition>;
}
function sceneFrom(name: string, { components = {}, arrangements, lines = {}, reads = {}, answers, note, own, beat, more = {} }: Parts): SceneDefinition {
  const definition: EntityDefinition = {
    components: { reach: everywhere, ground, ...components, you: YOU, ...(answers === undefined ? {} : { them: THEM }) },
    order: ["reach", "ground", ...Object.keys(components), ...Object.keys(arrangements)],
    arrangements,
    properties: {},
    racks: {},
    ...more,
    rules: { ...TAP, ...lines },
    // What a line reads that is no word: a state of its copies, by the word it calls it.
    nodes: { ...more.nodes, ...Object.fromEntries(Object.entries(reads).map(([word, from]) => [word, { op: "add", a: from, b: 0 } as const])) },
    links: [set("tapNote", "you.note"), ...(note === undefined ? [] : [set(note, "them.note")]), ...(more.links ?? [])],
    exposes: { properties: [], events: { you: { when: "taps" }, ...(answers === undefined ? {} : { them: { when: answers } }) } },
  };
  return { inputs: DEFAULT_INPUTS, ...(own === undefined ? {} : { components: own }), ...(beat === undefined ? {} : { beat }), entities: { [name]: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } } };
}

/** How cells in the group `group` are heard as they answer: each by where in the pattern it is. */
function heard(group: string, count: number): Pick<Parts, "lines" | "reads" | "answers" | "note"> {
  const { lines, reads } = came({ group, count }, "theirs", 0.1);
  return { lines: { ...lines, theirNote: `${scaleOf("floor(12 * hash(floor(theirsWho / 3)))")}` }, reads, answers: "theirsCame", note: "theirNote" };
}

// ---------------------------------------------------------------- nest
//
// Rings of cells, one inside another without end. One touched plays, and those
// near it after it, so it goes round its ring and out along the spiral, and is
// carried toward you as it goes. Held, it is all gone into faster.
const NESTED = { rings: 6, cells: 9 };
export const NEST = sceneFrom("nest", {
  own: { [PART]: cell(3, { every: 0.16, beside: "near", rests: 1.6 }) },
  arrangements: { nest: at(made("droste", { many: NESTED.rings, size: 1500, ratio: 1.75, speed: 0.03, twist: 70, along: "0.25 * drives(hold)" }, made("orbits", { many: NESTED.cells, radius: 540, size: 330, speed: 0 }, { use: PART, knobs: { size: 80, line: 6 } }))) },
  ...heard("nest › [it] › [it]", NESTED.rings * NESTED.cells),
});

// ---------------------------------------------------------------- facets
//
// A honeycomb of cells, a third of them missing, in a ring of mirrors. A wave
// in it has to find its way round what is not there, and seen in the mirrors
// its way is an ornament. The mirrors turn, slowly: another each time.
const COMB = 127;
export const FACETS = sceneFrom("facets", {
  own: { [PART]: cell(3, { every: 0.13, lasts: 0.3, rests: 0.9 }) },
  arrangements: {
    facets: at(made("mirror", { folds: 6, size: 900, sweep: 2.5, turned: "150 * drives(hold)" }, {
      count: COMB,
      steps: [{ use: "hex", knobs: { gap: 54 } }, { set: { scale: "0.55 + 0.75 * hash(i + 3)", angle: "60 * floor(6 * hash(i))" } }],
      each: { it: { use: PART, knobs: { size: 30 }, where: "hash(i * 3 + 1) > 0.24" } as Made },
    })),
  },
  ...heard("facets › [it] › it", 97),
});

// ---------------------------------------------------------------- negative
//
// Discs, each of which turns over what is under it: light where it was dark.
// Two on one place cancel. What a finger lays down is orange, and so on what
// is light its opposite.
const flips = (colour: typeof BONE) => ({ kind: "disc", blend: "difference", properties: { ...solid(colour) } }) as const;
const flipping = (colour: typeof BONE, radius: number | string, more: object = {}) => ({ ...flips(colour), properties: { ...flips(colour).properties, radius, ...more } }) as unknown as Made;
export const NEGATIVE = sceneFrom("negative", {
  arrangements: {
    bands: at(made("droste", { many: 10, size: 1990, ratio: 1.45, speed: 0.045, fade: 1000, along: "0.1 * drives(hold)" }, flipping(BONE, 995))),
    // Each group is one picture, laid on as its discs are.
    moons: { ...at(made("orbits", { many: 5, radius: "150 + 50 * sin(time / 5) - 110 * swell(hold)", size: 150, speed: 0.035 }, flipping(BONE, 75))), path: { blend: "difference" } },
    finger: { count: 1, path: { blend: "difference" }, steps: [{ set: { x: "finger.x", y: "finger.y" } }], each: { it: flipping(YOURS, "105 * finger.on") } },
    // A ring goes out from a tap: one disc, and another in it that turns it back.
    thrown: { count: 2, path: { blend: "difference" }, steps: [{ set: { x: "tap.x", y: "tap.y", far: "620 * tap.ago - 90 * i" } }], each: { it: flipping(YOURS, "max(0, far) * (tap.ago < 1.6)") } },
  },
});

// ---------------------------------------------------------------- sliced
//
// Squares one in another, turning, seen through strips, each of which shows
// them as they were a moment before the strip above. So what turns is seen
// wound. Held it winds up; a tap knocks it aside, up and down from the finger.
const STRIPS = { many: 25, tall: 17, late: 0.04 };
const TURNING: LibraryEntry = {
  group: "component",
  label: "Turning",
  about: "squares one in another, as they are at a moment of their own",
  knobs: { phase: { default: 0, min: 0, max: 4, about: "how late it is" } },
  makes: {
    count: 1,
    steps: [{ set: {
      away: `abs((phase / ${STRIPS.late} - ${(STRIPS.many - 1) / 2}) * ${STRIPS.tall} - tap.y)`,
      since: "tap.ago - away / 420",
      knock: "(since > 0) * max(0, 1 - since / 0.9) ^ 2 * sin(since * 16)",
      x: "95 * knock + (finger.on * finger.x) * wave(clamp(0.5 - away / 900, 0, 0.5))",
      angle: "24 * time - phase * (90 + 200 * swell(hold))",
    } }],
    each: {
      squares: made("droste", { many: 6, size: 460, ratio: 1.45, speed: 0.07 }, { kind: "polygon", properties: { sides: 4, radius: 230, ...waits(20) } }),
      knocked: { kind: "polygon", properties: { sides: 4, radius: "26 + 60 * abs(knock)", ...solid(YOURS) } },
    },
  },
};
export const SLICED = sceneFrom("sliced", {
  own: { [PART]: TURNING },
  arrangements: { sliced: at(made("strips", { many: STRIPS.many, tall: STRIPS.tall, late: STRIPS.late, wide: 1000, slide: 0, speed: 0 }, { use: PART, fit: "own" })) },
});

// ---------------------------------------------------------------- bouquet
//
// Flowers that open, let go and are gone, wherever they come up. One put there
// by a touch is orange, and each of its petals ends as a flower of its own.
const petal = (size: number | string, looks: object): Made => ({ kind: "form", properties: { radius: size, points: 2, pinch: 0.8, round: 0.8, stretch: 0.8, ...looks } });
/** From 0 to 1 between two ages, slower as it gets there. */
const opens = (from: number, over: number) => `(1 - (1 - clamp((age - ${from}) / ${over}, 0, 1)) ^ 3)`;
export const BOUQUET = sceneFrom("bouquet", {
  arrangements: {
    wild: {
      count: 16, emits: { rate: 1.6, life: 9 },
      steps: [{ set: { x: "1100 * (hash(throw * 7 + 1) - 0.5)", y: "620 * (hash(throw * 7 + 2) - 0.5)", scale: "0.5 + 0.7 * hash(throw * 7 + 3)", angle: "360 * hash(throw)", opacity: "min(1, (1 - t) * 4)" } }],
      each: { flower: made("orbits", { many: 7, radius: `46 * ${opens(0, 3)} + 60 * max(0, t - 0.6)`, size: `2 + 50 * ${opens(0, 3)}`, speed: 0.015 }, petal(20, waits(2.2))) },
    },
    yours: {
      count: 12, emits: { life: 4, on: "tap + (hold > 0.4) * (fract(time * 2.5) < 0.5)" },
      steps: [{ set: { x: "thrown(tap.x + 230 * hold * (hash(throw * 5 + 1) - 0.5))", y: "thrown(tap.y + 230 * hold * (hash(throw * 5 + 2) - 0.5))", angle: "360 * hash(throw)", opacity: "min(1, (1 - t) * 4)" } }],
      each: {
        petals: {
          count: 6,
          steps: [{ set: { way: "tau * i / 6 + age * 0.12", far: `92 * ${opens(0, 0.9)}`, x: "far * cos(way)", y: "far * sin(way)", angle: "deg(way) + 90" } }],
          each: {
            petal: petal(`34 * ${opens(0, 0.5)} * (1 - ${opens(1, 0.7)})`, solid(YOURS)),
            ring: made("orbits", { many: 6, radius: `38 * ${opens(1, 0.9)}`, size: `30 * ${opens(1, 0.9)}`, speed: -0.06 }, petal(12, solid(THEIRS))),
          },
        },
      },
    },
  },
  lines: { bloomed: "since(taps) > 1", second: "bloomed and not was(bloomed, 1)", theirNote: "tapNote + 12" },
  answers: "second",
  note: "theirNote",
});

// ---------------------------------------------------------------- rounds
//
// Rings with a bead on each, the inmost going round sixteen times while the
// outmost goes round five. One that is filled is heard as it passes the top.
// They are together once in eight bars, and between fall into arms, two, three
// and four, by nothing but their speeds. A tap turns the ring it is on, on or
// off; held, all of them are on.
const RINGS = 12;
const ringOf = (i: string) => `(34 + 14.5 * ${i})`;
const lapsOf = (i: string) => `((16 - ${i}) / 32)`;
export const ROUNDS = sceneFrom("rounds", {
  beat: { bpm: 84 },
  arrangements: {
    rails: { count: RINGS, each: { rail: { kind: "disc", properties: { radius: ringOf("i"), ...waits(1), "stroke.l": 0.36 } } } },
    // From each bead to the next, so what they make together is seen.
    thread: {
      count: RINGS - 1,
      steps: [{ set: { a: `tau * beat * ${lapsOf("i")}`, b: `tau * beat * ${lapsOf("(i + 1)")}`, x: `${ringOf("i")} * sin(a)`, y: `0 - ${ringOf("i")} * cos(a)`, toX: `${ringOf("(i + 1)")} * sin(b) - x`, toY: `0 - ${ringOf("(i + 1)")} * cos(b) - y`, angle: "deg(atan2(toY, toX))" } }],
      each: { it: bar("sqrt(toX * toX + toY * toY)", 1.6, { "fill.l": 0.55 }) },
    },
    beads: { count: RINGS, steps: [{ set: { a: `tau * beat * ${lapsOf("i")}`, x: `${ringOf("i")} * sin(a)`, y: `0 - ${ringOf("i")} * cos(a)` } }], each: { bead: { kind: "disc", properties: { radius: 7.5, ...waits(2.2), fillAmount: 1 } } } },
    top: { count: 1, path: { y: -212 }, each: { mark: { kind: "polygon", properties: { sides: 3, radius: 8, angle: 180, ...solid() } } } },
  },
  lines: {
    tapFar: "sqrt(tap.x * tap.x + tap.y * tap.y)",
    all: "note > 0.6",
    ...Object.assign({}, ...several(RINGS, (k) => ({
      [`turned${k}`]: `taps and abs(tapFar - ${ringOf(String(k))}) < ${k === 0 ? 34 : k === RINGS - 1 ? 60 : 7.25}`,
      // 1 of its own, 2 by you.
      [`on${k}`]: `mix(was(on${k}, ${k % 3 === 0 ? 1 : 0}), 2 * (was(on${k}, ${k % 3 === 0 ? 1 : 0}) == 0), turned${k})`,
      [`lap${k}`]: `floor(beats * ${lapsOf(String(k))})`,
      [`rings${k}`]: `lap${k} != was(lap${k}, -1) and (on${k} > 0 or all)`,
      [`struck${k}`]: `max(was(struck${k}) * 0.97, rings${k})`,
      [`full${k}`]: `on${k} > 0 or all`,
      [`larger${k}`]: `1 + 0.9 * struck${k}`,
      // Orange, once you have turned it on.
      [`hue${k}`]: `mix(${BONE.h}, ${YOURS.h}, on${k} == 2)`,
      [`rich${k}`]: `mix(${BONE.c}, ${YOURS.c}, on${k} == 2)`,
      [`light${k}`]: `mix(${BONE.l}, ${YOURS.l}, on${k} == 2)`,
      // A bead that waits is the ground's colour, so its rail is not seen through it.
      [`fillLight${k}`]: `mix(0.16, light${k}, full${k})`,
      [`fillRich${k}`]: `mix(0.012, rich${k}, full${k})`,
      [`asked${k}`]: `max(was(asked${k}) * 0.985, turned${k})`,
      [`rail${k}`]: `0.34 + 0.5 * max(struck${k}, asked${k})`,
      [`railThick${k}`]: `1 + 5 * asked${k}`,
      [`railHue${k}`]: `mix(${BONE.h}, ${YOURS.h}, asked${k} > 0.02)`,
      [`railRich${k}`]: `mix(${BONE.c}, ${YOURS.c}, asked${k})`,
    }))),
  },
  reads: { beats: BEATS },
  more: {
    links: several(RINGS, (k) => {
      const bead = `beads ${k + 1} bead`;
      return [set(`larger${k}`, `${bead}.scale`), set(`hue${k}`, `${bead}.stroke.h`), set(`rich${k}`, `${bead}.stroke.c`), set(`light${k}`, `${bead}.stroke.l`), set(`hue${k}`, `${bead}.fill.h`), set(`fillRich${k}`, `${bead}.fill.c`), set(`fillLight${k}`, `${bead}.fill.l`), set(`rail${k}`, `rails ${k + 1} rail.stroke.l`), set(`railThick${k}`, `rails ${k + 1} rail.strokeWidth`), set(`railHue${k}`, `rails ${k + 1} rail.stroke.h`), set(`railRich${k}`, `rails ${k + 1} rail.stroke.c`)];
    }).flat(),
  },
});

// ---------------------------------------------------------------- epicycle
//
// Pens that go round a point that goes round. How often the one turns while
// the other does is all that says what is drawn: a tap goes on to the next,
// and on the way there it is no figure at all. Held, the arm is longer.
const PENS = 5;
const DOTS = 80;
const FIGURES = [-4, 2.5, -1.5, 6, -7, 3];
export const EPICYCLE = sceneFrom("epicycle", {
  arrangements: {
    arms: {
      count: 5,
      steps: [{ set: { way: "(t + carried) * tau", x: "104 * cos(way)", y: "104 * sin(way)", angle: "deg(way) + 90 + 360 * turned" } }],
      each: {
        wheel: { kind: "disc", properties: { radius: "arm", ...waits(1), "stroke.l": 0.42 } },
        arm: bar("arm", 1.6, { "fill.l": 0.55 }),
      },
    },
    // Where each pen has been, a dot at a time: thinner, the longer ago.
    drawn: {
      count: PENS * DOTS,
      steps: [{ set: {
        pen: `i % ${PENS}`, back: `floor(i / ${PENS}) / ${DOTS}`,
        way: `(pen / ${PENS} + carried - 0.42 * back) * tau`,
        // The arm is on the wheel, so it is turned with it, and by itself.
        lean: "way + tau * (0.25 + turned - 0.42 * back * ratio)",
        x: "104 * cos(way) + arm * cos(lean)", y: "104 * sin(way) + arm * sin(lean)",
      } }],
      each: { dot: { kind: "disc", properties: { radius: "5 * (1 - back) ^ 0.7", ...solid(), "fill.l": "mix(penLight, 0.3, back)", "fill.c": "penRich", "fill.h": "penHue" } } },
    },
  },
  lines: {
    dt: "since(1)",
    which: `(was(which) + taps) % ${FIGURES.length}`,
    wanted: FIGURES.map((ratio, k) => `${ratio} * (which == ${k})`).join(" + ").replace(/\+ -/g, "- "),
    ratio: `was(ratio, ${FIGURES[0]}) + (wanted - was(ratio, ${FIGURES[0]})) * 0.012`,
    carried: "was(carried) + dt * 0.11",
    turned: "was(turned) + dt * 0.11 * ratio",
    pressed: "was(pressed) + ((note > 0.05) - was(pressed)) * 0.02",
    arm: "44 + 7 * (which % 3) + 52 * pressed",
    // Orange on the way to what you asked for.
    going: "min(1, abs(wanted - ratio))",
    penHue: `mix(${BONE.h}, ${YOURS.h}, going)`,
    penRich: `mix(${BONE.c}, ${YOURS.c}, going)`,
    penLight: `mix(${BONE.l}, ${YOURS.l}, going)`,
    settled: "going < 0.3",
    arrives: "settled and not was(settled, 1)",
    theirNote: "tapNote + 7",
  },
  answers: "arrives",
  note: "theirNote",
});

// ---------------------------------------------------------------- standpoint
//
// The petals of one flower, some far, some close. From one place they are the
// flower; from any other they are bits. A drag goes to one side, and what is
// close goes by the faster. Found, it fills, and is broken up for another place.
const PETALS = 12;
const DEEP = { far: 3, middle: 2, close: 1 } as const;
const layer = (z: number): Made => ({
  count: PETALS / 3,
  fit: "own",
  steps: [{ set: { which: `i * 3 + ${z - 1}`, way: `tau * which / ${PETALS}`, out: "96 + 34 * (which % 2)", x: `${z} * out * cos(way) + placeX`, y: `${z} * out * sin(way) + placeY`, angle: "deg(way) + 90" } }],
  each: {
    petal: { kind: "form", properties: { radius: 40 * z, points: 2, pinch: 0.8, round: 0.8, stretch: 0.62, ...waits(2.4 * z), fillAmount: "whole", "fill.l": `mix(${BONE.l}, ${YOURS.l}, yours)`, "fill.c": `mix(${BONE.c}, ${YOURS.c}, yours)`, "fill.h": `mix(${BONE.h}, ${YOURS.h}, yours)`, "stroke.h": `mix(${BONE.h}, ${YOURS.h}, whole * yours)`, "stroke.c": `mix(${BONE.c}, ${YOURS.c}, whole * yours)`, "stroke.l": `mix(${BONE.l}, ${YOURS.l}, whole * yours)` } },
  },
} as Made);
export const STANDPOINT = sceneFrom("standpoint", {
  arrangements: {
    // Farther than any of it: hardly moves.
    sky: { count: 150, steps: [{ set: { x: "1500 * (hash(i) - 0.5) - standX / 9", y: "820 * (hash(i + 300) - 0.5) - standY / 9" } }], each: { star: { kind: "disc", properties: { radius: "0.7 + 1.3 * hash(i + 40)", ...solid(), "fill.l": 0.6 } } } },
    bits: { use: "depth", knobs: { side: "standX", up: "standY" }, fill: Object.fromEntries(Object.entries(DEEP).map(([name, z]) => [name, layer(z)])) },
  },
  lines: {
    clock: "was(clock) + since(1)",
    // Where it is whole from, another each time it is found.
    age: "since(was(moves))",
    foundTimes: "was(foundTimes) + was(moves)",
    wantX: "230 * sin(foundTimes * 2.4 + 0.9)",
    wantY: "150 * cos(foundTimes * 1.7 + 0.5)",
    placeX: "was(placeX, 180) + (wantX - was(placeX, 180)) * 0.03",
    placeY: "was(placeY, 131) + (wantY - was(placeY, 131)) * 0.03",
    down: "finger > 0",
    // By as much as the finger goes, from where it was; left alone, slowly about.
    fingerX: `keep(fingerAcross * ${FINGER_FAR}, down)`,
    fingerY: `keep(fingerUp * ${-FINGER_FAR}, down)`,
    moved: "down * was(down)",
    idle: "min(1, max(0, since(down) - 3) / 3)",
    goX: "was(goX) - moved * 1.6 * (fingerX - was(fingerX)) + idle * (190 * sin(clock / 5) - was(goX)) * 0.006",
    goY: "was(goY) - moved * 1.6 * (fingerY - was(fingerY)) + idle * (120 * sin(clock / 3.7) - was(goY)) * 0.006",
    offX: "goX - placeX",
    offY: "goY - placeY",
    off: "sqrt(offX * offX + offY * offY)",
    // Near enough, it is drawn the rest of the way.
    near: "off < 34 and age > 2",
    // Touched, for a moment it is seen from nearer the place: a hint of what it is.
    hint: "max(was(hint) * 0.988, max(taps, note > 0.3))",
    held: "(was(held) + near * since(1)) * near",
    moves: "held > 2.2",
    standX: "was(standX) + (mix(goX, placeX, max(near, 0.55 * hint)) - was(standX)) * 0.09",
    standY: "was(standY) + (mix(goY, placeY, max(near, 0.55 * hint)) - was(standY)) * 0.09",
    whole: "was(whole) + (near - was(whole)) * 0.06",
    isFound: "near and not was(near)",
    // Orange if you brought it there; it may come there by itself.
    used: "down or hit > 0.05 or note > 0.05",
    yours: "keep(since(used) < 3 and touched, isFound)",
    touched: "was(touched) or used",
    theirNote: `${scaleOf("foundTimes % 9")}`,
  },
  answers: "isFound",
  note: "theirNote",
});

// ---------------------------------------------------------------- maze
//
// A grid of strokes, each leaning one way or the other: a maze. There are
// three ways for all of them to lean (a maze, diamonds, waves), and each goes
// on to the next when the one beside it has. A tap starts it; tap again behind
// what is still going and they chase one another round.
const MAZE = { across: 9, down: 15, gap: 42 };
const MAZES = MAZE.across * MAZE.down;
const MAZED = "maze (path)";
const goesOn = (to: string) => ({ to, when: [TAPS, { of: "nearest" as const, read: chartRef(MAZED, to), test: ">" as const, at: 0.5, ago: 0.09 }] });
const LEANS: Chart = chartBy({
  // The group is the one box; what is in it, each copy is by itself.
  all: { at: [0, 0] },
  maze: { at: [0, 0], in: "all", comes: 0.42, goes: [goesOn("diamonds")] },
  diamonds: { at: [240, 0], in: "all", comes: 0.42, goes: [goesOn("waves")] },
  waves: { at: [120, 180], in: "all", comes: 0.42, goes: [goesOn("maze")] },
});
const mazed = came({ group: "maze", count: MAZES }, "diamonds", 0.1);
export const MAZE_SCENE = sceneFrom("maze", {
  arrangements: {
    maze: {
      count: MAZES,
      steps: [{ set: { column: `i % ${MAZE.across}`, row: `floor(i / ${MAZE.across})`, x: `(column - ${(MAZE.across - 1) / 2}) * ${MAZE.gap}`, y: `(row - ${(MAZE.down - 1) / 2}) * ${MAZE.gap}` } }],
      each: { stroke: { kind: "free", properties: { corners: 4, radius: 20, stretch: 2.05, tall: 0.3, rounding: 4, angle: 45, ...solid() } } },
    },
  },
  lines: {
    ...mazed.lines,
    theirNote: scaleOf("floor(10 * hash(diamondsWho))"),
    ...Object.assign({}, ...several(MAZES, (k) => {
      const [column, row] = [k % MAZE.across, Math.floor(k / MAZE.across)];
      const scattered = Math.abs(Math.sin(k * 127.1 + 11.7) * 43758.5) % 1 < 0.5 ? 1 : 0;
      return {
        [`lean${k}`]: `45 + 90 * (${scattered} * a${k} + ${(column + row) % 2} * b${k} + ${row % 2} * c${k})`,
        // Halfway between one and the next: blue, or orange where it was touched.
        [`mine${k}`]: `(since(taps and abs(tap.x - ${(column - (MAZE.across - 1) / 2) * MAZE.gap}) < 21 and abs(tap.y - ${(row - (MAZE.down - 1) / 2) * MAZE.gap}) < 21) < 0.7) * (since(taps) < 0.7)`,
        [`hue${k}`]: `mix(${BONE.h}, mix(${THEIRS.h}, ${YOURS.h}, mine${k}), going${k} > 0.02)`,
        [`going${k}`]: `4 * (a${k} * b${k} + b${k} * c${k} + c${k} * a${k})`,
        [`thick${k}`]: `0.3 + 0.35 * going${k}`,
        [`light${k}`]: `mix(${BONE.l}, ${THEIRS.l}, going${k})`,
        [`rich${k}`]: `mix(${BONE.c}, ${THEIRS.c}, going${k})`,
      };
    })),
  },
  reads: { ...mazed.reads, ...Object.fromEntries(several(MAZES, (k) => (["maze", "diamonds", "waves"] as const).map((state, s) => [`${"abc"[s]}${k}`, `~maze/${k + 1}/${shareRef(MAZED, state)}`] as const)).flat()) },
  answers: "diamondsCame",
  note: "theirNote",
  more: {
    charts: { [MAZED]: LEANS },
    links: several(MAZES, (k) => [set(`lean${k}`, `maze ${k + 1} stroke.angle`), set(`thick${k}`, `maze ${k + 1} stroke.tall`), set(`light${k}`, `maze ${k + 1} stroke.fill.l`), set(`rich${k}`, `maze ${k + 1} stroke.fill.c`), set(`hue${k}`, `maze ${k + 1} stroke.fill.h`)]).flat(),
  },
});

// ---------------------------------------------------------------- crystal
//
// Discs that draw one another in and will not overlap, so they pack. What each
// is, is how many it touches: alone an outline, in a row half filled, shut in
// on every side solid. A tap breaks them up; held, they gather there.
const CROWD = 44;
const CRYSTAL = "crystal (path)";
const DISC = "crystal › disc (each)";
const touches = (test: ">" | "<", at: number) => ({ read: "its touching", test, at });
const PACKS: Chart = chartBy({
  all: { at: [0, 0] },
  alone: { at: [0, 0], in: "all", comes: 0.5, goes: [{ to: "joined", when: [touches(">", 1.5)] }] },
  joined: { at: [240, 0], in: "all", comes: 0.35, goes: [{ to: "shut", when: [touches(">", 4.5), after(0.2)], all: true }, { to: "alone", when: [touches("<", 1.5), after(0.3)], all: true }] },
  shut: { at: [120, 180], in: "all", comes: 0.35, goes: [{ to: "joined", when: [touches("<", 3.5), after(0.3)], all: true }] },
});
const PACKING = crowd({
  group: "crystal", part: "disc", count: CROWD, room: [140, 250], states: ["shut"], feels: 2.4,
  pair: { force: "0.45 * min(1, max(0, 2.4 - gap)) - 110 * max(0, 1 - gap)" },
  each: {
    size: "17",
    toX: "hereX - was(px)", toY: "hereY - was(py)", away: "sqrt(toX * toX + toY * toY) + 12",
    blow: "struckBy * max(0, 1 - away / 340) * 80",
    pushX: "0 - was(px) / 300 + pressed * toX / 30 - blow * toX / away",
    pushY: "0 - was(py) / 420 + pressed * toY / 30 - blow * toY / away",
    more: "0.5",
    // Orange for as long as it is flung.
    flung: "max(was(flung) * 0.985, min(1, blow / 20))",
    hue: `mix(${BONE.h}, ${YOURS.h}, flung)`, rich: `mix(${BONE.c}, ${YOURS.c}, flung)`, light: `mix(${BONE.l}, ${YOURS.l}, flung)`,
    // Shut in, its line is the ground's, so it is told from those round it.
    edgeLight: "mix(light, 0.16, shut)", edgeRich: "mix(rich, 0.012, shut)",
  },
  sets: { radius: "size", "fill.h": "hue", "fill.c": "rich", "fill.l": "light", "stroke.h": "hue", "stroke.c": "edgeRich", "stroke.l": "edgeLight" },
  drag: 0.12,
});
const shut = came({ group: "crystal", count: CROWD }, "shut", 0.12);
export const CRYSTAL_SCENE = sceneFrom("crystal", {
  arrangements: { crystal: { count: CROWD, each: { disc: { kind: "disc", properties: { radius: 17, ...waits(2.2) } } } } },
  lines: {
    hereX: `keep(mix(tap.x, fingerAcross * ${FINGER_FAR}, finger > 0), taps or finger > 0)`,
    hereY: `keep(mix(tap.y, fingerUp * ${-FINGER_FAR}, finger > 0), taps or finger > 0)`,
    struckBy: "max(was(struckBy) * 0.94, taps)",
    pressed: "was(pressed) + ((note > 0.3) - was(pressed)) * 0.06",
    ...shut.lines,
    begun: "was(begun) + since(1)",
    packs: "shutCame and begun > 2",
    theirNote: scaleOf("floor(11 * hash(shutWho))"),
  },
  reads: shut.reads,
  answers: "packs",
  note: "theirNote",
  more: {
    charts: { [CRYSTAL]: PACKS },
    nodes: PACKING.nodes,
    links: PACKING.links,
    racks: { joined: looks(CRYSTAL, "joined", DISC, [{ to: `${DISC}.strokeWidth`, scale: 5.5 }]), shut: looks(CRYSTAL, "shut", DISC, [{ to: `${DISC}.fillAmount`, scale: 1 }]) },
  },
});
