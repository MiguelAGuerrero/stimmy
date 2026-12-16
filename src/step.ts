// Step 3 of the modulation core: transitions over time.
//
// `resolve` says where every property should be. `step` moves the properties
// there over time, under two rules that live in different places:
//
//   - A link may declare a transition. Each time its input's influence changes,
//     the link starts a task that delivers that change over the transition's
//     duration along its curve. Tasks overlap and add, so a change that arrives
//     mid-transition does not cause a jump.
//   - A property may declare a maximum rate. Whatever its links ask for, the
//     property's value moves toward the wanted value no faster than that.
//
//   - A link may instead declare an envelope. Its input then acts as a trigger:
//     turning on starts an attack, turning off starts a release from wherever
//     the level got to. See `Envelope` in link.ts.
//
// Order inside a property: add link contributions over rest, apply the range,
// then apply the maximum rate.
//
// All memory is in a `State` value that the caller owns. It is plain data, and
// it is updated in place so that stepping creates no garbage in the steady case.

import type { Curve, Envelope, Patch, Phase } from "./link.ts";

/** One change in a link's influence, on its way to full effect. */
export interface Task {
  /** How much the link's influence changed by. */
  delta: number;
  /** Seconds since the task began. */
  age: number;
}

export type EnvelopePhase = "idle" | "attack" | "decay" | "sustain" | "release";

export interface EnvelopeState {
  /** Whether the link's input was on at the last step. */
  on: boolean;
  phase: EnvelopePhase;
  /** Seconds since the current phase began. */
  age: number;
  /** The level when the current phase began. */
  from: number;
  /** The level now, usually 0 to 1; an overshooting curve can briefly leave that. */
  level: number;
}

export interface LinkState {
  /** The link's influence once all its tasks have finished: input * scale. */
  target: number;
  /** The link's influence right now. */
  contribution: number;
  /** Changes still arriving, oldest first. */
  tasks: Task[];
  /** Present only for links with an envelope. */
  envelope?: EnvelopeState;
}

export interface State {
  /** Seconds stepped so far. */
  time: number;
  /** One entry per link, in patch order. */
  links: LinkState[];
  /** Where each property's links want it to be, after the range. */
  wanted: Record<string, number>;
  /** Each property's value: `wanted`, held back by the maximum rate. */
  values: Record<string, number>;
}

/** The most tasks one link keeps. Past this, the task nearest its end is finished early. */
export const MAX_TASKS_PER_LINK = 16;

const CURVES: Record<Curve, (t: number) => number> = {
  linear: (t) => t,
  easeIn: (t) => t * t * t,
  easeOut: (t) => 1 - (1 - t) ** 3,
  easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  // Goes about 10% past the end, then settles.
  backOut: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  // Rings past the end and back a few times, the first swing about 37%.
  elasticOut: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
};

/** Where `phase` has got to after `age` seconds, from 0 to 1 along its curve; 1 once it is over. */
function phaseProgress(phase: Phase, age: number): number {
  if (!(phase.duration > 0) || age >= phase.duration) return 1;
  return CURVES[phase.curve](age / phase.duration);
}

