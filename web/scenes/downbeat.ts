// Downbeat: a scene that hears the rhythm it is played, and answers in bars
// (docs/downbeat.md). A wheel of sixteen, once round to a bar: what is tapped
// stands on it where in the bar it fell, higher taps larger and brighter, and
// the light that goes round it plays it back.
//
//   four, evenly    are the pace, and the first bar
//   a bar kept      the same rhythm again: energy. A kick, hats, a bass, a
//                   roll come in as it grows, and the beads round the wheel fill
//   left alone      it leaks, and all of that goes again
//   full            at the next bar all goes quiet and closes to a point
//   then a tap      is the drop, and the first beat of it
//   a hold          the sound goes under water, and the wheel closes
//
// The drop is of what was played. Its tune is the bar that was kept, over four
// chords, the fourth time backwards. Its beat is one of three: few taps make it
// heavy, taps off the beat broken, any other four on the floor. Kept up with, its
// second half is higher and fuller. Each drop is a step up from the last, and
// leaves its bar in the sky.
//
// Nothing is random, and no drop is written: the same playing is the same drop.
//
// What was played is the scene's to remember, a finger or a sound alike, each
// for what it was like (src/scene/bars.ts): a kick stands low and dark on the
// wheel, a hat high and pale. Whether it is a rhythm, how busy and how far off
// the beat it is are read of that. What is made of it is here: one entity, its
// rules lines of formulas (./lines.ts).

import { BEATS, chartRef, stepOf, type ArrangementRoot, type BehaviourUse, type Chart, type Condition, type ComponentUse, type EntityDefinition, type NodeDefinition, type SceneDefinition } from "../../src/scene/index.ts";
import { FINGER_FAR, soundNumber, type Sound } from "../../src/library/index.ts";
import { BAR_STEPS, DEFAULT_INPUTS, LAG } from "../vocabulary.ts";
import { chartBy, colour } from "./build.ts";
import { written } from "./lines.ts";
import { backdrop, everywhere } from "./pictured.ts";

// ---------------------------------------------------------------- the rules

/** The pace it opens at, for whoever sets none. */
const TEMPO = 108;
/** Steps in a bar, and beats. */
const STEPS = 16;
const BAR = 4;
/** How much a tap that keeps the rhythm is worth, the most a beat can add, and what a beat takes away, played and left alone. */
const [WORTH, MOST, LEAK, LEFT] = [0.07, 0.066, 0.02, 0.05];
/** Bars of a drop, and of what comes after. */
const [DROP, RELEASE] = [8, 4];
/** Beats of quiet before a tap is the drop, and how long it waits for one. */
const [BREATH, WAITS] = [3.8, 16];
/** Seconds at least from one lighting of the whole window to the next: never three in a second, however quick the pace (flashing harms from about there). */
const APART = 0.55;
/** The energy at which each comes in. */
const JOINS = { kick: 0.12, echo: 0.24, hats: 0.36, bass: 0.5, roll: 0.64 } as const;
const JOINED = Object.keys(JOINS) as (keyof typeof JOINS)[];

/** A pattern of a bar as one number, a bit for each step struck. */
const bits = (...steps: readonly number[]) => steps.reduce((sum, step) => sum + 2 ** step, 0);
/** What each kind of drop is struck by. */
const BEATEN = {
  floor: { kick: bits(0, 4, 8, 12), clap: bits(4, 12), hat: bits(2, 6, 10, 14), bass: bits(2, 3, 6, 7, 10, 11, 14, 15) },
  heavy: { kick: bits(0, 7, 10), clap: bits(8), hat: bits(0, 4, 8, 12, 14, 15), bass: bits(0, 3, 6, 10) },
  broken: { kick: bits(0, 3, 10), clap: bits(4, 12), hat: bits(0, 2, 5, 6, 8, 10, 13, 14), bass: bits(0, 3, 6, 10, 13) },
} as const;
type Part = keyof (typeof BEATEN)["floor"];
/** Whether `part` is struck on this step, in the kind of drop it is. */
const struck = (part: Part) => `floor((floorKind * ${BEATEN.floor[part]} + heavyKind * ${BEATEN.heavy[part]} + brokenKind * ${BEATEN.broken[part]}) / 2 ^ step) % 2`;
/** How high step `at` of the bar `of` was, 0 to 7. */
const digit = stepOf;
/** The pitch of digit `d`, over A: a scale of five that sits on all four chords. */
const pitch = (d: string) => `12 * floor((${d} - 1) / 5) + 3 * ((${d} - 1) % 5 == 1) + 5 * ((${d} - 1) % 5 == 2) + 7 * ((${d} - 1) % 5 == 3) + 10 * ((${d} - 1) % 5 == 4)`;

/** Its phases, as `phase` counts them. */
export const PHASES = { building: 0, breath: 1, drop: 2, release: 3 } as const;

