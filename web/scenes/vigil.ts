// Vigil: three trials in turn, each a state with a background of its own and a
// pattern of its own, with a break between them. After the form of a shooting
// game's boss fight, where a phase is a named pattern to be sat through or
// broken; the shapes, the colours and the names are this scene's.
//
// The pattern is one rule: a volley of evenly spaced sparks leaves many times a
// second, and the turn from one volley to the next is itself a little more
// each time. While that turn is near a whole share of the spacing the sparks
// line up as arms; between, they scatter, and what is seen goes from wave to
// particle and back though nothing in it changes but one number. The turn is
// added up a volley at a time, not a second at a time, so it does not depend
// on when in a step a volley falls.
//
//   first    five orbs a volley, the turn always growing, over hexagons
//   second   eight leaves, each volley mirroring the last, over tumbling blocks
//   third    nine stars, quick and slow by turns and bending as they fly, over
//            hinged triangles
//   a break  what is in the air is swept away, nothing is thrown, and the ring
//            fills again
//   rest     after the third, then all of it again
//
//   a tap     a strike: an eighth off the ring, which time empties too
//   a hold    everything in the air slows, and what is thrown gathers behind it;
//             let go, and it all goes on
//   a drag    the caster goes with the finger, and throws from there
//
// Two entities, as what one throws is drawn just behind it: `ground` first,
// which hears the touches and passes them on, then `caster`, whose state
// machine (`trial`) is the whole of the fight. `ground` follows it by events.
// A volley is one instance of a template, not a spark each: its sparks share a
// life, a turn and a pace, kept as they were when it was thrown; how fast time
// goes for them (`flow`) they follow, and a break clears them.

import type { ArrangementRoot, EntityDefinition, Made, NodeDefinition, SceneDefinition, Step } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, every, HELD, played, TAPPED, whileIn } from "./build.ts";

/** Strikes that end a trial. */
const STRIKES = 8;
/** Seconds a trial lasts if it is not broken, and a break after it. */
const LASTS = 26;
const BREAK = 2.4;
const REST = 5;
/** How far the finger leads the caster, in pixels. */
const LED = 110;
const TRIALS = ["first", "second", "third"] as const;
type Trial = (typeof TRIALS)[number];
const HUES: Readonly<Record<Trial, number>> = { first: 215, second: 325, third: 60 };

/** One if all are so: flags multiplied. */
const and = (a: string, b: string) => ({ op: "multiply", a, b }) as const;

// ---------------------------------------------------------------- the ground

/** Darker the farther out, to nothing: the background has no edge. `far` is where it ends. */
const dimmed = (l: number, far: number) => `${l} * max(0, 1 - (x * x + y * y) / ${far * far})`;
const tiling = (count: number, gap: number, each: Readonly<Record<string, Made>>, steps: readonly Step[] = []): ArrangementRoot => ({
  count,
  path: { opacity: 0 },
  steps: [{ use: "hex", knobs: { gap } }, ...steps],
  each,
});
const waved = (group: ArrangementRoot): ArrangementRoot => ({
  ...group,
  reach: { hit: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.9 }] } } },
});
const HEX = 72;
const BLOCK = 98;
const HINGE = 96;
/** A block's three faces, each a rhombus from the middle of its hexagon out to a corner. */
const face = (turn: number, l: number, h: number): Made => ({
  kind: "polygon",
  properties: {
    sides: 4, radius: BLOCK / 2 - 0.8, stretch: 1 / Math.sqrt(3), angle: turn,
    x: (BLOCK / Math.sqrt(3) / 2) * Math.cos((turn * Math.PI) / 180), y: (BLOCK / Math.sqrt(3) / 2) * Math.sin((turn * Math.PI) / 180),
    "fill.l": `lit * ${l}`, "fill.c": 0.09, "fill.h": h,
  },
});
const triangle = (up: 1 | -1, l: number, h: number): Made => ({
  kind: "polygon",
  properties: {
    sides: 3, radius: HINGE / Math.sqrt(3) - 1, x: HINGE / 2, y: (-up * HINGE) / Math.sqrt(12), angle: up === 1 ? 0 : 180,
    "fill.l": `lit * ${l}`, "fill.c": 0.09, "fill.h": h,
  },
});

const shows = (state: string, tiles: string, hue: number, moves: Parameters<typeof whileIn>[4] = []) =>
  // A little past 1, so that it comes to be all there, and costs no picture of its own.
  whileIn("scenery", state, "aura", 0.45, [{ to: `${tiles} (path).opacity`, scale: 1.02 }, { to: `${tiles} (path).scale`, scale: 0.35 }, { to: "aura.fill.h", scale: hue }, { to: "aura.strength", scale: 0.12 }, ...moves]);

