// Components of one's own (docs/slots-plan.md): a library entry of the group
// "component" keeps what was arranged under a name, and the motions on it, to
// be used wherever a shape is. A use is a reference: what the entry holds is
// put in its place each time a definition is expanded (`withComponents`), so
// a change to the component is a change to every use.
//
// What a component holds is one copy of everything in it, by the names its
// groups had. Its motions name what they move and read from "@", the
// component wherever it is used: "@ › eye › star (each).scale". One set of
// them runs for each place it is used in, for all the copies there.

import { isArrangement, isEntryUse, isHole, slotKey, type Arrangement, type ArrangementRoot, type EntryUse, type LibraryEntry, type Made, type Override } from "./arrange.ts";
import type { RackDefinition, Registry } from "./entity.ts";

/** A component's own place in the names of its motions. */
export const SELF = "@";

export const isComponent = (entry: LibraryEntry | undefined): boolean => entry?.group === "component";

const entryNamed = (name: string, registry: Registry): LibraryEntry | undefined => (Object.hasOwn(registry.entries ?? {}, name) ? registry.entries![name] : undefined);

/** `racks` with their names and what they are on put under `prefix`. */
function placed(racks: Readonly<Record<string, RackDefinition>>, prefix: string): Record<string, RackDefinition> {
  const read = <T>(value: T): T => {
    if (typeof value === "string") {
      if (value === SELF || value.startsWith(`${SELF} `)) return `${prefix}${value.slice(SELF.length)}` as T;
      const dot = value.indexOf(".");
      return (dot > 0 && Object.hasOwn(racks, value.slice(0, dot)) ? `${prefix} › ${value}` : value) as T;
    }
    if (Array.isArray(value)) return value.map(read) as T;
    if (value === null || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, read(inner)])) as T;
  };
  return Object.fromEntries(Object.entries(racks).map(([name, rack]) => [`${prefix} › ${name}`, read(rack)]));
}

export interface Placed {
  readonly root: ArrangementRoot;
  readonly racks: Readonly<Record<string, RackDefinition>>;
  /** The groups nested in it that say who answers and when, by what their controls are named by. */
  readonly groups: Readonly<Record<string, Arrangement>>;
}

/** A group with every component it uses put in place of its use, and the motions they bring; the same group when it uses none. */
export function withComponents(name: string, root: ArrangementRoot, registry: Registry): Placed {
  const racks: Record<string, RackDefinition> = {};
  const groups: Record<string, Arrangement> = {};
  const all = <T extends Made>(held: Readonly<Record<string, T>>, within: readonly string[], prefix: string, keyOf: (key: string) => string): Readonly<Record<string, Made>> => {
    const out = Object.fromEntries(Object.entries(held).map(([key, made]) => [key, visit(made, `${prefix} › ${keyOf(key)}`, within)]));
    return Object.keys(held).some((key) => out[key] !== held[key]) ? out : held;
  };
  const visit = (made: Made, prefix: string, within: readonly string[]): Made => {
    if (isHole(made)) {
      const other = made.else === undefined ? undefined : visit(made.else, prefix, within);
      return other === made.else ? made : { ...made, else: other! };
    }
    const fill = isEntryUse(made) || isArrangement(made) ? made.fill : undefined;
    const filled = fill === undefined ? undefined : all(fill, within, prefix, slotKey);
    if (isArrangement(made)) {
      const each = all(made.each, within, prefix, (key) => key);
      const next = each === made.each && filled === fill ? made : { ...made, each, ...(filled === undefined ? {} : { fill: filled }) };
      return made.reach === undefined ? next : (groups[prefix] = { ...next, as: prefix });
    }
    const over = (made as EntryUse).over?.map((group): Override => {
      const holds = group.holds === undefined ? undefined : visit(group.holds, prefix, within);
      return holds === group.holds ? group : { ...group, holds: holds! };
    });
    const swapped = over?.some((group, k) => group !== (made as EntryUse).over![k]) === true;
    const entry = isEntryUse(made) ? entryNamed(made.use, registry) : undefined;
    if (!isEntryUse(made) || !isComponent(entry)) return !swapped && filled === fill ? made : ({ ...made, ...(swapped ? { over } : {}), ...(filled === undefined ? {} : { fill: filled }) } as Made);
    if (within.includes(made.use)) throw new Error(`"${entry!.label ?? made.use}" is inside itself`);
    Object.assign(racks, placed(entry!.racks ?? {}, prefix));
    const contents = visit(entry!.makes as Arrangement, prefix, [...within, made.use]) as Arrangement;
    return {
      ...contents, open: true,
      ...(filled === undefined ? {} : { fill: filled }),
      ...(made.path === undefined ? {} : { path: made.path }),
      ...(made.where === undefined ? {} : { where: made.where }),
      ...(made.fit === undefined ? {} : { fit: made.fit }),
      ...(made.share === undefined ? {} : { share: made.share }),
      ...(made.align === undefined ? {} : { align: made.align }),
      ...(made.grow === undefined ? {} : { grow: made.grow }),
    };
  };
  const { parent, layer, path, reach, ...made } = root;
  const out = visit({ ...made, ...(path === undefined ? {} : { path }) } as Made, name, []);
  if (Object.keys(racks).length === 0 && Object.keys(groups).length === 0 && !usesComponent(made as Made, registry)) return { root, racks, groups };
  return { root: { ...(out as Arrangement), ...(parent === undefined ? {} : { parent }), ...(layer === undefined ? {} : { layer }), ...(reach === undefined ? {} : { reach }) }, racks, groups };
}