const LINES: Record<string, string> = {
  // Beats a second, smoothed: the sound's clock puts the count right by a little as it goes, and it goes to another bar as it is set.
  dt: "since(1)",
  went: "beats - was(beats)",
  gone: "went * (abs(went) < 0.2)",
  clock: "was(clock) + gone",
  pace: `mix(was(pace, ${TEMPO / 60}), clamp(gone / max(dt, 0.001), 0.5, 3.4), 0.05 * (gone > 0))`,
  // Where in its bars it is, counted from a drop: a drop begins one, told to the scene's beat a step on.
  from: "keep(beats, was(fires))",
  at: "(beats - from) * unless(fires)",
  // Put back a little, no step comes twice.
  half: "mix(max(floor(at * 4), was(half, -1)), floor(at * 4), beatSet or fires)",
  ticks: "half != was(half, -1)",
  step: `half % ${STEPS}`,
  bar: `floor(half / ${STEPS})`,
  opens: "ticks and step == 0",

  // ---- What is played, a finger or a sound: the scene remembers it (src/scene/bars.ts).
  hits: "hit > 0.05",
  tap: "hits and not was(hits)",
  under: "note > 0.05",
  high: "keep(1 + round(6 * lastHigh), tap, 4)",
  // How near its step it was, 1 to 0, by ear.
  near: "clamp(1.4 - 1.5 * abs(offStep), 0, 1)",
  playing: "since(tap) < 2 / pace",
  // Whether it is a rhythm: a bar like the one before it. The four that set the pace are the first.
  whole: `(barHeard and barBusy >= ${2 / STEPS}) or beatSet`,
  kept: "keep(mix(barLike, 0.6, beatSet), barHeard or beatSet)",
  // The last bar that was one: what the drop is made of, and what is shown when nobody plays.
  motif: "keep(barHighs, whole)",
  taps: `keep(${STEPS} * barBusy, whole, 4)`,
  offBeats: `keep(${BAR} * barOff, whole)`,
  wheel: "mix(was(motif), barHighs, playing)",
  // Whoever keeps a rhythm is gone along with, as a band does.
  leads: "tap and not isBreath and was(kept) > 0.3",

  // ---- Energy: what keeps the rhythm adds, no faster than the bars can answer, and time takes.
  gain: `tap * building * ${WORTH} * near * (0.25 + 0.75 * was(kept))`,
  owed: "min(was(owed) + gain - was(paid), 0.2) * building",
  paid: `min(owed, ${MOST} * gone)`,
  leaks: `gone * mix(${LEFT}, ${LEAK}, playing)`,
  energy: `mix(clamp(was(energy) + paid - leaks * unless(was(ready)), 0, 1) * building + unless(building) * mix(1, was(energy) - 0.045 * gone, isRelease), 0.5, gives)`,
  ready: "(was(ready) or energy >= 0.999) and building",

  // ---- The phases: its states (`PHASE_STATES`) hold which it is, as it was a step ago, and what ends it is told here on its own step.
  into: "clock - was(entered)",
  closes: "building and ready and opens",
  armed: `isBreath and into > ${BREATH}`,
  fires: "armed and tap",
  gives: `isBreath and into > ${BREATH + WAITS} and not tap`,
  settles: `isDrop and into > ${DROP * BAR - 0.01}`,
  ends: `isRelease and into > ${RELEASE * BAR - 0.01}`,
  phase: "mix(mix(mix(mix(isBreath + 2 * isDrop + 3 * isRelease, 1, closes), 2, fires), 3, settles), 0, gives or ends)",
  entered: "keep(clock, phase != was(phase))",
  inBreath: "(isBreath and not fires and not gives) or closes",
  inDrop: "(isDrop and not settles) or fires",
  inRelease: "(isRelease and not ends) or settles",
  waiting: "inBreath and armed",
  moved: "phase != was(phase)",
  // Four taps set the pace once, and again after it has been left alone: played on, its bars would begin over.
  free: "(was(free, 1) and not beatSet) or since(tap) > 4",
  paces: "tap and free and building",
  // Given back to the scene for its beat: an entity must hear what a route gives it.
  givenBack: "paced + downs + led",

  // ---- What the drop is, from the bar it is of.
  brokenIs: "offBeats >= 2",
  heavyIs: "taps <= 3 and not brokenIs",
  brokenKind: "keep(brokenIs, fires)",
  heavyKind: "keep(heavyIs, fires)",
  floorKind: "1 - brokenKind - heavyKind",
  drops: "was(drops) + fires",
  // A tone up each time, three times.
  key: "keep(2 * min(was(drops), 3), fires)",
  along: "(was(along) + (tap and inDrop)) * unless(fires)",
  fuller: `inDrop and bar >= ${DROP / 2} and (along >= 6 or was(fuller))`,
  verse: "bar % 4",
  chord: "mix(0, (verse == 1) * -4 + (verse == 2) * 3 + (verse == 3) * -2, inDrop or inRelease) + key",
  // Its tune: the bar as it was played, and the fourth time backwards.
  reads: `mix(step, ${STEPS - 1} - step, verse == 3 and inDrop)`,
  sung: digit("motif", "reads"),
  heard: digit("wheel", "step"),
  turns: `bar == ${DROP - 1} and step >= 8 and inDrop`,

  // ---- What is struck, and how hard. What has joined is the state it builds in, and those before it.
  ...Object.fromEntries(JOINED.map((name, k) => [`has${name[0]!.toUpperCase()}${name.slice(1)}`, JOINED.slice(k).map((one) => `is_${one}`).join(" or ")])),
  loudest: "0.3 + 0.4 * energy",
  kicks: `ticks and ((building and step % 4 == 0) or (inDrop and ${struck("kick")} and not turns) or (inRelease and step == 0))`,
  kickHard: `mix(mix(0.22, loudest, hasKick or inRelease or ends or gives), 1, inDrop)`,
  rolling: `building and hasRoll and (step % 4 == 0 or (energy > 0.76 and step % 2 == 0) or energy > 0.9)`,
  claps: `ticks and (rolling or (inDrop and ${struck("clap")}) or turns)`,
  clapHard: "mix(0.25 + 0.6 * clamp((energy - 0.6) * 2.5, 0, 1), 1, inDrop) * mix(1, 0.4 + 0.075 * (step - 7), turns)",
  hats: `ticks and ((building and hasHats and step % 4 == 2) or (inDrop and (${struck("hat")} or fuller)))`,
  hatHard: "mix(0.7, 1, step % 4 == 2)",
  basses: `ticks and ((building and hasBass and step % 8 == 0) or (inDrop and ${struck("bass")} and not turns))`,
  sings: "ticks and inDrop and sung > 0",
  echoes: `ticks and ((building and hasEcho and heard > 0 and since(tap) > 0.09) or (inRelease and sung > 0) or (fuller and sung > 0))`,
  dropped: "fires",
  // Tapped in the breath, it only clicks.
  clicks: "tap and inBreath",
  plays: "tap and not clicks",
  tapHard: "(0.6 + 0.4 * near) * mix(0.75, 1, inDrop)",

  // ---- How high each is.
  touchNote: `57 + key + ${pitch("high")} + 12 * inDrop`,
  leadNote: `keep(57 + key + ${pitch("(sung + 2 * (verse == 1))")}, sings, 57)`,
  echoNote: `keep(69 + key + ${pitch("(mix(sung, heard, building))")}, echoes, 69)`,
  bassNote: "45 + chord - 12 * (chord > 3)",
  padNote: "57 + chord",
  riserUp: "clamp((energy - 0.4) / 0.6, 0, 1) * building",
  riserNote: "57 + key + 12 * riserUp",
  padUp: "0.52 * inDrop + 0.3 * inRelease + 0.12 * building * energy",

  // ---- What is seen of it.
  sweep: `(at * 4) % ${STEPS}`,
  shown: "mix(motif, wheel, building)",
  bangs: "kicks and inDrop",
  // What lights the whole window: a kick, or at a quick pace every other.
  lights: `bangs and was(unlit) >= ${APART}`,
  unlit: "(was(unlit, 9) + dt) * unless(lights)",
  // The outer wheels, a turn a bar when it drops; wound on by a step at each kick when it is broken.
  spun: "was(spun) + dt * min(pace, 2) * (3 + 16 * energy * energy * building + 9 * inDrop * (1 - brokenKind) + 4 * inRelease) + 22.5 * brokenKind * bangs",
  // Each drop's bar, the last three.
  third: "keep(was(second), fires)",
  second: "keep(was(latest), fires)",
  latest: "keep(motif, fires)",
  stands: "clamp(energy, 0, 1) * building + inBreath",
  heavyLook: "heavyKind * (inDrop or inRelease)",
  brokenLook: "brokenKind * (inDrop or inRelease)",
  tone: "drops % 4",
};
/**
 * What it is in, as the States view shows and changes it: its rules read these
 * and nothing else says it. Building, it is in one of six by its energy, each
 * with one sound more than the last.
 */
