// Edits to an entity's arrangements, as plain functions of its definition
// (docs/components-plan.md), so the Inspector's Components section
// (components.ts) and the tests share them: add one from the library, change
// one, take one away, write one out as plain components, and dice or mutate
// a use's knobs within their ranges; and the stack (docs/stack-plan.md): an
// entry applied to a group (a step added, or a lone shape wrapped so it can
// take steps), a group repeated, a step moved, switched off or given a
// selector.

import { entryOf, writtenOut, PATH, PIVOT, isArrangement, isEntryUse, isMadeNode, isShapeMade, type Arrangement, type ArrangementRoot, type ComponentUse, type EntityDefinition, type EntryGroup, type EntryUse, type Formula, type LibraryEntry, type Made, type NodeDefinition, type Registry, type Step } from "../../src/scene/index.ts";
import type { Link } from "../../src/core/index.ts";

/** How many shapes the arrangement `name` makes in this (expanded) definition, as components or a table's rows: its pivots and its path, unseen, are not counted. */
export function madeCount(definition: EntityDefinition, name: string): number {
  return (definition.tables?.[name]?.rows ?? 0) + Object.values(definition.components ?? {}).filter((use) => use.made === name && use.kind !== PIVOT && use.kind !== PATH).length;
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
  // What moves made goes too: expanding makes it afresh for the arrangements left.
  const nodes = Object.fromEntries(Object.entries(definition.nodes).filter(([id]) => !isMadeNode(id)));
  const links = definition.links.filter((link) => !isMadeNode(link.from));
  const { arrangements: _old, tables: _tables, ...rest } = definition;
  return { ...rest, components, nodes, links, ...(Object.keys(arrangements).length === 0 ? {} : { arrangements }) };
}

/**
 * The arrangement `name` written out (Blender's ungroup): what it made, as
 * the entity's own components, and the arrangement gone. Each can then be
 * changed by itself; nothing makes them again.
 */
export function openAsComponents(expanded: EntityDefinition, name: string, registry: Registry): EntityDefinition {
  // Copies kept as a table (docs/copies-plan.md) are written out as components first.
  const definition = expanded.tables?.[name] === undefined ? expanded : writtenOut(expanded, registry);
  const components: Record<string, ComponentUse> = {};
  for (const [component, use] of Object.entries(definition.components ?? {})) {
    if (use.made !== name) components[component] = use;
    else {
      const { made: _made, ...own } = use;
      components[component] = own;
    }
  }
  // Its moves' nodes become the entity's own ("~name/…" to "name/…"), the others' are made afresh.
  const own = `~${name}/`;
  const rename = (ref: unknown) => (typeof ref === "string" && ref.startsWith(own) ? ref.slice(1) : ref);
  const nodes: Record<string, NodeDefinition> = {};
  for (const [id, node] of Object.entries(definition.nodes)) {
    if (id.startsWith(own)) nodes[id.slice(1)] = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, rename(value)])) as unknown as NodeDefinition;
    else if (!isMadeNode(id)) nodes[id] = node;
  }
  const links: Link[] = definition.links.filter((link) => !isMadeNode(link.from) || link.from.startsWith(own)).map((link) => ({ ...link, from: rename(link.from) as string }));
  const arrangements = { ...(definition.arrangements ?? {}) };
  delete arrangements[name];
  const { arrangements: _old, tables: _tables, ...rest } = definition;
  return { ...rest, components, nodes, links, ...(Object.keys(arrangements).length === 0 ? {} : { arrangements }) };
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

/** What a group's copies are called when it is wrapped in another: its entry, its kind, or "group". */
function childName(made: Made): string {
  return isEntryUse(made) ? made.use : isShapeMade(made) ? made.kind : "group";
}

/** A root without where it is nested and its layer, and a way to put them back. */
function unrooted(root: ArrangementRoot): { made: Made; back: (made: Arrangement | EntryUse) => ArrangementRoot } {
  const { parent, layer, path, ...made } = root;
  return { made: made as Made, back: (next) => ({ ...next, ...(parent === undefined ? {} : { parent }), ...(layer === undefined ? {} : { layer }), ...(path === undefined ? {} : { path }) }) };
}

/**
 * An entry applied to a group: a step entry (place, turn, vary, motion) added
 * to the end of its chain, or, when the group is a lone use (a shape or a
 * composition), the use wrapped in a group that takes the step: twelve
 * copies for a place, one for anything else.
 */
export function applyEntry(root: ArrangementRoot, entryName: string, registry: Registry): ArrangementRoot {
  const entry = entryOf(entryName, registry);
  if (entry.group === "shape" || entry.group === "composition" || entry.group === "select") throw new Error(`"${entryName}" is a ${entry.group}, not a step`);
  const { made, back } = unrooted(root);
  const step: Step = { use: entryName };
  if (isArrangement(made)) return back({ ...made, steps: [...(made.steps ?? []), step] });
  return back({ count: entry.group === "place" ? 12 : 1, steps: [step], each: { [childName(made)]: made } });
}

/** A group repeated: six of it round a ring, each holding the group as it was (nested, so its own steps still apply inside). */
export function repeatGroup(root: ArrangementRoot): ArrangementRoot {
  const { made, back } = unrooted(root);
  return back({ count: 6, steps: [{ use: "ring", knobs: { radius: 120 } }], each: { [childName(made)]: made } });
}

/** A chain with the step at `index` moved `by` places (−1 up, 1 down), kept within the chain. */
export function movedStep(steps: readonly Step[], index: number, by: number): Step[] {
  const to = Math.min(steps.length - 1, Math.max(0, index + by));
  const out = [...steps];
  const [step] = out.splice(index, 1);
  out.splice(to, 0, step!);
  return out;
}

/** A step switched on or off. */
export function switched(step: Step, on: boolean): Step {
  const { off: _off, ...rest } = step;
  return on ? (rest as Step) : ({ ...rest, off: true } as Step);
}

/** A step given a selector (a select entry's use, or a formula), or every copy again when `where` is undefined. */
export function selected(step: Step, where: Formula | EntryUse | undefined): Step {
  const { where: _where, ...rest } = step;
  return where === undefined ? (rest as Step) : ({ ...rest, where } as Step);
}

/** A definition as written, to keep: what its arrangements made, and the nodes and links their moves run on, left out (expanding makes them again). */
export function unmade(definition: EntityDefinition): EntityDefinition {
  if (definition.arrangements === undefined) return definition;
  const { tables: _tables, ...kept } = definition;
  return {
    ...kept,
    components: Object.fromEntries(Object.entries(definition.components ?? {}).filter(([, use]) => use.made === undefined)),
    nodes: Object.fromEntries(Object.entries(definition.nodes).filter(([id]) => !isMadeNode(id))),
    links: definition.links.filter((link) => !isMadeNode(link.from)),
  };
}
