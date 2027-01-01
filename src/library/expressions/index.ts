// Built-in motions, as plain data (docs/expressions-plan.md): groups of
// nodes with their own inputs, outputs and knobs, named in the registry.
//
//   ramp   a building block: on start, from where it is to a value, then done
//   pulse  rise, then fall: two ramps, the first's done starting the second
//   accumulates  a building block: adds up what it is given, and leaks it away by its drag
//   eases  a building block: goes after what it is given, a share of the way at a time
//   drives  pushed, it gains speed; let go, it coasts: its push eased, then two accumulates, speed then place
//   spins  a steady rate added up: round and round
//   follows  what drives it, as it is: an input linked straight to a property
//   tap count, pace, recent, strength, steady, across, up  the taps lately, each as something to link
//   hold length, count, recent, strength  the holds lately, the same
//   follows finger, looks at finger  go to where the finger is, with weight; turn to face it
//   flies off  goes the way it is flicked, and springs home
//   drifts  moves about by itself, each copy its own way
//   charges  builds while held, bursts when let go
//   leads  takes up the pace it is tapped at, and slows it to a calm breath
//   lands on     a way up and a way home, one moment of them on chosen beats of the bar, or on a sound's hits
//   state  on from what is played lately, off by what comes after

import { BEATS, TEMPO, type ExpressionDefinition, type NodeDefinition } from "../../scene/index.ts";

/**
 * On `start`, moves from `from` (read at that moment) to `to` over `duration`
 * along `curve`, then holds `to` and says `done`. Before its first start it
 * holds `rest`. `active` is 1 while it moves. `to` and `rest` are inputs with
 * defaults, so they can be fed and move while it runs; `duration` and
 * `curve` are settings.
 */
export const RAMP = {
  about: "once started, goes to a value over a time and stays there",
  label: "goes there",
  takes: { start: "moment", from: 0 },
  inputs: {
    start: "moment",
    from: "level",
    to: { shape: "level", default: 1, min: -1, max: 1, about: "where it goes" },
    rest: { shape: "level", default: 0, min: -1, max: 1, label: "rests at", about: "what it holds before it first starts" },
  },
  outputs: { amount: "level", active: "level", done: "moment" },
  knobs: {
    duration: { default: 0.5, min: 0.001, max: 10, about: "seconds to get there", starts: "start" },
    curve: { default: "linear", about: "how it gets there", bends: "duration" },
  },
  nodes: {
    origin: { op: "latch", value: "from", when: "start" },
    amount: {
      initial: "idle",
      states: {
        idle: { phase: { phase: "hold", value: "rest" }, on: { start: "moving" } },
        moving: {
          phase: { phase: "ramp", from: "origin", to: "to", duration: "$duration", curve: "$curve" },
          on: { start: "moving", done: "arrived" },
        },
        arrived: { phase: { phase: "hold", value: "to" }, on: { start: "moving" } },
      },
    },
    active: { op: "multiply", a: "amount=moving", b: 1 },
    arrival: { preset: "gate", input: "amount=arrived" },
    done: { op: "multiply", a: "arrival.on", b: 1 },
  },
} as const satisfies ExpressionDefinition;

/** What a pulse works out either way: how strong the beat that landed was, and its way up. */
const STRUCK = {
  landed: { preset: "gate", input: "beat" },
  last: { op: "previous", x: "beaten" },
  // How high this beat takes it, held from the moment it lands.
  strength: { op: "clamp", x: "beat", min: 0, max: 1 },
  struck: { op: "multiply", a: "strength", b: "height" },
  peak: { op: "latch", value: "struck", when: "landed.on" },
  up: { expression: "ramp", in: { start: "landed.on", from: "last", to: "peak" }, knobs: { duration: "$rise", curve: "easeOut" } },
} as const;
/**
 * On a beat, rises as high as the beat is strong, then falls back to 0: a ramp
 * up whose done starts a ramp down. A beat while it moves starts it again from where it is;
 * one that lasts counts once, as it lands. `base` is where it sits between
 * beats, and the pulse is on top of that: an amount and a beat, as one.
 * The beat's strength, 0 to 1, is taken as it lands, as every motion takes
 * how strong its input is; `height` is how high one at full strength goes.
 * `settle` has it swing past rest and back before it is home, and `weight`
 * has a harder beat take longer over its fall, up to 2.6 times as long; at 0,
 * as they are unless asked for, its inside is without either (`more`).
 */
export const PULSE = {
  about: "each time it is played, rises, then falls back",
  label: "pulse",
  inputs: {
    beat: "moment",
    height: { shape: "level", default: 1, min: 0, max: 2, about: "how high one at full strength takes it" },
    base: { shape: "level", default: 0, min: 0, max: 1, label: "rests at", about: "where it sits in between" },
  },
  outputs: { amount: "level" },
  knobs: {
    rise: { default: 0.06, min: 0.001, max: 2, about: "seconds to rise", starts: "beat" },
    fall: { default: 0.45, min: 0.001, max: 5, about: "seconds to fall back", starts: "up.done" },
    settle: { default: 0, min: 0, max: 1, about: "how far past rest it swings before it is home" },
    weight: { default: 0, min: 0, max: 1, about: "how much longer a harder one takes to fall" },
  },
  ends: {
    struck: "beat", height: "height", rise: "rise", fall: "fall", settle: "settle", weight: "weight",
    ready: {
      Stop: { trail: 0, settle: 0, weight: 0, squash: 0 },
      Soft: { trail: 0.06, settle: 0.35, weight: 0.3, squash: 0.15 },
      Springy: { trail: 0.04, settle: 0.9, weight: 0.2, squash: 0.3 },
      Heavy: { trail: 0.09, settle: 0.15, weight: 1, squash: 0.4 },
      Jelly: { trail: 0.05, settle: 1, weight: 0.5, squash: 0.9 },
    },
  },
  nodes: {
    ...STRUCK,
    down: { expression: "ramp", in: { start: "up.done", from: "up.amount", to: 0 }, knobs: { duration: "$fall", curve: "easeOut" } },
    // While rising, the rise; otherwise the fall.
    beaten: { op: "mix", a: "down.amount", b: "up.amount", t: "up.active" },
    amount: { op: "add", a: "beaten", b: "base" },
  },
  more: {
    unless: ["settle", "weight"],
    nodes: {
      ...STRUCK,
      // How long this one's fall takes: longer by the square of how hard it was struck.
      hard: { op: "latch", value: "strength", when: "landed.on" },
      heavy: { op: "multiply", a: "hard", b: "hard" },
      heavier: { op: "multiply", a: "heavy", b: "$weight" },
      slower: { op: "multiply", a: "heavier", b: 1.6 },
      times: { op: "add", a: "slower", b: 1 },
      lasts: { op: "multiply", a: "times", b: "$fall" },
      top: { op: "latch", value: "up.amount", when: "up.done" },
      falling: { op: "age", reset: "up.done", limit: 32 },
      far: { op: "divide", a: "falling", b: "lasts" },
      // Straight home, as it goes without.
      straight: { op: "clamp", x: "far", min: 0, max: 1 },
      eased: { op: "curve", x: "straight", curve: "easeOut" },
      // Or swinging about it, less each time and still by 2.4 times as long: the more it is to settle, the longer it rings.
      turn: { op: "multiply", a: "far", b: 7.6 },
      swing: { op: "math", fn: "cos", a: "turn" },
      rings: { op: "mix", a: -4.6, b: -2.4, t: "$settle" },
      faded: { op: "multiply", a: "rings", b: "far" },
      left: { op: "math", fn: "pow", a: Math.E, b: "faded" },
      gone: { op: "divide", a: "far", b: 2.4 },
      over: { op: "clamp", x: "gone", min: 0, max: 1 },
      still: { op: "mix", a: "left", b: 0, t: "over" },
      swung: { op: "multiply", a: "swing", b: "still" },
      back: { op: "mix", a: 1, b: 0, t: "swung" },
      // A little settling is a little of it; past five eighths it is all swing.
      asked: { op: "multiply", a: "$settle", b: 1.6 },
      share: { op: "clamp", x: "asked", min: 0, max: 1 },
      home: { op: "mix", a: "eased", b: "back", t: "share" },
      down: { op: "mix", a: "top", b: 0, t: "home" },
      beaten: { op: "mix", a: "down", b: "up.amount", t: "up.active" },
      amount: { op: "add", a: "beaten", b: "base" },
    },
  },
} as const satisfies ExpressionDefinition;

/**
 * Eases toward what it is given, from wherever it is: over `build` seconds
 * (easing out) when that is higher, over `release` seconds (springing a little
 * past) when lower. Given a hold, which is 1 while held and 0 once let go, it
 * builds up and springs back; given a lighter hold, it builds less; given a
 * value that keeps changing, it follows it. Primitives only: what the library's
 * `transition` does, with its time and curve chosen by which way it moves.
 */
export const SWELL = {
  about: "while held, builds toward how hard it is held; let go, it springs back",
  label: "swell",
  inputs: { hold: "span" },
  outputs: { amount: "level" },
  knobs: {
    build: { default: 2.5, min: 0.001, max: 20, about: "seconds to build up", starts: "changed" },
    release: { default: 0.8, min: 0.001, max: 10, about: "seconds to spring back", starts: "changed" },
    easing: { default: "easeOut", about: "how it builds", bends: "build" },
    springing: { default: "elasticOut", about: "how it comes back", bends: "release" },
  },
  nodes: {
    // Each time what it is given changes, it starts again from where it is.
    given: { op: "previous", x: "hold" },
    changed: { op: "compare", a: "hold", test: "!=", b: "given" },
    last: { op: "previous", x: "amount" },
    from: { op: "latch", value: "last", when: "changed" },
    // Up: its build time and an ease out; down: its release and a spring.
    // Each counts only as long as its own time, so it comes to rest.
    rising: { op: "compare", a: "hold", test: ">", b: "from" },
    upFor: { op: "age", reset: "changed", limit: "$build" },
    downFor: { op: "age", reset: "changed", limit: "$release" },
    up: { op: "divide", a: "upFor", b: "$build" },
    down: { op: "divide", a: "downFor", b: "$release" },
    eased: { op: "curve", x: "up", curve: "$easing" },
    sprung: { op: "curve", x: "down", curve: "$springing" },
    shaped: { op: "mix", a: "sprung", b: "eased", t: "rising" },
    amount: { op: "mix", a: "from", b: "hold", t: "shaped" },
  },
} as const satisfies ExpressionDefinition;