const PHASE_STATES: Chart = (() => {
  const so = (read: string): Condition => ({ read, test: ">", at: 0.1 });
  const levels = ["start", ...JOINED] as const;
  return chartBy({
    building: { at: [0, 0], goes: [{ to: "breath", when: [so("energy full at a bar")] }] },
    ...Object.fromEntries(levels.map((name, k) => {
      const [up, down] = [JOINED[k], JOINED[k - 1]];
      return [name, { at: [230 * (k < 3 ? k : 5 - k), k < 3 ? 0 : 130] as const, in: "building", goes: [
        ...(up === undefined ? [] : [{ to: up, when: [{ read: "energy", test: ">" as const, at: JOINS[up] }] }]),
        ...(down === undefined ? [] : [{ to: levels[k - 1]!, when: [{ read: "energy", test: "<" as const, at: JOINS[down] }] }]),
      ] }];
    })),
    breath: { at: [760, 0], goes: [{ to: "drop", when: [so("tap after a breath")] }, { to: "building", when: [so("left alone")] }] },
    drop: { at: [760, 240], goes: [{ to: "release", when: [so(`${DROP} bars`)] }] },
    release: { at: [230, 300], goes: [{ to: "building", when: [so(`${RELEASE} bars`)] }] },
  });
})();
/** What takes it from one to the next, by the names those arrows say. */
const SAID = { "energy full at a bar": "closes", "tap after a breath": "fires", "left alone": "gives", [`${DROP} bars`]: "settles", [`${RELEASE} bars`]: "ends" };
const READS = {
  beats: BEATS,
  building: chartRef("", "building"),
  isBreath: chartRef("", "breath"),
  isDrop: chartRef("", "drop"),
  isRelease: chartRef("", "release"),
  ...Object.fromEntries(JOINED.map((name) => [`is_${name}`, chartRef("", name)])),
};
const RULES: Record<string, NodeDefinition> = written({ ...LINES, ...SAID }, READS);

