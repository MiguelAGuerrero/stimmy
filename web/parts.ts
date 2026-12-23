// Components of one's own (docs/slots-plan.md): what was arranged, with its
// motions, kept under a name on this device and used wherever a shape is
// (src/scene/component.ts). Each is a library entry named "part-<n>", which
// is also the name of the scene it is edited in; what it is called is its
// label, which may change without touching what uses it.

import { LIBRARY as BUILT_IN } from "../src/library/index.ts";
import { componentsIn, controlsOf, isArrangement, isBehaviour, isEntryUse, isHole, isMapping, SELF, slotsOfEntry, type Arrangement, type ArrangementRoot, type EntityDefinition, type LibraryEntry, type Made, type PathSettings, type RackDefinition, type Registry, type SceneDefinition } from "../src/scene/index.ts";
import { blankScene, broughtForward } from "./scenes/mine.ts";
import { madeListed } from "./scenes/listed.ts";

/** What a component keeps: one copy of its groups, by their names, and its motions (`SELF` where it is used). */
export interface Part {
  readonly label: string;
  readonly makes: Arrangement;
  readonly racks: Readonly<Record<string, RackDefinition>>;
  /** Kept since the list has been the order things are drawn in (scenes/listed.ts). */
  readonly listed?: true;
}

const KEY = "stimmy.components";

export const isPart = (name: string): boolean => /^part-\d+$/.test(name);

const listedPart = (part: Part): Part => (part.listed === true ? part : { ...part, makes: madeListed(part.makes), listed: true });

function read(): Record<string, Part> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    if (kept === null || typeof kept !== "object") return {};
    return Object.fromEntries(Object.entries(kept as Record<string, Part>)
      .filter(([key, part]) => isPart(key) && typeof part?.label === "string" && typeof part.makes?.each === "object" && part.makes.each !== null && typeof part.racks === "object" && part.racks !== null)
      .map(([key, part]) => [key, listedPart(broughtForward(part))]));
  } catch {
    return {};
  }
}

let own = read();

/** The library's entries with the person's components: one object, kept up to date, that the registry holds. */
export const PART_ENTRIES: Record<string, LibraryEntry> = {};
const entryOf = ({ label, makes, racks }: Part): LibraryEntry => ({ group: "component", label, about: "a component of your own", makes, racks });
function offer(): void {
  for (const key of Object.keys(PART_ENTRIES)) delete PART_ENTRIES[key];
  Object.assign(PART_ENTRIES, Object.fromEntries(Object.entries(own).map(([key, part]) => [key, entryOf(part)])), BUILT_IN.entries);
}
offer();

/** The person's components, by key, oldest first. */
export const ownParts = (): Readonly<Record<string, Part>> => own;

function keep(next: Record<string, Part>): string | undefined {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch (error) {
    return `not saved: ${error instanceof Error ? error.message : String(error)}`;
  }
  own = next;
  offer();
  return undefined;
}

/** A thing kept in a component: what is empty in it a slot, named after the path it is on; a component's slots nothing fills, slots of this one. */
export function withSlots(made: Made, registry: Registry, taken = new Set<string>()): Made {
  const named = (base: string) => {
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
    taken.add(name);
    return name;
  };
  const visit = (it: Made): Made => {
    if (isHole(it)) {
      taken.add(it.slot);
      return it;
    }
    if (isArrangement(it)) {
      const held = Object.entries(it.each);
      if (held.length > 0) return { ...it, each: Object.fromEntries(held.map(([key, inner]) => [key, visit(inner)])) };
      const layout = (it.steps ?? []).find((step) => isEntryUse(step) && step.off !== true);
      const name = named(layout !== undefined && isEntryUse(layout) ? layout.use : "slot");
      return { ...it, each: { [name]: { slot: name, fit: "fit" } } };
    }
    if (!isEntryUse(it)) return it;
    const slots = registry.entries?.[it.use]?.group === "component" ? slotsOfEntry(it.use, registry) : [];
    if (slots.length === 0) return it;
    return { ...it, fill: Object.fromEntries(slots.map((slot) => [slot, it.fill?.[slot] === undefined ? { slot: named(slot) } : visit(it.fill[slot]!)])) };
  };
  return visit(made);
}