/**
 * Adds up what it is given: `by` a second for as long as it lasts, and `add`
 * at once, on the step it comes. `drag` leaks it away, that share of it each
 * second: 0 and it keeps what it has, more and it decays, so fed steadily it
 * levels off at `by` over `drag`. Nothing given and too little left to see
 * (a thousandth), it is 0, so the page can rest. Held within `limit` either way.
 */
export const ACCUMULATES = {
  about: "adds up what it is given; its drag lets it leak away",
  label: "adds up",
  takes: { by: "span" },
  inputs: {
    by: { shape: "level", default: 0, label: "fed by", about: "how much it gains a second" },
    add: { shape: "level", default: 0, label: "bumped by", about: "how much it gains at once" },
    drag: { shape: "level", default: 0, min: 0, max: 4, about: "how fast it leaks away; at 0 it keeps what it has" },
  },
  outputs: { amount: "level" },
  knobs: { limit: { default: 1000000, min: 0, about: "the most it holds, either way" } },
  nodes: {
    last: { op: "previous", x: "amount" },
    dt: { op: "age", reset: 1 },
    gained: { op: "multiply", a: "by", b: "dt" },
    grown: { op: "add", a: "last", b: "gained" },
    given: { op: "add", a: "grown", b: "add" },
    // What a step keeps of it: all, less the drag's share; never less than none.
    leak: { op: "multiply", a: "drag", b: "dt" },
    lost: { op: "multiply", a: "leak", b: -1 },
    left: { op: "add", a: 1, b: "lost" },
    share: { op: "clamp", x: "left", min: 0, max: 1 },
    kept: { op: "multiply", a: "given", b: "share" },
    // Gone once it only leaks, and is within a thousandth of 0.
    leaks: { op: "compare", a: "leak", test: ">", b: 0 },
    idle: { op: "compare", a: "by", test: "==", b: 0 },
    square: { op: "multiply", a: "kept", b: "kept" },
    small: { op: "compare", a: "square", test: "<", b: 0.000001 },
    fading: { op: "multiply", a: "leaks", b: "idle" },
    gone: { op: "multiply", a: "fading", b: "small" },
    rested: { op: "mix", a: "kept", b: 0, t: "gone" },
    floor: { op: "multiply", a: "$limit", b: -1 },
    amount: { op: "clamp", x: "rested", min: "floor", max: "$limit" },
  },
} as const satisfies ExpressionDefinition;

/**
 * Goes after what it is given, quickly while far and slowly once near: about
 * two thirds of the way in `time` seconds. It neither adds nor loses: what it
 * gives sums to what it was given. Given nothing, and within a hundred
 * thousandth of it, it is 0, so the page can rest.
 */
export const EASES = {
  about: "goes after a value, smoothly",
  label: "eases",
  inputs: { to: "level" },
  outputs: { amount: "level" },
  knobs: { time: { default: 0.125, min: 0.001, max: 10, about: "seconds to go most of the way" } },
  nodes: {
    last: { op: "previous", x: "amount" },
    dt: { op: "age", reset: 1 },
    // The share of the way a step goes: dt / (time + dt), which never overshoots.
    span: { op: "add", a: "dt", b: "$time" },
    share: { op: "divide", a: "dt", b: "span" },
    near: { op: "mix", a: "last", b: "to", t: "share" },
    idle: { op: "compare", a: "to", test: "==", b: 0 },
    square: { op: "multiply", a: "near", b: "near" },
    small: { op: "compare", a: "square", test: "<", b: 0.0000000001 },
    gone: { op: "multiply", a: "idle", b: "small" },
    amount: { op: "mix", a: "near", b: 0, t: "gone" },
  },
} as const satisfies ExpressionDefinition;

/**
 * Momentum: what pushes it gives it speed, and its drag slows it, so held it
 * speeds up and let go it coasts to a stop where it got to. Each hold starts
 * from no force at all and takes `rise` seconds to push fully, so it winds up
 * gradually. A tap adds as much speed as half a second of full pushing, so
 * quick taps build. A finger gives a tap as it lands, whatever it goes on to
 * do, and a hold in its place a quarter of a second later
 * (web/ui/gestures.ts); so a tap shoves as it ends, unless a hold begins then.
 * No push lands all at once: each is eased twice. `place`
 * is how far it has gone, for what may turn for ever; `speed` is for what has
 * limits (a size, a glow): it charges up and settles back. Pushed by 1 its
 * speed levels off at `push` over `drag`; below 0, it goes the other way.
 */
export const DRIVES = {
  about: "pushed, it speeds up; let go, it coasts to a stop",
  label: "drives",
  takes: { by: "span", tap: "moment" },
  inputs: {
    by: { shape: "level", default: 0, label: "pushed by", about: "what pushes it, for as long as it lasts" },
    tap: { shape: "moment", default: 0, label: "shoved by", about: "a shove: as much speed as half a second of pushing, as hard as the tap" },
    push: { shape: "level", default: 1, min: 0, max: 4, about: "how hard it speeds up" },
    rise: { shape: "level", default: 1.5, min: 0, max: 4, about: "seconds a hold takes to push fully; at 0 it does at once" },
    drag: { shape: "level", default: 0.6, min: 0, max: 4, about: "how soon it slows; at 0 it never stops" },
  },
  outputs: { place: "level", speed: "level" },
  grows: ["place"],
  knobs: {},
  nodes: {
    dt: { op: "age", reset: 1 },
    // How far a hold has wound up, 0 to 1, from when it began; the limit is the most `rise` can be.
    free: { op: "compare", a: "by", test: "==", b: 0 },
    held: { op: "age", reset: "free", limit: 4 },
    most: { op: "clamp", x: "rise", min: "dt", max: 4 },
    along: { op: "divide", a: "held", b: "most" },
    wound: { op: "clamp", x: "along", min: 0, max: 1 },
    full: { op: "multiply", a: "by", b: "push" },
    force: { op: "multiply", a: "full", b: "wound" },
    // A tap counts once, on the step it ends, as hard as it was; not when it became a hold.
    landed: { preset: "gate", input: "tap" },
    wasFree: { op: "previous", x: "free", initial: 1 },
    began: { op: "compare", a: "free", test: "<", b: "wasFree" },
    only: { op: "compare", a: "landed.off", test: ">", b: "began" },
    tapWas: { op: "previous", x: "tap" },
    struck: { op: "multiply", a: "tapWas", b: "only" },
    half: { op: "multiply", a: "push", b: 0.5 },
    shove: { op: "multiply", a: "struck", b: "half" },
    // The whole shove in one step, as a force; easing spreads it out.
    blow: { op: "divide", a: "shove", b: "dt" },
    given: { op: "add", a: "force", b: "blow" },
    swelling: { expression: "eases", in: { to: "given" } },
    pushing: { expression: "eases", in: { to: "swelling.amount" } },
    pace: { expression: "accumulates", in: { by: "pushing.amount", drag: "drag" }, knobs: { limit: 10 } },
    gone: { expression: "accumulates", in: { by: "pace.amount" } },
    place: { op: "add", a: "gone.amount", b: 0 },
    speed: { op: "add", a: "pace.amount", b: 0 },
  },
} as const satisfies ExpressionDefinition;

// ---------------------------------------------------------------- behaviours
//
// Motions made to be added to a component as a behaviour (BehaviourUse,
// src/scene/entity.ts): each says what it needs to be driven by, and its
// first output is what it moves properties with.

/** Rises and falls on its own clock: 0 to 1 and back, every `period` seconds. */
export const BREATHES = {
  about: "rises and falls on its own clock",
  label: "breathes",
  inputs: {},
  outputs: { amount: "level" },
  knobs: { period: { default: 4.5, min: 0.1, max: 30, about: "seconds for one breath" } },
  nodes: {
    amount: { preset: "oscillator", low: 0, high: 1, period: "$period" },
  },
} as const satisfies ExpressionDefinition;

/**
 * Goes on and on at a steady rate: 1 a second for each 1 of `speed`, for what
 * goes round (a turn, a hue, where a ring starts). Driven by a hold, it goes
 * while held and stays where it got to.
 */
export const SPINS = {
  about: "goes round and round, steadily",
  label: "spins",
  inputs: { speed: { shape: "level", default: 1, min: -4, max: 4, about: "how fast it goes; below 0, the other way" } },
  outputs: { place: "level" },
  grows: ["place"],
  knobs: {},
  nodes: {
    gone: { expression: "accumulates", in: { by: "speed" } },
    place: { op: "add", a: "gone.amount", b: 0 },
  },
} as const satisfies ExpressionDefinition;

/** The journey each landing is on, one worked out for each: how long since it left, then how far up it is, less how far home. */
const JOURNEY = {
  "to it": { op: "multiply", a: "@at", b: -1 },
  since: { op: "add", a: "now", b: "to it" },
  rounds: { op: "divide", a: "since", b: "$every" },
  whole: { op: "math", fn: "floor", a: "rounds" },
  less: { op: "multiply", a: "whole", b: -1 },
  part: { op: "add", a: "rounds", b: "less" },
  gone: { op: "multiply", a: "part", b: "$every" },
  "of up": { op: "divide", a: "gone", b: "up long" },
  rising: { op: "clamp", x: "of up", min: 0, max: 1 },
  risen: { op: "curve", x: "rising", curve: "$up" },
  past: { op: "add", a: "gone", b: "up less" },
  "of home": { op: "divide", a: "past", b: "home long" },
  going: { op: "clamp", x: "of home", min: 0, max: 1 },
  returned: { op: "curve", x: "going", curve: "$home" },
  back: { op: "multiply", a: "returned", b: -1 },
  left: { op: "add", a: 1, b: "back" },
  high: { op: "multiply", a: "risen", b: "left" },
} as const;

