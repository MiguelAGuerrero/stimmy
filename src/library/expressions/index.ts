// Built-in expressions, as plain data (docs/expressions-plan.md): groups of
// nodes with their own inputs, outputs and knobs, named in the registry.
//
//   ramp   a building block: on start, from where it is to a value, then done
//   pulse  rise, then fall: two ramps, the first's done starting the second

import type { ExpressionDefinition } from "../../scene/index.ts";

/**
 * On `start`, moves from `from` (read at that moment) to `to` over `duration`
 * along `curve`, then holds `to` and says `done`. Before its first start it
 * holds `rest`. `active` is 1 while it moves. `to` and `rest` are inputs with
 * defaults, so they can be fed and move while it runs; `duration` and
 * `curve` are settings.
 */
export const RAMP = {
  about: "on start, moves to a value over a time, then says done",
  label: "moves there",
  inputs: {
    start: "moment",
    from: "level",
    to: { shape: "level", default: 1, about: "where it goes" },
    rest: { shape: "level", default: 0, about: "what it holds before it first starts" },
  },
  outputs: { amount: "level", active: "level", done: "moment" },
  knobs: {
    duration: { default: 0.5, min: 0.001, about: "seconds to get there", starts: "start" },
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

/**
 * On a beat, rises to `height`, then falls back to 0: a ramp up whose done
 * starts a ramp down. A beat while it moves starts it again from where it is.
 * `height` is an input with a default of 1, taken as the beat lands: feed it
 * the beat's own value and a harder beat gives a bigger pulse, so the pulse
 * stays simple and its richness comes from what plays it.
 */
export const PULSE = {
  about: "on a beat, rises, then falls back",
  label: "a pulse",
  inputs: { beat: "moment", height: { shape: "level", default: 1, about: "how high it rises" } },
  outputs: { amount: "level" },
  knobs: {
    rise: { default: 0.06, min: 0.001, about: "seconds to rise", starts: "beat" },
    fall: { default: 0.45, min: 0.001, about: "seconds to fall back", starts: "up.done" },
  },
  nodes: {
    last: { op: "previous", x: "amount" },
    // How high this beat takes it, held from the moment it lands.
    peak: { op: "latch", value: "height", when: "beat" },
    up: { expression: "ramp", in: { start: "beat", from: "last", to: "peak" }, knobs: { duration: "$rise", curve: "easeOut" } },
    down: { expression: "ramp", in: { start: "up.done", from: "up.amount", to: 0 }, knobs: { duration: "$fall", curve: "easeOut" } },
    // While rising, the rise; otherwise the fall.
    amount: { op: "mix", a: "down.amount", b: "up.amount", t: "up.active" },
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
  label: "builds while held",
  inputs: { hold: "span" },
  outputs: { amount: "level" },
  knobs: {
    build: { default: 2.5, min: 0.001, about: "seconds to build up", starts: "changed" },
    release: { default: 0.8, min: 0.001, about: "seconds to spring back", starts: "changed" },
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
