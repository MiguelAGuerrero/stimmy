// A state as a view of the component (docs/mockups/state-view.html,
// docs/mockups/nested-states.html): while a state is open, the thing's own
// views show its values as they are in that state, and a value changed there
// is that state's. Data in and data out.
//
// What a state says is a `follows` motion played by how far on the state is
// (web/ui/chart-edits.ts): an amount added to a number, a colour gone toward.
// So the view is the definition with those amounts added to its rests
// (`lensed`), and an edit of that is taken apart again (`unlensed`): what
// changed among the values becomes the amounts of the state open, the deepest
// one, and everything else is the thing's own.

import { chartsOf, withProperty, type BehaviourMove, type BehaviourUse, type Chart, type EntityDefinition, type Registry } from "../../src/scene/index.ts";
import { movedByState, moveBy, withMoved } from "./chart-edits.ts";
import type { Knob } from "./entity-graph.ts";
import { formulaAt, withFormula } from "./formula-edits.ts";
import { movesOn } from "./links.ts";

/** The state whose view is open: one of the chart on `on`, and inside it one of its own, if any. */
export interface Held {
  readonly on: string;
  readonly outer: string;
  readonly inner?: string;
}
/** `id` of `chart` as what is held: itself, or inside the state it is in. */
export const heldAt = (on: string, chart: Chart, id: string): Held => {
  const box = chart.states[id]?.in;
  return box === undefined ? { on, outer: id } : { on, outer: box, inner: id };
};
/** Whether `held` is still there to be held. */
export const holds = (definition: EntityDefinition, { on, outer, inner }: Held): boolean => {
  const chart = chartsOf(definition)[on];
  return chart?.states[outer] !== undefined && chart.states[outer]!.in === undefined && (inner === undefined || chart.states[inner]?.in === outer);
};

/**
 * `definition` as it runs while `held` is open: its chart starts in that state
 * (the first inside it, if none of those is held) and nothing leads out of it.
 * Only what runs: never kept.
 */
export function heldIn(definition: EntityDefinition, held: Held): EntityDefinition {
  const chart = chartsOf(definition)[held.on];
  if (chart === undefined || !holds(definition, held)) return definition;
  const first = new Set([held.outer, ...(held.inner === undefined ? [] : [held.inner])]);
  const states = Object.fromEntries([...Object.entries(chart.states).filter(([id]) => first.has(id)), ...Object.entries(chart.states).filter(([id]) => !first.has(id))]);
  return { ...definition, charts: { ...definition.charts, [held.on]: { ...chart, states, arrows: {} } } };
}

/**
 * The values of an expanded definition that are its own to say. One of several
 * copies has its values from its group's `each`; a group of one thing (a shape
 * from the library) is that thing, and its values are its own.
 */
export function ownKnobs(definition: EntityDefinition, knobs: readonly Knob[]): readonly Knob[] {
  const shared = new Set(Object.values(definition.components ?? {}).filter((use) => use.kind === "each").map((use) => use.made));
  return knobs.filter((knob) => {
    const use = definition.components?.[knob.component];
    return use?.made === undefined || use.kind === "each" || use.kind === "path" || !shared.has(use.made);
  });
}

const SMALL = 1e-9;
/** The states open, the outer first, each with what it moves. */
const levels = (definition: EntityDefinition, { on, outer, inner }: Held): { readonly state: string; readonly moved: [string, BehaviourUse][] }[] =>
  [outer, ...(inner === undefined ? [] : [inner])].map((state) => ({ state, moved: movedByState(definition, on, state) }));
/** A move a view can show: a plain amount or a colour gone toward, not one by another value. */
const plain = (move: BehaviourMove): boolean => move.by === undefined && move.fills !== true && move.ago === undefined;
const movesTo = (moved: readonly [string, BehaviourUse][], to: string): { readonly rack: string; readonly move: BehaviourMove }[] =>
  moved.flatMap(([rack, use]) => use.moves.filter((move) => move.to === to).map((move) => ({ rack, move })));
/** One value (a number, or a channel of a colour) with all the states in `at` on, from its rest. */
function valueIn(at: ReturnType<typeof levels>, to: string, rest: number): number {
  let value = rest;
  for (const { moved } of at) for (const { move } of movesTo(moved, to)) {
    if (!plain(move)) continue;
    value = move.blend === "mix" ? move.toward ?? value : value + (move.scale ?? 0);
  }
  return value;
}
const keysOf = (knob: Knob): readonly string[] => knob.channels ?? [knob.property];
const restsOf = (knob: Knob): readonly number[] => knob.rests ?? [knob.rest];

/** What `held` says of each of `knobs`: only those it says something of, by property (a colour by its first channel), each value in order. */
export function saidBy(definition: EntityDefinition, held: Held, knobs: readonly Knob[]): Map<string, readonly number[]> {
  const out = new Map<string, readonly number[]>();
  if (!holds(definition, held)) return out;
  const at = levels(definition, held);
  for (const knob of knobs) {
    const rests = restsOf(knob);
    const values = keysOf(knob).map((key, k) => valueIn(at, key, rests[k]!));
    if (values.some((value, k) => Math.abs(value - rests[k]!) > SMALL)) out.set(knob.property, values);
  }
  return out;
}