/** Of a step: a tap this soon after one, as it is heard, sounds with it, at once. */
const SOON = 0.3;
/** Taps that set no pace, before they are put on the scene's own. */
const TRIES = 8;
/**
 * What is otherwise in the scene that puts what is tapped on its beat
 * (DOWNBEAT_SNAPPED): the tap clicks at once, and its note and light wait for
 * the next step. What is judged (`near`, `barLike`) is still when the finger
 * landed.
 */
const SNAPS: Record<string, string> = {
  // The four that set the pace are the player's own, on no beat yet.
  tries: "(was(tries) + tap) * free",
  snaps: `not free or tries > ${TRIES}`,
  soon: `at * 4 - half < ${SOON} + lag * pace * 4`,
  sounds: "tap and not inBreath",
  waits: "(was(waits) or sounds) and not plays and not inBreath",
  // The drop's tap is never late.
  plays: "not inBreath and ((sounds and (fires or soon or not snaps)) or (was(waits) and ticks))",
  clicks: "tap and not fires",
  tapHard: `keep(${LINES.tapHard!}, tap)`,
  // Not with its own echo, which would come on the same step.
  echoes: LINES.echoes!.replace("since(tap) > 0.09", "since(tap) > 0.09 and since(plays) > 0.09"),
  acrossAt: `keep(tapAcross * ${FINGER_FAR}, tap)`,
  downAt: `keep(tapUp * ${-FINGER_FAR}, tap)`,
};

// ---------------------------------------------------------------- the picture

/** The wheels, the one that is played first. */
const WHEELS = [66, 104, 146, 194, 250] as const;
/** Round the first, how far the energy has come: as many beads, how far out. */
const [BEADS, ROUND] = [32, 178] as const;

/** The steps each wheel shows on a place: the first the bar as it is, the others laid over itself, so few taps make a flower. */
const FOLDS = [[0], [0, 8], [0, 6, 8, 14], [0, 6, 8, 14], [0, 6, 8, 14]] as const;
const folded = (k: number) => FOLDS[k]!.map((by) => digit("bar16", `(i + ${by}) % ${STEPS}`)).reduce((all, one) => `max(${all}, ${one})`);

const wheel = (k: number): ArrangementRoot => ({
  count: STEPS,
  parent: "stage",
  path: { opacity: k === 0 ? 1 : 0 },
  steps: [{ set: {
    d: folded(k),
    on: "min(d, 1)",
    // The light has just been here: later the farther out.
    behind: `(sweep16 - i - ${0.55 * k} + 32) % 16`,
    lit: "on * max(0, 1 - behind / 3) ^ 2",
    way: `tau * (i + ${k % 2 === 0 ? 0 : 0.5}) / count - tau / 4`,
    x: `${WHEELS[k]!} * cos(way)`,
    y: `${WHEELS[k]!} * sin(way)`,
    angle: `360 * i / count + ${k % 2 === 0 ? 0 : 11.25} + ${k % 2 === 0 ? 1 : -1} * (90 * heavyly + 52 * brokenly)`,
    tint: "75 * toned - 60 * heavyly + 130 * brokenly",
    wide: "0.25 * heavyly - 0.14 * brokenly",
  } }],
  each: { petal: { kind: "form", properties: {
    radius: `on * (${10 + 5 * k} + ${2.4 + 0.7 * k} * d) * (1 + 0.45 * lit + 0.35 * heavyly) + (1 - on) * 3`,
    alpha: k === 0 ? "0.45 + 0.55 * on" : "on",
    points: 2, pinch: 0.75, round: 0.75, stretch: "0.5 + wide",
    // Low is dark and deep, high is bright and pale.
    "fill.l": "0.52 + 0.045 * d + 0.18 * lit",
    "fill.c": "0.2 - 0.012 * d",
    "fill.h": `285 + 22 * d + ${14 * k} + tint`,
  } } },
});
/** The bar of a drop gone by, small, in the sky. */
const kept = (of: string, x: number): ArrangementRoot => ({
  count: STEPS,
  path: { x, y: -300 },
  steps: [{ set: { d: digit(of, "i"), way: "tau * i / count - tau / 4", x: "21 * cos(way)", y: "21 * sin(way)" } }],
  each: { dot: { kind: "disc", properties: { radius: "2 + 0.5 * d", opacity: "min(d, 1)", "fill.l": "0.6 + 0.045 * d", "fill.c": 0.15, "fill.h": "285 + 22 * d" } } },
});

