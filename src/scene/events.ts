// The events module: it reads the core's state after each step and reports
// what happened. The core computes conditions as flags; event rules name the
// flags that matter; reactions say what an event causes. Rules and reactions
// are plain data, like patches.
//
//   rule:      { name: "tap", when: "tapGate.on", carry: { from: "radius" } }
//   reaction:  { on: "tap", wake: "rings" }
//
// After a step, every rule whose `when` node is non-zero produces one event,
// carrying the named values as they were at the end of that step. A reaction
// wakes an instance of the named pool, with the event's values as its
// starting values. An event may have any number of reactions, or none.

import type { Patch } from "../core/index.ts";
import { compile } from "../core/index.ts";
import { wake, type Pool } from "./pool.ts";
import type { State } from "../core/index.ts";

export interface EventRule {
  readonly name: string;
  /** A node of the patch (properties included): the event happens on steps where it is non-zero. */
  readonly when: string;
  /** Values to carry, by the name they get in the event: each a node of the patch. */
  readonly carry?: Readonly<Record<string, string>>;
}

export interface Reaction {
  /** The event's name. */
  readonly on: string;
  /** The pool to wake an instance of, with the event's values as starting values. */
  readonly wake: string;
}

export interface Event {
  readonly name: string;
  /** When it happened: the state's time at the end of the step. */
  readonly time: number;
  readonly values: Readonly<Record<string, number>>;
}

/** What a reaction did: which pool it woke, and which instance. */
export interface Woken {
  readonly event: Event;
  readonly pool: string;
  readonly instance: number;
}

/** Check that every node the rules read exists in the patch, and every pool the reactions wake exists. */
export function checkEvents(
  patch: Patch,
  rules: readonly EventRule[],
  reactions: readonly Reaction[] = [],
  pools: Readonly<Record<string, Pool>> = {},
): void {
  const nodes = new Set(compile(patch).order.map(({ id }) => id));
  const names = new Set(rules.map((rule) => rule.name));
  for (const rule of rules) {
    for (const node of [rule.when, ...Object.values(rule.carry ?? {})]) {
      if (!nodes.has(node)) throw new Error(`Event "${rule.name}" reads "${node}", which is not a node of the patch`);
    }
  }
  for (const reaction of reactions) {
    if (!names.has(reaction.on)) throw new Error(`A reaction listens for "${reaction.on}", which no event rule names`);
    if (!(reaction.wake in pools)) throw new Error(`A reaction to "${reaction.on}" wakes "${reaction.wake}", which is not a pool`);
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

/** Apply every reaction to every event, in order, and report what was woken. */
export function react(
  events: readonly Event[],
  reactions: readonly Reaction[],
  pools: Readonly<Record<string, Pool>>,
): Woken[] {
  const woken: Woken[] = [];
  for (const event of events) {
    for (const reaction of reactions) {
      if (reaction.on !== event.name) continue;
      woken.push({ event, pool: reaction.wake, instance: wake(pools[reaction.wake]!, event.values) });
    }
  }
  return woken;
}