const GROUND: EntityDefinition = {
  components: {
    aura: { kind: "glow", properties: { spread: { rest: 170 }, strength: { rest: 0.12 }, ...colour("fill", 0.55, 0.15, 0) } },
    voice: played({ slots: { rest: { how: "Breathe", spot: "release" }, touch: { how: "Once", spot: "attack" }, hold: { how: "Sparkle", spot: "release" }, go: { how: "Once", spot: "release" } }, bends: { across: [{ to: "pitch", amount: 0.3 }] } }, undefined, { level: 0.35, note: 50, wave: 1, bright: 2600 }),
  },
  order: ["hexagons", "blocks", "hinges", "aura"],
  arrangements: {},
  properties: {},
  nodes: {
    // What a touch is, passed on: this is what a finger lands on.
    landed: { preset: "gate", input: "hit" },
    held: { preset: "gate", input: "note", threshold: 0.05 },
    // An event carries a node's value, never an input's.
    across: { op: "add", a: "dragAcross", b: 0 },
    up: { op: "add", a: "dragUp", b: 0 },
    "across was": { op: "previous", x: "across" },
    "up was": { op: "previous", x: "up" },
    "went across": { op: "compare", a: "across", test: "!=", b: "across was" },
    "went up": { op: "compare", a: "up", test: "!=", b: "up was" },
    led: { op: "add", a: "went across", b: "went up" },
    // Which background, as the caster says.
    scenery: {
      initial: "first",
      states: Object.fromEntries(["none", ...TRIALS].map((state) => [state, { phase: { phase: "hold", value: 0 }, on: Object.fromEntries(["none", ...TRIALS].filter((to) => to !== state).map((to) => [`to ${to}`, to])) }])),
    },
  },
  links: [],
  racks: {
    first: shows("first", "hexagons", HUES.first),
    second: shows("second", "blocks", HUES.second, [{ to: "voice.note", scale: 3 }]),
    third: shows("third", "hinges", HUES.third, [{ to: "voice.note", scale: 7 }, { to: "voice.bright", scale: 1800 }]),
    drifts: { behaviour: "spins", on: "aura", in: { speed: 0.006 }, moves: [{ to: "hexagons (path).angle", scale: 360 }, { to: "blocks (path).angle", scale: -360 }, { to: "hinges (path).angle", scale: 360 }] },
    // The triangles turn on their hinges, one way and the other: the field opens into stars and closes.
    opens: { behaviour: "breathes", on: "hinges (path)", knobs: { period: 12 }, moves: [{ to: "hinges › up (each).angle", scale: 60 }, { to: "hinges › down (each).angle", scale: -60 }] },
    "hexagons struck": { ...TAPPED, on: "hexagons (path)", knobs: { rise: 0.08, fall: 0.6 }, moves: [{ to: "hexagons › tile (each).fill.l", scale: 0.16 }, { to: "hexagons › tile (each).scale", scale: -0.16 }] },
    // Only the hexagons take a touch one by one, in a wave: these swell as a whole, which costs a third as much.
    "field struck": { ...TAPPED, on: "aura", knobs: { rise: 0.08, fall: 0.6 }, moves: [{ to: "blocks (path).scale", scale: 0.05 }, { to: "hinges (path).scale", scale: 0.05 }, { to: "aura.strength", scale: 0.16 }] },
    held: { ...HELD, on: "aura", knobs: { build: 0.8, release: 0.8 }, moves: [{ to: "aura.spread", scale: 60 }, { to: "aura.strength", scale: 0.12 }] },
  },
  exposes: {
    properties: [],
    events: {
      struck: { when: "landed.on" },
      pressed: { when: "held.on" },
      loosed: { when: "held.off" },
      led: { when: "led", carry: { across: "across", up: "up" } },
    },
  },
};
Object.assign(GROUND.arrangements!, {
  hexagons: waved(tiling(61, HEX, {
    tile: { kind: "polygon", properties: { sides: 6, radius: HEX / Math.sqrt(3) - 2, "fill.l": "lit * (0.7 + 0.3 * hash)", "fill.c": 0.07, "fill.h": "215 + 50 * hash", strokeWidth: 1.5, "stroke.l": "lit * 2", "stroke.c": 0.1, "stroke.h": 210 } },
  }, [{ set: { lit: dimmed(0.26, 330) } }, { use: "ripple", knobs: { amount: 0.14, period: 5, length: 190 } }])),
  blocks: tiling(37, BLOCK, { top: face(270, 1, 330), left: face(150, 0.68, 305), right: face(30, 0.42, 285) }, [{ set: { lit: dimmed(0.38, 335) } }]),
  hinges: tiling(37, HINGE, { up: triangle(1, 1, 45), down: triangle(-1, 0.6, 15) }, [{ set: { lit: dimmed(0.32, 335) } }]),
});