const voice = (sound: Sound, strikes: readonly string[], note: number, rests: Readonly<Record<string, number>>): ComponentUse =>
  ({ kind: "voice", ...(strikes.length === 0 ? {} : { strikes }), properties: { level: { rest: 0 }, note: { rest: note }, wave: { rest: soundNumber(sound) }, ...Object.fromEntries(Object.entries(rests).map(([name, rest]) => [name, { rest }])) } });

const eased = (to: string, on: string, time: number, moves: BehaviourUse["moves"] = []): BehaviourUse => ({ behaviour: "eases", on, in: { to }, knobs: { time }, moves });
const pulsed = (beat: string, on: string, rise: number, fall: number, moves: BehaviourUse["moves"] = []): BehaviourUse => ({ behaviour: "pulse", on, in: { beat }, knobs: { rise, fall }, moves });
/** A value as it is, for the copies' formulas to read by the name of its rack. */
const told = (value: string): BehaviourUse => ({ behaviour: "follows", on: "core", in: { value }, moves: [] });
const outer = (property: string, scale: (k: number) => number) => WHEELS.slice(1).map((_, k) => ({ to: `wheel ${k + 1} (path).${property}`, scale: scale(k + 1) }));
const every = (property: string, scale: number) => WHEELS.map((_, k) => ({ to: `wheel ${k} (path).${property}`, scale }));

