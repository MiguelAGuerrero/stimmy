// States: take in flags, give out a phase. A state is a group with named
// phases, switched by flags; anything can read which phase it is in as
// "group=phase". Also here: the phases groups are made of (hold, ramp,
// wobble), which responses such as adsr use too.

import type { Phase as EnvelopePhase } from "../link.ts";
import type { GroupPhase, Node, Ref, Shape } from "../graph.ts";
import { gate, steadyBeat } from "./detectors.ts";

/** A phase that holds `value` until a trigger leaves it. */
export function hold(value: Ref): GroupPhase {
  return { output: value };
}

/** A phase that moves from the value it was handed to `to` over `phase.duration`, then is done. */
export function ramp(to: Ref, phase: EnvelopePhase): GroupPhase {
  if (!(phase.duration > 0)) return { output: to, duration: 0 };
  return {
    duration: phase.duration,
    nodes: {
      progress: { op: "divide", a: "@age", b: phase.duration },
      clamped: { op: "clamp", x: "progress", min: 0, max: 1 },
      shaped: { op: "curve", x: "clamped", curve: phase.curve },
      value: { op: "mix", a: "@from", b: to, t: "shaped" },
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

/**
 * `id`: a group with phases calm, excited and settle; its value is a hue
 * offset in degrees, 0 while calm.
 *
 * A detection is a tap (`tapOn`) that completes a steady bar in `taps`. It
 * moves calm (or settle) to excited, where the hue swings `depth` degrees
 * either way, one full swing every two beats of the detected tempo. Excited
 * ends `lasts` seconds after the last detection, and settle eases the hue back
 * to 0.
 *
 * Also: `id.detected` (1 on a detecting tap), `id.beat` (seconds, latched at
 * the last detection), `id.since` (seconds since it, up to `lasts`).
 */
export function excitedState(
  id: string,
  { taps, tapOn, depth = 60, lasts = 3 }: { taps: string; tapOn: Ref; depth?: number; lasts?: number },
): Record<string, Node> {
  return {
    ...steadyBeat(`${id}.rhythm`, taps),
    [`${id}.detected`]: { op: "multiply", a: tapOn, b: `${id}.rhythm` },
    [`${id}.beat`]: { op: "latch", value: `${id}.rhythm.interval`, when: `${id}.detected`, initial: 0.5 },
    [`${id}.swing`]: { op: "multiply", a: `${id}.beat`, b: 2 },
    [`${id}.since`]: { op: "age", reset: `${id}.detected`, limit: lasts },
    ...gate(`${id}.lapsed`, `${id}.since`, lasts - 1e-9),
    [id]: {
      op: "group",
      start: "calm",
      phases: {
        calm: hold(0),
        excited: wobble(0, depth, `${id}.swing`),
        settle: ramp(0, { duration: 0.4, curve: "easeOut" }),
      },
      switches: [
        { from: ["calm", "settle"], when: `${id}.detected`, to: "excited" },
        { from: "excited", when: `${id}.lapsed.on`, to: "settle" },
        { from: "settle", when: "done", to: "calm" },
      ],
    },
  };
}
