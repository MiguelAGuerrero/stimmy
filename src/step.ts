// Stepping the patch over time.
//
// `step` moves the patch forward by `dt` seconds: every node is evaluated in
// order (see graph.ts), then each property adds its links' contributions over
// rest, applies its range, then applies its maximum rate, which no link can
// override. `previous` nodes take their new values last, so during a step they
// all read the step before.
//
// All memory is in a `State` value that the caller owns. It is plain data, and
// it is updated in place.

import type { Patch } from "./link.ts";
import { compile, evaluate, type CompiledGroup, type CompiledNode, type CompiledPhase, type Source } from "./graph.ts";

/** The state a group keeps; its phases keep none. */
export interface GroupState {
  /** The active phase. */
  phase: string;
  /** Seconds since the active phase began. */
  age: number;
  /** The value handed to the active phase when it began. */
  from: number;
  /** The group's value now. */
  level: number;
  /** True while stepping the group changes nothing. */
  holding: boolean;
}

/** An envelope is a group. */
export type EnvelopeState = GroupState;

export interface NodeState {
  /** The node's value after the last step. */
  output: number;
  /** Age nodes: seconds counted so far, and where counting stops (Infinity if never). */
  age?: number;
  limit?: number;
  /** Age nodes: whether the reset fired at the last step. */
  reset?: boolean;
  /** Previous nodes: whether the value changed at the last step. */
  changed?: boolean;
  /** Groups only. */
  group?: GroupState;
}

/** A view of one link, for reading. */
export interface LinkState {
  /** The link's contribution right now. */
  contribution: number;
  /** For links with envelope shorthand: the envelope's group state. */
  envelope?: GroupState;
}