const HEARD: EntityDefinition = {
  components: {
    reach: everywhere,
    sky: backdrop(0.13, 0.05, 290),
    air: { kind: "glow", properties: { spread: { rest: 210 }, strength: { rest: 0.16 }, ...colour("fill", 0.5, 0.17, 300) } },
    flash: { kind: "glow", blend: "add", properties: { radius: { rest: 120 }, spread: { rest: 320 }, strength: { rest: 0 }, ...colour("fill", 0.85, 0.12, 60) } },
    stage: { kind: "pivot", properties: {} },
    halo: { kind: "glow", parent: "stage", properties: { radius: { rest: 20 }, spread: { rest: 20 }, strength: { rest: 0.35 }, ...colour("fill", 0.75, 0.18, 330) } },
    core: { kind: "disc", parent: "stage", properties: { radius: { rest: 24 }, ...colour("fill", 0.62, 0.2, 335) } },
    heart: { kind: "disc", parent: "core", properties: { radius: { rest: 11 }, ...colour("fill", 0.97, 0.05, 70) } },
    // It opens as a tap would be the drop.
    asks: { kind: "ring", parent: "stage", properties: { radius: { rest: 52 }, width: { rest: 4 }, alpha: { rest: 0 }, ...colour("fill", 0.98, 0.04, 80) } },
    // The light that goes round.
    head: { kind: "pivot", parent: "stage", properties: {} },
    light: { kind: "glow", parent: "head", properties: { spread: { rest: 13 }, strength: { rest: 1 }, y: { rest: -WHEELS[0] }, ...colour("fill", 0.97, 0.07, 80) } },

    // Held, as loud as their level; then what is struck.
    pad: voice("strings", [], 57, { bright: 1500, space: 0.5 }),
    fifth: voice("sawtooth", [], 64, { bright: 700, space: 0.4 }),
    riser: voice("noise", [], 57, { bright: 400, edge: 5 }),
    climbs: voice("sawtooth", [], 57, { bright: 500, wobble: 0.1 }),
    kick: voice("drum", ["kicked"], 36, { bright: 2600, strike: 1, ring: 0.5 }),
    boom: voice("drum", ["dropped"], 28, { bright: 1800, strike: 1, ring: 2, space: 0.5 }),
    crash: voice("noise", ["dropped"], 57, { bright: 8500, strike: 0.6, ring: 2.8, space: 0.4 }),
    clap: voice("noise", ["clapped"], 57, { bright: 3800, edge: 1.5, strike: 0.8, ring: 0.17, space: 0.25 }),
    hat: voice("shaker", ["ticked"], 74, { bright: 9000, strike: 0.36, ring: 0.09 }),
    bass: voice("sawtooth", ["bassed"], 45, { bright: 520, edge: 3, strike: 0.95, ring: 0.42 }),
    lead: voice("sawtooth", ["led"], 57, { bright: 3000, edge: 2.5, strike: 0.72, ring: 0.45, space: 0.25, echo: 0.2 }),
    over: voice("keys", ["led"], 64, { bright: 5000, strike: 0.75, ring: 0.6, space: 0.3 }),
    echo: voice("glass", ["echoed"], 69, { bright: 6000, strike: 0.42, ring: 0.9, space: 0.45, echo: 0.2 }),
    touch: voice("kalimba", ["played", "dropped"], 57, { bright: 7000, strike: 1, ring: 1, space: 0.25 }),
    click: voice("wood", ["clicked"], 50, { bright: 900, strike: 0.35, ring: 0.12 }),
  },
  order: ["reach", "sky", "air", "stars", "latest", "second", "third", "rays", "streaks", "flash", ...WHEELS.map((_, k) => `wheel ${WHEELS.length - 1 - k}`), "beads", "shocks", "halo", "core", "heart", "asks", "light", "sparks", "touched"],
  arrangements: {
    stars: { count: 40, steps: [{ set: { x: "900 * (hash(i + 1) - 0.5)", y: "860 * (hash(i + 60) - 0.5)" } }], each: { star: { kind: "disc", properties: { radius: "0.8 + 1.3 * hash(i + 9)", opacity: 0.6, "fill.l": 0.85, "fill.c": 0.06, "fill.h": 290 } } } },
    latest: kept("bar1", 0),
    second: kept("bar2", -72),
    third: kept("bar3", 72),
    rays: {
      count: 24,
      parent: "stage",
      steps: [{ set: { angle: "360 * i / count + 4 * hash(i)", way: "rad(angle)", x: "60 * cos(way)", y: "60 * sin(way)", tint: "75 * toned" } }],
      each: { ray: { kind: "line", properties: { length: "760", width: "2 + 16 * floods * hash(i + 3)", alpha: "min(0.7, 0.55 * floods * dropping + 0.9 * blast)", "fill.l": 0.75, "fill.c": 0.16, "fill.h": "300 + 90 * hash(i + 7) + tint" } } },
    },
    // Drawn in, more and quicker the more energy there is.
    streaks: {
      count: 36,
      parent: "stage",
      emits: { life: 0.8, rate: 0 },
      steps: [{ set: { way: "tau * hash(throw * 7 + 1)", out: "40 + (300 + 120 * hash(throw * 7 + 2)) * (1 - t) ^ 1.6", x: "out * cos(way)", y: "out * sin(way)", angle: "deg(way)" } }],
      each: { streak: { kind: "line", properties: { length: "18 + 46 * (1 - t)", width: 2.2, alpha: "0.75 * min(1, 5 * t)", "fill.l": 0.85, "fill.c": 0.12, "fill.h": "330 + 90 * hash(throw)" } } },
    },
    ...Object.fromEntries(WHEELS.map((_, k) => [`wheel ${k}`, wheel(k)])),
    beads: {
      count: BEADS,
      parent: "stage",
      steps: [{ set: { on: `clamp(full * ${BEADS} - i, 0, 1)`, way: "tau * i / count - tau / 4", x: `${ROUND} * cos(way)`, y: `${ROUND} * sin(way)` } }],
      each: { bead: { kind: "disc", properties: { radius: "(1.6 + 4.4 * on) * (1 + 0.5 * thumps * on)", opacity: "(0.3 + 0.7 * on) * (1 - dropping)", "fill.l": "0.45 + 0.45 * on", "fill.c": "0.05 + 0.13 * on", "fill.h": "330 + 110 * i / count" } } },
    },
    // Out from the middle at every kick of the drop.
    shocks: { count: 8, parent: "stage", emits: { life: 1.1, rate: 0, on: "floods * dropping" }, steps: [{ set: { tint: "75 * toned" } }], each: { shock: { kind: "ring", blend: "add", properties: { radius: "40 + 480 * sqrt(t)", width: "26 * (1 - t) ^ 2 + 0.5", alpha: "0.26 * (1 - t) ^ 1.5", "fill.l": 0.78, "fill.c": 0.16, "fill.h": "330 + 50 * (throw % 4) + tint" } } } },
    sparks: {
      count: 60,
      parent: "stage",
      emits: { life: 1.6, rate: 0 },
      steps: [{ set: { way: "tau * hash(throw * 7 + 1)", out: "60 + (170 + 240 * hash(throw * 7 + 2)) * (1 - (1 - t) ^ 2)", x: "out * cos(way + 0.5 * t)", y: "out * sin(way + 0.5 * t)" } }],
      each: { spark: { kind: "glow", blend: "add", properties: { spread: "5 + 6 * hash(throw * 7 + 3)", strength: "1 - t", "fill.l": 0.9, "fill.c": 0.14, "fill.h": "300 + 140 * hash(throw * 7 + 4)" } } },
    },
    // Where it is touched: as bright as it is high.
    touched: {
      count: 8,
      emits: { life: 0.7, rate: 0, on: "tap" },
      steps: [{ set: { x: "thrown(tap.x)", y: "thrown(tap.y)", up: "clamp(0.5 - thrown(tap.y) / 700, 0, 1)" } }],
      each: {
        glow: { kind: "glow", blend: "add", properties: { spread: "26 + 60 * sqrt(t)", strength: "0.95 * (1 - t) ^ 2", "fill.l": "0.5 + 0.35 * up", "fill.c": 0.17, "fill.h": "300 + 150 * up" } },
        ring: { kind: "ring", blend: "add", properties: { radius: "14 + 90 * sqrt(t)", width: "9 * (1 - t) + 0.5", alpha: "0.95 * (1 - t) ^ 1.5", "fill.l": "0.6 + 0.35 * up", "fill.c": 0.14, "fill.h": "300 + 150 * up" } },
      },
    },
  },
  properties: {},
  nodes: RULES,
  charts: { "": PHASE_STATES },
  links: [
    { from: "sweep", to: "head.angle", scale: 360 / STEPS },
    ...WHEELS.slice(1).map((_, k) => ({ from: "spun", to: `wheel ${k + 1} (path).angle`, scale: (k % 2 === 0 ? -1 : 1) * (1 - 0.18 * k) })),
    ...([["touchNote", "touch.note", 0], ["leadNote", "lead.note", 0], ["leadNote", "over.note", 12], ["echoNote", "echo.note", 0], ["bassNote", "bass.note", 0], ["padNote", "pad.note", 0], ["padNote", "fifth.note", 7], ["riserNote", "climbs.note", 0]] as const).map(([from, to, offset]) => ({ from, to, scale: 1, blend: "set" as const, offset })),
  ],
  racks: {
    bar16: told("shown"),
    sweep16: told("sweep"),
    bar1: told("latest"),
    bar2: told("second"),
    bar3: told("third"),
    toned: eased("tone", "core", 0.1),
    heavyly: eased("heavyLook", "core", 0.12),
    brokenly: eased("brokenLook", "core", 0.12),
    // Energy: the beads, and all of it winding in, warmer and quicker.
    full: eased("stands", "sky", 0.12, [
      ...outer("opacity", (k) => 0.98 - 0.09 * k), ...every("scale", -0.2),
      { to: "sky.fill.h", scale: 50 }, { to: "sky.fill.l", scale: 0.04 }, { to: "sky.fill.c", scale: 0.04 }, { to: "air.strength", scale: 0.35 }, { to: "air.fill.h", scale: 60 },
      { to: "streaks (path).rate", scale: 44 }, { to: "halo.spread", scale: 34 }, { to: "halo.strength", scale: 0.3 }, { to: "core.fill.h", scale: 60 }, { to: "core.fill.l", scale: 0.14 },
    ]),
    shivers: { behaviour: "tremble", on: "stage", in: { by: "riserUp" }, knobs: { period: 0.07 }, moves: [{ to: "stage.x", scale: 9 }] },
    rises: eased("riserUp", "riser", 0.15, [{ to: "riser.level", scale: 0.5 }, { to: "riser.bright", scale: 6500 }, { to: "climbs.level", scale: 0.42 }, { to: "climbs.bright", scale: 2600 }]),
    // The breath: all of it to a point, in the dark.
    breath: eased("inBreath", "stage", 0.14, [
      ...every("scale", -0.52), ...outer("opacity", () => -0.4), { to: "beads (path).scale", scale: -0.62 }, { to: "sky.fill.l", scale: -0.12 }, { to: "air.strength", scale: -0.4 },
      { to: "streaks (path).rate", scale: -44 }, { to: "core.radius", scale: -9 }, { to: "stars (path).opacity", scale: -0.8 }, { to: "climbs.level", scale: 0.12 }, { to: "climbs.note", scale: 12 },
    ]),
    asking: eased("waiting", "asks", 0.08, [{ to: "asks.alpha", scale: 0.95 }, { to: "core.fill.l", scale: 0.3 }, { to: "halo.strength", scale: 0.3 }]),
    beckons: { behaviour: "tremble", on: "asks", in: { by: "waiting" }, knobs: { period: 0.5 }, moves: [{ to: "asks.radius", scale: 22 }, { to: "core.scale", scale: 0.3 }] },
    // The drop: open, all at once, wider than the window.
    dropping: eased("inDrop", "stage", 0.045, [
      ...every("scale", 0.16), ...outer("opacity", () => 1), { to: "sky.fill.l", scale: 0.1 }, { to: "sky.fill.c", scale: 0.07 }, { to: "air.strength", scale: 0.45 }, { to: "air.spread", scale: 120 },
      { to: "sparks (path).rate", scale: 34 }, { to: "core.radius", scale: 14 }, { to: "halo.spread", scale: 40 }, { to: "halo.strength", scale: 0.1 },
    ]),
    blast: pulsed("dropped", "flash", 0.012, 1.1, [{ to: "flash.strength", scale: 0.75 }, { to: "stage.scale", scale: 0.5 }, { to: "sky.fill.l", scale: 0.35 }]),
    after: eased("inRelease", "stage", 0.9, [...outer("opacity", (k) => 0.75 - 0.12 * k), ...every("scale", 0.08), { to: "sky.fill.h", scale: -40 }, { to: "air.strength", scale: 0.2 }]),
    toneOf: eased("tone", "sky", 0.3, [{ to: "sky.fill.h", scale: 45 }, { to: "air.fill.h", scale: 60 }, { to: "core.fill.h", scale: 60 }]),
    // Struck.
    thumps: pulsed("kicks", "core", 0.012, 0.28, [{ to: "core.scale", scale: 0.22 }, { to: "halo.strength", scale: 0.25 }]),
    bang: pulsed("bangs", "stage", 0.012, 0.32, [{ to: "core.scale", scale: 0.35 }, { to: "pad.level", scale: -0.2 }, { to: "fifth.level", scale: -0.15 }]),
    floods: pulsed("lights", "flash", 0.012, 0.32, [{ to: "flash.strength", scale: 0.12 }, { to: "stage.scale", scale: 0.13 }]),
    snaps: pulsed("claps", "light", 0.008, 0.16, outer("scale", (k) => 0.02 * k)),
    answers: pulsed("plays", "heart", 0.008, 0.3, [{ to: "heart.scale", scale: 0.9 }, { to: "halo.spread", scale: 26 }]),
    // Sound that goes on.
    pads: eased("padUp", "pad", 0.12, [{ to: "pad.level", scale: 1 }, { to: "fifth.level", scale: 0.55 }]),
    fuller: eased("fuller", "lead", 0.2, [{ to: "lead.bright", scale: 3500 }, { to: "fifth.bright", scale: 1100 }, { to: "rays (path).scale", scale: 0.4 }]),
    under: { behaviour: "eases", on: "stage", in: { to: "under" }, knobs: { time: 0.16 }, moves: [
      { to: "stage.scale", scale: -0.32 }, { to: "sky.fill.l", scale: -0.05 }, { to: "stage.angle", scale: 40 }, { to: "halo.spread", scale: 40 },
      { to: "pad.bright", scale: -1200 }, { to: "fifth.bright", scale: -500 }, { to: "riser.bright", scale: -5500 }, { to: "climbs.bright", scale: -2300 }, { to: "kick.bright", scale: -2300 }, { to: "clap.bright", scale: -3400 },
      { to: "hat.bright", scale: -8200 }, { to: "bass.bright", scale: -340 }, { to: "lead.bright", scale: -2600 }, { to: "over.bright", scale: -4500 }, { to: "echo.bright", scale: -5300 },
    ] },
    leans: { behaviour: "followsFinger", on: "stage", in: { finger: "finger", x: "fingerAcross", y: "fingerUp" }, moves: [{ to: "stage.x", from: "across", scale: 0.12 }, { to: "stage.y", from: "up", scale: -0.12 }] },
  },
  exposes: {
    properties: [],
    events: {
      paces: { when: "paces" },
      leads: { when: "leads" },
      kicked: { when: "kicks", carry: { strength: "kickHard" } },
      clapped: { when: "claps", carry: { strength: "clapHard" } },
      ticked: { when: "hats", carry: { strength: "hatHard" } },
      bassed: { when: "basses" },
      led: { when: "sings" },
      echoed: { when: "echoes" },
      played: { when: "plays", carry: { strength: "tapHard" } },
      clicked: { when: "clicks" },
      dropped: { when: "dropped" },
      phase: { when: "moved", carry: { phase: "phase", broken: "brokenKind", heavy: "heavyKind" } },
    },
  },
};

