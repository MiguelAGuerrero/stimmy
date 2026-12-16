// Stepping the patch over time.
//
// `resolve` says where every property would settle. `step` moves the patch
// forward by `dt` seconds: every node is evaluated in order (see graph.ts),
// then each property adds its links' contributions over rest, applies its
// range, then applies its maximum rate, which no link can override.
//
// All memory is in a `State` value that the caller owns. It is plain data, and
// it is updated in place so that stepping creates no garbage in the steady case.

import type { Patch } from "./link.ts";
import { compile, CURVES, findSwitch, settleEnvelope, type EnvelopeNode, type RampPhase } from "./graph.ts";

/** One change in a transition's input, on its way to full effect. */
export interface Task {
  /** How much the input changed by. */
  delta: number;
  /** Seconds since the task began. */
  age: number;
}

/** The state an envelope group keeps; its phases keep none. */
export interface EnvelopeState {
  /** Whether the group's input was on at the last step. */
  on: boolean;
  /** The active phase. */
  phase: string;
  /** Seconds since the active phase began. */
  age: number;
  /** The value handed to the active phase when it began. */
  from: number;
  /** The value now, usually 0 to 1; an overshooting curve can briefly leave that. */
  level: number;
  /** True while the active phase holds still, so stepping it changes nothing. */
  holding: boolean;
}

export interface NodeState {
  /** The node's value after the last step. */
  output: number;
  /** Where the node's value would settle if its inputs stayed as they are. */
  target: number;
  /** Transitions only: the input at the last step, and the changes still arriving, oldest first. */
  last?: number;
  tasks?: Task[];
  /** Envelopes only. */
  envelope?: EnvelopeState;
}

/** A view of one link, for reading. It shares its tasks and envelope with the nodes the link expanded into. */
export interface LinkState {
  /** Where the link's contribution would settle. */
  target: number;
  /** The link's contribution right now. */
  contribution: number;
  /** The link's transition tasks; empty if it has no transition. */
  tasks: Task[];
  /** Present only for links with an envelope. */
  envelope?: EnvelopeState;
}

export interface State {
  /** Seconds stepped so far. */
  time: number;
  /** Every node, by name, including those links expanded into. */
  nodes: Record<string, NodeState>;
  /** One entry per link, in patch order. */
  links: LinkState[];
  /** Where each property's links want it to be, after the range. */
  wanted: Record<string, number>;
  /** Each property's value: `wanted`, held back by the maximum rate. */
  values: Record<string, number>;
}

/** The most tasks one transition keeps. Past this, the task nearest its end is finished early. */
export const MAX_TASKS_PER_LINK = 16;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Where a ramp has got to after `age` seconds, from 0 to 1 along its curve; 1 once it is over. */
function rampProgress(phase: RampPhase, age: number): number {
  if (!(phase.duration > 0) || age >= phase.duration) return 1;
  return CURVES[phase.curve](age / phase.duration);
}

/** The starting state for a patch: no input has had any influence yet. */
export function createState(patch: Patch): State {
  const program = compile(patch);
  const state: State = { time: 0, nodes: {}, links: [], wanted: {}, values: {} };
  for (const [name, property] of Object.entries(patch.properties)) {
    const range = property.range;
    const start = range ? clamp(property.rest, range.min, range.max) : property.rest;
    state.wanted[name] = start;
    state.values[name] = start;
  }
  for (const { id, spec } of program.order) {
    const node: NodeState = { output: 0, target: 0 };
    if (spec.kind === "transition") {
      node.last = 0;
      node.tasks = [];
    } else if (spec.kind === "envelope") {
      const phase = spec.phases[spec.start]!;
      const level = phase.kind === "hold" ? phase.value : 0;
      node.envelope = { on: false, phase: spec.start, age: 0, from: level, level, holding: phase.kind === "hold" };
      node.output = level;
      node.target = level;
    }
    state.nodes[id] = node;
  }
  for (const { transition, envelope } of program.links) {
    const link: LinkState = { target: 0, contribution: 0, tasks: transition ? state.nodes[transition]!.tasks! : [] };
    if (envelope !== undefined) link.envelope = state.nodes[envelope]!.envelope!;
    state.links.push(link);
  }
  return state;
}

