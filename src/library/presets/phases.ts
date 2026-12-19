// Phases: the pieces a group is made of. Not a category of their own: they
// are building blocks for responses (adsr is a group of them) and for a
// entity's own states, which are described with the entity.

import type { Phase as EnvelopePhase } from "../../core/index.ts";
import type { GroupPhase, Ref, Shape } from "../../core/index.ts";

/** A phase that holds `value` until a trigger leaves it. */
export function hold(value: Ref): GroupPhase {
  return { output: value };
}

/**
 * A phase that moves from the value it was handed to `to` over
 * `phase.duration`, then is done. `from` starts it somewhere else instead,
 * such as a value latched as it began.
 */
export function ramp(to: Ref, phase: EnvelopePhase, from: Ref = "@from"): GroupPhase {
  if (!(phase.duration > 0)) return { output: to, duration: 0 };
  return {
    duration: phase.duration,
    nodes: {
      progress: { op: "divide", a: "@age", b: phase.duration },
      clamped: { op: "clamp", x: "progress", min: 0, max: 1 },
      shaped: { op: "curve", x: "clamped", curve: phase.curve },
      value: { op: "mix", a: from, b: to, t: "shaped" },
    },
    output: "value",
  };
}

/**
 * A phase that holds near `value`, moving `depth` above and below it once
 * every `period` seconds. Its clock is the phase's own age, so it starts
 * afresh each time the phase is entered, from exactly `value`.
 */
export function wobble(value: Ref, depth: Ref, period: Ref, shape: Shape = "sine"): GroupPhase {
  return {
    nodes: {
      cycles: { op: "divide", a: "@age", b: period },
      wave: { op: "wave", x: "cycles", shape },
      // From 0..1 to -1..1, so the phase starts at its value.
      swing: { op: "add", a: "wave", b: -0.5 },
      offset: { op: "multiply", a: "swing", b: depth },
      both: { op: "multiply", a: "offset", b: 2 },
      value: { op: "add", a: value, b: "both" },
    },
    output: "value",
  };
}
