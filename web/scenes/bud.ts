// Bud: a rhythm game, played by one finger anywhere (docs/rhythm-game.md). A
// small face asleep in a closed flower. A tap wakes it, and four beats later
// rings close in on it, one for each note of its tune: touched as a ring meets
// its rim, the note sounds and its petals open; missed, one folds. Each eight
// of its petals open is a harder part of the song, and the last is a storm.
//
//   a thin ring      a tap
//   a thick one      a hold, for as long as it is thick
//   a gold one       a tap worth three
//   in time          a third of a petal; a little off, less, and far off, little
//   nothing there    a slip, as a miss is: so not all of it can be tapped
//   ten in a row     it glows, until a slip: half as much again for each
//   all 32 petals    morning, and one star to three for how few the slips
//   none, and four missed    it falls asleep
//
// Each time it is won the song is quicker, and its stars stay in the sky. It
// is all one beat, added up by `CLOCK`. The rings, and the touches they are
// judged by, are read from one table (`SONG`) at two places: three beats ahead,
// where a ring sets out, and here.
//
// `flower` is all that is behind the rings: the sky, the ground, the petals.
// `face` is the game: its chart is the song's parts, and it tells the flower
// what to show by events.

import { chartRef, type ArrangementRoot, type Condition, type EntityDefinition, type NodeDefinition, type SceneDefinition } from "../../src/scene/index.ts";
import { soundNumber, type Sound } from "../../src/library/index.ts";
import { DEFAULT_INPUTS, LAG } from "../vocabulary.ts";
import { after, chartBy, colour, looks, TAPS } from "./build.ts";
import { backdrop, everywhere } from "./pictured.ts";
import { written } from "./lines.ts";

// ---------------------------------------------------------------- the song

const PARTS = ["hum", "skip", "dance", "storm"] as const;
type Part = (typeof PARTS)[number];
/** Beats a minute in each. */
const PACE: Readonly<Record<Part, number>> = { hum: 84, skip: 98, dance: 112, storm: 126 };
/** Petals to a part. */
const RING = 8;
const PETALS = RING * PARTS.length;
/** Half beats a ring takes to come. */
const LEAD = 6;
/** Half beats in what a part repeats. */
const LOOP = 32;
/** Beats before the first half beat of the song. */
const COUNT_IN = 4;

/** A note: which half beat, its pitch, and either how many beats it is held or that it is gold. */
type Note = readonly [at: number, note: number, more?: number | "gold"];
const SONG: Readonly<Record<Part, readonly Note[]>> = {
  hum: [
    [0, 60], [2, 64], [4, 67], [8, 69], [10, 67], [12, 64, 1.5],
    [16, 62], [18, 64], [20, 67], [24, 67], [26, 64], [28, 60, "gold"],
  ],
  skip: [
    [0, 67], [2, 69], [3, 67], [4, 64], [8, 67], [10, 69], [11, 72], [12, 69],
    [16, 72], [18, 69], [20, 67, 1], [24, 64], [25, 67], [26, 69], [28, 67, "gold"],
  ],
  dance: [
    [0, 72], [1, 69], [2, 67], [4, 69], [6, 72], [8, 74], [9, 72], [10, 69], [12, 67, 1],
    [16, 64], [18, 67], [19, 69], [20, 72], [22, 69], [24, 76, "gold"], [26, 74], [27, 72], [28, 69], [30, 67],
  ],
  storm: [
    [0, 69], [1, 69], [2, 72], [4, 69], [5, 69], [6, 74], [8, 69], [9, 69], [10, 76], [12, 74], [14, 72],
    [16, 76, 1.5], [20, 74], [21, 72], [22, 69], [24, 72], [26, 74], [28, 76, "gold"], [30, 79],
  ],
};
/** A note as one number, to be looked up at once: its pitch, 200 for each half beat it is held, 2000 if gold. */
const codeOf = ([, note, more]: Note) => note + (more === "gold" ? 2000 : more === undefined ? 0 : more * 2 * 200);
/** `id`: the code of the note at the half beat `at` of the song, 0 where there is none; `id Pitch`, `id Beats` and `id Gold` read it. */
const looked = (id: string, at: string): Record<string, NodeDefinition> => {
  const nodes: Record<string, NodeDefinition> = {};
  let sum: string | number = 0;
  PARTS.forEach((part, p) => SONG[part].forEach((note, k) => {
    const name = `${id} ${part} ${k}`;
    nodes[`${name} is`] = { op: "compare", a: at, test: "==", b: p * LOOP + note[0] };
    nodes[`${name} code`] = { op: "multiply", a: `${name} is`, b: codeOf(note) };
    nodes[name] = { op: "add", a: sum, b: `${name} code` };
    sum = name;
  }));
  return { ...nodes, [id]: { op: "add", a: sum, b: 0 }, ...written({
    [`${id}Gold`]: `${id} >= 2000`,
    [`${id}Plain`]: `${id} - 2000 * ${id}Gold`,
    [`${id}Beats`]: `floor(${id}Plain / 200) / 2`,
    [`${id}Pitch`]: `${id}Plain % 200`,
  }) };
};

