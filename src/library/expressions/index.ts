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
    duration: { default: 0.5, min: 0.001, about: "seconds to get there" },
    curve: { default: "linear", about: "how it gets there" },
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
    rise: { default: 0.06, min: 0.001, about: "seconds to rise" },
    fall: { default: 0.45, min: 0.001, about: "seconds to fall back" },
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
 * While held, builds up toward `height` (1 by default); let go, it falls back
 * to 0, springing a little past it. An envelope (adsr) with its own times as
 * knobs: what a hold does, in one piece.
 */
export const SWELL = {
  about: "while held, builds up; let go, it springs back",
  label: "builds while held",
  inputs: { hold: "span" },
  outputs: { amount: "level" },
  knobs: {
    build: { default: 2.5, min: 0.001, about: "seconds to build up" },
    release: { default: 0.8, min: 0.001, about: "seconds to spring back" },
  },
  nodes: {
    held: { preset: "gate", input: "hold" },
    amount: {
      preset: "adsr",
      trigger: { on: "held.on", off: "held.off" },
      attack: { duration: "$build", curve: "easeOut" },
      sustain: 1,
      release: { duration: "$release", curve: "elasticOut" },
    },
  },
} as const satisfies ExpressionDefinition;