/** The journey each landing on a sound is on: in seconds into the sound, and each as long as it was given, as far as the hit is hard. */
const HEARD_JOURNEY = {
  less: { op: "multiply", a: "@from", b: -1 },
  gone: { op: "add", a: "beat", b: "less" },
  "of up": { op: "divide", a: "gone", b: "@up" },
  rising: { op: "clamp", x: "of up", min: 0, max: 1 },
  risen: { op: "curve", x: "rising", curve: "$up" },
  "up less": { op: "multiply", a: "@up", b: -1 },
  past: { op: "add", a: "gone", b: "up less" },
  "of home": { op: "divide", a: "past", b: "@home" },
  going: { op: "clamp", x: "of home", min: 0, max: 1 },
  returned: { op: "curve", x: "going", curve: "$home" },
  back: { op: "multiply", a: "returned", b: -1 },
  left: { op: "add", a: 1, b: "back" },
  high: { op: "multiply", a: "risen", b: "left" },
  far: { op: "multiply", a: "high", b: "@by" },
  // Its shakes, a beat's worth in two thirds of a second, one of them full as it lands.
  "on less": { op: "multiply", a: "@on", b: -1 },
  "from on": { op: "add", a: "beat", b: "on less" },
  fast: { op: "multiply", a: "$shakes", b: 1.5 },
  shaken: { op: "multiply", a: "from on", b: "fast" },
  "from full": { op: "add", a: "shaken", b: 0.25 },
  wave: { op: "wave", x: "from full", shape: "sine" },
  swings: { op: "mix", a: -1, b: 1, t: "wave" },
  shaking: { op: "compare", a: "$shakes", test: ">", b: 0 },
  swing: { op: "mix", a: 1, b: "swings", t: "shaking" },
  at: { op: "multiply", a: "far", b: "swing" },
} as const;

/**
 * Up and home again, over and over, on the scene's beat: a moment of it
 * (`lands`: 0 as it leaves, 1 its peak, 2 as it is home, and between) falls on
 * each of `beats`, so it sets off ahead of them. Those are told over `every`
 * beats, twice a bar, for one still on its way home as the next bar comes.
 * Each way has a length in beats, or with none (0) one in seconds, the same
 * at any tempo; it is half of `every` at most. Of two at once, the higher
 * shows. `shakes` a beat, it shakes that far instead.
 *
 * Or on a sound's hits (`sound`, its id), as it plays: on each, or those of
 * `hits` (the second and a half, 1.5, is halfway to the third), as far as each is
 * hard. Each way then has a length in seconds (`upLong`, 0 its own), or
 * `fits` the sound's build-up and tail. When that is, is worked out from the
 * sound as it is now (`landings`, web/sources/on-sound.ts), so it is never kept.
 *
 * It remembers nothing: where it is follows from the beat, or the sound, alone.
 */
export const BEAT_CURVE = {
  about: "goes up and home again, landing on the beats or the sound's hits it is given",
  label: "lands on",
  was: "on the beat",
  inputs: { beat: "level", tempo: "level" },
  takes: { beat: { input: BEATS }, tempo: { input: TEMPO } },
  outputs: { amount: "level" },
  knobs: {
    up: { default: "easeOut", about: "how it goes up" },
    home: { default: "easeOut", about: "how it goes home" },
    upTime: { default: 0.06, min: 0.01, max: 20, about: "seconds to go up, unless told in beats" },
    homeTime: { default: 0.45, min: 0.01, max: 20, about: "seconds to go home, unless told in beats" },
    upBeats: { default: 0, min: 0, max: 16, about: "beats to go up; at 0 it takes its seconds" },
    homeBeats: { default: 0, min: 0, max: 16, about: "beats to go home; at 0 it takes its seconds" },
    lands: { default: 1, min: 0, max: 2, about: "what lands: 0 leaving, 1 the peak, 2 home" },
    shakes: { default: 0, min: 0, max: 12, whole: true, about: "shakes in a beat; at 0 it does not" },
    every: { default: 8, min: 1, max: 64, about: "beats before it all comes round again" },
    beats: { default: [{ at: 0 }, { at: 2 }, { at: 4 }, { at: 6 }], about: "the beats it lands on" },
    sound: { default: 0, about: "the sound it lands on, by its id; at 0, the beat" },
    hits: { default: 0, about: "which of its hits, from 0; at 0 itself, every one" },
    upLong: { default: 0, min: 0, max: 20, about: "seconds to go up on a sound; at 0 its own" },
    homeLong: { default: 0, min: 0, max: 20, about: "seconds to go home on a sound; at 0 its own" },
    fits: { default: 0, min: 0, max: 1, whole: true, about: "each way as long as the sound's build-up and tail" },
    landings: { default: [], about: "when that is: told as it is built, never kept" },
  },
  lands: {
    starts: {
      pulse: { up: "easeOut", home: "easeOut", upTime: 0.06, homeTime: 0.45, shakes: 0 },
      swell: { up: "easeOut", home: "drop", upTime: 1.2, homeTime: 0.9, shakes: 0 },
      breathes: { up: "arc", home: "arc", upTime: 2.25, homeTime: 2.25, shakes: 0 },
      fliesOff: { up: "arc", home: "arc", upTime: 0.31, homeTime: 0.35, shakes: 0 },
      charges: { up: "snap", home: "easeOut", upTime: 2, homeTime: 0.7, shakes: 0 },
      drives: { up: "arc", home: "easeOut", upTime: 2.1, homeTime: 7, shakes: 0 },
      tint: { up: "arc", home: "drop", upTime: 0.3, homeTime: 2, shakes: 0 },
      tremble: { up: "arc", home: "arc", upTime: 0.5, homeTime: 0.7, shakes: 4 },
    },
  },
  more: {
    unless: ["sound"],
    nodes: {
      highest: { op: "among", others: "$landings", nodes: HEARD_JOURNEY, output: "at", fold: "most" },
      lowest: { op: "among", others: "$landings", nodes: HEARD_JOURNEY, output: "at", fold: "least" },
      far: { op: "add", a: "highest", b: "lowest" },
      // All of it while the sound plays; stopped partway, it goes back to rest.
      amount: { op: "multiply", a: "far", b: "tempo" },
    },
  },
  nodes: {
    "a second": { op: "divide", a: "tempo", b: 60 },
    most: { op: "multiply", a: "$every", b: 0.5 },
    "up own": { op: "multiply", a: "$upTime", b: "a second" },
    "up told": { op: "compare", a: "$upBeats", test: ">", b: 0 },
    "up asked": { op: "mix", a: "up own", b: "$upBeats", t: "up told" },
    "up long": { op: "clamp", x: "up asked", min: 0.01, max: "most" },
    "up less": { op: "multiply", a: "up long", b: -1 },
    "home own": { op: "multiply", a: "$homeTime", b: "a second" },
    "home told": { op: "compare", a: "$homeBeats", test: ">", b: 0 },
    "home asked": { op: "mix", a: "home own", b: "$homeBeats", t: "home told" },
    "home long": { op: "clamp", x: "home asked", min: 0.01, max: "most" },
    // How long before a beat it leaves, for that moment to be on it.
    "of the way up": { op: "clamp", x: "$lands", min: 0, max: 1 },
    "after the peak": { op: "add", a: "$lands", b: -1 },
    "of the way home": { op: "clamp", x: "after the peak", min: 0, max: 1 },
    "up before": { op: "multiply", a: "of the way up", b: "up long" },
    "home before": { op: "multiply", a: "of the way home", b: "home long" },
    before: { op: "add", a: "up before", b: "home before" },
    now: { op: "add", a: "beat", b: "before" },
    // The farthest up of any, less the farthest one draws back past rest: neither jumps as one takes over.
    highest: { op: "among", others: "$beats", nodes: JOURNEY, output: "high", fold: "most" },
    lowest: { op: "among", others: "$beats", nodes: JOURNEY, output: "high", fold: "least" },
    far: { op: "add", a: "highest", b: "lowest" },
    // One of its shakes is full on each beat.
    shaken: { op: "multiply", a: "beat", b: "$shakes" },
    "from full": { op: "add", a: "shaken", b: 0.25 },
    wave: { op: "wave", x: "from full", shape: "sine" },
    swings: { op: "mix", a: -1, b: 1, t: "wave" },
    shaking: { op: "compare", a: "$shakes", test: ">", b: 0 },
    by: { op: "mix", a: 1, b: "swings", t: "shaking" },
    amount: { op: "multiply", a: "far", b: "by" },
  },
} as const satisfies ExpressionDefinition;

/** While a value is over a line, 1, eased in and out: a colour moved with it tints as the value crosses. */
export const TINT = {
  about: "when a value crosses a line, eases toward a colour",
  label: "tint",
  inputs: { value: "level" },
  outputs: { amount: "level" },
  knobs: {
    line: { default: 0.5, about: "the line it crosses" },
    duration: { default: 0.3, min: 0.001, max: 10, about: "seconds to tint", starts: "crossed" },
    curve: { default: "easeInOut", about: "how it tints", bends: "duration" },
  },
  nodes: {
    over: { op: "compare", a: "value", test: ">", b: "$line" },
    was: { op: "previous", x: "over" },
    crossed: { op: "compare", a: "over", test: "!=", b: "was" },
    amount: { preset: "transition", input: "over", duration: "$duration", curve: "$curve" },
  },
} as const satisfies ExpressionDefinition;

/** Shakes, a fast wave as wide as a value (0 to 1); still at 0 or below. */
export const TREMBLE = {
  about: "shakes as much as a value",
  label: "trembles",
  inputs: { by: "level" },
  takes: { by: 1 },
  outputs: { amount: "level" },
  knobs: { period: { default: 0.16, min: 0.01, max: 2, about: "seconds for one shake" } },
  nodes: {
    calm: { op: "compare", a: "by", test: "<=", b: 0 },
    clock: { op: "age", reset: "calm" },
    cycles: { op: "divide", a: "clock", b: "$period" },
    wave: { op: "wave", x: "cycles", shape: "sine" },
    centred: { op: "add", a: "wave", b: -0.5 },
    tense: { op: "clamp", x: "by", min: 0, max: 1 },
    amount: { op: "multiply", a: "centred", b: "tense" },
  },
} as const satisfies ExpressionDefinition;

/**
 * A steady beat of four swings it: calm at 0; once four beats come evenly, it
 * wobbles by `depth` at twice their interval until none has come for `lapse`
 * seconds; then it settles back. Says when it caught a beat (with its
 * interval, `tempo`), when it became excited, when it began to settle, and
 * each beat while excited.
 */
