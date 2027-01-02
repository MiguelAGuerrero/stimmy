// A motion's controls as things to link (docs/mockups/drives.html): what
// breathes can change how hard a drive pushes, and a drive's speed its own
// drag, each by an amount (`BehaviourUse.adds`, src/scene/entity.ts).
//
// What feeds an input whole (`in`) reads here as an amount of 1 over 0; once
// its amount is changed, or something else is added, it is written so.
//
// An amount can be changed too, on a control or on a property: a hold that
// deepens a breath (`by`, `LinkAt`).
//
// All pure, for the tests: the rows are web/ui/link-rows.ts, the page's edits
// in web/main.ts.

import { asWord, inputShape, isBehaviour, wiresOf, type BehaviourAdd, type BehaviourUse, type BehaviourWire, type EntityDefinition, type ExpressionDefinition, type ExpressionInput, type RackDefinition, type Registry, type Shape } from "../../src/scene/index.ts";
import { kindOf } from "./links.ts";

/** One input of a motion, as its row shows it. */
export interface Control {
  readonly port: string;
  readonly label: string;
  readonly shape: Shape;
  /** Its own value, under what is added. */
  readonly value: number;
  /** Where its slider goes; none for what is only played (`by`, a beat). */
  readonly range?: { readonly min: number; readonly max: number; readonly home: number };
}

const inputsOf = (behaviour: string, registry: Registry): Readonly<Record<string, ExpressionInput>> => registry.expressions?.[behaviour]?.inputs ?? {};

/** What a person calls an input: its label, or for the one input a motion must be fed, that it is what plays it; else its name. */
export function portLabel(behaviour: string, port: string, registry: Registry): string {
  const inputs = inputsOf(behaviour, registry);
  const input = inputs[port];
  if (typeof input !== "string") return input?.label ?? port;
  return Object.values(inputs).filter((one) => typeof one === "string").length === 1 ? "played by" : port;
}

export function controlsOf(use: BehaviourUse, registry: Registry): Control[] {
  return Object.entries(inputsOf(use.behaviour, registry)).map(([port, input]) => {
    const own = use.in?.[port];
    const value = typeof own === "number" ? own : own !== undefined || typeof input === "string" ? 0 : input.default;
    const ranged = typeof input !== "string" && input.min !== undefined && input.max !== undefined;
    return { port, label: portLabel(use.behaviour, port, registry), shape: inputShape(input), value, ...(ranged ? { range: { min: input.min!, max: input.max!, home: input.default } } : {}) };
  });
}

/** What plays `port`, each with its amount. */
export function fedBy(use: BehaviourUse, port: string): readonly BehaviourAdd[] {
  const own = use.in?.[port];
  return [...(typeof own === "string" ? [{ from: own, amount: 1 }] : []), ...(use.adds?.[port] ?? [])];
}

const withAdds = (use: BehaviourUse, port: string, adds: readonly BehaviourAdd[]): BehaviourUse => {
  const { adds: all, ...rest } = use;
  const next = Object.fromEntries(Object.entries({ ...all, [port]: adds }).filter(([, list]) => list.length > 0));
  return { ...rest, ...(Object.keys(next).length === 0 ? {} : { adds: next }) };
};

/** `use` with `from` added to `port`. */
export const addsTo = (use: BehaviourUse, port: string, from: string, amount: number): BehaviourUse => withAdds(use, port, [...(use.adds?.[port] ?? []), { from, amount }]);

/** `use` with its own value for `port`, what feeds it whole made an amount over that. */
export function setBase(use: BehaviourUse, port: string, value: number): BehaviourUse {
  return withAdds({ ...use, in: { ...use.in, [port]: value } }, port, fedBy(use, port));
}

/** `use` with `from` on `port` at `amount`. */
export function setAdd(use: BehaviourUse, port: string, from: string, amount: number, registry: Registry): BehaviourUse {
  const own = use.in?.[port] === from ? setBase(use, port, controlsOf(use, registry).find((c) => c.port === port)!.value) : use;
  return withAdds(own, port, (own.adds?.[port] ?? []).map((add) => (add.from === from ? { ...add, amount } : add)));
}

/** `use` with `from` no longer on `port`. */
export function cutFrom(use: BehaviourUse, port: string, from: string, registry: Registry): BehaviourUse {
  if (use.in?.[port] === from) {
    const { [port]: _, ...rest } = use.in;
    // One it must be fed is left at rest.
    return { ...use, in: typeof inputsOf(use.behaviour, registry)[port] === "string" ? { ...rest, [port]: 0 } : rest };
  }
  return withAdds(use, port, (use.adds?.[port] ?? []).filter((add) => add.from !== from));
}