// ---------------------------------------------------------------- the game

const state = (name: string) => chartRef("", name);
const STATES = Object.fromEntries([...PARTS, "asleep", "morning"].map((name) => [name, state(name)]));
const RULES: Record<string, NodeDefinition> = {
  ...written({
    // The clock: beats since the song began, a part's pace come to gradually, each morning seen making it quicker.
    dt: "since(1)",
    playing: "hum + skip + dance + storm",
    starts: "playing and not was(playing)",
    part: "skip + 2 * dance + 3 * storm",
    goal: `(${PACE.hum} + ${PACE.skip - PACE.hum} * skip + ${PACE.dance - PACE.hum} * dance + ${PACE.storm - PACE.hum} * storm) / 60 * (1 + 0.06 * min(mornings, 5))`,
    pace: `was(pace, ${PACE.hum / 60}) + clamp(goal - was(pace, ${PACE.hum / 60}), -0.4 * dt, 0.4 * dt)`,
    beat: `mix(was(beat) + dt * pace * (playing or morning), -${COUNT_IN}, starts)`,
    half: "floor(beat * 2)",
    ticks: "half != was(half) and (playing or morning)",
    // Where a ring sets out for. A part begins and ends only every four beats, so no ring is of one and judged by another.
    ahead: `half + ${LEAD}`,
    aheadPart: "keep(part, ticks and ahead % 16 == 0)",
    aheadAt: `aheadPart * ${LOOP} + ahead % ${LOOP}`,
    // The half beat a touch would be for, and how many seconds it is off it.
    // By ear: the beat as it is heard, a little after it is struck (`LAG`), which is where the rings are drawn too.
    now: "beat - lag * pace",
    here: "round(now * 2)",
    passes: "here != was(here)",
    herePart: "keep(aheadPart, passes and here % 16 == 0)",
    hereAt: `herePart * ${LOOP} + here % ${LOOP}`,
    off: "abs(now - here / 2) / pace",
  }, STATES),
  ...looked("comes", "aheadAt"),
  ...looked("wants", "hereAt"),
  ...written({
    cue: "ticks and playing and ahead >= 0 and comes > 0",
    cueDue: "ahead / 2",
    // What the finger does. Its tap is over a quarter of a second in, and its hold begins there.
    // A second finger's is heard as a step of nothing, then it (web/landings.ts), so a hold is let go only after two.
    hits: "hit > 0.05",
    tap: "hits and not was(hits)",
    touching: "max(hit, note) > 0.05",
    down: "touching or was(touching)",
    // Whether there is a ring here, and this touch is the first for it.
    there: "wants > 0 and here >= 0 and playing",
    good: "tap and there and was(taken, -99) != here",
    taken: "keep(here, good, -99)",
    perfect: "good and off < 0.05",
    wide: "good and off > 0.105",
    missed: "passes and was(there) and was(taken, -99) != was(here)",
    // A hold: kept to its end, or let go within a third of a beat of it.
    ends: "keep(here / 2 + wantsBeats, good, -99)",
    holding: "((good and wantsBeats > 0) or was(holding)) and down and now < ends",
    let: "was(holding) and not holding",
    held: "let and now >= ends - 0.34",
    dropped: "let and not held",
    stray: "tap and playing and here >= 0 and not there",
    slip: "missed or dropped or stray",
    // The last ring that got by, to be told to it.
    lost: "keep(mix(was(here), taken, dropped), missed or dropped, -99)",
    run: "(was(run) + (good and not wide) + held) * unless(slip or starts)",
    glowing: "run >= 10",
    slips: "(was(slips) + slip) * unless(starts)",
    missedOn: "(was(missedOn) + missed) * unless(good or starts)",
    gain: "(good * (0.22 + 0.08 * perfect - 0.12 * wide) * (1 + 2 * wantsGold) + 0.4 * held) * (1 + 0.5 * was(glowing))",
    loss: "0.5 * missed + 0.25 * stray",
    petals: `clamp(was(petals) + gain - loss, 0, ${PETALS}) * (playing or morning) * unless(starts)`,
    faint: "petals < 0.01 and missedOn >= 4",
    // Told to the flower: never 0, which would be nothing told.
    turned: "petals != was(petals)",
    petalsTold: `(petals + 0.5) / ${PETALS + 1}`,
    mood: "(part + 1) * playing + 5 * morning",
    moves: "mood != was(mood)",
    moodTold: "(mood + 1) / 7",
    // Morning: how many stars it was, each coming in its turn, and all there ever were.
    dawns: "morning and not was(morning)",
    stars: "keep(1 + (slips <= 10) + (slips <= 3), dawns)",
    mornings: "was(mornings) + dawns",
    earned: "was(earned) + dawns * stars",
    earnedTold: "min(earned, 12) / 12",
    light: "since(not morning) * morning",
    star1: "light > 1",
    star2: "light > 1.6 and stars > 1",
    star3: "light > 2.2 and stars > 2",
    shown: "star1 + star2 + star3",
    shines: "shown > was(shown)",
    // What sounds, and how high.
    plays: "good or (tap and morning)",
    tune: "keep(mix(wantsPitch, 72 + 2 * (floor(light * 3) % 3) + 3 * (floor(light * 2) % 2), morning), plays, 60)",
    rings: "perfect or held or shines",
    above: "mix(tune + 12, 76 + 4 * shown, morning)",
    chime: "good and glowing",
    kicks: "ticks and half % 2 == 0 and mood > 0",
    kickHard: "0.6 + 0.4 * (half % 8 == 0)",
    ticksOff: "ticks and mood > 1 and (half % 2 == 1 or mood == 4)",
    // Four chords of four beats: C, A minor, F, G.
    chord: "floor(half / 8) % 4",
    root: "keep(48 - 3 * (chord == 1) - 7 * (chord == 2) - 5 * (chord == 3), ticks)",
    basses: "ticks and mood > 1 and (half % 8 == 0 or half % 8 == 3 or half % 8 == 6)",
    padUp: "(mood > 0) * (0.24 + 0.08 * (mood > 2) + 0.1 * morning)",
    // How it feels: worried by slips, happier as its run grows.
    worry: "min(missedOn, 3) / 3",
    joy: "min(run, 10) / 10",
    bothered: "clamp(worry + 1.2 * oops.amount, 0, 1)",
    awake: "not asleep",
    trouble: "storm * (0.4 + 0.6 * worry)",
  }, STATES),
};