/** Advance an envelope by `dt` seconds with its input on or off, and return its level. */
function stepEnvelope(envelope: Envelope, es: EnvelopeState, on: boolean, dt: number): number {
  if (on && !es.on) {
    es.phase = "attack";
    es.age = 0;
    es.from = es.level;
  } else if (!on && es.on) {
    es.phase = "release";
    es.age = 0;
    es.from = es.level;
  }
  es.on = on;
  es.age += dt;

  // A short phase can end part way through a step: carry the time left over
  // into the next phase, so the result does not depend on the step length.
  for (;;) {
    switch (es.phase) {
      case "attack": {
        const phase = envelope.attack;
        if (es.age < phase.duration) {
          es.level = es.from + (1 - es.from) * phaseProgress(phase, es.age);
          return es.level;
        }
        es.age -= Math.max(phase.duration, 0);
        es.phase = "decay";
        es.from = 1;
        continue;
      }
      case "decay": {
        const phase = envelope.decay;
        if (phase !== undefined && es.age < phase.duration) {
          es.level = 1 + (envelope.sustain - 1) * phaseProgress(phase, es.age);
          return es.level;
        }
        es.age -= Math.max(phase?.duration ?? 0, 0);
        es.phase = "sustain";
        continue;
      }
      case "sustain":
        es.level = envelope.sustain;
        return es.level;
      case "release": {
        const phase = envelope.release;
        if (es.age < phase.duration) {
          es.level = es.from * (1 - phaseProgress(phase, es.age));
          return es.level;
        }
        es.phase = "idle";
        es.age = 0;
        es.level = 0;
        return 0;
      }
      case "idle":
        es.level = 0;
        return 0;
    }
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The starting state for a patch: no input has had any influence yet. */
export function createState(patch: Patch): State {
  const state: State = { time: 0, links: [], wanted: {}, values: {} };
  for (const [name, property] of Object.entries(patch.properties)) {
    const range = property.range;
    if (range !== undefined && !(range.min <= range.max)) {
      throw new Error(`Property "${name}" has a range whose min is above its max`);
    }
    const start = range ? clamp(property.rest, range.min, range.max) : property.rest;
    state.wanted[name] = start;
    state.values[name] = start;
  }
  for (const link of patch.links) {
    if (!(link.to in patch.properties)) {
      throw new Error(`Link from "${link.from}" targets unknown property "${link.to}"`);
    }
    if (link.envelope !== undefined && link.transition !== undefined) {
      throw new Error(`Link from "${link.from}" to "${link.to}" has both a transition and an envelope`);
    }
    const linkState: LinkState = { target: 0, contribution: 0, tasks: [] };
    if (link.envelope !== undefined) {
      linkState.envelope = { on: false, phase: "idle", age: 0, from: 0, level: 0 };
    }
    state.links.push(linkState);
  }
  return state;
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
  state.time += dt;

  for (const name in patch.properties) {
    state.wanted[name] = patch.properties[name]!.rest;
  }

  for (let i = 0; i < patch.links.length; i++) {
    const link = patch.links[i]!;
    const linkState = state.links[i]!;
    const input = inputs[link.from] ?? 0;
    const target = input * link.scale;
    const transition = link.transition;
    const envelope = link.envelope;

    if (envelope !== undefined) {
      const on = input > (envelope.threshold ?? 0);
      linkState.target = on ? envelope.sustain * link.scale : 0;
      linkState.contribution = stepEnvelope(envelope, linkState.envelope!, on, dt) * link.scale;
    } else if (transition === undefined || !(transition.duration > 0)) {
      linkState.target = target;
      linkState.contribution = target;
    } else {
      const tasks = linkState.tasks;
      // Existing tasks age first, so a task that starts now begins at age zero
      // and has moved by the end of its first step.
      for (const task of tasks) task.age += dt;
      if (target !== linkState.target) {
        if (tasks.length >= MAX_TASKS_PER_LINK) tasks.shift();
        tasks.push({ delta: target - linkState.target, age: dt });
        linkState.target = target;
      }
      const curve = CURVES[transition.curve];
      let remaining = 0;
      let live = 0;
      for (const task of tasks) {
        const progress = task.age / transition.duration;
        if (progress >= 1) continue;
        remaining += task.delta * (1 - curve(progress));
        tasks[live++] = task;
      }
      tasks.length = live;
      // Measured back from the target, so finished tasks leave no rounding error.
      linkState.contribution = target - remaining;
    }
    state.wanted[link.to]! += linkState.contribution;
  }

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
 * is running, no envelope is attacking, decaying or releasing, and every
 * property has caught up with its wanted value. A consumer can stop stepping
 * and drawing until an input changes.
 */
export function isSettled(state: State): boolean {
  for (const linkState of state.links) {
    if (linkState.tasks.length > 0) return false;
    const phase = linkState.envelope?.phase;
    if (phase === "attack" || phase === "decay" || phase === "release") return false;
  }
  for (const name in state.values) {
    if (state.values[name] !== state.wanted[name]) return false;
  }
  return true;
}