export interface State {
  /** Seconds stepped so far. */
  time: number;
  /** Every node, by name, including those that presets and links expanded into. */
  nodes: Record<string, NodeState>;
  /** One entry per link, in patch order. */
  links: LinkState[];
  /** Where each property's links want it to be, after the range. */
  wanted: Record<string, number>;
  /** Each property's value: `wanted`, held back by the maximum rate. */
  values: Record<string, number>;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The starting state for a patch: nothing has happened yet. */
export function createState(patch: Patch): State {
  const program = compile(patch);
  const state: State = { time: 0, nodes: {}, links: [], wanted: {}, values: {} };
  for (const [name, property] of Object.entries(patch.properties)) {
    const range = property.range;
    const start = range ? clamp(property.rest, range.min, range.max) : property.rest;
    state.wanted[name] = start;
    state.values[name] = start;
  }
  for (const { id, node } of program.order) {
    const entry: NodeState = { output: 0 };
    if (node.op === "age") {
      // As if the last reset was long ago: a transition starts settled.
      entry.limit = node.limit ?? Infinity;
      entry.age = node.limit ?? 0;
      entry.output = entry.age;
    } else if (node.op === "latch" || node.op === "previous") {
      entry.output = node.initial ?? 0;
      entry.changed = false;
    } else if (node.op === "group") {
      entry.group = { phase: node.start, age: 0, from: 0, level: 0, holding: true };
    }
    state.nodes[id] = entry;
  }
  // Groups start at their first phase's value, which may read other nodes.
  for (const { id, group } of program.order) {
    if (group === undefined) continue;
    const gs = state.nodes[id]!.group!;
    gs.level = phaseValue(group, group.phases.get(gs.phase)!, state, {}, 0, 0);
    gs.holding = isHolding(group, gs);
    state.nodes[id]!.output = gs.level;
  }
  for (const link of program.links) {
    const view: LinkState = { contribution: 0 };
    if (link.envelope !== undefined) view.envelope = state.nodes[link.envelope]!.group!;
    state.links.push(view);
  }
  return state;
}

function read(source: Source, state: State, inputs: Readonly<Record<string, number>>): number {
  switch (source.kind) {
    case "constant":
      return source.value;
    case "node":
      return state.nodes[source.id]!.output;
    case "input":
      return inputs[source.name] ?? 0;
    default:
      throw new Error(`"${source.kind}" can only be read inside a group's phase`);
  }
}

/** A phase's value at `age`, starting from `from`. Phases hold no state, so this can be asked any number of times. */
function phaseValue(
  group: CompiledGroup,
  phase: CompiledPhase,
  state: State,
  inputs: Readonly<Record<string, number>>,
  age: number,
  from: number,
): number {
  const scratch = group.scratch;
  const readHere = (source: Source): number =>
    source.kind === "age" ? age
    : source.kind === "from" ? from
    : source.kind === "local" ? scratch[source.index]!
    : read(source, state, inputs);
  for (const step of phase.steps) {
    scratch[step.slot] = evaluate(step.node, (field) => readHere(step.sources[field]!));
  }
  return readHere(phase.output);
}

/** True when stepping the group again would change nothing. */
function isHolding(group: CompiledGroup, gs: GroupState): boolean {
  const phase = group.phases.get(gs.phase)!;
  if (phase.duration === undefined) return !phase.usesAge;
  // A finished phase with no way out stays at its end.
  return gs.age >= phase.duration && !group.done.has(gs.phase);
}

function stepGroup(group: CompiledGroup, gs: GroupState, state: State, inputs: Readonly<Record<string, number>>, dt: number): number {
  for (const trigger of group.triggers) {
    if (trigger.from.has(gs.phase) && read(trigger.when, state, inputs) !== 0) {
      gs.phase = trigger.to;
      gs.age = 0;
      gs.from = gs.level;
      break;
    }
  }
  gs.age += dt;
  // A phase can finish part way through a step: hand its end value and the
  // time left over to the next phase, so the result does not depend on the
  // step length.
  for (let guard = 0; guard < 64; guard++) {
    const phase = group.phases.get(gs.phase)!;
    const next = group.done.get(gs.phase);
    if (phase.duration === undefined || gs.age < phase.duration || next === undefined) break;
    gs.from = phaseValue(group, phase, state, inputs, phase.duration, gs.from);
    gs.age -= phase.duration;
    gs.phase = next;
  }
  gs.level = phaseValue(group, group.phases.get(gs.phase)!, state, inputs, gs.age, gs.from);
  gs.holding = isHolding(group, gs);
  return gs.level;
}

function stepNode(entry: CompiledNode, state: State, inputs: Readonly<Record<string, number>>, dt: number): void {
  const node = entry.node;
  const ns = state.nodes[entry.id]!;
  const get = (field: string) => read(entry.sources[field]!, state, inputs);
  switch (node.op) {
    case "age": {
      ns.reset = get("reset") !== 0;
      const age = ns.reset ? dt : ns.age! + dt;
      ns.age = node.limit === undefined ? age : Math.min(age, node.limit);
      ns.output = ns.age;
      break;
    }
    case "latch":
      if (get("when") !== 0) ns.output = get("value");
      break;
    case "previous":
      // Reads the last step; takes its new value at the end of this one.
      break;
    case "group":
      ns.output = stepGroup(entry.group!, ns.group!, state, inputs, dt);
      break;
    default:
      ns.output = evaluate(node, get);
  }
}

/**
 * Advance `state` by `dt` seconds for the given input values and return the
 * property values. An input that no value was supplied for counts as zero.
 */
export function step(
  patch: Patch,
  state: State,
  inputs: Readonly<Record<string, number>>,
  dt: number,
): Record<string, number> {
  const program = compile(patch);
  state.time += dt;

  for (const entry of program.order) stepNode(entry, state, inputs, dt);
  for (const entry of program.order) {
    if (entry.node.op !== "previous") continue;
    const ns = state.nodes[entry.id]!;
    const value = read(entry.sources.x!, state, inputs);
    ns.changed = value !== ns.output;
    ns.output = value;
  }

  for (const name in patch.properties) {
    state.wanted[name] = patch.properties[name]!.rest;
  }
  program.links.forEach((link, i) => {
    const contribution = state.nodes[link.output]!.output;
    state.links[i]!.contribution = contribution;
    state.wanted[link.to]! += contribution;
  });

  for (const name in patch.properties) {
    const property = patch.properties[name]!;
    let wanted = state.wanted[name]!;
    if (property.range !== undefined) {
      wanted = clamp(wanted, property.range.min, property.range.max);
      state.wanted[name] = wanted;
    }
    if (property.maxRate === undefined) {
      state.values[name] = wanted;
    } else {
      const most = property.maxRate * dt;
      const current = state.values[name]!;
      state.values[name] = current + clamp(wanted - current, -most, most);
    }
  }
  return state.values;
}

/**
 * True when stepping again with the same inputs would change nothing: every
 * age has reached its limit or is reset on every step, no previous value changed at the last step, every
 * group is holding still, and every property has caught up with its wanted
 * value. A consumer can stop stepping and drawing until an input changes.
 */
export function isSettled(state: State): boolean {
  for (const id in state.nodes) {
    const node = state.nodes[id]!;
    if (node.changed === true) return false;
    if (node.group !== undefined && !node.group.holding) return false;
    // An age reset at the last step reads the step's length. If nothing else
    // moves, the reset fires again, so it reads the same: it is not counting.
    if (node.age !== undefined && !node.reset && node.age < node.limit!) return false;
  }
  for (const name in state.values) {
    if (state.values[name] !== state.wanted[name]) return false;
  }
  return true;
}