/** The rim the rings close on, and how far off one is for each beat it is away. */
const RIM = 80;
const FAR = 52;
const SEED = [0.84, 0.125, 82] as const;
const DARK = [0.24, 0.05, 40] as const;
const eye = (side: 1 | -1) => ({ kind: "disc", parent: "head", properties: { radius: { rest: 12.5 }, x: { rest: side * 22 }, y: { rest: -8 }, ...colour("fill", 0.99, 0.01, 90) } }) as const;
const pupil = (of: string) => ({ kind: "disc", parent: of, clip: "inside", properties: { radius: { rest: 7.5 }, y: { rest: 1 }, ...colour("fill", ...DARK) } }) as const;
const cheek = (side: 1 | -1) => ({ kind: "disc", parent: "head", properties: { radius: { rest: 9.5 }, tall: { rest: 0.7 }, x: { rest: side * 38 }, y: { rest: 10 }, opacity: { rest: 0.35 }, ...colour("fill", 0.72, 0.17, 25) } }) as const;
const both = (part: string, scale: number) => [{ to: `left ${part}`, scale }, { to: `right ${part}`, scale }];
const voice = (sound: Sound, strikes: readonly string[], note: number, rests: Readonly<Record<string, number>>) =>
  ({ kind: "voice", strikes, properties: { level: { rest: 0 }, note: { rest: note }, wave: { rest: soundNumber(sound) }, ...Object.fromEntries(Object.entries(rests).map(([name, rest]) => [name, { rest }])) } }) as const;
/** Goes after a value: what a node says, seen. */
const eased = (to: string, on: string, time: number, moves: Parameters<typeof looks>[3]) => ({ behaviour: "eases", on, in: { to }, knobs: { time }, moves }) as const;
const pulsed = (beat: string, on: string, rise: number, fall: number, moves: Parameters<typeof looks>[3]) => ({ behaviour: "pulse", on, in: { beat }, knobs: { rise, fall }, moves }) as const;

const when = (read: string, test: ">" | "<", at: number): Condition => ({ read, test, at });
const award = (k: number) => {
  const turn = ((k - 2) * 38 * Math.PI) / 180;
  const at = { x: { rest: Math.sin(turn) * 116 }, y: { rest: -Math.cos(turn) * 116 } };
  return { kind: "polygon", properties: { radius: { rest: k === 2 ? 34 : 28 }, sides: { rest: 5 }, star: { rest: 0.45 }, rounding: { rest: 4 }, ...at, angle: { rest: (k - 2) * 14 }, scale: { rest: 0 }, ...colour("fill", 0.9, 0.16, 92), strokeWidth: { rest: 3 }, ...colour("stroke", 0.55, 0.13, 60) } } as const;
};

