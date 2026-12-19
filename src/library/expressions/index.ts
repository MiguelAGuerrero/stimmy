// Built-in expressions, as plain data (docs/expressions-plan.md): groups of
// nodes with their own inputs, outputs and knobs, named in the registry.
//
//   ramp   a building block: on start, from where it is to a value, then done
//   pulse  rise, then fall: two ramps, the first's done starting the second

import type { ExpressionDefinition } from "../../scene/index.ts";

/**
 * On `start`, moves from `from` (read at that moment) to `to` over `duration`
 * along `curve`, then holds `to` and says `done`. Before its first start it
 * holds `rest`. `active` is 1 while it moves.
 */
export const RAMP = {
  about: "on start, moves to a value over a time, then says done",
  inputs: { start: "moment", from: "level" },
  outputs: { amount: "level", active: "level", done: "moment" },
  knobs: {
    to: { default: 1, about: "where it goes" },
    duration: { default: 0.5, min: 0.001, about: "seconds to get there" },
    curve: { default: "linear", about: "how it gets there" },
    rest: { default: 0, about: "what it holds before it first starts" },
  },
  nodes: {
    origin: { op: "latch", value: "from", when: "start" },
    amount: {
      initial: "idle",
      states: {
        idle: { phase: { phase: "hold", value: "$rest" }, on: { start: "moving" } },
        moving: {
          phase: { phase: "ramp", from: "origin", to: "$to", duration: "$duration", curve: "$curve" },
          on: { start: "moving", done: "arrived" },
        },
        arrived: { phase: { phase: "hold", value: "$to" }, on: { start: "moving" } },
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
 */
export const PULSE = {
  about: "on a beat, rises, then falls back",
  inputs: { beat: "moment" },
  outputs: { amount: "level" },
  knobs: {
    height: { default: 1, about: "how high it rises" },
    rise: { default: 0.06, min: 0.001, about: "seconds to rise" },
    fall: { default: 0.45, min: 0.001, about: "seconds to fall back" },
  },
  nodes: {
    last: { op: "previous", x: "amount" },
    up: { expression: "ramp", in: { start: "beat", from: "last" }, knobs: { to: "$height", duration: "$rise", curve: "easeOut" } },
    down: { expression: "ramp", in: { start: "up.done", from: "up.amount" }, knobs: { to: 0, duration: "$fall", curve: "easeOut" } },
    // While rising, the rise; otherwise the fall.
    amount: { op: "mix", a: "down.amount", b: "up.amount", t: "up.active" },
  },
} as const satisfies ExpressionDefinition;