/** Advance an envelope group by `dt` seconds with its input on or off, and return its value. */
function stepEnvelope(node: EnvelopeNode, es: EnvelopeState, on: boolean, dt: number): number {
  const event = on && !es.on ? "on" : !on && es.on ? "off" : undefined;
  es.on = on;
  if (event !== undefined) {
    const next = findSwitch(node, es.phase, event);
    if (next !== undefined) {
      es.phase = next.to;
      es.age = 0;
      es.from = es.level;
    }
  }
  es.age += dt;

  // A ramp can finish part way through a step: hand the time left over to the
  // next phase, so the result does not depend on the step length.
  for (let guard = 0; guard < 64; guard++) {
    const phase = node.phases[es.phase]!;
    if (phase.kind === "hold") {
      es.holding = true;
      es.level = phase.value;
      return es.level;
    }
    if (es.age < phase.duration) {
      es.holding = false;
      es.level = es.from + (phase.to - es.from) * rampProgress(phase, es.age);
      return es.level;
    }
    es.level = phase.to;
    const done = findSwitch(node, es.phase, "done");
    if (done === undefined) {
      // A finished ramp with no way out stays at its end.
      es.holding = true;
      return es.level;
    }
    es.age -= Math.max(phase.duration, 0);
    es.phase = done.to;
    es.from = phase.to;
  }
  es.holding = true;
  return es.level;
}

/** Advance a transition by `dt` seconds toward `input`, and return its value. */
function stepTransition(duration: number, curve: (t: number) => number, node: NodeState, input: number, dt: number): number {
  if (!(duration > 0)) {
    node.last = input;
    return input;
  }
  const tasks = node.tasks!;
  // Existing tasks age first, so a task that starts now begins at age zero
  // and has moved by the end of its first step.
  for (const task of tasks) task.age += dt;
  if (input !== node.last) {
    if (tasks.length >= MAX_TASKS_PER_LINK) tasks.shift();
    tasks.push({ delta: input - node.last!, age: dt });
    node.last = input;
  }
  let remaining = 0;
  let live = 0;
  for (const task of tasks) {
    const progress = task.age / duration;
    if (progress >= 1) continue;
    remaining += task.delta * (1 - curve(progress));
    tasks[live++] = task;
  }
  tasks.length = live;
  // Measured back from the input, so finished tasks leave no rounding error.
  return input - remaining;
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

  for (const { id, spec, fromNode } of program.order) {
    const node = state.nodes[id]!;
    const source = fromNode ? state.nodes[spec.from]! : undefined;
    const input = source ? source.output : (inputs[spec.from] ?? 0);
    const settledInput = source ? source.target : input;
    switch (spec.kind) {
      case "gate": {
        const threshold = spec.threshold ?? 0;
        node.output = input > threshold ? 1 : 0;
        node.target = settledInput > threshold ? 1 : 0;
        break;
      }
      case "scale":
        node.output = input * spec.by;
        node.target = settledInput * spec.by;
        break;
      case "transition":
        node.output = stepTransition(spec.duration, CURVES[spec.curve], node, input, dt);
        node.target = settledInput;
        break;
      case "envelope": {
        const threshold = spec.threshold ?? 0;
        node.output = stepEnvelope(spec, node.envelope!, input > threshold, dt);
        node.target = settleEnvelope(spec, settledInput > threshold);
        break;
      }
    }
  }

  for (const name in patch.properties) {
    state.wanted[name] = patch.properties[name]!.rest;
  }
  program.links.forEach(({ link, output }, i) => {
    const node = state.nodes[output]!;
    const view = state.links[i]!;
    view.contribution = node.output;
    view.target = node.target;
    state.wanted[link.to]! += node.output;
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
 * True when stepping again with the same inputs would change nothing: no task
 * is running, no envelope is in a moving phase, and every property has caught
 * up with its wanted value. A consumer can stop stepping and drawing until an
 * input changes.
 */
export function isSettled(state: State): boolean {
  for (const id in state.nodes) {
    const node = state.nodes[id]!;
    if (node.tasks !== undefined && node.tasks.length > 0) return false;
    if (node.envelope !== undefined && !node.envelope.holding) return false;
  }
  for (const name in state.values) {
    if (state.values[name] !== state.wanted[name]) return false;
  }
  return true;
}