const FACE: EntityDefinition = {
  components: {
    rim: { kind: "ring", properties: { radius: { rest: RIM }, width: { rest: 3 }, alpha: { rest: 0 }, ...colour("fill", 0.93, 0.05, 95) } },
    aura: { kind: "glow", properties: { radius: { rest: 56 }, spread: { rest: 22 }, strength: { rest: 0.08 }, ...colour("fill", 0.86, 0.15, 85) } },
    head: { kind: "disc", properties: { radius: { rest: 59 }, ...colour("fill", ...SEED), strokeWidth: { rest: 5 }, ...colour("stroke", 0.62, 0.13, 62) } },
    "left cheek": cheek(-1),
    "right cheek": cheek(1),
    "left eye": eye(-1),
    "right eye": eye(1),
    "left pupil": pupil("left eye"),
    "right pupil": pupil("right eye"),
    // A smile is a dark disc with a lip of its skin over it, as Pebble's is.
    mouth: { kind: "disc", parent: "head", properties: { radius: { rest: 10 }, y: { rest: 20 }, ...colour("fill", 0.32, 0.09, 25) } },
    lip: { kind: "disc", parent: "mouth", properties: { radius: { rest: 11.5 }, y: { rest: -5 }, ...colour("fill", ...SEED) } },
    "star 1": award(1),
    "star 2": award(2),
    "star 3": award(3),
    pad: voice("strings", [], 60, { bright: 1500, space: 0.6 }),
    hum: voice("choir", [], 60, { bright: 3200, space: 0.5 }),
    tune: voice("kalimba", ["sung"], 60, { bright: 7000, strike: 0.95, ring: 1.1, space: 0.3 }),
    high: voice("glass", ["rang"], 72, { bright: 8000, strike: 0.4, ring: 1.4, space: 0.5 }),
    glint: voice("harp", ["chimed"], 72, { bright: 6000, strike: 0.5, ring: 1, space: 0.4, echo: 0.3 }),
    kick: voice("drum", ["kicked"], 38, { bright: 2200, strike: 0.55, ring: 0.35 }),
    tick: voice("shaker", ["ticked"], 66, { bright: 7000, strike: 0.22, ring: 0.12 }),
    bass: voice("triangle", ["bassed"], 48, { bright: 700, strike: 0.5, ring: 0.5 }),
    thud: voice("wood", ["slipped"], 40, { bright: 900, strike: 0.55, ring: 0.2 }),
  },
  order: ["rim", "run", "aura", "burst", "waves", "sparks", "head", "left cheek", "right cheek", "left eye", "right eye", "mouth", "lip", "star 1", "star 2", "star 3"],
  arrangements: {
    // Ten beads on the rim, one lit for each touch in time since the last slip.
    run: {
      count: 10,
      steps: [{ use: "ring", knobs: { radius: RIM - 1.5 } }, { set: { on: "clamp(joyful * 10 - i, 0, 1)" } }],
      each: { bead: { kind: "disc", properties: { radius: "5.5 * on", "fill.l": 0.92, "fill.c": 0.15, "fill.h": 90 } } },
    },
    waves: { count: 5, emits: { life: 0.55, rate: 0, on: "sings" }, steps: [], each: { wave: { kind: "ring", properties: { radius: `${RIM} + 34 * sqrt(t)`, width: "9 * (1 - t) + 0.5", alpha: "0.6 * (1 - t) ^ 1.5", "fill.l": 0.95, "fill.c": 0.08, "fill.h": 95 } } } },
    // Thrown out by one just in time.
    burst: {
      count: 12,
      steps: [{ set: { x: `(${RIM + 85} - 75 * bursts) * cos(tau * i / count)`, y: `(${RIM + 85} - 75 * bursts) * sin(tau * i / count)`, angle: "360 * i / count + 90" } }],
      each: { spark: { kind: "form", properties: { radius: "15 * min(1, 1.6 * bursts)", points: 2, pinch: 0.7, round: 0.7, "fill.l": 0.96, "fill.c": 0.12, "fill.h": 95 } } },
    },
    sparks: {
      count: 36,
      emits: { life: 1.5, rate: 0 },
      steps: [{ set: { way: "tau * hash(throw * 7 + 1)", out: `${RIM} + (60 + 90 * hash(throw * 7 + 2)) * t`, x: "out * cos(way)", y: "out * sin(way) - 40 * t * t" } }],
      each: { spark: { kind: "glow", properties: { spread: "5 + 4 * hash(throw * 7 + 3)", strength: "0.95 * (1 - t)", "fill.l": 0.92, "fill.c": 0.15, "fill.h": "60 + 50 * hash(throw * 7 + 4)" } } },
    },
  },
  properties: {},
  nodes: RULES,
  charts: {
    // The parts of the song. Its petals say which it is in, and folding it falls back, some way under where it came in.
    "": chartBy({
      asleep: { at: [0, 0], comes: 1.2, goes: [{ to: "hum", when: [TAPS] }] },
      hum: { at: [260, 0], comes: 0.5, goes: [{ to: "skip", when: [when("petals", ">", RING - 0.01)] }, { to: "asleep", when: [when("faint", ">", 0.5)] }] },
      skip: { at: [260, 150], goes: [{ to: "dance", when: [when("petals", ">", 2 * RING - 0.01)] }, { to: "hum", when: [when("petals", "<", RING - 2.5)] }] },
      dance: { at: [260, 300], goes: [{ to: "storm", when: [when("petals", ">", 3 * RING - 0.01)] }, { to: "skip", when: [when("petals", "<", 2 * RING - 2.5)] }] },
      storm: { at: [260, 450], goes: [{ to: "morning", when: [when("petals", ">", PETALS - 0.01)] }, { to: "dance", when: [when("petals", "<", 3 * RING - 2.5)] }] },
      morning: { at: [0, 450], comes: 1.5, goes: [{ to: "hum", when: [after(6), TAPS], all: true }, { to: "asleep", when: [after(24)] }] },
    }),
  },
  links: [
    { from: "tune", to: "tune.note", scale: 1, blend: "set", offset: 0 },
    { from: "tune", to: "hum.note", scale: 1, blend: "set", offset: 0 },
    { from: "above", to: "high.note", scale: 1, blend: "set", offset: 0 },
    { from: "tune", to: "glint.note", scale: 1, blend: "set", offset: 0 },
    { from: "root", to: "bass.note", scale: 1, blend: "set", offset: 0 },
    { from: "root", to: "pad.note", scale: 1, blend: "set", offset: 0 },
  ],
  racks: {
    sings: pulsed("good", "aura", 0.01, 0.12, [{ to: "aura.strength", scale: 0.25 }]),
    bursts: pulsed("rings", "aura", 0.01, 0.4, []),
    nods: pulsed("kicks", "head", 0.05, 0.3, [{ to: "head.y", scale: 5 }, { to: "head.tall", scale: -0.05 }, { to: "head.stretch", scale: 0.03 }]),
    glad: pulsed("good", "head", 0.04, 0.3, [{ to: "head.scale", scale: 0.1 }, { to: "rim.width", scale: 4 }]),
    oops: pulsed("slip", "head", 0.03, 0.5, [{ to: "head.scale", scale: -0.09 }, { to: "rim.fill.l", scale: -0.35 }, { to: "rim.fill.c", scale: 0.12 }, { to: "rim.fill.h", scale: -70 }, { to: "pad.bright", scale: -900 }]),
    shakes: { behaviour: "tremble", on: "head", in: { by: "oops.amount" }, moves: [{ to: "head.x", scale: 16 }, { to: "rim.x", scale: 8 }] },
    joyful: eased("joy", "rim", 0.06, [...both("cheek.opacity", 0.55), { to: "mouth.radius", scale: 4 }, { to: "lip.y", scale: -3 }, { to: "head.fill.l", scale: 0.05 }, { to: "lip.fill.l", scale: 0.05 }]),
    glows: eased("glowing", "aura", 0.2, [{ to: "aura.strength", scale: 0.55 }, { to: "aura.spread", scale: 26 }, { to: "sparks (path).rate", scale: 22 }, ...both("eye.tall", -0.35), { to: "rim.width", scale: 2.5 }, { to: "rim.fill.c", scale: 0.1 }]),
    worries: eased("bothered", "mouth", 0.08, [{ to: "lip.y", scale: 10 }, ...both("eye.radius", 3), ...both("pupil.radius", -2.5), { to: "head.fill.h", scale: 25 }, { to: "lip.fill.h", scale: 25 }]),
    squeezed: eased("holding", "head", 0.15, [{ to: "head.scale", scale: 0.12 }, { to: "aura.strength", scale: 0.4 }, { to: "hum.level", scale: 0.5 }, ...both("eye.tall", -0.6)]),
    wakes: eased("awake", "rim", 0.25, [{ to: "rim.alpha", scale: 0.85 }]),
    braves: eased("trouble", "head", 0.4, [...both("eye.tall", -0.2), { to: "aura.fill.h", scale: -50 }]),
    sounds: eased("padUp", "pad", 0.5, [{ to: "pad.level", scale: 1 }]),
    asleep: looks("", "asleep", "head", [...both("eye.tall", -0.9), { to: "mouth.radius", scale: -5 }, { to: "head.fill.l", scale: -0.14 }, { to: "lip.fill.l", scale: -0.14 }, { to: "head.tall", scale: -0.06 }]),
    morning: looks("", "morning", "head", [...both("eye.tall", -0.45), ...both("cheek.opacity", 0.4), { to: "mouth.radius", scale: 5 }, { to: "lip.y", scale: -4 }, { to: "aura.strength", scale: 0.4 }, { to: "aura.spread", scale: 50 }, { to: "sparks (path).rate", scale: 20 }]),
    breathes: { behaviour: "breathes", on: "head", knobs: { period: 4 }, moves: [{ to: "head.tall", scale: 0.04 }] },
    ...Object.fromEntries([1, 2, 3].map((k) => [`star ${k} comes`, { behaviour: "swell", on: `star ${k}`, in: { hold: `star${k}` }, knobs: { build: 0.7, easing: "elasticOut", release: 0.4, springing: "easeOut" }, moves: [{ to: `star ${k}.scale`, scale: 1 }] }])),
  },
  exposes: {
    properties: [],
    events: {
      cue: { when: "cue", carry: { due: "cueDue", index: "ahead", beats: "comesBeats", gold: "comesGold", beat: "now", taken: "taken", lost: "lost" } },
      started: { when: "starts" },
      sung: { when: "plays" },
      rang: { when: "rings" },
      chimed: { when: "chime" },
      kicked: { when: "kicks", carry: { strength: "kickHard" } },
      ticked: { when: "ticksOff" },
      bassed: { when: "basses" },
      slipped: { when: "slip" },
      petals: { when: "turned", carry: { share: "petalsTold" } },
      mood: { when: "moves", carry: { mood: "moodTold" } },
      dawned: { when: "dawns", carry: { earned: "earnedTold" } },
    },
  },
};

