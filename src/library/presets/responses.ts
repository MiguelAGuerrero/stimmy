// Responses: take in a flag or a level, give out a value that unfolds over time
// in answer to it.

import type { Curve, Envelope } from "../../core/index.ts";
import type { GroupPhase, Node, Ref, Switch } from "../../core/index.ts";
import { gate } from "./detectors.ts";
import { hold, ramp } from "./phases.ts";

/**
 * `id`: follows `input`. Each change starts one ramp from wherever the value
 * is to the new input, over `duration` along `curve`. A change that arrives
 * mid-ramp cuts it and starts again from there, so the value never jumps.
 * Under constant change it behaves like a follower.
 */
export function transition(id: string, input: Ref, duration: number, curve: Curve): Record<string, Node> {
  if (!(duration > 0)) return { [id]: { op: "multiply", a: input, b: 1 } };
  return {
    [`${id}.previousInput`]: { op: "previous", x: input },
    [`${id}.changed`]: { op: "compare", a: input, test: "!=", b: `${id}.previousInput` },
    [`${id}.previous`]: { op: "previous", x: id },
    [`${id}.from`]: { op: "latch", value: `${id}.previous`, when: `${id}.changed` },
    [`${id}.age`]: { op: "age", reset: `${id}.changed`, limit: duration },
    [`${id}.progress`]: { op: "divide", a: `${id}.age`, b: duration },
    [`${id}.shaped`]: { op: "curve", x: `${id}.progress`, curve },
    // "To" is the input itself: a latch of the input on each change always equals it.
    [id]: { op: "mix", a: `${id}.from`, b: input, t: `${id}.shaped` },
  };
}

/**
 * `id`: follows `x`, but moves at most `rate` units per second, so a jump in
 * `x` becomes a straight-line slide. It starts at `initial`.
 *
 * A loop through `previous`: each step moves from last step's value toward
 * `x` by at most `rate * dt`. `id.dt` is an age reset on every step, which
 * reads the step's length.
 */
export function limitRate(id: string, x: Ref, rate: number, initial = 0): Record<string, Node> {
  if (!(rate > 0)) throw new Error(`limitRate "${id}" needs a rate above 0, not ${rate}`);
  if (rate === Infinity) return { [id]: { op: "multiply", a: x, b: 1 } };
  return {
    [`${id}.last`]: { op: "previous", x: id, initial },
    [`${id}.dt`]: { op: "age", reset: 1 },
    [`${id}.most`]: { op: "multiply", a: rate, b: `${id}.dt` },
    [`${id}.fewest`]: { op: "multiply", a: `${id}.most`, b: -1 },
    [`${id}.back`]: { op: "multiply", a: `${id}.last`, b: -1 },
    [`${id}.gap`]: { op: "add", a: x, b: `${id}.back` },
    [`${id}.move`]: { op: "clamp", x: `${id}.gap`, min: `${id}.fewest`, max: `${id}.most` },
    [id]: { op: "add", a: `${id}.last`, b: `${id}.move` },
  };
}

/**
 * `id`: an attack, decay, sustain, release envelope as a group, from 0 to 1.
 * `trigger` is either an input or node to gate (above `envelope.threshold`), or
 * the names of existing on and off triggers, such as a shared gate's.
 */
export function adsr(
  id: string,
  trigger: Ref | { readonly on: Ref; readonly off: Ref },
  envelope: Envelope,
  /** Replaces the plain hold at the sustain level, for a sustain that moves, such as a `wobble`. */
  options: { readonly sustain?: GroupPhase } = {},
): Record<string, Node> {
  const nodes: Record<string, Node> = {};
  let edges: { readonly on: Ref; readonly off: Ref };
  if (typeof trigger === "object") {
    edges = trigger;
  } else {
    Object.assign(nodes, gate(`${id}.gate`, trigger, envelope.threshold ?? 0));
    edges = { on: `${id}.gate.on`, off: `${id}.gate.off` };
  }
  const phases: Record<string, GroupPhase> = {
    idle: hold(0),
    attack: ramp(1, envelope.attack),
    sustain: options.sustain ?? hold(envelope.sustain),
    release: ramp(0, envelope.release),
  };
  if (envelope.decay !== undefined) phases.decay = ramp(envelope.sustain, envelope.decay);
  const held = envelope.decay !== undefined ? ["attack", "decay", "sustain"] : ["attack", "sustain"];
  const switches: Switch[] = [
    { from: Object.keys(phases), when: edges.on, to: "attack" },
    { from: held, when: edges.off, to: "release" },
    { from: "attack", when: "done", to: envelope.decay !== undefined ? "decay" : "sustain" },
    { from: "release", when: "done", to: "idle" },
  ];
  if (envelope.decay !== undefined) switches.push({ from: "decay", when: "done", to: "sustain" });
  nodes[id] = { op: "group", start: "idle", phases, switches };
  return nodes;
}