/** `definition` as it is in `held`: each value the state says something of, at rest where the state takes it. `knobs` are the definition's own. */
export function lensed(definition: EntityDefinition, held: Held, knobs: readonly Knob[], registry: Registry): EntityDefinition {
  let next = definition;
  for (const knob of knobs) {
    const values = saidBy(definition, held, [knob]).get(knob.property);
    if (values === undefined) continue;
    keysOf(knob).forEach((key, k) => (next = withProperty(next, key, { ...propertyOf(next, key), rest: values[k]! }, registry)));
  }
  return next;
}
/** A property as it is written, if it is: its range goes on with it. */
function propertyOf(definition: EntityDefinition, name: string): { readonly range?: { readonly min: number; readonly max: number } } {
  const dot = name.indexOf(".");
  const written = (dot < 0 ? undefined : definition.components?.[name.slice(0, dot)]?.properties?.[name.slice(dot + 1)]) ?? definition.properties?.[name];
  const range = (written as { readonly range?: { readonly min: number; readonly max: number } } | undefined)?.range;
  return range === undefined ? {} : { range };
}

/**
 * An edit made in the view of `held` taken apart. `truth` is the definition as
 * it is kept and `next` the edit of `lensed(truth)`; `knobsOf` gives a
 * definition's knobs. Each value that differs from the view's becomes what the
 * deepest state open says (its motion made if it had none, removed once it says
 * nothing), and the rest of the edit is the thing's own, its rests as kept.
 */
export function unlensed(truth: EntityDefinition, racks: readonly string[], next: EntityDefinition, held: Held, knobsOf: (definition: EntityDefinition) => readonly Knob[], registry: Registry): { readonly definition: EntityDefinition; readonly racks: readonly string[] } {
  if (!holds(truth, held)) return { definition: next, racks };
  const own = knobsOf(truth);
  const shown = new Map(knobsOf(lensed(truth, held, own, registry)).map((knob) => [knob.property, knob]));
  const kept = new Map(own.map((knob) => [knob.property, knob]));
  const deepest = held.inner ?? held.outer;
  let made = next;
  let assigned = [...racks];
  const edits: { readonly knob: Knob; readonly values: readonly number[] }[] = [];
  for (const knob of knobsOf(next)) {
    const [was, mine] = [shown.get(knob.property), kept.get(knob.property)];
    if (was === undefined || mine === undefined) continue;
    const [now, before, rests] = [restsOf(knob), restsOf(was), restsOf(mine)];
    const changed = now.some((value, k) => Math.abs(value - before[k]!) > SMALL);
    // What the view showed in place of the thing's own goes back to its own.
    if (changed || before.some((value, k) => Math.abs(value - rests[k]!) > SMALL)) keysOf(knob).forEach((key, k) => (made = withProperty(made, key, { ...propertyOf(made, key), rest: rests[k]! }, registry)));
    if (changed) edits.push({ knob: mine, values: now });
  }
  for (const { knob, values } of edits) {
    const at = levels(made, held);
    const others = at.filter(({ state }) => state !== deepest);
    const mine = at.find(({ state }) => state === deepest)!.moved;
    const keys = keysOf(knob);
    const rests = restsOf(knob);
    // What it comes to without this state: the state says the rest.
    const without = keys.map((key, k) => valueIn(others, key, rests[k]!));
    const says = (key: string, k: number): BehaviourMove | undefined => {
      if (knob.channels !== undefined) return { to: key, blend: "mix", toward: +values[k]!.toFixed(3) };
      const amount = +(values[k]! - without[k]!).toPrecision(6);
      return Math.abs(amount) < SMALL ? undefined : moveBy({ to: key }, amount);
    };
    const same = knob.channels !== undefined && values.every((value, k) => Math.abs(value - without[k]!) < 1e-6);
    const having = [...new Set(keys.flatMap((key) => movesTo(mine, key).filter(({ move }) => plain(move)).map(({ rack }) => rack)))];
    if (having.length === 0) {
      const moves = same ? [] : keys.map(says).filter((move) => move !== undefined);
      if (moves.length === 0) continue;
      // As a link made by hand would be, with the amounts the edit gives.
      const from = movesOn("follows", knob)[0];
      const added = withMoved(made, assigned, held.on, deepest, knob, moves.map((move) => ({ ...(from?.from === undefined ? {} : { from: from.from }), ...move })));
      made = added.definition;
      assigned = [...added.racks];
      continue;
    }
    for (const rack of having) {
      const use = made.racks![rack] as BehaviourUse;
      const moves = use.moves.flatMap((move) => {
        const k = keys.indexOf(move.to);
        if (k < 0 || !plain(move)) return [move];
        const said = same ? undefined : says(move.to, k);
        return said === undefined ? [] : [{ ...move, ...said }];
      });
      if (moves.length > 0) made = { ...made, racks: { ...made.racks, [rack]: { ...use, moves } } };
      else {
        const { [rack]: _, ...rest } = made.racks!;
        made = { ...made, racks: rest };
        assigned = assigned.filter((one) => one !== rack);
      }
    }
  }
  // One written as a formula is still that: the state adds to what each copy gets of it.
  for (const knob of own) for (const key of keysOf(knob)) {
    const at = formulaAt(truth, key, registry);
    if (typeof at?.written !== "string") continue;
    const now = formulaAt(made, key, registry);
    if (now !== undefined && now.written !== at.written) made = withFormula(made, now, at.written, registry);
  }
  return { definition: made, racks: assigned };
}