// ---------------------------------------------------------------- a ring

/** An outline alone, with a dark one under it, to be seen on a night sky and on pale petals. */
const outline = (l: number, c: number, h: number) => ({ kind: "disc", properties: { radius: { rest: 0 }, fillAmount: { rest: 0 }, strokeWidth: { rest: 0.5 }, opacity: { rest: 0 }, ...colour("stroke", l, c, h) } }) as const;
const CUE: EntityDefinition = {
  components: {
    under: outline(0.2, 0.07, 285),
    // All of a hold, and where it ends: a stroke goes to 40 wide, a ring to 200.
    body: { kind: "ring", properties: { radius: { rest: 0 }, width: { rest: 0.5 }, alpha: { rest: 0 }, ...colour("fill", 0.6, 0.22, 330) } },
    end: outline(0.8, 0.16, 330),
    band: outline(0.95, 0.07, 200),
  },
  order: ["under", "body", "end", "band"],
  properties: {},
  nodes: written({
    left: "due - beat",
    long: "beats > 0",
    // A tap's is gone once taken; a hold's goes into the rim until it is spent.
    done: "taken == index or (was(done) and not wake)",
    failed: "lost == index or (was(failed) and not wake)",
    inner: `${RIM} + ${FAR} * left`,
    outer: `inner + ${FAR} * beats`,
    // Taken, what is inside the rim is gone.
    from: `mix(inner, max(inner, ${RIM}), done)`,
    size: "max(max(outer, from), 0)",
    line: "5 + 3 * gold",
    // Between where a hold begins and where it ends.
    thick: "max(size - from, 0) + line",
    spent: `done and outer <= ${RIM}`,
    comesIn: "clamp((3 - left) * 3, 0, 1)",
    goesOut: "clamp(1 - since(not failed) * 3, 0, 1) * clamp(1 - since(not (left < -0.4)) * 3, 0, 1) * clamp(1 - since(cleared == 0) * 4, 0, 1)",
    shows: "comesIn * goesOut * unless(spent)",
    showsBody: "0.3 * shows * long",
    showsEnd: "0.9 * shows * long",
    showsUnder: "0.6 * shows",
    first: "mix(size, from + line, long)",
    around: "first + 2.5",
    behind: "line + 5",
    hue: "130 * long - 108 * gold",
    paler: "-0.3 * failed - 0.06 * gold",
  }),
  links: [
    ...([["around", "under.radius"], ["behind", "under.strokeWidth"], ["showsUnder", "under.opacity"], ["size", "body.radius"], ["thick", "body.width"], ["showsBody", "body.alpha"], ["size", "end.radius"], ["line", "end.strokeWidth"], ["showsEnd", "end.opacity"], ["first", "band.radius"], ["line", "band.strokeWidth"], ["shows", "band.opacity"], ["hue", "band.stroke.h"], ["paler", "band.stroke.l"]] as const).map(([from, to]) => ({ from, to, scale: 1 })),
    { from: "gold", to: "band.stroke.c", scale: 0.11 },
  ],
  exposes: {
    properties: [],
    events: {},
    parameters: {
      due: { min: 0, max: 1e6 },
      index: { min: 0, max: 1e6 },
      beats: { min: 0, max: 8 },
      gold: { min: 0, max: 1 },
      beat: { min: -8, max: 1e6 },
      taken: { min: -100, max: 1e6 },
      lost: { min: -100, max: 1e6 },
      wake: { min: 0, max: 1 },
      cleared: { min: 0, max: 1 },
    },
  },
};