// ---------------------------------------------------------------- the caster

/** A value that is `by[trial]` in each trial. */
const inEach = (id: string, by: Readonly<Record<Trial, number>>): Record<string, NodeDefinition> => ({
  [`${id} 1`]: { op: "multiply", a: "trial=first", b: by.first },
  [`${id} 2`]: { op: "multiply", a: "trial=second", b: by.second },
  [`${id} 3`]: { op: "multiply", a: "trial=third", b: by.third },
  [`${id} 12`]: { op: "add", a: `${id} 1`, b: `${id} 2` },
  [id]: { op: "add", a: `${id} 12`, b: `${id} 3` },
});
/** `id`: adds `by` on each step where `thrown` is 1, kept to a turn: from 0 as a trial begins. */
const added = (id: string, by: string): Record<string, NodeDefinition> => ({
  [`${id} was`]: { op: "previous", x: id },
  [`${id} by`]: and("thrown", by),
  [`${id} sum`]: { op: "add", a: `${id} was`, b: `${id} by` },
  // A saw is half way up at 0.
  [`${id} half`]: { op: "add", a: `${id} sum`, b: 0.5 },
  [`${id} kept`]: { op: "wave", x: `${id} half`, shape: "saw" },
  [id]: and(`${id} kept`, "throwing"),
});
const trial = (then: string) => ({ phase: { phase: "ramp", from: 1, to: 0, duration: LASTS, curve: "linear" }, on: { broken: then, done: then } });
const pause = (then: string, seconds: number) => ({ phase: { phase: "ramp", from: 0, to: 1, duration: seconds, curve: "easeInOut" }, on: { done: then } });
const TICKS = 40;