/** The components `made` uses, straight or by those it uses. */
export function componentsIn(value: unknown, registry: Registry, out = new Set<string>()): Set<string> {
  if (value === null || typeof value !== "object") return out;
  if (!Array.isArray(value) && typeof (value as EntryUse).use === "string") {
    const { use } = value as EntryUse;
    const entry = entryNamed(use, registry);
    if (isComponent(entry) && !out.has(use)) {
      out.add(use);
      componentsIn(entry!.makes, registry, out);
    }
  }
  for (const inner of Object.values(value)) componentsIn(inner, registry, out);
  return out;
}
const usesComponent = (made: Made, registry: Registry): boolean => componentsIn(made, registry).size > 0;

/** The slots `made` leaves to whoever uses it, in order, each once; with `bare`, only those that hold nothing until then. */
export function slotsLeft(made: Made, bare = false): string[] {
  const out = new Set<string>();
  const visit = (it: Made): void => {
    if (isHole(it)) return void (bare && it.else !== undefined ? undefined : out.add(it.slot));
    if (isArrangement(it)) for (const held of Object.values(it.each)) visit(held);
    if (isEntryUse(it) || isArrangement(it)) for (const held of Object.values(it.fill ?? {})) visit(held);
  };
  visit(made);
  return [...out];
}

/** The slots the entry `name` has; with `bare`, only those that hold nothing until they are filled. */
export function slotsOfEntry(name: string, registry: Registry, bare = false): string[] {
  const entry = entryNamed(name, registry);
  if (entry === undefined || (entry.group !== "component" && entry.group !== "composition")) return [];
  return slotsLeft(entry.makes as Made, bare);
}

/** What the slot `slot` of the entry `name` holds until it is filled; undefined where that is nothing. */
export function standsIn(name: string, slot: string, registry: Registry): Made | undefined {
  const find = (it: Made): Made | undefined => {
    if (isHole(it)) return it.slot === slot ? it.else : undefined;
    for (const held of [...(isArrangement(it) ? Object.values(it.each) : []), ...(isEntryUse(it) || isArrangement(it) ? Object.values(it.fill ?? {}) : [])]) {
      const found = find(held);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  const entry = entryNamed(name, registry);
  return entry === undefined ? undefined : find(entry.makes as Made);
}