/** Every string in `value` that names a thing on `from`, by `to`. */
function reread<T>(value: T, to: (component: string) => string): T {
  if (typeof value === "string") {
    const dot = value.indexOf(".");
    return (dot < 0 ? to(value) : `${to(value.slice(0, dot))}${value.slice(dot)}`) as T;
  }
  if (Array.isArray(value)) return value.map((item) => reread(item, to)) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, reread(inner, to)])) as T;
}
/** A rack with what it is on, reads and moves named by `to`; what it is made of keeps its words. */
function rackBy(rack: RackDefinition, to: (component: string) => string): RackDefinition {
  if (isBehaviour(rack)) {
    const { events: _events, ...use } = rack;
    return { ...use, on: to(use.on), moves: reread(use.moves, to), ...(use.in === undefined ? {} : { in: reread(use.in, to) }), ...(use.adds === undefined ? {} : { adds: reread(use.adds, to) }) };
  }
  return isMapping(rack) ? { ...rack, map: reread(rack.map, to), targets: reread(rack.targets, to) } : rack;
}

/** Whether `rack` moves `components` and nothing else, or moves nothing but is on one. */
const isOn = (rack: RackDefinition, has: ReadonlySet<string>): boolean => {
  const to = isBehaviour(rack) ? rack.moves : isMapping(rack) ? rack.targets : [];
  const names = to.map((move) => move.to.slice(0, move.to.indexOf(".")));
  return names.length > 0 ? names.every((name) => has.has(name)) : isBehaviour(rack) && has.has(rack.on);
};

/** The groups `groups` of an entity as a component, with the motions that are theirs alone, and which those are. */
export function partFrom(definition: EntityDefinition, on: readonly string[], groups: readonly string[], registry: Registry): { readonly makes: Arrangement; readonly racks: Record<string, RackDefinition>; readonly own: readonly string[] } {
  const taken = new Set<string>();
  const each: Record<string, Made> = {};
  /** What a thing of a group is called in the component. */
  const names = new Map<string, string>();
  // As they are in front of each other: that is the order its copies hold them in.
  const listed = definition.order?.filter((name) => groups.includes(name)) ?? [];
  for (const group of [...listed, ...groups.filter((name) => !listed.includes(name))]) {
    const root = definition.arrangements![group]!;
    const { parent: _parent, ...made } = root;
    each[group] = withSlots(made as Made, registry, taken);
    for (const { component } of controlsOf(group, root, registry)) names.set(component, component === group ? `${SELF} › ${group} (each)` : `${SELF} › ${component}`);
  }
  const has = new Set(names.keys());
  const to = (component: string) => names.get(component) ?? component;
  const offered = definition.racks ?? {};
  const own = on.filter((name) => offered[name] !== undefined && isOn(offered[name]!, has));
  const taking = new Set(own);
  // What they read of another motion comes with them.
  for (const name of taking) {
    const text = JSON.stringify(offered[name]);
    for (const other of on) if (offered[other] !== undefined && text.includes(`"${other}.`)) taking.add(other);
  }
  const racks = Object.fromEntries([...taking].map((name): [string, RackDefinition] => {
    const rack = rackBy(offered[name]!, to);
    if (own.includes(name) || !isBehaviour(rack)) return [name, rack];
    // It plays one of theirs, and moves things elsewhere too: only the playing comes.
    return [name, { ...rack, on: `${SELF} › ${groups[0]!}${isArrangement(each[groups[0]!]!) ? " (path)" : " (each)"}`, moves: rack.moves.filter((move) => move.to.startsWith(SELF)) }];
  }));
  return { makes: { count: 1, each }, racks, own };
}

/** A group's path in two: where it is and how it shows, which stays with what uses it once it is a component, and the shape of the path, which goes in. */
export function pathSplit(path: PathSettings | undefined): { readonly place?: PathSettings; readonly shape?: PathSettings } {
  const { along, wide, tall, ...place } = path ?? {};
  const shape = Object.fromEntries(Object.entries({ along, wide, tall }).filter(([, value]) => value !== undefined));
  return { ...(Object.keys(place).length === 0 ? {} : { place }), ...(Object.keys(shape).length === 0 ? {} : { shape }) };
}