/**
 * The input a motion is played on: a beat, the one that takes moments (a
 * shove of a drive), anything else its first of another shape (a push).
 */
export function playPort(behaviour: string, shape: Shape, registry: Registry): string | undefined {
  const ports = Object.entries(inputsOf(behaviour, registry));
  const takes = ports.find(([, input]) => (inputShape(input) === "moment") === (shape === "moment"));
  return (takes ?? (shape === "moment" ? undefined : ports[0]))?.[0];
}

/** What a motion gives another's control: a drive's speed, as its place grows for as long as it goes; else its first output. */
export const givesOf = (rack: string, behaviour: string, registry: Registry): string => `${rack}.${kindOf(behaviour) === "drives" ? "speed" : besidePlace(registry.expressions![behaviour]!) ?? Object.keys(registry.expressions![behaviour]!.outputs)[0]!}`;
/** What a motion that gives a place gives where there is none to give: the first of its outputs that is a level (how fast it goes), if any. */
export const besidePlace = (expression: ExpressionDefinition | undefined): string | undefined => (expression?.place === undefined ? undefined : Object.keys(expression.outputs).find((output) => expression.outputs[output] === "level"));

/** Whether a motion can change a control: not one that goes round for ever (spins), or moves in degrees or toward a colour. */
export const changesControls = (behaviour: string): boolean => !["spins", "looksAtFinger", "swing", "tint"].includes(kindOf(behaviour));

/** A link's starting amount on a control: enough to feel, from what it is usually at. */
export const controlAmount = (control: Control): number => (control.range === undefined ? 1 : +(Math.abs(control.range.home) || (control.range.max - control.range.min) / 4).toPrecision(2));

/** What its amount slider spans, either way of zero. */
export const controlSpan = (control: Control, amount: number): number => Math.max(control.range === undefined ? 2 : control.range.max - control.range.min, Math.abs(amount) * 1.5);

/** The rack whose output `from` names, if it is one's. */
export const rackOf = (definition: EntityDefinition, from: string): string | undefined => Object.keys(definition.racks ?? {}).find((rack) => from.startsWith(`${rack}.`));

/** What `rack` plays in the entity's motions, by name: a control, or the amount of a link on a control or on a property (`to`). */
export function playedBy(definition: EntityDefinition, rack: string): { readonly rack: string; readonly port?: string; readonly to?: string }[] {
  const from = (wires: readonly BehaviourWire[] = []) => wires.some((wire) => wire.from.startsWith(`${rack}.`));
  return Object.entries(definition.racks ?? {}).flatMap(([other, use]) => (!isBehaviour(use) ? [] : [
    ...Object.keys({ ...use.in, ...use.adds }).filter((port) => fedBy(use, port).some((add) => from([add]) || from(add.by))).map((port) => ({ rack: other, port })),
    ...use.moves.filter((move) => from(move.by)).map((move) => ({ rack: other, to: move.to })),
  ]));
}

