// Generators: take in only time, give out a moving value. Each runs on its own
// clock, an age that is never reset, so no input starts, stops or resets it.

import type { Node, Ref, Shape } from "../../core/index.ts";

/**
 * `id`: moves between `low` and `high` once every `period` seconds, on its own
 * clock: the component's lifetime, so no input starts, stops or resets it.
 */
export function oscillator(
  id: string,
  options: { readonly low: Ref; readonly high: Ref; readonly period: number; readonly shape?: Shape },
): Record<string, Node> {
  return {
    // An age that is never reset counts the component's whole lifetime.
    [`${id}.clock`]: { op: "age", reset: 0 },
    [`${id}.cycles`]: { op: "divide", a: `${id}.clock`, b: options.period },
    [`${id}.wave`]: { op: "wave", x: `${id}.cycles`, shape: options.shape ?? "sine" },
    [id]: { op: "mix", a: options.low, b: options.high, t: `${id}.wave` },
  };
}

/**
 * `id`: a repeating level, 1 for the first `on` seconds of every `on + off`
 * seconds and 0 for the rest, starting at 1. Both lengths can be references,
 * such as inputs, so they can change while it runs. Every cycle is 1 for at
 * least one step even when a step is longer than `on`: `id.wrapped` is 1 on
 * the step a new cycle begins. `id.position` is how far through the cycle it
 * is, from 0 to 1.
 */
export function cycle(id: string, options: { readonly on: Ref; readonly off: Ref }): Record<string, Node> {
  return {
    // An age that is never reset counts the source's whole life.
    [`${id}.clock`]: { op: "age", reset: 0 },
    [`${id}.period`]: { op: "add", a: options.on, b: options.off },
    [`${id}.cycles`]: { op: "divide", a: `${id}.clock`, b: `${id}.period` },
    // The saw wave starts half way up, so start it half a cycle early.
    [`${id}.shifted`]: { op: "add", a: `${id}.cycles`, b: -0.5 },
    [`${id}.position`]: { op: "wave", x: `${id}.shifted`, shape: "saw" },
    [`${id}.share`]: { op: "divide", a: options.on, b: `${id}.period` },
    [`${id}.level`]: { op: "compare", a: `${id}.position`, test: "<", b: `${id}.share` },
    // Starts at the end of a cycle, so the first step counts as a new one.
    [`${id}.lastPosition`]: { op: "previous", x: `${id}.position`, initial: 1 },
    [`${id}.wrapped`]: { op: "compare", a: `${id}.position`, test: "<", b: `${id}.lastPosition` },
    // Either: 1 while in the on part, or on the step a cycle began.
    [`${id}.either`]: { op: "add", a: `${id}.level`, b: `${id}.wrapped` },
    [id]: { op: "clamp", x: `${id}.either`, min: 0, max: 1 },
  };
}