export const SWING = {
  about: "played four times at an even pace, swings in time until it stops",
  label: "swing",
  inputs: { beat: "moment" },
  outputs: { amount: "level", detected: "moment", tempo: "level", excited: "moment", calming: "moment", excitedBeat: "moment" },
  knobs: {
    depth: { default: 60, about: "how far it swings" },
    lapse: { default: 3, min: 0.1, max: 20, about: "seconds without an even pace before it settles" },
    settle: { default: 0.4, min: 0.001, max: 10, about: "seconds to settle" },
  },
  state: { node: "amount", phase: "excited", from: "calm", on: "steady", off: "uneven $lapse s" },
  nodes: {
    gate: { preset: "gate", input: "beat" },
    hits: { op: "history", when: "gate.on", size: 4 },
    rhythm: { preset: "steadyBeat", from: "hits" },
    detected: { op: "multiply", a: "gate.on", b: "rhythm" },
    tempo: { op: "latch", value: "rhythm.interval", when: "detected", initial: 0.5 },
    swingPeriod: { op: "multiply", a: "tempo", b: 2 },
    since: { op: "age", reset: "detected", limit: "$lapse" },
    lapsing: { op: "compare", a: "since", test: ">=", b: "$lapse" },
    lapsed: { preset: "gate", input: "lapsing" },
    amount: {
      initial: "calm",
      states: {
        calm: { phase: { phase: "hold", value: 0 }, on: { detected: "excited" } },
        excited: { phase: { phase: "wobble", value: 0, depth: "$depth", period: "swingPeriod" }, on: { "lapsed.on": "settle" } },
        settle: { phase: { phase: "ramp", to: 0, duration: "$settle", curve: "easeOut" }, on: { detected: "excited", done: "calm" } },
      },
    },
    excitedBeat: { op: "multiply", a: "gate.on", b: "amount=excited" },
    isExcited: { preset: "gate", input: "amount=excited" },
    excited: { op: "multiply", a: "isExcited.on", b: 1 },
    isSettling: { preset: "gate", input: "amount=settle" },
    calming: { op: "multiply", a: "isSettling.on", b: 1 },
  },
} as const satisfies ExpressionDefinition;

/**
 * What drives it, as it is: a level or a direction linked straight to a
 * property, at an amount (docs/mockups/links.html). The plainest motion, so
 * that every link, from an input as from a breathing, is a behaviour.
 */
export const FOLLOWS = {
  about: "moves with what drives it, as it is",
  label: "follows",
  inputs: { value: "level" },
  outputs: { amount: "level" },
  // A property linked to another (web/ui/links.ts): how far it is from where it rests, as a share of its range.
  knobs: {
    middle: { default: 0, about: "what counts as 0" },
    range: { default: 1, about: "how far from it counts as 1" },
  },
  nodes: {
    less: { op: "multiply", a: "$middle", b: -1 },
    off: { op: "add", a: "value", b: "less" },
    amount: { op: "divide", a: "off", b: "$range" },
  },
} as const satisfies ExpressionDefinition;

// ---------------------------------------------------------------- the finger
//
// A place is two outputs, `across` and `up`: linked to a thing's place, one
// touch links both (`place`, src/scene/expression.ts).

/** Pixels of the scene that 1 is, for where a finger is (`fingerAcross`, web/vocabulary.ts). */
export const FINGER_FAR = 400;
/** What the motions that hear the finger are played by. */
const FINGER = {
  measured: { across: "x", up: "y", far: FINGER_FAR },
  takes: { finger: { input: "finger" }, x: { input: "fingerAcross" }, y: { input: "fingerUp" } },
  inputs: {
    finger: "span",
    x: { shape: "direction", default: 0, label: "across", about: "where the finger is, left to right" },
    y: { shape: "direction", default: 0, label: "up", about: "where the finger is, down to up" },
  },
} as const;

/** One way of a thing with weight, called by `p`, after the finger's `from`: `p` is where it is, `p v` how fast it goes. */
function weighted(p: string, from: string): Record<string, NodeDefinition> {
  return {
    // Taken up again, it goes on from where it is seen, and from still.
    [`${p} went`]: { op: "previous", x: `${p} free` },
    [`${p} seen`]: { op: "previous", x: p },
    [`${p} was`]: { op: "mix", a: `${p} went`, b: `${p} seen`, t: "led" },
    [`${p} v went`]: { op: "previous", x: `${p} v` },
    [`${p} v was`]: { op: "mix", a: `${p} v went`, b: 0, t: "taken" },
    // After the finger; let go, home, or where it was let go.
    [`${p} last`]: { op: "latch", value: from, when: "led" },
    [`${p} kept`]: { op: "multiply", a: `${p} last`, b: "$stays" },
    [`${p} goal`]: { op: "mix", a: `${p} kept`, b: from, t: "led" },
    [`${p} back`]: { op: "multiply", a: `${p} was`, b: -1 },
    [`${p} off`]: { op: "add", a: `${p} goal`, b: `${p} back` },
    [`${p} pull`]: { op: "multiply", a: `${p} off`, b: "stiff" },
    [`${p} slow`]: { op: "multiply", a: `${p} v was`, b: "damped" },
    [`${p} force`]: { op: "add", a: `${p} pull`, b: `${p} slow` },
    [`${p} gain`]: { op: "multiply", a: `${p} force`, b: "dt" },
    [`${p} pulled`]: { op: "add", a: `${p} v was`, b: `${p} gain` },
    // Or on, slower and slower.
    [`${p} coasts`]: { op: "multiply", a: `${p} v was`, b: "keeps" },
    [`${p} goes`]: { op: "mix", a: `${p} pulled`, b: `${p} coasts`, t: "flies" },
    // Let go, and too near and too slow to see: there, and still.
    [`${p} off 2`]: { op: "multiply", a: `${p} off`, b: `${p} off` },
    [`${p} v 2`]: { op: "multiply", a: `${p} goes`, b: `${p} goes` },
    [`${p} far`]: { op: "mix", a: `${p} off 2`, b: 0, t: "flies" },
    [`${p} stirs`]: { op: "add", a: `${p} far`, b: `${p} v 2` },
    [`${p} little`]: { op: "compare", a: `${p} stirs`, test: "<", b: 0.0000001 },
    [`${p} still`]: { op: "multiply", a: `${p} little`, b: "loose" },
    [`${p} v`]: { op: "mix", a: `${p} goes`, b: 0, t: `${p} still` },
    [`${p} by`]: { op: "multiply", a: `${p} v`, b: "dt" },
    [`${p} to`]: { op: "add", a: `${p} was`, b: `${p} by` },
    [`${p} rests`]: { op: "mix", a: `${p} goal`, b: `${p} was`, t: "flies" },
    [`${p} free`]: { op: "mix", a: `${p} to`, b: `${p} rests`, t: `${p} still` },
    // Flying, what is past an edge is that much back from it: a triangle, there and back over four edges.
    [`${p} turns`]: { op: "divide", a: `${p} free`, b: "round" },
    [`${p} there`]: { op: "wave", x: `${p} turns`, shape: "triangle" },
    [`${p} half`]: { op: "add", a: `${p} there`, b: -0.5 },
    [`${p} wide`]: { op: "multiply", a: "$edge", b: 2 },
    [`${p} bounced`]: { op: "multiply", a: `${p} half`, b: `${p} wide` },
    [p]: { op: "mix", a: `${p} free`, b: `${p} bounced`, t: "flies" },
  };
}

/**
 * Goes to the finger as a thing with weight would: a spring, `quick` or heavy,
 * with some `bounce`. Let go, it springs home; at `stays` 1 it stays where it
 * was let go; and with some `glide` it flies on as it was going, slower and
 * slower, and turns back at an `edge`.
 */
export const FOLLOWS_FINGER = {
  about: "goes to the finger, and springs home when it lifts",
  label: "follows finger",
  ...FINGER,
  outputs: { across: "direction", up: "direction", speed: "level" },
  place: { across: "across", up: "up", far: FINGER_FAR },
  knobs: {
    quick: { default: 14, min: 2, max: 30, about: "how quickly it goes; low is heavy" },
    bounce: { default: 0.35, min: 0, max: 0.9, about: "how far it goes past" },
    stays: { default: 0, min: 0, max: 1, about: "let go: at 0 it goes home, at 1 it stays" },
    glide: { default: 0, min: 0, max: 3, about: "let go: seconds it flies on; at 0 it does not" },
    edge: { default: 0.42, min: 0.05, max: 1, about: "how far out it turns back as it flies" },
  },
  nodes: {
    dt: { op: "age", reset: 1 },
    led: { op: "compare", a: "finger", test: ">", b: 0 },
    loose: { op: "compare", a: "finger", test: "<=", b: 0 },
    wasLed: { op: "previous", x: "led" },
    taken: { op: "compare", a: "led", test: ">", b: "wasLed" },
    glides: { op: "compare", a: "$glide", test: ">", b: 0 },
    flies: { op: "multiply", a: "glides", b: "loose" },
    stiff: { op: "multiply", a: "$quick", b: "$quick" },
    past: { op: "add", a: "$bounce", b: -1 },
    twice: { op: "multiply", a: "past", b: 2 },
    damped: { op: "multiply", a: "twice", b: "$quick" },
    lost: { op: "divide", a: "dt", b: "$glide" },
    less: { op: "multiply", a: "lost", b: -1 },
    left: { op: "add", a: 1, b: "less" },
    keeps: { op: "clamp", x: "left", min: 0, max: 1 },
    round: { op: "multiply", a: "$edge", b: 4 },
    ...weighted("across", "x"),
    ...weighted("up", "y"),
    way: { op: "add", a: "across v 2", b: "up v 2" },
    fast: { op: "math", fn: "sqrt", a: "way" },
    share: { op: "divide", a: "fast", b: 2.5 },
    speed: { op: "clamp", x: "share", min: 0, max: 1 },
  },
} as const satisfies ExpressionDefinition;

/**
 * Goes to what was touched, wherever in the scene it is, and home once nothing
 * has been touched for `quiet` seconds, or what was touched is nothing to go to
 * (the sky behind). Its way there is `followsFinger`'s, with no bounce unless
 * asked: it sets off and lands softly. `amount` goes with it, 0 at home and 1
 * there, for what comes nearer or lights up meanwhile.
 */
