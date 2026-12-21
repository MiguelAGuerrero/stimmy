// Edits to an entity's arrangements, as plain functions of its definition
// (docs/components-plan.md), so the Inspector's Components section
// (components.ts) and the tests share them: add one from the library, change
// one, take one away, write one out as plain components, and dice or mutate
// a use's knobs within their ranges.

import { entryOf, isEntryUse, type ArrangementRoot, type ComponentUse, type EntityDefinition, type EntryGroup, type Formula, type LibraryEntry, type Registry } from "../../src/scene/index.ts";

/** How many components the arrangement `name` makes in this (expanded) definition. */
export function madeCount(definition: EntityDefinition, name: string): number {
  return Object.values(definition.components ?? {}).filter((use) => use.made === name).length;
}

/** A name the entity does not use yet, for a component or an arrangement: `base`, else "base 2", "base 3" … */
export function freshName(definition: EntityDefinition, base: string): string {
  const taken = (name: string) => Object.hasOwn(definition.components ?? {}, name) || Object.hasOwn(definition.arrangements ?? {}, name);
  if (!taken(base)) return base;
  for (let n = 2; ; n++) if (!taken(`${base} ${n}`)) return `${base} ${n}`;
}

/** The definition with the arrangement `name` set to `root`, or taken away (with what it made) when `root` is undefined. */
export function withArrangement(definition: EntityDefinition, name: string, root: ArrangementRoot | undefined): EntityDefinition {
  const arrangements = { ...(definition.arrangements ?? {}) };
  if (root === undefined) delete arrangements[name];
  else arrangements[name] = root;
  const components = Object.fromEntries(Object.entries(definition.components ?? {}).filter(([, use]) => use.made !== name));
  const { arrangements: _old, ...rest } = definition;
  return { ...rest, components, ...(Object.keys(arrangements).length === 0 ? {} : { arrangements }) };
}

/**
 * The arrangement `name` written out (Blender's ungroup): what it made, as
 * the entity's own components, and the arrangement gone. Each can then be
 * changed by itself; nothing makes them again.
 */
export function openAsComponents(definition: EntityDefinition, name: string): EntityDefinition {
  const components: Record<string, ComponentUse> = {};
  for (const [component, use] of Object.entries(definition.components ?? {})) {
    if (use.made !== name) components[component] = use;
    else {
      const { made: _made, ...own } = use;
      components[component] = own;
    }
  }
  const arrangements = { ...(definition.arrangements ?? {}) };
  delete arrangements[name];
  const { arrangements: _old, ...rest } = definition;
  return { ...rest, components, ...(Object.keys(arrangements).length === 0 ? {} : { arrangements }) };
}

/** What a library entry gives when it is added to an entity: a use of it, or for a step (a place), an arrangement of dots placed by it. */
export function rootFor(entryName: string, entry: LibraryEntry): ArrangementRoot {
  if (entry.group === "shape" || entry.group === "composition") return { use: entryName };
  return { count: 12, steps: [{ use: entryName }], each: { dot: { use: "circle", knobs: { size: 6 } } } };
}

/** The library's entries in a group, by name, in the library's order. */
export function entriesIn(registry: Registry, group: EntryGroup): [string, LibraryEntry][] {
  return Object.entries(registry.entries ?? {}).filter(([, entry]) => entry.group === group);
}

/** A use's knob as a number, if it is one: given, else the entry's default; undefined when it is a formula. */
export function knobNumber(entry: LibraryEntry, given: Readonly<Record<string, Formula>> | undefined, knob: string): number | undefined {
  const value = given?.[knob] ?? entry.knobs?.[knob]?.default;
  return typeof value === "number" ? value : undefined;
}

/**
 * New knobs for a use: every knob rolled within its range (`amount` 1), or
 * each nudged by up to `amount` of its range either way (mutate), whole ones
 * rounded. `random` gives 0 up to 1. A knob written as a formula is kept.
 */
export function rolled(entry: LibraryEntry, given: Readonly<Record<string, Formula>> | undefined, amount: number, random: () => number): Record<string, Formula> {
  const out: Record<string, Formula> = { ...(given ?? {}) };
  for (const [knob, spec] of Object.entries(entry.knobs ?? {})) {
    const now = knobNumber(entry, given, knob);
    if (now === undefined) continue;
    let value = amount >= 1 ? spec.min + random() * (spec.max - spec.min) : now + (random() * 2 - 1) * amount * (spec.max - spec.min);
    value = Math.min(spec.max, Math.max(spec.min, value));
    out[knob] = spec.whole ? Math.round(value) : +value.toFixed(3);
  }
  return out;
}

/** A root's dice or mutate: its use's knobs rolled. A root that is not a use is returned as it is. */
export function rollRoot(root: ArrangementRoot, registry: Registry, amount: number, random: () => number): ArrangementRoot {
  if (!isEntryUse(root)) return root;
  return { ...root, knobs: rolled(entryOf(root.use, registry), root.knobs, amount, random) };
}

/** Text typed for a formula: a plain number as a number, anything else as the text. */
export function formulaOf(text: string): Formula {
  const t = text.trim().replace("−", "-");
  return t !== "" && Number.isFinite(Number(t)) ? Number(t) : t;
}