/** The entity a component is edited as: its groups and motions, as they were arranged. */
export function definitionOf(part: Part, blank: EntityDefinition): { readonly definition: EntityDefinition; readonly racks: readonly string[] } {
  const back = (component: string) => {
    if (!component.startsWith(`${SELF} › `)) return component;
    const name = component.slice(SELF.length + 3);
    const alone = /^(.*) \(each\)$/.exec(name)?.[1];
    return alone !== undefined && Object.hasOwn(part.makes.each, alone) ? alone : name;
  };
  return {
    definition: { ...blank, arrangements: part.makes.each as unknown as Record<string, ArrangementRoot>, racks: Object.fromEntries(Object.entries(part.racks).map(([name, rack]) => [name, rackBy(rack, back)])) },
    racks: Object.keys(part.racks),
  };
}

/** The scene a component is edited in: one entity, and it is all there is. */
export function partScene(part: Part): SceneDefinition {
  const { root: _root, ...blank } = blankScene();
  const canvas = blank.entities.canvas!;
  return { ...blank, entities: { canvas: { ...canvas, ...definitionOf(part, canvas.definition) } } };
}

const freshLabel = (label: string): string => {
  const has = new Set(Object.values(own).map((part) => part.label));
  let at = label;
  for (let n = 2; has.has(at); n++) at = `${label} ${n}`;
  return at;
};

/** Keep a new component; its key, or why it could not be. */
export function addPart(label: string, makes: Arrangement = { count: 1, each: {} }, racks: Part["racks"] = {}): { readonly key: string } | { readonly refused: string } {
  let n = 1;
  while (Object.hasOwn(own, `part-${n}`)) n++;
  const key = `part-${n}`;
  const refused = keep({ ...own, [key]: { label: freshLabel(label), makes, racks, listed: true } });
  return refused === undefined ? { key } : { refused };
}

/** Keep the component `key` as its scene is now. */
export function savePart(key: string, scene: SceneDefinition, registry: Registry): string | undefined {
  const was = own[key];
  const canvas = scene.entities.canvas;
  if (was === undefined || canvas === undefined) return "not saved: it is gone";
  if (Object.keys(canvas.definition.components ?? {}).length > 0) return "not saved: a component is made of groups";
  const { makes, racks } = partFrom(canvas.definition, canvas.racks, Object.keys(canvas.definition.arrangements ?? {}), registry);
  return keep({ ...own, [key]: { label: was.label, makes, racks, listed: true } });
}

export function renamePart(key: string, label: string): string | undefined {
  const was = own[key];
  return was === undefined ? undefined : keep({ ...own, [key]: { ...was, label } });
}

/** What uses the component `key`: the scenes given, and other components. */
export function partUsers(key: string, scenes: readonly { readonly label: string; readonly scene: unknown }[]): string[] {
  const uses = (value: unknown) => JSON.stringify(value)?.includes(`"use":${JSON.stringify(key)}`) === true;
  return [...new Set([...scenes.filter(({ scene }) => uses(scene)).map(({ label }) => label), ...Object.entries(own).filter(([other, part]) => other !== key && uses(part.makes)).map(([, { label }]) => label)])];
}

/** Delete a component, unless something uses it: then what does. */
export function deletePart(key: string, scenes: readonly { readonly label: string; readonly scene: unknown }[]): string | undefined {
  const users = partUsers(key, scenes);
  if (users.length > 0) return `used in ${users.join(", ")}`;
  const { [key]: _gone, ...rest } = own;
  return keep(rest);
}

/** The components that can go into what is being edited: not itself, nor one that holds it. */
export function partsFor(editing: string | undefined, registry: Registry): [string, LibraryEntry][] {
  return Object.entries(registry.entries ?? {}).filter(([key, entry]) => entry.group === "component" && (editing === undefined || (key !== editing && !componentsIn(entry.makes, registry).has(editing))));
}

export const isPartUse = (made: Made, registry: Registry): boolean => isEntryUse(made) && registry.entries?.[made.use]?.group === "component";
