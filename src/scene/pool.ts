// A pool: a fixed number of instances of one patch, reserved up front.
//
// An instance is one `State` of a shared, compiled patch. Waking an instance
// is how something appears; nothing is created or thrown away while running,
// so rapid input cannot grow the scene. The pool never decides to wake
// anything: a consumer does, usually in response to an event.
//
//   - Every instance lives for the pool's fixed `lifetime` after it is woken.
//   - Waking claims a free instance. If none is free, the one woken longest
//     ago is recycled: with equal lifetimes, it is the nearest to its end.
//   - Starting values are handed in at waking and hold steady as inputs for
//     the instance's whole life. The input "wake" is 1 on its first step only;
//     the patch must restart itself on it, since its state is reused.
//   - Only live instances are stepped. A resting one keeps its last values.

import type { Patch } from "../core/index.ts";
import { createState, step, type State } from "../core/index.ts";

export interface Instance {
  /** The instance's memory: a state of the pool's patch. */
  state: State;
  /** Seconds since it was woken; not below the lifetime means resting. */
  age: number;
  /** The inputs it was woken with, held for its whole life. */
  start: Record<string, number>;
  /** What it steps on: `start` with "wake", made once at waking so a step allocates nothing. */
  inputs: Record<string, number>;
  /** True until the instance's first step after waking. */
  woken: boolean;
  /** How many times instances of this pool had been woken when this one was: orders them by waking. */
  wakeCount: number;
}

export interface Pool {
  readonly patch: Patch;
  /** Seconds an instance stays live after waking. */
  readonly lifetime: number;
  readonly instances: Instance[];
  /** How many times any instance has been woken. */
  wakes: number;
}

/** A pool of `size` resting instances of `patch`. */
export function createPool(patch: Patch, size: number, lifetime: number): Pool {
  if (!(Number.isInteger(size) && size >= 1)) throw new Error(`A pool needs a size of 1 or more, not ${size}`);
  if (!(lifetime > 0)) throw new Error(`A pool needs a lifetime above 0, not ${lifetime}`);
  const instances = Array.from({ length: size }, (): Instance => ({
    state: createState(patch),
    age: lifetime,
    start: {},
    inputs: {},
    woken: false,
    wakeCount: 0,
  }));
  return { patch, lifetime, instances, wakes: 0 };
}

export const isLive = (pool: Pool, instance: Instance): boolean => instance.age < pool.lifetime;

/**
 * The instance `wake` would choose next: a free one if there is one,
 * otherwise the one woken longest ago.
 */
export function nextToWake(pool: Pool): number {
  let chosen = 0;
  for (let i = 0; i < pool.instances.length; i++) {
    const instance = pool.instances[i]!;
    const best = pool.instances[chosen]!;
    const free = !isLive(pool, instance);
    if (free !== !isLive(pool, best) ? free : instance.wakeCount < best.wakeCount) chosen = i;
  }
  return chosen;
}

/**
 * Wake an instance with starting values, and return its index: a free one if
 * there is one, otherwise the one woken longest ago, which is cut short.
 */
export function wake(pool: Pool, start: Readonly<Record<string, number>>): number {
  const chosen = nextToWake(pool);
  // The instance keeps its state: the patch restarts itself on "wake".
  const instance = pool.instances[chosen]!;
  instance.age = 0;
  instance.start = { ...start };
  instance.inputs = { ...start, wake: 1 };
  instance.woken = true;
  instance.wakeCount = ++pool.wakes;
  return chosen;
}

/** Step one instance by `dt` seconds, if it is live, with its starting values as inputs. */
export function stepInstance(pool: Pool, instance: Instance, dt: number): void {
  if (!isLive(pool, instance)) return;
  step(pool.patch, instance.state, instance.inputs, dt);
  instance.inputs.wake = 0;
  instance.woken = false;
  instance.age += dt;
}

/** Step every live instance by `dt` seconds, with its starting values as inputs. */
export function stepPool(pool: Pool, dt: number): void {
  for (const instance of pool.instances) stepInstance(pool, instance, dt);
}