export const GOES_TO_TOUCH = {
  about: "goes to what is touched, and home once it is left alone",
  label: "goes to touch",
  measured: { across: "x", up: "y", far: FINGER_FAR },
  takes: { touch: { input: "touched" }, thing: { input: "touchedThing" }, x: { input: "touchedAcross" }, y: { input: "touchedUp" } },
  inputs: {
    touch: "span",
    thing: { shape: "level", default: 1, label: "on a thing", about: "whether what is touched is something to go to" },
    x: { shape: "direction", default: 0, label: "across", about: "where it is, left to right" },
    y: { shape: "direction", default: 0, label: "up", about: "where it is, down to up" },
  },
  outputs: { across: "direction", up: "direction", amount: "level" },
  place: { across: "across", up: "up", far: FINGER_FAR },
  knobs: {
    quick: { default: 4, min: 0.5, max: 30, about: "how quickly it goes; low is slow" },
    bounce: { default: 0, min: 0, max: 0.9, about: "how far it goes past" },
    quiet: { default: 8, min: 0, max: 60, about: "seconds left alone before it goes home; at 0 it stays" },
  },
  nodes: {
    landed: { preset: "gate", input: "touch" },
    on: { op: "latch", value: "thing", when: "landed.on" },
    toX: { op: "latch", value: "x", when: "landed.on" },
    toY: { op: "latch", value: "y", when: "landed.on" },
    // Counted from the end of a touch: held, it is not left alone.
    alone: { op: "age", reset: "touch", limit: 61 },
    stays: { op: "compare", a: "$quiet", test: "<=", b: 0 },
    lately: { op: "compare", a: "alone", test: "<", b: "$quiet" },
    minded: { op: "add", a: "stays", b: "lately" },
    asked: { op: "multiply", a: "minded", b: "on" },
    there: { op: "compare", a: "asked", test: ">", b: 0 },
    way: { expression: "followsFinger", in: { finger: "there", x: "toX", y: "toY" }, knobs: { quick: "$quick", bounce: "$bounce" } },
    nears: { expression: "followsFinger", in: { finger: "there", x: "there", y: 0 }, knobs: { quick: "$quick", bounce: "$bounce" } },
    across: { op: "add", a: "way.across", b: 0 },
    up: { op: "add", a: "way.up", b: 0 },
    amount: { op: "add", a: "nears.across", b: 0 },
  },
} as const satisfies ExpressionDefinition;

/**
 * Goes off the way it is flicked, as far as the flick was fast, and springs
 * home after `away` seconds; at 0 it stays where it was sent, and the next
 * flick sends it from the middle again. Its way there is `followsFinger`'s.
 */
export const FLIES_OFF = {
  about: "goes off the way it is flicked, and springs home",
  label: "flies off",
  takes: { flick: { input: "flick" }, x: { input: "flickAcross" }, y: { input: "flickUp" } },
  inputs: {
    flick: "moment",
    x: { shape: "direction", default: 0, label: "across", about: "which way, left to right, as far as it is fast" },
    y: { shape: "direction", default: 0, label: "up", about: "which way, down to up, as far as it is fast" },
  },
  outputs: { across: "direction", up: "direction", speed: "level" },
  place: { across: "across", up: "up", far: FINGER_FAR },
  knobs: {
    far: { default: 0.5, min: 0, max: 1, about: "how far the fastest flick sends it" },
    away: { default: 0.35, min: 0, max: 10, about: "seconds before it comes home; at 0 it stays" },
    quick: { default: 10, min: 2, max: 30, about: "how quickly it goes; low is heavy" },
    bounce: { default: 0.35, min: 0, max: 0.9, about: "how far it goes past" },
  },
  nodes: {
    sent: { preset: "gate", input: "flick" },
    ever: { op: "latch", value: 1, when: "sent.on" },
    wayX: { op: "latch", value: "x", when: "sent.on" },
    wayY: { op: "latch", value: "y", when: "sent.on" },
    toX: { op: "multiply", a: "wayX", b: "$far" },
    toY: { op: "multiply", a: "wayY", b: "$far" },
    since: { op: "age", reset: "flick", limit: 11 },
    stays: { op: "compare", a: "$away", test: "<=", b: 0 },
    lately: { op: "compare", a: "since", test: "<", b: "$away" },
    minded: { op: "add", a: "stays", b: "lately" },
    asked: { op: "multiply", a: "minded", b: "ever" },
    out: { op: "compare", a: "asked", test: ">", b: 0 },
    way: { expression: "followsFinger", in: { finger: "out", x: "toX", y: "toY" }, knobs: { quick: "$quick", bounce: "$bounce" } },
    across: { op: "add", a: "way.across", b: 0 },
    up: { op: "add", a: "way.up", b: 0 },
    speed: { op: "add", a: "way.speed", b: 0 },
  },
} as const satisfies ExpressionDefinition;

/** Turns to face the finger, the short way round: 1 is a whole turn, 0 is up. Let go, it turns back, or at `stays` 1 goes on facing where it was. */
export const LOOKS_AT_FINGER = {
  about: "turns to face the finger",
  label: "looks at finger",
  ...FINGER,
  outputs: { turn: "direction" },
  grows: ["turn"],
  turns: true,
  each: true,
  knobs: {
    time: { default: 0.12, min: 0.01, max: 3, about: "seconds to turn most of the way" },
    stays: { default: 0, min: 0, max: 1, whole: true, about: "let go: at 0 it turns back, at 1 it goes on facing there" },
  },
  nodes: {
    dt: { op: "age", reset: 1 },
    led: { op: "compare", a: "finger", test: ">", b: 0 },
    way: { op: "math", fn: "atan2", a: "x", b: "y" },
    faces: { op: "divide", a: "way", b: 2 * Math.PI },
    last: { op: "latch", value: "faces", when: "led" },
    kept: { op: "multiply", a: "last", b: "$stays" },
    to: { op: "mix", a: "kept", b: "faces", t: "led" },
    was: { op: "previous", x: "turn" },
    back: { op: "multiply", a: "was", b: -1 },
    off: { op: "add", a: "to", b: "back" },
    // Less its nearest whole turns: never more than half of one.
    nearest: { op: "add", a: "off", b: 0.5 },
    whole: { op: "math", fn: "floor", a: "nearest" },
    without: { op: "multiply", a: "whole", b: -1 },
    short: { op: "add", a: "off", b: "without" },
    span: { op: "add", a: "dt", b: "$time" },
    share: { op: "divide", a: "dt", b: "span" },
    square: { op: "multiply", a: "short", b: "short" },
    there: { op: "compare", a: "square", test: "<", b: 0.0000000001 },
    goes: { op: "mix", a: "share", b: 1, t: "there" },
    by: { op: "multiply", a: "short", b: "goes" },
    turn: { op: "add", a: "was", b: "by" },
  },
} as const satisfies ExpressionDefinition;

/** What `draws` works out either way: what has it drawn, and how far on it is by the clock. */
const DRAWN_ON = {
  dt: { op: "age", reset: 1 },
  by: { op: "divide", a: "dt", b: "$time" },
  landed: { preset: "gate", input: "tap" },
  ever: { op: "latch", value: 1, when: "landed.on" },
  since: { op: "age", reset: "landed.on", limit: 32 },
} as const satisfies Record<string, NodeDefinition>;
/**
 * A line drawn along its own length (docs/mockups/draw-lines.html): `drawn`
 * goes from 0 to 1 as a tap lands, stays, and goes back; or stays for as long
 * as it is held. With `on` at 1 it goes on instead: where it starts goes after
 * where it ends, `gone`, until nothing of it is left, and it begins again as
 * it is played again. With `drag` it is as far as the finger has gone. `run` goes on and on, faster while
 * it is drawn, for what a line is moved along by.
 *
 * A light tap draws all of it: it says when, not how far.
 */
