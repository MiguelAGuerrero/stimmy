// The patch: properties, links into them, and optional nodes (see graph.ts).
//
// `resolve` answers "where would every property settle if these inputs were
// held?". Getting there over time is `step` in step.ts.

import type { Node } from "./graph.ts";
import { createState, isSettled, step } from "./step.ts";

/** A named number that sits at `rest` when nothing is acting on it. */
export interface Property {
  readonly rest: number;
  /** The lowest and highest values the property may take. Unlimited if absent. */
  readonly range?: Range;
  /**
   * The fastest the property may change, in units per second, whatever its
   * links ask for. Unlimited if absent. Only `step` uses this.
   */
  readonly maxRate?: number;
}

export interface Range {
  readonly min: number;
  readonly max: number;
}

/**
 * How a link's amount (its value times its scale) combines with the others
 * on its property (docs/model-review.md, point 8):
 *
 *   set       replaces the rest: `offset` plus the amount. A property's base,
 *             as a mapped knob sets it (docs/mappings-plan.md); the others
 *             act on top of it. Where several set one property, the last
 *             written wins
 *   add       added to the rest (the default)
 *   multiply  the sum so far times 1 + amount: an amount of 0 changes nothing,
 *             -1 takes it to 0, 1 doubles it
 *   mix       the value so far moved toward `toward` by the amount, held to
 *             0 to 1: at 1 it is `toward`, whatever else acted on it
 *
 * Sets come first, then adds, then multiplies, then mixes, each in the order
 * written.
 */
export type Blend = "set" | "add" | "multiply" | "mix";

/**
 * How strongly, and in which direction, a value moves one property. `from`
 * names a node of the patch or, if no node has that name, an input.
 */
export interface Link {
  readonly from: string;
  readonly to: string;
  readonly scale: number;
  /** How it combines with the property's other links. Added if absent. */
  readonly blend?: Blend;
  /** For a mix: the value it moves the property toward. */
  readonly toward?: number;
  /** For a set: what the property is at an amount of 0. 0 if absent. */
  readonly offset?: number;
  /**
   * How a change in this input's influence arrives. Instant if absent.
   * Only `step` uses this.
   */
  readonly transition?: Transition;
  /**
   * Shape this link's influence over time by its input turning on and off,
   * instead of following the input's value. A link has a transition or an
   * envelope, not both. Only `step` uses this.
   */
  readonly envelope?: Envelope;
}

/**
 * The curve a value takes from 0 to 1 over a phase. "backOut" and "elasticOut"
 * go past 1 before settling on it.
 */
export type Curve = "linear" | "easeIn" | "easeOut" | "easeInOut" | "backOut" | "elasticOut" | "arc" | "snap" | "drop";

export interface Transition {
  /** Seconds from the change to its full effect. */
  readonly duration: number;
  readonly curve: Curve;
}

/** One phase of an envelope: how long it takes and the curve it follows. */
export interface Phase {
  readonly duration: number;
  readonly curve: Curve;
}

/**
 * The link's influence as a level from 0 to 1, multiplied by the link's scale.
 *
 * The link's own input is the trigger. It turns on when it rises above
 * `threshold`, and off when it falls back to or below it.
 *
 *   on:  attack from the current level up to 1, then decay to `sustain`,
 *        then hold there for as long as the input stays on.
 *   off: release from the current level down to 0, whatever phase it was in.
 *
 * Every phase starts from wherever the level is, so turning on or off part way
 * through never makes the level jump. It does cut the phase that was running:
 * a release ends an attack at once and returns what had built up.
 */
export interface Envelope {
  /** The input turns on above this value. Defaults to 0. */
  readonly threshold?: number;
  readonly attack: Phase;
  /** From 1 down to `sustain`. Instant if absent. */
  readonly decay?: Phase;
  /** The level held while the input stays on, from 0 to 1. 0 gives a pulse. */
  readonly sustain: number;
  readonly release: Phase;
}

/** The full description of what exists and what is connected. Plain data. */
export interface Patch {
  readonly properties: Readonly<Record<string, Property>>;
  readonly links: readonly Link[];
  /** Named nodes that links and other nodes can read from. */
  readonly nodes?: Readonly<Record<string, Node>>;
}

/** The most unlimited steps `resolve` takes before giving up on a patch that never settles. */
const MAX_SETTLE_STEPS = 64;

/**
 * Resolve every property in the patch for the given input values, as it would
 * settle if they were held. An input that no value was supplied for counts as
 * zero.
 *
 * It starts from a fresh state and steps with unlimited time until nothing
 * changes: every ramp finishes at once, so what is left is where the patch
 * comes to rest. Oscillations count as resting at their average. A patch that
 * never settles otherwise returns wherever it is after a fixed number of steps.
 */
export function resolve(
  patch: Patch,
  inputs: Readonly<Record<string, number>>,
): Record<string, number> {
  const state = createState(patch);
  let last = "";
  let unchanged = 0;
  for (let i = 0; i < MAX_SETTLE_STEPS; i++) {
    step(patch, state, inputs, Infinity);
    if (isSettled(state)) break;
    // Something that never settles, such as an oscillator, still has a
    // steady answer here: with unlimited time a wave reads its average.
    const now = JSON.stringify(state.values);
    unchanged = now === last ? unchanged + 1 : 0;
    if (unchanged >= 3) break;
    last = now;
  }
  return { ...state.values };
}