const CASTER: EntityDefinition = {
  components: {
    // Unseen: what a finger leads, and carries all of it.
    seat: { kind: "pivot" },
    light: { kind: "glow", parent: "seat", properties: { radius: { rest: 16 }, spread: { rest: 26 }, strength: { rest: 0.4 }, ...colour("fill", 0.8, 0.13, 0) } },
    shock: { kind: "ring", parent: "seat", properties: { radius: { rest: 30 }, alpha: { rest: 0 }, ...colour("fill", 0.95, 0.05, 90) } },
    star: { kind: "form", parent: "seat", properties: { radius: { rest: 25 }, points: { rest: 8 }, pinch: { rest: 0.9 }, round: { rest: 1.1 }, ...colour("fill", 0.86, 0.1, 0) } },
    heart: { kind: "disc", parent: "seat", properties: { radius: { rest: 9 }, ...colour("fill", 0.18, 0.05, 280) } },
    bell: { kind: "voice", strikes: ["first", "second", "third", "ended"], properties: { level: { rest: 0 }, note: { rest: 69 }, wave: { rest: 0 }, bright: { rest: 5000 }, strike: { rest: 0.6 }, ring: { rest: 2.4 } } },
  },
  order: ["light", "shock", "seal", ...Array.from({ length: TICKS }, (_, i) => `tick ${i + 1}`), "star", "heart"],
  arrangements: {
    seal: {
      parent: "seat",
      count: 12,
      steps: [{ use: "ring", knobs: { radius: 41 } }, { use: "face out" }],
      each: { mark: { kind: "form", properties: { radius: 8, points: 2, pinch: 0.7, round: 0.7, "fill.l": 0.85, "fill.c": 0.1, "fill.h": 0 } } },
    },
  },
  repeats: {
    // What is left of the trial: a ring of marks, put out one by one.
    tick: {
      count: TICKS,
      components: {
        arm: { kind: "pivot", parent: "seat" },
        tick: { kind: "polygon", parent: "arm", properties: { sides: { rest: 4 }, radius: { rest: 5 }, tall: { rest: 0.45 }, y: { rest: -60 }, opacity: { rest: 0.12 }, ...colour("fill", 0.93, 0.07, 0) } },
      },
      nodes: {
        fan: { op: "multiply", a: "@share", b: 360 },
        lit: { op: "compare", a: "left", test: ">", b: "@share" },
      },
      links: [{ from: "fan", to: "arm.angle", scale: 1 }, { from: "lit", to: "tick.opacity", scale: 0.88 }, { from: "hue", to: "tick.fill.h", scale: 1 }],
    },
  },
  properties: {},
  nodes: {
    // What it is told: by the ground, or by a pad or a sound of its own.
    blow: { op: "add", a: "hit", b: "strike" },
    landed: { preset: "gate", input: "blow" },
    "held here": { preset: "gate", input: "note", threshold: 0.05 },
    press: { op: "add", a: "held here.on", b: "pressed" },
    loose: { op: "add", a: "held here.off", b: "loosed" },
    // Its value is how far time has slowed.
    focus: {
      initial: "free",
      states: {
        free: { phase: { phase: "ramp", to: 0, duration: 0.5, curve: "easeInOut" }, on: { press: "held" } },
        held: { phase: { phase: "ramp", to: 1, duration: 0.7, curve: "easeInOut" }, on: { loose: "free" } },
      },
    },
    "to across": { op: "latch", value: "across", when: "leading" },
    "to up": { op: "latch", value: "up", when: "leading" },
    "at across": { expression: "eases", in: { to: "to across" }, knobs: { time: 0.22 } },
    "at up": { expression: "eases", in: { to: "to up" }, knobs: { time: 0.22 } },
    x: { op: "multiply", a: "at across.amount", b: LED },
    y: { op: "multiply", a: "at up.amount", b: -LED },
    // Strikes since the trial began. What the machine is told is from where it was a step ago.
    "was throwing": { op: "previous", x: "throwing", initial: 1 },
    counted: and("landed.on", "was throwing"),
    "strikes was": { op: "previous", x: "strikes" },
    "strikes sum": { op: "add", a: "strikes was", b: "counted" },
    strikes: and("strikes sum", "was throwing"),
    spent: { op: "multiply", a: "strikes", b: -1 / STRIKES },
    // What time has left of it, in a step's time: the ring empties by both.
    "time was": { op: "previous", x: "trial", initial: 1 },
    "left then": { op: "add", a: "time was", b: "spent" },
    empty: { op: "compare", a: "left then", test: "<=", b: 0 },
    broken: and("empty", "was throwing"),
    // Its value: in a trial, the time left of it; between, the ring filling again.
    trial: {
      initial: "first",
      states: {
        first: trial("after first"),
        "after first": pause("second", BREAK),
        second: trial("after second"),
        "after second": pause("third", BREAK),
        third: trial("rest"),
        rest: pause("first", REST),
      },
    },
    "throwing 12": { op: "add", a: "trial=first", b: "trial=second" },
    throwing: { op: "add", a: "throwing 12", b: "trial=third" },
    "left now": { op: "add", a: "trial", b: "spent" },
    left: { op: "clamp", x: "left now", min: 0, max: 1 },
    stopped: { op: "compare", a: "throwing", test: "<", b: "was throwing" },
    began: { op: "compare", a: "throwing", test: ">", b: "was throwing" },
    "began first": and("began", "trial=first"),
    "began second": and("began", "trial=second"),
    "began third": and("began", "trial=third"),
    "hue to": { op: "mix", a: "hue was", b: "hue in", t: "throwing" },
    "hue was": { op: "previous", x: "hue", initial: HUES.first },
    ...inEach("hue in", HUES),
    "hue eased": { preset: "limitRate", x: "hue to", rate: 220, initial: HUES.first },
    hue: { op: "add", a: "hue eased", b: 0 },
    // The pattern. Volleys a second; the turn from one to the next, and how much more it is each time, in turns.
    ...inEach("rate", { first: 15, second: 9, third: 10 }),
    ...every("beat", "rate"),
    thrown: and("beat", "throwing"),
    ...inEach("grows", { first: 0.0008, second: 0.00006, third: 0.0011 }),
    ...added("step", "grows"),
    ...inEach("starts", { first: 0, second: 0.008, third: 0 }),
    "whole step": { op: "add", a: "step", b: "starts" },
    ...added("turn", "whole step"),
    // Every other volley: mirrored in the second, slow in the third.
    ...added("pair", "half"),
    half: { op: "constant", value: 0.5 },
    other: { op: "compare", a: "pair", test: ">", b: 0.25 },
    side: { op: "mix", a: 1, b: -1, t: "other" },
    mirrored: { op: "mix", a: 1, b: "side", t: "trial=second" },
    aim: and("turn", "mirrored"),
    ...inEach("pace", { first: 112, second: 92, third: 118 }),
    ...inEach("slower", { first: 0, second: 0, third: -34 }),
    slow: and("other", "slower"),
    speed: { op: "add", a: "pace", b: "slow" },
    flow: { op: "mix", a: 1, b: 0.3, t: "focus" },
    ...inEach("bends", { first: 0, second: 16, third: 24 }),
    curl: and("bends", "side"),
    ...inEach("hue apart", { first: 0, second: 60, third: -45 }),
    apart: and("hue apart", "other"),
    "volley hue": { op: "add", a: "hue in", b: "apart" },
    "throws first": and("thrown", "trial=first"),
    "throws second": and("thrown", "trial=second"),
    "throws third": and("thrown", "trial=third"),
  },
  links: [
    { from: "x", to: "seat.x", scale: 1 },
    { from: "y", to: "seat.y", scale: 1 },
    ...["light.fill.h", "star.fill.h", "seal › mark (each).fill.h"].map((to) => ({ from: "hue", to, scale: 1 })),
    { from: "focus", to: "seal (path).scale", scale: -0.22 },
    { from: "focus", to: "light.spread", scale: 22 },
  ],
  racks: {
    turning: { behaviour: "spins", on: "star", in: { speed: 0.05 }, moves: [{ to: "star.angle", scale: 360 }, { to: "seal (path).angle", scale: -360 }] },
    breathing: { behaviour: "breathes", on: "star", knobs: { period: 5 }, moves: [{ to: "star.scale", scale: 0.12 }, { to: "light.strength", scale: 0.12 }] },
    struck: { behaviour: "pulse", on: "star", in: { beat: "landed.on" }, knobs: { rise: 0.04, fall: 0.3 }, moves: [{ to: "star.scale", scale: 0.35 }, { to: "heart.radius", scale: -4 }, { to: "light.strength", scale: 0.35 }] },
    // A trial over: a ring goes out from it, once.
    ends: { behaviour: "pulse", on: "shock", in: { beat: "stopped" }, knobs: { rise: 0.9, fall: 0.5 }, moves: [{ to: "shock.radius", scale: 330 }, { to: "light.spread", scale: 60 }] },
    fades: { behaviour: "pulse", on: "shock", in: { beat: "stopped" }, knobs: { rise: 0.06, fall: 0.8 }, moves: [{ to: "shock.alpha", scale: 0.9 }] },
  },
  exposes: {
    properties: [],
    events: {
      ...Object.fromEntries(TRIALS.flatMap((it) => [
        [it, { when: `began ${it}` }],
        [`volley ${it}`, { when: `throws ${it}`, carry: { x: "x", y: "y", aim: "aim", speed: "speed", flow: "flow", curl: "curl", h: "volley hue" } }],
      ])),
      ended: { when: "stopped" },
    },
    parameters: {
      strike: { min: 0, max: 1, about: "the ground was tapped" },
      pressed: { min: 0, max: 1, about: "the ground is held" },
      loosed: { min: 0, max: 1, about: "the ground was let go" },
      leading: { min: 0, max: 1, about: "a finger goes across the ground" },
      across: { min: -1, max: 1, about: "where across it is" },
      up: { min: -1, max: 1, about: "where up it is" },
    },
  },
};