// ---------------------------------------------------------------- the flower

/** One part's eight petals: the innermost first to open. */
const petals = (k: number): ArrangementRoot => ({
  count: RING,
  parent: "bloom",
  steps: [{ set: {
    open: `clamp(opened - ${k * RING} - i, 0, 1)`,
    way: `tau * (i / count + ${k * 0.0625}) - tau / 4`,
    far: `${70 + 21 * k} - 14 * (1 - open)`,
    x: "far * cos(way)",
    y: "far * sin(way)",
    angle: "way * 360 / tau + 90",
    // Closed, a bud of it is there to be opened.
    scale: `0.3 + 0.7 * open + 0.05 * thumps`,
  } }],
  each: { petal: { kind: "form", properties: {
    radius: 45 + 2 * k, points: 2, pinch: 0.8, round: 0.8, stretch: 0.82,
    "fill.l": `0.36 + ${0.36 + 0.04 * k} * open`, "fill.c": `0.05 + ${[0.13, 0.14, 0.13, 0.12][k]} * open`, "fill.h": [355, 325, 30, 80][k]!,
    strokeWidth: 2, "stroke.l": `0.3 + ${0.24 + 0.04 * k} * open`, "stroke.c": 0.12, "stroke.h": [350, 315, 20, 60][k]!,
  } } },
});
const leaf = (side: 1 | -1) => ({ kind: "form", parent: "stem", properties: { radius: { rest: 44 }, points: { rest: 2 }, pinch: { rest: 0.7 }, round: { rest: 0.7 }, stretch: { rest: 0.55 }, x: { rest: side * 38 }, y: { rest: 215 }, angle: { rest: side * 62 }, ...colour("fill", 0.5, 0.12, 150) } }) as const;
const hill = (y: number, l: number): ArrangementRoot => ({ count: 7, steps: [{ set: { x: `300 * (i - 3) + 60 * hash(i + ${y})`, y: `${y} + 40 * hash(i + ${y + 9})` } }], each: { hill: { kind: "disc", properties: { radius: 300, stretch: 1.3, "fill.l": l, "fill.c": 0.05, "fill.h": 165 } } } });

