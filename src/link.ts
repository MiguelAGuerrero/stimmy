// Step 1 of the modulation core: link data to properties.
//
// There is no time, no stream and no state here. `resolve` answers "where should
// every property be for these inputs?". Getting there over time is in step.ts. Given a patch and the current
// input values, every property resolves to: rest + sum(input * scale), and the
// total is then held inside the property's range if it has one. A link with an
// envelope counts as scale * sustain while its input is on, and 0 otherwise:
// where it settles, not the path it takes.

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

/** How strongly, and in which direction, one input moves one property. */
export interface Link {
  readonly from: string;
  readonly to: string;
  readonly scale: number;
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
export type Curve = "linear" | "easeIn" | "easeOut" | "easeInOut" | "backOut" | "elasticOut";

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
}

/** Where a link's influence comes to rest for a given input value. */
export function settledInfluence(link: Link, input: number): number {
  const envelope = link.envelope;
  if (envelope === undefined) return input * link.scale;
  return input > (envelope.threshold ?? 0) ? envelope.sustain * link.scale : 0;
}

/**
 * Resolve every property in the patch for the given input values.
 * An input that no value was supplied for counts as zero.
 */
export function resolve(
  patch: Patch,
  inputs: Readonly<Record<string, number>>,
): Record<string, number> {
  const values: Record<string, number> = {};
  for (const [name, property] of Object.entries(patch.properties)) {
    const range = property.range;
    if (range !== undefined && !(range.min <= range.max)) {
      throw new Error(`Property "${name}" has a range whose min is above its max`);
    }
    values[name] = property.rest;
  }
  for (const link of patch.links) {
    const current = values[link.to];
    if (current === undefined) {
      throw new Error(`Link from "${link.from}" targets unknown property "${link.to}"`);
    }
    values[link.to] = current + settledInfluence(link, inputs[link.from] ?? 0);
  }
  // The range is applied once, after everything has been added, so inputs that
  // push past a limit and inputs that pull back still cancel each other first.
  for (const [name, property] of Object.entries(patch.properties)) {
    const range = property.range;
    if (range !== undefined) {
      values[name] = Math.min(range.max, Math.max(range.min, values[name] ?? property.rest));
    }
  }
  return values;
}