// ---------------------------------------------------------------- a volley

/** Seconds one flies: past the edge of a phone, from the middle. */
const LIFE = 3.6;
/** Seconds a break takes to sweep away what is in the air. */
const SWEPT = 0.6;
/** `count` of `spark` round a circle that grows: thrown at `aim`, turning `curl` degrees a second as they go. */
const volley = (count: number, spark: Made, hued: readonly string[]): EntityDefinition => ({
  components: { from: { kind: "pivot" } },
  arrangements: {
    sparks: { parent: "from", count, steps: [{ use: "ring", knobs: { radius: 0 } }, { use: "face out" }], each: { spark } },
  },
  properties: {},
  nodes: {
    t: { op: "age", reset: "wake" },
    // How long it has flown, as its time goes: added up, so that slowing never draws it back.
    dt: { op: "age", reset: 1 },
    "flown by": { op: "multiply", a: "flow", b: "dt" },
    "flown was": { op: "previous", x: "flown" },
    "flown from": { op: "mix", a: "flown was", b: 0, t: "wake" },
    flown: { op: "add", a: "flown from", b: "flown by" },
    out: { op: "multiply", a: "speed", b: "flown" },
    thrown: { op: "multiply", a: "aim", b: 360 },
    bent: { op: "multiply", a: "curl", b: "flown" },
    angle: { op: "add", a: "thrown", b: "bent" },
    // It comes out of the caster small, and goes the same way.
    coming: { op: "multiply", a: "t", b: 5 },
    ends: { op: "multiply", a: "t", b: -2 },
    going: { op: "add", a: "ends", b: LIFE * 2 },
    least: { op: "compare", a: "going", test: "<", b: "coming" },
    whole: { op: "mix", a: "coming", b: "going", t: "least" },
    grown: { op: "clamp", x: "whole", min: 0, max: 1 },
    // Swept away: smaller, from when it is told.
    staying: { op: "compare", a: "cleared", test: "==", b: 0 },
    "cleared for": { op: "age", reset: "staying", limit: SWEPT },
    gone: { op: "divide", a: "cleared for", b: -SWEPT },
    stays: { op: "add", a: 1, b: "gone" },
    size: { op: "multiply", a: "grown", b: "stays" },
  },
  links: [
    { from: "x", to: "from.x", scale: 1 },
    { from: "y", to: "from.y", scale: 1 },
    { from: "angle", to: "from.angle", scale: 1 },
    { from: "out", to: "sparks (path).ring.radius", scale: 1 },
    { from: "size", to: "sparks › spark (each).scale", scale: 1 },
    ...hued.map((colour) => ({ from: "h", to: `sparks › spark (each).${colour}.h`, scale: 1 })),
  ],
  exposes: {
    properties: [],
    events: {},
    parameters: {
      x: { min: -400, max: 400 },
      y: { min: -400, max: 400 },
      aim: { min: -1, max: 1 },
      speed: { min: 0, max: 400 },
      flow: { min: 0, max: 1 },
      curl: { min: -180, max: 180 },
      h: { min: 0, max: 720 },
      wake: { min: 0, max: 1 },
      cleared: { min: 0, max: 1 },
    },
  },
});
/** Pale inside with a rim of its colour, to be seen on any ground. */
const RIMMED = { "fill.l": 0.98, "fill.c": 0.02, "fill.h": 90, strokeWidth: 2.4, "stroke.l": 0.7, "stroke.c": 0.19, "stroke.h": 0 } as const;
/** As many as fly at once, at so many a second, and a few to spare. */
const thrower = (definition: EntityDefinition, rate: number) => ({ definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 }, size: Math.ceil(rate * LIFE) + 2, life: LIFE });