const FLOWER: EntityDefinition = {
  components: {
    reach: everywhere,
    sky: backdrop(0.19, 0.06, 275),
    // Low down, where the morning comes from.
    sun: { kind: "glow", properties: { y: { rest: 330 }, spread: { rest: 190 }, strength: { rest: 0.1 }, ...colour("fill", 0.75, 0.14, 330) } },
    stem: { kind: "pivot", properties: {} },
    stalk: { kind: "free", parent: "stem", properties: { radius: { rest: 150 }, corners: { rest: 4 }, stretch: { rest: 0.05 }, tall: { rest: 1.4 }, y: { rest: 210 }, ...colour("fill", 0.44, 0.1, 150) } },
    "left leaf": leaf(-1),
    "right leaf": leaf(1),
    bloom: { kind: "pivot", properties: {} },
    shade: { kind: "disc", properties: { radius: { rest: 72 }, ...colour("fill", 0.26, 0.07, 330) } },
    flash: { kind: "glow", blend: "add", properties: { y: { rest: -360 }, radius: { rest: 80 }, spread: { rest: 260 }, strength: { rest: 0 }, ...colour("fill", 0.85, 0.08, 280) } },
    wind: { kind: "voice", properties: { level: { rest: 0 }, wave: { rest: soundNumber("rain") }, note: { rest: 57 }, bright: { rest: 3500 } } },
    birds: { kind: "voice", properties: { level: { rest: 0 }, wave: { rest: soundNumber("birds") }, note: { rest: 57 }, bright: { rest: 7000 } } },
  },
  order: ["reach", "sky", "stars", "earned", "sun", "flash", "far hills", "near hills", "stalk", "left leaf", "right leaf", "gold", "peach", "violet", "pink", "shade", "rain"],
  arrangements: {
    stars: { count: 44, steps: [{ set: { x: "900 * (hash(i + 1) - 0.5)", y: "-390 + 560 * hash(i + 60)" } }], each: { star: { kind: "disc", properties: { radius: "0.8 + 1.4 * hash(i + 9)", opacity: "0.75 * (1 - morn) * (1 - 0.8 * storms)", "fill.l": 0.93, "fill.c": 0.04, "fill.h": 250 } } } },
    // One for each star ever won, twelve at most, over the flower.
    earned: {
      count: 12,
      steps: [{ set: { way: "tau * (0.56 + 0.38 * (i + 0.5) / count)", far: "232 + 34 * (i % 2)", x: "0.66 * far * cos(way)", y: "far * sin(way) + 4", on: "clamp(kept * 12 - i, 0, 1)" } }],
      each: { star: { kind: "polygon", properties: { radius: "9 * on", sides: 5, star: 0.45, rounding: 1.5, angle: "20 * (hash(i) - 0.5)", "fill.l": 0.92, "fill.c": 0.15, "fill.h": 92 } } },
    },
    "far hills": hill(545, 0.15),
    "near hills": hill(590, 0.115),
    pink: petals(0),
    violet: petals(1),
    peach: petals(2),
    gold: petals(3),
    rain: {
      count: 44,
      emits: { life: 0.7, rate: 0 },
      steps: [{ set: { x: "760 * (hash(throw * 7 + 1) - 0.5) - 90 * t", y: "-420 + 900 * t + 80 * hash(throw * 7 + 2)" } }],
      each: { drop: { kind: "line", properties: { length: "26 + 20 * hash(throw * 7 + 3)", angle: 96, width: 1.6, alpha: "0.4 * min(1, 6 * (1 - t))", "fill.l": 0.8, "fill.c": 0.05, "fill.h": 250 } } },
    },
  },
  properties: {},
  nodes: written({
    petalsNow: `keep(${PETALS + 1} * petals - 0.5, petals > 0)`,
    moodNow: "round(keep(7 * mood - 1, mood > 0))",
    playingNow: "moodNow > 0",
    stormNow: "moodNow == 4",
    mornNow: "moodNow == 5",
    warmth: `petalsNow / ${PETALS}`,
    keptNow: "keep(stars, stars > 0)",
    strikes: "thump > 0.9 and stormNow",
  }),
  links: [],
  racks: {
    opened: eased("petalsNow", "bloom", 0.12, []),
    warms: eased("warmth", "sky", 0.8, [{ to: "sky.fill.l", scale: 0.1 }, { to: "sky.fill.c", scale: 0.03 }, { to: "sky.fill.h", scale: 40 }, { to: "sun.strength", scale: 0.3 }]),
    kept: eased("keptNow", "sky", 0.8, []),
    storms: eased("stormNow", "sky", 0.6, [{ to: "sky.fill.l", scale: -0.12 }, { to: "sky.fill.h", scale: -35 }, { to: "sun.strength", scale: -0.15 }, { to: "rain (path).rate", scale: 60 }, { to: "wind.level", scale: 0.35 }]),
    morn: eased("mornNow", "sky", 0.9, [{ to: "sky.fill.l", scale: 0.47 }, { to: "sky.fill.c", scale: 0.02 }, { to: "sky.fill.h", scale: -75 }, { to: "sun.strength", scale: 0.5 }, { to: "sun.y", scale: -130 }, { to: "sun.fill.l", scale: 0.18 }, { to: "sun.fill.h", scale: 120 }, { to: "birds.level", scale: 0.4 }, ...["far", "near"].flatMap((which) => [{ to: `${which} hills › hill (each).fill.l`, scale: 0.16 }, { to: `${which} hills › hill (each).fill.c`, scale: 0.05 }])]),
    flashes: pulsed("strikes", "flash", 0.02, 0.45, [{ to: "flash.strength", scale: 0.75 }, { to: "sky.fill.l", scale: 0.1 }]),
    thumps: pulsed("thump", "bloom", 0.04, 0.32, [{ to: "left leaf.angle", scale: -12 }, { to: "right leaf.angle", scale: 12 }]),
    sways: { behaviour: "breathes", on: "bloom", knobs: { period: 5 }, moves: [{ to: "bloom.angle", scale: 7 }, { to: "left leaf.y", scale: 4 }, { to: "right leaf.y", scale: -4 }] },
  },
  exposes: { properties: [], events: {} },
};