export const DRAWS = {
  about: "draws a line along its length, then back or on",
  label: "draws",
  takes: { tap: "moment" },
  measured: { across: "x", up: "y", far: FINGER_FAR },
  inputs: {
    tap: { shape: "moment", default: 0, label: "tapped by", about: "what draws it once" },
    hold: { shape: "span", default: 0, label: "held by", about: "what keeps it drawn for as long as it lasts" },
    finger: { shape: "span", default: 0, label: "dragged by", about: "the finger it goes with" },
    x: { shape: "direction", default: 0, label: "across", about: "where the finger is, left to right" },
    y: { shape: "direction", default: 0, label: "up", about: "where the finger is, down to up" },
  },
  outputs: { drawn: "level", gone: "level", run: "level" },
  grows: ["run"],
  draws: {
    tap: "tap", hold: "hold", finger: "finger", across: "x", up: "y",
    drawn: "drawn", gone: "gone", run: "run",
    time: "time", stay: "stay", on: "on", runs: "runs", drag: "drag", long: "long",
    ready: {
      Draw: { rest: [0, 0], touched: [0, 1], on: false, time: 0.8, stay: 0.5, taper: 0, run: 0 },
      Through: { rest: [0, 0], touched: [0, 1], on: true, time: 0.8, stay: 0.8, taper: 0, run: 0 },
      Middle: { rest: [0.5, 0.5], touched: [0, 1], on: false, time: 0.7, stay: 0.4, taper: 0, run: 0 },
      Pass: { rest: [0, 0], touched: [0, 1], on: true, time: 0.9, stay: 0.22, taper: 0.8, run: 0 },
      Run: { rest: [0, 0.3], touched: [0, 0.75], on: false, time: 0.5, stay: 0.3, taper: 0.7, run: 0.35 },
      Gaps: { rest: [0.14, 0.86], touched: [0, 1], on: false, time: 0.4, stay: 0.2, taper: 0, run: 0 },
    },
  },
  knobs: {
    time: { default: 0.8, min: 0.1, max: 2.5, about: "seconds to draw it" },
    stay: { default: 0.5, min: 0, max: 2, about: "seconds before it goes, back or on" },
    on: { default: 0, min: 0, max: 1, whole: true, about: "0 it goes back the way it came, 1 on and away" },
    runs: { default: 0, min: 0, max: 1.5, about: "how fast it goes along, in its lengths a second" },
    drag: { default: 0, min: 0, max: 3, whole: true, about: "what a finger draws it by: 1 going round it, 2 going out from it, 3 going across it" },
    long: { default: 160, min: 1, max: 2000, about: "how far out or across a finger goes for all of it, in px" },
    easing: { default: "easeInOut", about: "how it is drawn", bends: "time" },
  },
  nodes: {
    ...DRAWN_ON,
    lasts: { op: "add", a: "$time", b: "$stay" },
    soon: { op: "compare", a: "since", test: "<", b: "lasts" },
    tapped: { op: "multiply", a: "soon", b: "ever" },
    held: { op: "compare", a: "hold", test: ">", b: 0 },
    open: { op: "add", a: "tapped", b: "held" },
    sure: { op: "clamp", x: "open", min: 0, max: 1 },
    back: { op: "multiply", a: "by", b: -1 },
    step: { op: "mix", a: "back", b: "by", t: "sure" },
    was: { op: "previous", x: "in" },
    next: { op: "add", a: "was", b: "step" },
    in: { op: "clamp", x: "next", min: 0, max: 1 },
    drawn: { op: "curve", x: "in", curve: "$easing" },
    gone: { op: "constant", value: 0 },
    run: { op: "constant", value: 0 },
  },
  more: {
    unless: ["on", "runs", "drag"],
    nodes: {
      ...DRAWN_ON,
      // What has it open: a tap for a while, a hold or a finger for as long as it lasts.
      whole: { op: "add", a: "$time", b: "$stay" },
      lasts: { op: "mix", a: "whole", b: "$stay", t: "$on" },
      soon: { op: "compare", a: "since", test: "<", b: "lasts" },
      tapped: { op: "multiply", a: "soon", b: "ever" },
      held: { op: "compare", a: "hold", test: ">", b: 0 },
      led: { op: "compare", a: "finger", test: ">", b: 0 },
      kept: { op: "add", a: "held", b: "led" },
      wasKept: { op: "previous", x: "kept" },
      taken: { op: "compare", a: "kept", test: ">", b: "wasKept" },
      begins: { op: "add", a: "taken", b: "landed.on" },
      opens: { op: "add", a: "tapped", b: "kept" },
      open: { op: "compare", a: "opens", test: ">", b: 0 },
      shut: { op: "compare", a: "opens", test: "==", b: 0 },
      dragged: { op: "latch", value: "led", when: "begins" },
      // Going on, it begins again from nothing once it was all drawn, or was on its way.
      wasIn: { op: "previous", x: "in" },
      wasOut: { op: "previous", x: "out" },
      all: { op: "compare", a: "wasIn", test: ">=", b: 0.999 },
      left: { op: "compare", a: "wasOut", test: ">", b: 0 },
      either: { op: "add", a: "all", b: "left" },
      ready: { op: "multiply", a: "either", b: "begins" },
      anew: { op: "multiply", a: "ready", b: "$on" },
      cleared: { op: "clamp", x: "anew", min: 0, max: 1 },
      from: { op: "mix", a: "wasIn", b: 0, t: "cleared" },
      went: { op: "mix", a: "wasOut", b: 0, t: "cleared" },
      // By the clock: there and back; or there to the end, once begun.
      back: { op: "multiply", a: "by", b: -1 },
      homes: { op: "mix", a: "back", b: "by", t: "open" },
      begun: { op: "add", a: "from", b: "open" },
      goes: { op: "compare", a: "begun", test: ">", b: 0 },
      onward: { op: "multiply", a: "by", b: "goes" },
      paced: { op: "mix", a: "homes", b: "onward", t: "$on" },
      // By a finger: round it, clockwise from the top, as many times as it goes round; out from it; or across it.
      turned: { op: "math", fn: "atan2", a: "x", b: "y" },
      turns: { op: "divide", a: "turned", b: 2 * Math.PI },
      wasAt: { op: "previous", x: "round" },
      minus: { op: "multiply", a: "wasAt", b: -1 },
      apart: { op: "add", a: "turns", b: "minus" },
      offset: { op: "add", a: "apart", b: 0.5 },
      whole2: { op: "math", fn: "floor", a: "offset" },
      unwound: { op: "multiply", a: "whole2", b: -1 },
      near: { op: "add", a: "apart", b: "unwound" },
      rounded: { op: "add", a: "wasAt", b: "near" },
      // First touched, it is where it is: just before the top is just before the end, but for the last of it, which is the start.
      firstly: { op: "math", fn: "floor", a: "turns" },
      unfirst: { op: "multiply", a: "firstly", b: -1 },
      fresh: { op: "add", a: "turns", b: "unfirst" },
      end: { op: "compare", a: "fresh", test: ">", b: 0.94 },
      start: { op: "mix", a: "fresh", b: 0, t: "end" },
      round: { op: "mix", a: "rounded", b: "start", t: "taken" },
      x2: { op: "multiply", a: "x", b: "x" },
      y2: { op: "multiply", a: "y", b: "y" },
      sum: { op: "add", a: "x2", b: "y2" },
      far: { op: "math", fn: "sqrt", a: "sum" },
      size: { op: "divide", a: FINGER_FAR, b: "$long" },
      out1: { op: "multiply", a: "far", b: "size" },
      over: { op: "multiply", a: "x", b: "size" },
      across: { op: "add", a: "over", b: 0.5 },
      isOut: { op: "compare", a: "$drag", test: "==", b: 2 },
      isAcross: { op: "compare", a: "$drag", test: "==", b: 3 },
      one: { op: "mix", a: "round", b: "out1", t: "isOut" },
      asked: { op: "mix", a: "one", b: "across", t: "isAcross" },
      reached: { op: "clamp", x: "asked", min: 0, max: 1 },
      aim: { op: "multiply", a: "reached", b: "open" },
      fast: { op: "multiply", a: "by", b: 3 },
      slow: { op: "multiply", a: "by", b: -3 },
      under: { op: "multiply", a: "from", b: -1 },
      gap: { op: "add", a: "aim", b: "under" },
      chases: { op: "clamp", x: "gap", min: "slow", max: "fast" },
      // Let go, one that goes on stays as far as it got, and its start comes after.
      leaving: { op: "multiply", a: "shut", b: "$on" },
      follows: { op: "mix", a: "chases", b: 0, t: "leaving" },
      step: { op: "mix", a: "paced", b: "follows", t: "dragged" },
      next: { op: "add", a: "from", b: "step" },
      there: { op: "clamp", x: "next", min: 0, max: 1 },
      shown: { op: "compare", a: "there", test: ">", b: 0 },
      goesOut: { op: "multiply", a: "leaving", b: "shown" },
      outBy: { op: "multiply", a: "by", b: "goesOut" },
      further: { op: "add", a: "went", b: "outBy" },
      done: { op: "compare", a: "further", test: ">=", b: 1 },
      in: { op: "mix", a: "there", b: 0, t: "done" },
      out: { op: "mix", a: "further", b: 0, t: "done" },
      eased: { op: "curve", x: "in", curve: "$easing" },
      drawn: { op: "mix", a: "eased", b: "in", t: "dragged" },
      easedOut: { op: "curve", x: "out", curve: "$easing" },
      // As much of what is drawn: where it starts comes to where it ends.
      gone: { op: "multiply", a: "easedOut", b: "drawn" },
      // Along it, faster while it is drawn.
      faster: { op: "multiply", a: "drawn", b: 2.4 },
      times: { op: "add", a: "faster", b: 1 },
      speed: { op: "multiply", a: "times", b: "$runs" },
      ran: { expression: "accumulates", in: { by: "speed" } },
      run: { op: "add", a: "ran.amount", b: 0 },
    },
  },
} as const satisfies ExpressionDefinition;

/** Scattered values joined smoothly: `p`, from -1 to 1, a new one each time `at` passes a whole number. */
const wandered = (p: string, seed: number): Record<string, NodeDefinition> => ({
  [`${p} from`]: { op: "add", a: "whole", b: seed },
  [`${p} next`]: { op: "add", a: "whole", b: seed + 1 },
  [`${p} a`]: { op: "math", fn: "hash", a: `${p} from` },
  [`${p} b`]: { op: "math", fn: "hash", a: `${p} next` },
  [`${p} joined`]: { op: "mix", a: `${p} a`, b: `${p} b`, t: "smooth" },
  [`${p} half`]: { op: "add", a: `${p} joined`, b: -0.5 },
  [`${p} strays`]: { op: "multiply", a: `${p} half`, b: 2 },
  [`${p} goes`]: { op: "mix", a: `${p} loops`, b: `${p} strays`, t: "$wander" },
  [p]: { op: "multiply", a: `${p} goes`, b: "far.amount" },
});

/**
 * Moves about by itself: at `wander` 1 with no path to be seen, at 0 round a
 * loop (1 a circle, 2 a figure of eight). `start` is where on its way it
 * begins; each copy of a group has its own, so no two drift alike.
 */
export const DRIFTS = {
  about: "moves about by itself, never quite the same way",
  label: "drifts",
  inputs: { by: { shape: "level", default: 1, min: 0, max: 1, label: "how far", about: "how far it goes" } },
  outputs: { across: "direction", up: "direction" },
  place: { across: "across", up: "up", far: 40 },
  each: "start",
  knobs: {
    period: { default: 8, min: 0.5, max: 60, about: "seconds once round" },
    wander: { default: 1, min: 0, max: 1, about: "at 0 it keeps to its loop, at 1 to none" },
    loops: { default: 2, min: 1, max: 4, whole: true, about: "its loop: 1 a circle, 2 a figure of eight" },
    start: { default: 0, min: 0, about: "where on its way it begins" },
  },
  nodes: {
    clock: { op: "age", reset: 0 },
    rounds: { op: "divide", a: "clock", b: "$period" },
    // Any two whole starts are far apart on the way.
    apart: { op: "multiply", a: "$start", b: 0.618034 },
    at: { op: "add", a: "rounds", b: "apart" },
    angle: { op: "multiply", a: "at", b: 2 * Math.PI },
    "across loops": { op: "math", fn: "sin", a: "angle" },
    more: { op: "multiply", a: "angle", b: "$loops" },
    "up loops": { op: "math", fn: "cos", a: "more" },
    // Four places to go to in the time of one loop.
    steps: { op: "multiply", a: "at", b: 4 },
    seeded: { op: "multiply", a: "$start", b: 101 },
    along: { op: "add", a: "steps", b: "seeded" },
    whole: { op: "math", fn: "floor", a: "along" },
    under: { op: "multiply", a: "whole", b: -1 },
    part: { op: "add", a: "along", b: "under" },
    smooth: { op: "curve", x: "part", curve: "easeInOut" },
    far: { expression: "eases", in: { to: "by" }, knobs: { time: 0.3 } },
    ...wandered("across", 1),
    ...wandered("up", 5003),
  },
} as const satisfies ExpressionDefinition;