const { touched: TOUCHED, ...REST } = HEARD.arrangements!;
/** The same, but for `SNAPS`: a small light under the finger at once, and the one there was as the note lands. */
const SNAPPED: EntityDefinition = {
  ...HEARD,
  nodes: written({ ...LINES, ...SAID, ...SNAPS }, READS),
  order: [...HEARD.order!, "landed"],
  arrangements: {
    ...REST,
    touched: {
      count: 8,
      emits: { life: 0.25, rate: 0, on: "tap" },
      steps: [{ set: { x: "thrown(tap.x)", y: "thrown(tap.y)" } }],
      each: { dot: { kind: "glow", blend: "add", properties: { spread: "14 + 14 * t", strength: "0.6 * (1 - t)", "fill.l": 0.85, "fill.c": 0.06, "fill.h": 300 } } },
    },
    landed: {
      ...TOUCHED!,
      emits: { life: 0.7, rate: 0, on: "lands" },
      steps: [{ set: { x: "thrown(landsAcross)", y: "thrown(landsDown)", up: "clamp(0.5 - thrown(landsDown) / 700, 0, 1)" } }],
    },
  },
  racks: { ...HEARD.racks!, lands: told("plays"), landsAcross: told("acrossAt"), landsDown: told("downAt") },
};

export const DOWNBEAT: SceneDefinition = {
  beat: { bpm: TEMPO, setBy: "paced", barBy: "downs", leansTo: "led" },
  inputs: {
    ...DEFAULT_INPUTS,
    hit: { ...DEFAULT_INPUTS.hit!, anywhere: true },
    note: { ...DEFAULT_INPUTS.note!, anywhere: true },
    ...BAR_STEPS,
    paced: { shape: "moment", meaning: "a tap that may set the pace", label: "sets the pace" },
    downs: { shape: "moment", meaning: "a drop, the first beat of a bar", label: "drops" },
    led: { shape: "moment", meaning: "a tap that keeps a rhythm", label: "leads" },
  },
  entities: { wheel: { definition: HEARD, racks: Object.keys(HEARD.racks!), position: { x: 0, y: 0 } } },
  routes: [{ from: "wheel", on: "leads", give: { to: "wheel", input: "led", value: 1 } }, { from: "wheel", on: "paces", give: { to: "wheel", input: "paced", value: 1 } }, { from: "wheel", on: "dropped", give: { to: "wheel", input: "downs", value: 1 } }],
};
/** Downbeat, with a tap's note and light put on the beat (docs/downbeat.md, "On the beat"): to compare, and either to become Downbeat or go. */
export const DOWNBEAT_SNAPPED: SceneDefinition = {
  ...DOWNBEAT,
  inputs: { ...DOWNBEAT.inputs, ...LAG },
  entities: { wheel: { definition: SNAPPED, racks: Object.keys(SNAPPED.racks!), position: { x: 0, y: 0 } } },
};
