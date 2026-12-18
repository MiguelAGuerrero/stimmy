// The events module: it reads the core's state after each step and reports
// what happened. The core computes conditions as flags; event rules name the
// flags that matter. Rules are plain data, like patches; an entity's rules
// come from its surface, and the scene's routes say what events cause.
//
//   rule:      { name: "tap", when: "tapGate.on", carry: { from: "radius" } }
//
// After a step, every rule whose `when` node is non-zero produces one event,
// carrying the named values as they were at the end of that step.

import type { Patch } from "../core/index.ts";
import { compile } from "../core/index.ts";
import type { State } from "../core/index.ts";
export interface EventRule {
  readonly name: string;
  /** A node of the patch (properties included): the event happens on steps where it is non-zero. */
  readonly when: string;
  /** Values to carry, by the name they get in the event: each a node of the patch. */
  readonly carry?: Readonly<Record<string, string>>;
}

export interface Event {
  readonly name: string;
  /**
   * When it happened: the state's time at the end of the step. In a scene,
   * `stepScene` restamps it with the scene's clock, since a pooled instance's
   * state time runs across its lives.
   */
  readonly time: number;
  readonly values: Readonly<Record<string, number>>;
}

/** Check that every node the rules read exists in the patch. */
export function checkEvents(patch: Patch, rules: readonly EventRule[]): void {
  const nodes = new Set(compile(patch).order.map(({ id }) => id));
  for (const rule of rules) {
    for (const node of [rule.when, ...Object.values(rule.carry ?? {})]) {
      if (!nodes.has(node)) throw new Error(`Event "${rule.name}" reads "${node}", which is not a node of the patch`);
    }
  }
}

/** The events of the step just taken, in rule order. */
export function collectEvents(state: State, rules: readonly EventRule[]): Event[] {
  const events: Event[] = [];
  for (const rule of rules) {
    if (state.nodes[rule.when]!.output === 0) continue;
    const values: Record<string, number> = {};
    for (const [as, node] of Object.entries(rule.carry ?? {})) values[as] = state.nodes[node]!.output;
    events.push({ name: rule.name, time: state.time, values });
  }
  return events;
}