/**
 * Builds while held, and lets go of what it built at once: held it draws in,
 * let go it bursts, as far as it had built. `charge` is what has built, 0 to
 * 1, and `burst` what is let go, each to link by itself.
 */
export const CHARGES = {
  about: "builds while held; let go, it bursts as far as it built",
  label: "charges",
  inputs: { hold: "span" },
  outputs: { amount: "level", charge: "level", burst: "level" },
  knobs: {
    build: { default: 1.5, min: 0.05, max: 10, about: "seconds to build fully", starts: "edge.on" },
    easing: { default: "easeInOut", about: "how it builds", bends: "build" },
    draw: { default: 0.3, min: 0, max: 1, about: "how far it draws in as it builds" },
    release: { default: 0.12, min: 0.01, max: 5, about: "seconds for the charge to go", starts: "edge.off" },
    fall: { default: 0.8, min: 0.05, max: 5, about: "seconds for the burst to fall", starts: "edge.off" },
  },
  nodes: {
    edge: { preset: "gate", input: "hold" },
    free: { op: "compare", a: "hold", test: "<=", b: 0 },
    held: { op: "compare", a: "hold", test: ">", b: 0 },
    was: { op: "previous", x: "charge" },
    // Held: from what was left of it toward how hard it is held.
    from: { op: "latch", value: "was", when: "edge.on" },
    heldFor: { op: "age", reset: "free", limit: 10 },
    share: { op: "divide", a: "heldFor", b: "$build" },
    along: { op: "clamp", x: "share", min: 0, max: 1 },
    built: { op: "curve", x: "along", curve: "$easing" },
    builds: { op: "mix", a: "from", b: "hold", t: "built" },
    // Let go: from what it had come to.
    had: { op: "latch", value: "was", when: "edge.off" },
    freeFor: { op: "age", reset: "held", limit: 5 },
    since: { op: "divide", a: "freeFor", b: "$release" },
    after: { op: "clamp", x: "since", min: 0, max: 1 },
    gone: { op: "curve", x: "after", curve: "easeInOut" },
    leaves: { op: "mix", a: "had", b: 0, t: "gone" },
    charge: { op: "mix", a: "leaves", b: "builds", t: "held" },
    let: { op: "multiply", a: "edge.off", b: "had" },
    bursts: { expression: "pulse", in: { beat: "let" }, knobs: { rise: 0.05, fall: "$fall" } },
    burst: { op: "add", a: "bursts.amount", b: 0 },
    draws: { op: "multiply", a: "$draw", b: -1 },
    drawn: { op: "multiply", a: "charge", b: "draws" },
    amount: { op: "add", a: "burst", b: "drawn" },
  },
} as const satisfies ExpressionDefinition;

/**
 * Breathes, 0 to 1 and back, at the pace it is tapped, then slower and
 * slower until it is at a calm one: four even taps and it is with you, and
 * over `over` seconds it leads to a breath of `to` seconds. Never tapped, it
 * breathes at the calm one. It does not jump as its pace changes.
 */
export const LEADS = {
  about: "takes up the pace it is tapped at, then slows it to a calm breath",
  label: "leads",
  inputs: { tap: "moment" },
  outputs: { amount: "level", pace: "level" },
  knobs: {
    to: { default: 10, min: 2, max: 20, about: "seconds for one breath, once calm" },
    over: { default: 60, min: 1, max: 600, about: "seconds to get there", starts: "caught" },
  },
  nodes: {
    landed: { preset: "gate", input: "tap" },
    hits: { op: "history", when: "landed.on", size: 4 },
    rhythm: { preset: "steadyBeat", from: "hits" },
    caught: { op: "multiply", a: "landed.on", b: "rhythm" },
    yours: { op: "latch", value: "rhythm.interval", when: "caught", initial: "$to" as unknown as number },
    since: { op: "age", reset: "caught", limit: 600 },
    share: { op: "divide", a: "since", b: "$over" },
    along: { op: "clamp", x: "share", min: 0, max: 1 },
    led: { op: "curve", x: "along", curve: "easeInOut" },
    period: { op: "mix", a: "yours", b: "$to", t: "led" },
    pace: { op: "divide", a: 1, b: "period" },
    gone: { expression: "accumulates", in: { by: "pace" } },
    amount: { op: "wave", x: "gone.amount", shape: "sine" },
  },
} as const satisfies ExpressionDefinition;

// ---------------------------------------------------------------- memory
//
// Event history (docs/mockups/event-history.html): an entity remembers when
// something happened to it, not only what is given now. A hold is one entry,
// with how long and how strong it was, so nothing grows with how long it lasts.
// Every output is from 0 to 1, or from -1 to 1 where it has two sides.

const LAST = 8;

/**
 * The nodes that remember the last eight times `when` came, for `within`
 * seconds, called by `p`: how many (`p many`), how recent the last is
 * (`p recent`: 1 as it comes, falling to 0), how fast they come (`p pace`, in
 * ones a second) and whether the last four came evenly (`p steady`). Only
 * what came less than `lately` seconds ago counts.
 */
function recalled(p: string, when: string, lately = "$within"): Record<string, NodeDefinition> {
  const nodes: Record<string, NodeDefinition> = { [p]: { op: "history", when, size: LAST } };
  // For each: how long ago (`ago i`), whether it is lately (`in i`), how many so far (`n i`) and, between it and the one after, how long (`gap i`).
  for (let i = 0; i < LAST; i++) {
    nodes[`${p} ago ${i}`] = { op: "recall", from: p, index: i, limit: "$within" as unknown as number };
    nodes[`${p} in ${i}`] = { op: "compare", a: `${p} ago ${i}`, test: "<", b: lately };
    nodes[`${p} n ${i}`] = { op: "add", a: i === 0 ? 0 : `${p} n ${i - 1}`, b: `${p} in ${i}` };
    if (i === 0) continue;
    nodes[`${p} back ${i}`] = { op: "multiply", a: `${p} ago ${i - 1}`, b: -1 };
    nodes[`${p} since ${i}`] = { op: "add", a: `${p} ago ${i}`, b: `${p} back ${i}` };
    nodes[`${p} gap ${i}`] = { op: "multiply", a: `${p} since ${i}`, b: `${p} in ${i}` };
    nodes[`${p} sum ${i}`] = { op: "add", a: i === 1 ? 0 : `${p} sum ${i - 1}`, b: `${p} gap ${i}` };
  }
  return {
    ...nodes,
    [`${p} many`]: { op: "add", a: `${p} n ${LAST - 1}`, b: 0 },
    [`${p} gone`]: { op: "divide", a: `${p} ago 0`, b: "$within" },
    [`${p} less`]: { op: "multiply", a: `${p} gone`, b: -1 },
    [`${p} recent`]: { op: "add", a: 1, b: `${p} less` },
    // One fewer gaps than there are of them, over the time they took.
    [`${p} fewer`]: { op: "add", a: `${p} many`, b: -1 },
    [`${p} gaps`]: { op: "clamp", x: `${p} fewer`, min: 0, max: LAST },
    [`${p} pace`]: { op: "divide", a: `${p} gaps`, b: `${p} sum ${LAST - 1}` },
    [`${p} even`]: { preset: "steadyBeat", from: p },
    [`${p} steady`]: { op: "multiply", a: `${p} even`, b: `${p} in 0` },
  };
}

/** The fastest pace there is a difference to feel in, in taps a second: 1 as an output. */
export const FASTEST = 6;
/** The longest hold there is a difference to feel in, in seconds: 1 as an output. */
export const LONGEST = 4;

/** What is remembered of the taps, each eased so that nothing jumps: `TAP_MEMORY` gives them one by one. */
const TAPS = {
  about: "remembers the taps lately",
  label: "taps",
  inputs: {
    tap: "moment",
    x: { shape: "direction", default: 0, label: "across", about: "where a tap lands, left to right" },
    y: { shape: "direction", default: 0, label: "up", about: "where a tap lands, down to up" },
  },
  outputs: { count: "level", pace: "level", recent: "level", strength: "level", steady: "level", across: "direction", up: "direction" },
  knobs: { within: { default: 4, min: 0.5, max: 8, about: "seconds it looks back" } },
  nodes: {
    landed: { preset: "gate", input: "tap" },
    ...recalled("past", "landed.on"),
    share: { op: "divide", a: "past many", b: LAST },
    counted: { expression: "eases", in: { to: "share" }, knobs: { time: 0.07 } },
    count: { op: "add", a: "counted.amount", b: 0 },
    quick: { op: "divide", a: "past pace", b: FASTEST },
    kept: { op: "clamp", x: "quick", min: 0, max: 1 },
    paced: { expression: "eases", in: { to: "kept" }, knobs: { time: 0.07 } },
    pace: { op: "add", a: "paced.amount", b: 0 },
    recent: { op: "add", a: "past recent", b: 0 },
    hard: { op: "clamp", x: "tap", min: 0, max: 1 },
    struck: { op: "latch", value: "hard", when: "landed.on" },
    hit: { expression: "eases", in: { to: "struck" }, knobs: { time: 0.07 } },
    strength: { op: "add", a: "hit.amount", b: 0 },
    evened: { expression: "eases", in: { to: "past steady" } },
    steady: { op: "add", a: "evened.amount", b: 0 },
    atX: { op: "latch", value: "x", when: "landed.on" },
    atY: { op: "latch", value: "y", when: "landed.on" },
    slidX: { expression: "eases", in: { to: "atX" }, knobs: { time: 0.07 } },
    slidY: { expression: "eases", in: { to: "atY" }, knobs: { time: 0.07 } },
    across: { op: "add", a: "slidX.amount", b: 0 },
    up: { op: "add", a: "slidY.amount", b: 0 },
  },
} as const satisfies ExpressionDefinition;