const give = (from: string, on: string, to: string, input: string, value: number | string = 1) => ({ from, on, give: { to, input, value } });

export const VIGIL: SceneDefinition = {
  inputs: DEFAULT_INPUTS,
  entities: {
    ground: { definition: GROUND, racks: Object.keys(GROUND.racks!), position: { x: 0, y: 0 } },
    caster: { definition: CASTER, racks: Object.keys(CASTER.racks!), position: { x: 0, y: 0 } },
  },
  templates: {
    orbs: thrower(volley(5, { kind: "disc", properties: { radius: 6, ...RIMMED, strokeWidth: 2 } }, ["stroke"]), 15),
    leaves: thrower(volley(8, { kind: "form", properties: { radius: 11, points: 2, pinch: 0.8, round: 0.8, ...RIMMED, strokeWidth: 2 } }, ["stroke"]), 9),
    stars: thrower(volley(9, { kind: "polygon", properties: { radius: 10, sides: 5, star: 0.45, ...RIMMED, strokeWidth: 2 } }, ["stroke"]), 10),
  },
  routes: [
    { from: "caster", on: "volley first", spawn: "orbs", follows: ["flow"] },
    { from: "caster", on: "volley second", spawn: "leaves", follows: ["flow"] },
    { from: "caster", on: "volley third", spawn: "stars", follows: ["flow"] },
    ...["orbs", "leaves", "stars"].map((clear) => ({ from: "caster", on: "ended", clear, over: SWEPT })),
    give("ground", "struck", "caster", "strike"),
    give("ground", "pressed", "caster", "pressed"),
    give("ground", "loosed", "caster", "loosed"),
    give("ground", "led", "caster", "leading"),
    give("ground", "led", "caster", "across", "across"),
    give("ground", "led", "caster", "up", "up"),
    ...TRIALS.map((it) => give("caster", it, "ground", `to ${it}`)),
    give("caster", "ended", "ground", "to none"),
  ],
};