const give = (on: string, input: string, value: string) => ({ from: "face", on, give: { to: "flower", input, value } });
const told = (meaning: string, label: string) => ({ shape: "level", meaning, label }) as const;

export const BUD: SceneDefinition = {
  // Played anywhere: a touch on the sky is a touch on the face.
  inputs: {
    ...DEFAULT_INPUTS,
    hit: { ...DEFAULT_INPUTS.hit!, anywhere: true },
    note: { ...DEFAULT_INPUTS.note!, anywhere: true },
    ...LAG,
    petals: told("how many petals are open", "petals"),
    mood: told("which part of the song it is in", "part"),
    stars: told("how many stars were ever won", "stars"),
    thump: told("a beat of the song", "beat"),
  },
  entities: {
    flower: { definition: FLOWER, racks: Object.keys(FLOWER.racks!), position: { x: 0, y: -30 } },
    face: { definition: FACE, racks: Object.keys(FACE.racks!), position: { x: 0, y: -30 } },
  },
  templates: {
    cue: { definition: CUE, racks: [], position: { x: 0, y: 0 }, size: 18, life: 5 },
  },
  routes: [
    { from: "face", on: "cue", spawn: "cue", follows: ["beat", "taken", "lost"] },
    ...["dawned", "started"].map((on) => ({ from: "face", on, clear: "cue", over: 0.3 })),
    give("petals", "petals", "share"),
    give("mood", "mood", "mood"),
    give("dawned", "stars", "earned"),
    give("kicked", "thump", "strength"),
  ],
};