/** What is remembered of the holds. `length` grows while held, and is kept once let go. */
const HOLDS = {
  about: "remembers the holds lately",
  label: "holds",
  inputs: { hold: "span" },
  outputs: { length: "level", count: "level", recent: "level", strength: "level" },
  knobs: { within: { default: 4, min: 0.5, max: 8, about: "seconds it looks back" } },
  nodes: {
    on: { op: "compare", a: "hold", test: ">", b: 0 },
    edge: { preset: "gate", input: "hold" },
    ...recalled("past", "edge.on"),
    share: { op: "divide", a: "past many", b: LAST },
    counted: { expression: "eases", in: { to: "share" }, knobs: { time: 0.07 } },
    count: { op: "add", a: "counted.amount", b: 0 },
    // Counted from when it was last free.
    free: { op: "compare", a: "hold", test: "<=", b: 0 },
    lasting: { op: "age", reset: "free", limit: LONGEST },
    lasted: { op: "latch", value: "lasting", when: "on" },
    long: { op: "divide", a: "lasted", b: LONGEST },
    lengthened: { expression: "eases", in: { to: "long" }, knobs: { time: 0.07 } },
    length: { op: "add", a: "lengthened.amount", b: 0 },
    // Full while held; then falling from when it ended.
    ...recalled("ended", "edge.off"),
    recent: { op: "mix", a: "ended recent", b: 1, t: "on" },
    hard: { op: "clamp", x: "hold", min: 0, max: 1 },
    gripped: { op: "latch", value: "hard", when: "on" },
    firmed: { expression: "eases", in: { to: "gripped" }, knobs: { time: 0.07 } },
    strength: { op: "add", a: "firmed.amount", b: 0 },
  },
} as const satisfies ExpressionDefinition;

/** `output` of `from` as a motion of its own, called `label`, with only the nodes it needs: so it is linked, named, set and saved as any other. */
function alone(from: ExpressionDefinition, output: string, label: string, about: string): ExpressionDefinition {
  const nodes: Record<string, NodeDefinition> = {};
  const take = (id: string): void => {
    if (Object.hasOwn(nodes, id) || !Object.hasOwn(from.nodes, id)) return;
    nodes[id] = from.nodes[id] as NodeDefinition;
    for (const text of JSON.stringify(nodes[id]).matchAll(/"([^"]+)"/g)) for (const name of [text[1]!, text[1]!.split(".")[0]!]) take(name);
  };
  take(output);
  const { [output]: gives, ...rest } = nodes;
  const written = JSON.stringify(rest) + JSON.stringify(gives);
  return {
    about,
    label,
    inputs: Object.fromEntries(Object.entries(from.inputs).filter(([name]) => written.includes(`:"${name}"`))),
    outputs: { amount: from.outputs[output]! },
    knobs: written.includes("$within") ? from.knobs! : {},
    nodes: { ...rest, amount: gives! },
  };
}

/** What an entity remembers of its taps, each a motion. */
export const TAP_MEMORY = {
  tapCount: alone(TAPS, "count", "tap count", "how many taps there were lately: full at eight"),
  tapPace: alone(TAPS, "pace", "tap pace", "how fast the taps came: full at six a second"),
  tapRecent: alone(TAPS, "recent", "tap recent", "how recent the last tap is: full as it lands"),
  tapStrength: alone(TAPS, "strength", "tap strength", "how strong the last tap was"),
  tapSteady: alone(TAPS, "steady", "tap steady", "whether the last four taps came evenly"),
  tapAcross: alone(TAPS, "across", "tap across", "where the last tap landed, left to right"),
  tapUp: alone(TAPS, "up", "tap up", "where the last tap landed, down to up"),
} as const;

/** What an entity remembers of its holds, each a motion. */
export const HOLD_MEMORY = {
  holdLength: alone(HOLDS, "length", "hold length", "how long the last hold was: full at four seconds"),
  holdCount: alone(HOLDS, "count", "hold count", "how many holds there were lately: full at eight"),
  holdRecent: alone(HOLDS, "recent", "hold recent", "how recent the last hold is: full while held"),
  holdStrength: alone(HOLDS, "strength", "hold strength", "how strong the last hold was"),
} as const;

/**
 * On, or off: turned on by what was played lately, and off by what comes, or
 * does not, after. Each thing that turns it has a knob, at 0 not asked; on
 * needs all that are, off any one. It starts afresh as it turns: what turned
 * it off does not count toward turning it on. `amount` is how far on it is, to
 * link as any other; `"<name>.amount=on"` is which it is.
 */
export const STATE = {
  about: "on from what is played, off by what comes after",
  label: "state",
  takes: { tap: "moment", hold: "span" },
  inputs: {
    tap: { shape: "moment", default: 0, label: "tapped by", about: "the taps it counts" },
    hold: { shape: "span", default: 0, label: "held by", about: "the holds it measures" },
  },
  outputs: { amount: "level" },
  knobs: {
    taps: { default: 0, min: 0, max: 8, whole: true, about: "on: this many taps lately" },
    pace: { default: 0, min: 0, max: FASTEST, about: "on: taps this fast, in ones a second" },
    steady: { default: 1, min: 0, max: 1, about: "on: at 1, four taps at an even pace" },
    held: { default: 0, min: 0, max: LONGEST, about: "on: a hold this long, in seconds" },
    within: { default: 4, min: 0.5, max: 8, about: "seconds it looks back" },
    quiet: { default: 3, min: 0, max: 8, about: "off: nothing played for this many seconds" },
    again: { default: 0, min: 0, max: 1, about: "off: at 1, the next tap" },
    holding: { default: 0, min: 0, max: LONGEST, about: "off: a hold this long, in seconds" },
    ease: { default: 0.4, min: 0.001, max: 4, about: "seconds it takes to go on or off" },
  },
  state: { node: "amount", phase: "on", from: "off", on: "what is asked", off: "what is asked" },
  nodes: {
    landed: { preset: "gate", input: "tap" },
    wasOn: { op: "previous", x: "amount=on" },
    wasOff: { op: "compare", a: "wasOn", test: "==", b: 0 },
    // How long it has been off, and on, less half a step: what turned it came as it turned, and only what came since counts.
    offFor: { op: "age", reset: "wasOn", limit: 9 },
    onFor: { op: "age", reset: "wasOff", limit: 9 },
    sinceOff: { op: "add", a: "offFor", b: -0.004 },
    sinceOn: { op: "add", a: "onFor", b: -0.004 },
    lately: { op: "clamp", x: "sinceOff", min: 0, max: "$within" },
    ...recalled("past", "landed.on", "lately"),
    free: { op: "compare", a: "hold", test: "<=", b: 0 },
    lasting: { op: "age", reset: "free", limit: 9 },
    // What is asked to turn it on, and whether each is so (not 0): unasked, it does not stand in the way.
    noTaps: { op: "compare", a: "$taps", test: "<=", b: 0 },
    someTaps: { op: "compare", a: "past many", test: ">=", b: "$taps" },
    noPace: { op: "compare", a: "$pace", test: "<=", b: 0 },
    // As near as it is shown: a pace right on the line is over it.
    quick: { op: "add", a: "past pace", b: 0.05 },
    somePace: { op: "compare", a: "quick", test: ">=", b: "$pace" },
    noSteady: { op: "compare", a: "$steady", test: "<", b: 0.5 },
    fourth: { op: "multiply", a: "past steady", b: "past in 3" },
    someSteady: { op: "add", a: "noSteady", b: "fourth" },
    noHeld: { op: "compare", a: "$held", test: "<=", b: 0 },
    heldLong: { op: "compare", a: "lasting", test: ">=", b: "$held" },
    heldSince: { op: "compare", a: "lasting", test: "<", b: "sinceOff" },
    heldNow: { op: "multiply", a: "heldLong", b: "heldSince" },
    okTaps: { op: "add", a: "noTaps", b: "someTaps" },
    okPace: { op: "add", a: "noPace", b: "somePace" },
    okHeld: { op: "add", a: "noHeld", b: "heldNow" },
    none1: { op: "multiply", a: "noTaps", b: "noPace" },
    none2: { op: "multiply", a: "noSteady", b: "noHeld" },
    none: { op: "multiply", a: "none1", b: "none2" },
    asked: { op: "compare", a: "none", test: "==", b: 0 },
    both1: { op: "multiply", a: "okTaps", b: "okPace" },
    both2: { op: "multiply", a: "someSteady", b: "okHeld" },
    all: { op: "multiply", a: "both1", b: "both2" },
    turnsOn: { op: "multiply", a: "all", b: "asked" },
    // Off: long enough with neither, or the next tap, or a hold.
    played: { op: "add", a: "tap", b: "hold" },
    alone: { op: "age", reset: "played", limit: 9 },
    asksQuiet: { op: "compare", a: "$quiet", test: ">", b: 0 },
    still: { op: "compare", a: "alone", test: ">=", b: "$quiet" },
    quieted: { op: "multiply", a: "still", b: "asksQuiet" },
    asksTap: { op: "compare", a: "$again", test: ">=", b: 0.5 },
    tapped: { op: "multiply", a: "landed.on", b: "asksTap" },
    asksHold: { op: "compare", a: "$holding", test: ">", b: 0 },
    holdLong: { op: "compare", a: "lasting", test: ">=", b: "$holding" },
    holdSince: { op: "compare", a: "lasting", test: "<", b: "sinceOn" },
    holdNow: { op: "multiply", a: "holdLong", b: "holdSince" },
    heldOff: { op: "multiply", a: "holdNow", b: "asksHold" },
    either: { op: "add", a: "quieted", b: "tapped" },
    turnsOff: { op: "add", a: "either", b: "heldOff" },
    amount: {
      initial: "off",
      states: {
        off: { phase: { phase: "ramp", to: 0, duration: "$ease", curve: "easeOut" }, on: { turnsOn: "on" } },
        on: { phase: { phase: "ramp", to: 1, duration: "$ease", curve: "easeOut" }, on: { turnsOff: "off" } },
      },
    },
  },
} as const satisfies ExpressionDefinition;