/** What in a group is a name of something else, never a formula. */
const NAMES: readonly string[] = ["use", "kind", "of", "parent", "label", "about", "blend", "racks", "reach"];
/** `thing`, a group as it is written, with each word `change` knows in its formulas as it says; itself where nothing is. */
function reworded<T>(thing: T, change: (word: string) => string): T {
  // A word before ":" is a setting's name and one before "(" a function's.
  if (typeof thing === "string") return thing.replace(/[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*(?!\w*\s*[:(])/g, change) as T;
  if (Array.isArray(thing)) return thing.map((one) => reworded(one, change)) as T;
  if (thing === null || typeof thing !== "object") return thing;
  return Object.fromEntries(Object.entries(thing).map(([key, one]) => [key, NAMES.includes(key) ? one : reworded(one, change)])) as T;
}
/** Whether a formula of the entity reads the motion `rack`, by its name. */
export function formulasRead(definition: EntityDefinition, rack: string): boolean {
  return definition.arrangements !== undefined && wordsIn(definition.arrangements).has(asWord(rack));
}
const WORDS = new WeakMap<object, ReadonlySet<string>>();
/** The first part of every word the formulas of `arrangements` read, kept for the object they were read from: a definition is never changed in place, and every motion on it asks. */
function wordsIn(arrangements: object): ReadonlySet<string> {
  let words = WORDS.get(arrangements);
  if (words === undefined) {
    const found = new Set<string>();
    reworded(arrangements, (one) => {
      found.add(one.split(".")[0]!);
      return one;
    });
    WORDS.set(arrangements, (words = found));
  }
  return words;
}
/** The entity's groups with the motion `rack` read as `name` in their formulas. */
export const formulasRenamed = (definition: EntityDefinition, rack: string, name: string): Pick<EntityDefinition, "arrangements"> =>
  !formulasRead(definition, rack) ? {} : { arrangements: reworded(definition.arrangements, (one) => (one.split(".")[0] === asWord(rack) ? asWord(name) + one.slice(asWord(rack).length) : one))! };

/** `use` with only the sources that `stays` lets stay; itself if all do. */
export function withSources(use: BehaviourUse, stays: (from: string) => boolean): BehaviourUse {
  if (wiresOf(use).every((wire) => stays(wire.from))) return use;
  const keep = <T extends { readonly by?: readonly BehaviourWire[] }>(item: T): T => {
    const { by, ...rest } = item;
    const left = by?.filter((wire) => stays(wire.from)) ?? [];
    return (left.length === 0 ? rest : { ...rest, by: left }) as T;
  };
  let left: BehaviourUse = { ...use, moves: use.moves.map(keep) };
  for (const [port, adds] of Object.entries(use.adds ?? {})) left = withAdds(left, port, adds.filter((add) => stays(add.from)).map(keep));
  return left;
}

/** A link of a motion, by what it is on: a property (each of a colour's channels), or one of its own controls, by the source. */
export type LinkAt = { readonly to: readonly string[] } | { readonly port: string; readonly from: string };

/** What changes the amount of that link. */
export const wiresAt = (use: BehaviourUse, at: LinkAt): readonly BehaviourWire[] =>
  ("to" in at ? use.moves.find((move) => at.to.includes(move.to)) : fedBy(use, at.port).find((add) => add.from === at.from))?.by ?? [];

/** `use` with `wires` changing the amount of that link. */
export function withWires(use: BehaviourUse, at: LinkAt, wires: readonly BehaviourWire[], registry: Registry): BehaviourUse {
  const wired = <T extends { readonly by?: readonly BehaviourWire[] }>(item: T): T => {
    const { by: _, ...rest } = item;
    return (wires.length === 0 ? rest : { ...rest, by: wires }) as T;
  };
  if ("to" in at) return { ...use, moves: use.moves.map((move) => (at.to.includes(move.to) ? wired(move) : move)) };
  // What feeds a control whole has an amount of its own first.
  const own = use.in?.[at.port] === at.from ? setAdd(use, at.port, at.from, 1, registry) : use;
  return withAdds(own, at.port, (own.adds?.[at.port] ?? []).map((add) => (add.from === at.from ? wired(add) : add)));
}

/** What a wire on an amount starts at: as much again at its fullest; for one already all of a mix, as much less. */
export const wireAmount = (amount: number, span: number, mixes: boolean): number => (mixes && amount > 0.5 ? -amount : +(Math.abs(amount) || span / 4).toPrecision(2));

/** Whether a behaviour is a state (web/ui/states.ts): it stays though it moves nothing. */
export const isState = (use: BehaviourUse): boolean => use.behaviour.split("#")[0] === "state";

/**
 * `after`, an edit of `before` that took racks or links away, without what
 * they leave behind: a say in a control from a motion that has gone, and a
 * motion that only played one that no longer hears it.
 */
export function tidied(before: EntityDefinition, after: EntityDefinition, racks: readonly string[]): { definition: EntityDefinition; racks: readonly string[] } {
  let kept: Record<string, RackDefinition> = { ...after.racks };
  const gone = Object.keys(before.racks ?? {}).filter((rack) => !Object.hasOwn(kept, rack));
  let changed = false;
  for (let more = true; more; ) {
    more = false;
    for (const [rack, use] of Object.entries(kept)) {
      if (!isBehaviour(use)) continue;
      const left = withSources(use, (from) => !gone.some((g) => from.startsWith(`${g}.`)));
      if (left !== use) {
        kept[rack] = left;
        more = changed = true;
      }
    }
    for (const [rack, use] of Object.entries(kept)) {
      if (!isBehaviour(use) || use.moves.length > 0 || use.events !== undefined || isState(use)) continue;
      const others = (definition: EntityDefinition) => playedBy(definition, rack).filter((p) => p.rack !== rack).length;
      const read = formulasRead(after, rack) || JSON.stringify([after.nodes, after.links, after.exposes.events, Object.entries(kept).filter(([other]) => other !== rack)]).includes(`"${rack}.`);
      if (others(before) === 0 || read) continue;
      const { [rack]: _, ...rest } = kept;
      kept = rest;
      gone.push(rack);
      more = changed = true;
    }
  }
  return changed ? { definition: { ...after, racks: kept }, racks: racks.filter((rack) => !gone.includes(rack)) } : { definition: after, racks };
}
