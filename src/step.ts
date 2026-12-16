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
// Order inside a property: add link contributions over rest, apply the range,
// then apply the maximum rate.
//
// All memory is in a `State` value that the caller owns. It is plain data, and
// it is updated in place so that stepping creates no garbage in the steady case.

import type { Curve, Patch } from "./link.ts";

/** One change in a link's influence, on its way to full effect. */
export interface Task {
  /** How much the link's influence changed by. */
  delta: number;
  /** Seconds since the task began. */
  age: number;
}

export interface LinkState {
  /** The link's influence once all its tasks have finished: input * scale. */
  target: number;
  /** The link's influence right now. */
  contribution: number;
  /** Changes still arriving, oldest first. */
  tasks: Task[];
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
};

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
    state.links.push({ target: 0, contribution: 0, tasks: [] });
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
    const target = (inputs[link.from] ?? 0) * link.scale;
    const transition = link.transition;

    if (transition === undefined || !(transition.duration > 0)) {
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
