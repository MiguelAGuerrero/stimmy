// Stepping the patch over time.
//
// `step` moves the patch forward by `dt` seconds: every node is evaluated in
// order (see graph.ts), properties included, since each compiles to nodes that
// sum its links over rest, apply its range, then its maximum rate. `previous`
// and `delay` nodes take their new values last, so during a step they all read the step
// before.
//
// All memory is in a `State` value that the caller owns. It is plain data, and
// it is updated in place. Stepping reads nothing else: no clock, no globals, no
// randomness. A state saved as JSON and loaded again continues exactly as the
// original would.

import { delayed } from "./delay.ts";
import { logged } from "./log.ts";
import { finiteInput, keepFinite } from "./finite.ts";
import type { Patch } from "./link.ts";
import { compile, evaluate, folded, NEVER, type CompiledGroup, type CompiledNode, type CompiledPhase, type Source } from "./graph.ts";
import { runnerFor, runStep } from "./bind.ts";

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

export interface NodeState {
  /** The node's value after the last step. */
  output: number;
  /** Age nodes: seconds counted so far, and where counting stops (absent if never). */
  age?: number;
  limit?: number;
  /** Age nodes: whether the reset fired at the last step. */
  reset?: boolean;
  /** Previous nodes: whether the value changed at the last step. Delay nodes: that, or whether it is still to. Log nodes: whether it holds anything, how long ago that was still changing. */
  changed?: boolean;
  /** Delay nodes: what the value has been, each time it changed: time, value, time, value, oldest first (delay.ts). */
  past?: number[];
  /** History nodes: when each remembered event happened, newest first, in seconds on `time`'s clock. */
  events?: number[];
  /** Log nodes: what happened, each its time and what was so then, oldest first (log.ts). */
  kept?: number[];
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

/** Whether two pieces of plain data say the same; a field left undefined is one not there. */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  for (const key in x) if (!same(x[key], y[key])) return false;
  for (const key in y) if (y[key] !== undefined && x[key] === undefined) return false;
  return true;
}

/** A node's memory, apart from the one it was copied from. */
function copyOf(node: NodeState): NodeState {
  const copy = { ...node };
  if (node.events !== undefined) copy.events = [...node.events];
  if (node.past !== undefined) copy.past = [...node.past];
  if (node.kept !== undefined) copy.kept = [...node.kept];
  if (node.group !== undefined) copy.group = { ...node.group };
  return copy;
}

/**
 * A state for the patch `to`, continuing from `state`, which was stepped with
 * the patch `from`: for changing a running entity's patch, such as when a
 * rack is assigned or removed. A node defined exactly the same way in
 * both keeps its memory; any other node of `to` starts as in `createState`;
 * nodes only in `from` are dropped. Time and property values carry over.
 * `state` itself is not changed.
 */
export function carryState(from: Patch, state: State, to: Patch): State {
  const before = new Map(compile(from).order.map(({ id, node }) => [id, node]));
  const next = createState(to);
  next.time = state.time;
  for (const { id, node } of compile(to).order) {
    if (state.nodes[id] && same(before.get(id), node)) next.nodes[id] = copyOf(state.nodes[id]);
  }
  for (const name of Object.keys(next.values)) {
    if (name in state.values) {
      next.values[name] = state.values[name]!;
      next.wanted[name] = state.wanted[name]!;
    }
  }
  return next;
}

/** The starting state for a patch: nothing has happened yet. */
export function createState(patch: Patch): State {
  const program = compile(patch);
  const state: State = { time: 0, nodes: {}, links: [], wanted: {}, values: {} };
  for (const { id, node } of program.order) {
    const entry: NodeState = { output: 0 };
    if ((node.op === "age" || node.op === "recall") && node.limit !== undefined) entry.limit = node.limit;
    if (node.op === "age") {
      // As if the last reset was long ago: a transition starts settled.
      entry.age = node.limit ?? 0;
      entry.output = entry.age;
    } else if (node.op === "latch" || node.op === "previous") {
      entry.output = node.initial ?? 0;
      entry.changed = false;
    } else if (node.op === "delay") {
      entry.past = [];
      entry.changed = false;
    } else if (node.op === "log") {
      entry.kept = [];
      entry.changed = false;
    } else if (node.op === "group") {
      entry.group = { phase: node.start, age: 0, from: 0, level: 0, holding: true };
    } else if (node.op === "history") {
      entry.events = [];
    } else if (node.op === "recall") {
      entry.output = node.limit ?? NEVER;
    }
    state.nodes[id] = entry;
  }
  for (const { name, start } of program.properties) {
    state.wanted[name] = start;
    state.values[name] = start;
    state.nodes[name]!.output = start;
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
      return finiteInput(inputs[source.name]);
    case "phase":
      return state.nodes[source.group]!.group!.phase === source.phase ? 1 : 0;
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
      if (get("when") !== 0) ns.output = keepFinite(get("value"), ns.output);
      break;
    case "previous":
    case "delay":
    case "log":
      // Reads the last step; takes its new value at the end of this one.
      break;
    case "group":
      ns.output = stepGroup(entry.group!, ns.group!, state, inputs, dt);
      break;
    case "history":
      if (get("when") !== 0) {
        // At the start of the step, as `age` counts, so its age now is dt.
        ns.events!.unshift(state.time - dt);
        if (ns.events!.length > node.size) ns.events!.pop();
      }
      ns.output = ns.events!.length;
      break;
    case "recall": {
      const time = state.nodes[node.from]!.events![node.index];
      const age = time === undefined ? NaN : state.time - time;
      if (Number.isFinite(age)) {
        // Like an age node: it changes until it reaches its limit.
        ns.age = node.limit === undefined ? age : Math.min(age, node.limit);
        ns.output = ns.age;
      } else {
        // Never happened, or infinitely long ago (resolve): it no longer changes.
        delete ns.age;
        ns.output = node.limit ?? NEVER;
      }
      break;
    }
    case "among": {
      const { fields, log, steps, output, fold, only, at } = entry.among!;
      const kept = log === undefined ? [] : state.nodes[log]!.kept!;
      // Each of what a log keeps as numbers: how long ago, then what was so.
      const others = log === undefined ? entry.among!.others : Array.from({ length: kept.length / fields }, (_, k) =>
        Array.from({ length: fields }, (_, f): Source => ({ kind: "constant", value: f === 0 ? state.time - kept[k * fields]! : kept[k * fields + f]! })));
      const scratch: number[] = [];
      let sum = 0;
      let many = 0;
      const place = at === undefined ? undefined : Math.floor(read(at, state, inputs) + 0.5);
      for (const other of place === undefined ? others : others.slice(Math.max(0, place), Math.max(0, place + 1))) {
        const here = (source: Source): number =>
          source.kind === "theirs" ? read(other[source.index]!, state, inputs)
          : source.kind === "local" ? scratch[source.index]!
          : read(source, state, inputs);
        for (const inner of steps) scratch[inner.slot] = evaluate(inner.node, (field) => here(inner.sources[field]!));
        if (only !== undefined && here(only) === 0) continue;
        sum = folded(fold, sum, here(output), many++);
      }
      ns.output = sum;
      break;
    }
    default:
      ns.output = evaluate(node, get);
  }
}

/**
 * Advance `state` by `dt` seconds for the given input values and return the
 * property values. An input that no value was supplied for counts as zero.
 *
 * The patch is compiled for this state (bind.ts) on its first step and kept:
 * a step then runs functions bound to the state's own node entries, so update
 * those in place and never replace them; a state with a new `nodes` object is
 * bound again.
 */
export function step(
  patch: Patch,
  state: State,
  inputs: Readonly<Record<string, number>>,
  dt: number,
): Record<string, number> {
  return runStep(runnerFor(compile(patch), state), state, inputs, dt);
}

/**
 * `step` as plainly as it can be written: every node read by name, one at a
 * time. Slow; it is the reference the compiled `step` is held to, value for
 * value (test/compiled.test.ts).
 */
export function referenceStep(
  patch: Patch,
  state: State,
  inputs: Readonly<Record<string, number>>,
  dt: number,
): Record<string, number> {
  const program = compile(patch);
  state.time += dt;

  for (const entry of program.order) stepNode(entry, state, inputs, dt);
  // Logs first, so they keep what this step came to.
  for (const { id, node, sources } of program.order) {
    if (node.op !== "log") continue;
    const ns = state.nodes[id]!;
    ns.output = logged(ns.kept!, node, state.time, dt, (k, f) => read(sources[f === 0 ? `${k} when` : `${k} is ${node.keeps[f - 1]!}`]!, state, inputs));
    ns.changed = ns.output > 0;
  }
  for (const entry of program.order) {
    const node = entry.node;
    if (node.op !== "previous" && node.op !== "delay") continue;
    const ns = state.nodes[entry.id]!;
    const now = keepFinite(read(entry.sources.x!, state, inputs), ns.output);
    const value = node.op === "delay" ? delayed(ns.past!, state.time, dt, node.seconds, now) : now;
    ns.changed = value !== ns.output || (ns.past?.length ?? 0) > 2;
    ns.output = value;
  }

  program.links.forEach((link, i) => {
    state.links[i]!.contribution = state.nodes[link.output]!.output;
  });
  for (const property of program.properties) {
    state.wanted[property.name] = read(property.wanted, state, inputs);
    state.values[property.name] = state.nodes[property.name]!.output;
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
    if (node.age !== undefined && !node.reset && node.age < (node.limit ?? Infinity)) return false;
  }
  for (const name in state.values) {
    if (state.values[name] !== state.wanted[name]) return false;
  }
  return true;
}
