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
//
// It has values of its own (its knobs), which what uses it may give instead, for
// all its copies or for one alone (`over`), and
// may have states: a chart on "@". Used by a group's copies, each copy has
// them for itself, as if they were written on the group, so its selectors find
// the copies beside it: "the nearest is singing" is whoever that is there.

import { controlsOf, heldValues, isArrangement, isEntryUse, isHole, pathName, slotKey, withHeldValue, type Arrangement, type ArrangementRoot, type EntryUse, type Hole, type LibraryEntry, type Made, type Motion, type Override, type ShapeMade } from "./arrange.ts";
import { chartRef, readingOf, type Chart } from "./chart.ts";
import type { BehaviourMove, BehaviourUse, RackDefinition, Registry } from "./entity.ts";

/** A component's own place in the names of its motions. */
export const SELF = "@";

export const isComponent = (entry: LibraryEntry | undefined): boolean => entry?.group === "component";

const entryNamed = (name: string, registry: Registry): LibraryEntry | undefined => (Object.hasOwn(registry.entries ?? {}, name) ? registry.entries![name] : undefined);

/** Text that names a component's things, naming them under `prefix`, and its states as those of `path`, which has them once it is placed. */
const inPlace = (text: string, prefix: string, path: string): string =>
  text.startsWith(chartRef(SELF, "")) ? `${chartRef(path, "")}${text.slice(chartRef(SELF, "").length)}` : text.replace(/(^| |\()@(?= |$)/, (_, before: string) => `${before}${prefix}`);

/** `racks` with their names and what they are on put under `prefix`. */
function placed(racks: Readonly<Record<string, RackDefinition>>, prefix: string, path: string): Record<string, RackDefinition> {
  const read = <T>(value: T): T => {
    if (typeof value === "string") {
      const text = inPlace(value, prefix, path);
      if (text !== value) return text as T;
      const dot = value.indexOf(".");
      return (dot > 0 && Object.hasOwn(racks, value.slice(0, dot)) ? `${prefix} › ${value}` : value) as T;
    }
    if (Array.isArray(value)) return value.map(read) as T;
    if (value === null || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, read(inner)])) as T;
  };
  return Object.fromEntries(Object.entries(racks).map(([name, rack]) => [`${prefix} › ${name}`, read(rack)]));
}

const PATH = " (path)";
/** Whether some of a chart's states are inside another. */
const nested = (chart: Chart): boolean => Object.values(chart.states).some((state) => state.in !== undefined);
/** The state all of a component's are inside, once each copy of a group has them. */
const EACH_ONE = "each one";
/** A component's chart, `path`'s once it is placed; `copies`, if each copy there has it for itself. */
function placedChart(chart: Chart, prefix: string, path: string, copies: boolean): Chart {
  const arrows = Object.fromEntries(Object.entries(chart.arrows).map(([id, arrow]) => [id, { ...arrow, when: arrow.when.map((one) => ({ ...one, read: inPlace(one.read, prefix, path) })) }]));
  if (!copies) return { ...chart, arrows };
  return {
    states: { [EACH_ONE]: { name: EACH_ONE, x: 0, y: 0 }, ...Object.fromEntries(Object.entries(chart.states).map(([id, state]) => [id, { ...state, in: EACH_ONE }])) },
    arrows,
    ...(chart.values === undefined ? {} : { values: Object.fromEntries(Object.entries(chart.values).map(([id, value]) => [id, { ...value, each: true as const }])) }),
  };
}

export interface Placed {
  readonly root: ArrangementRoot;
  readonly racks: Readonly<Record<string, RackDefinition>>;
  /** Their states, by the group's path that has them. */
  readonly charts: Readonly<Record<string, Chart>>;
  /** Of those each of the group's copies has for itself, or that a group inside it has, the group whose copies: by the same paths. */
  readonly chartedOn: Readonly<Record<string, string>>;
  /** The groups nested in it that say who answers and when, by what their controls are named by. */
  readonly groups: Readonly<Record<string, Arrangement>>;
  /** Those of the motions a use gave in place of its component's own: the component may have changed since. */
  readonly given: ReadonlySet<string>;
}

/** What a component makes, its groups answering as `motion` says; as they do, where it says nothing. */
export function answering(makes: Arrangement, motion: Motion | undefined): Arrangement {
  if (motion === undefined) return makes;
  return { ...makes, each: Object.fromEntries(Object.entries(makes.each).map(([key, made]) => {
    if (!isArrangement(made)) return [key, made];
    const { reach: _own, ...rest } = made;
    const reach = motion.reach?.[key];
    return [key, reach === undefined ? rest : { ...rest, reach }];
  })) };
}

/** The shapes a component is made of, by where each is in it ("ring › petal"): not what another component in it is made of. */
export function partShapes(makes: Arrangement, registry: Registry): Record<string, EntryUse | ShapeMade> {
  return Object.fromEntries(Object.entries(makes.each).flatMap(([key, made]): [string, EntryUse | ShapeMade][] => {
    if (isArrangement(made)) return Object.entries(partShapes(made, registry)).map(([at, shape]) => [`${key} › ${at}`, shape]);
    return isHole(made) || heldValues(made, registry) === undefined ? [] : [[key, made]];
  }));
}
/** What a component makes, for an instance that has values of its own (`EntryUse.sets`). What they are of may be gone from it since. */
export function withSets(makes: Arrangement, sets: EntryUse["sets"], registry: Registry): Arrangement {
  if (sets === undefined) return makes;
  const visit = (at: Arrangement, before: string): Arrangement => ({ ...at, each: Object.fromEntries(Object.entries(at.each).map(([key, made]) => {
    const path = `${before}${key}`;
    if (isArrangement(made)) return [key, visit(made, `${path} › `)];
    if (isHole(made) || !Object.hasOwn(sets, path) || heldValues(made, registry) === undefined) return [key, made];
    return [key, Object.entries(sets[path]!).reduce<EntryUse | ShapeMade>((shape, [property, value]) => withHeldValue(shape, property, value, registry), made)];
  })) });
  return visit(makes, "");
}

/** A group with every component it uses put in place of its use, and the motions they bring; the same group when it uses none. With `just`, only the one whose controls are named by that, to be the group's own from then on. */
export function withComponents(name: string, root: ArrangementRoot, registry: Registry, just?: string): Placed {
  const racks: Record<string, RackDefinition> = {};
  const charts: Record<string, Chart> = {};
  const chartedOn: Record<string, string> = {};
  /** The groups inside it that its components' states are on, or that their motions read the copies of. */
  const read = new Set<string>();
  const groups: Record<string, Arrangement> = {};
  const given = new Set<string>();
  // The groups inside it that have several copies of their own, or may have.
  const several: string[] = [];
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
    if (prefix !== name && (isArrangement(made) ? made.count !== 1 : fill !== undefined)) several.push(`${prefix} › `);
    const filled = fill === undefined ? undefined : all(fill, within, prefix, slotKey);
    if (isArrangement(made)) {
      const each = all(made.each, within, prefix, (key) => key);
      const next = each === made.each && filled === fill ? made : { ...made, each, ...(filled === undefined ? {} : { fill: filled }) };
      return made.reach === undefined && !read.has(prefix) ? next : (groups[prefix] = { ...next, as: prefix });
    }
    const over = (made as EntryUse).over?.map((group): Override => {
      const holds = group.holds === undefined ? undefined : visit(group.holds, prefix, within);
      return holds === group.holds ? group : { ...group, holds: holds! };
    });
    const swapped = over?.some((group, k) => group !== (made as EntryUse).over![k]) === true;
    const entry = isEntryUse(made) ? entryNamed(made.use, registry) : undefined;
    if (!isEntryUse(made) || !isComponent(entry)) return !swapped && filled === fill ? made : ({ ...made, ...(swapped ? { over } : {}), ...(filled === undefined ? {} : { fill: filled }) } as Made);
    if (just !== undefined && prefix !== just) return made;
    if (within.includes(made.use)) throw new Error(`"${entry!.label ?? made.use}" is inside itself`);
    const takes = entry!.knobs === undefined ? undefined : Object.fromEntries(Object.entries(entry!.knobs).map(([key, { default: own }]) => [key, own]));
    if (over?.some(({ holds }) => holds !== undefined)) throw new Error(`"${entry!.label ?? made.use}" is a component: a copy has values of its own of it, and holds nothing else instead`);
    for (const key of [made.knobs ?? {}, ...(over ?? []).map(({ set }) => set)].flatMap(Object.keys)) if (takes === undefined || !Object.hasOwn(takes, key)) throw new Error(`the component "${entry!.label ?? made.use}" takes no "${key}"`);
    // Its states are the group's it is used by, so that its copies' neighbours are the group's copies; a second thing with states there has them where it is.
    const own = entry!.charts?.[SELF];
    // Inside a group of several within each copy, the copies that have them are its own instances, wherever they are.
    const instances = own !== undefined && several.some((group) => prefix.startsWith(group));
    const path = instances ? pathName(prefix) : own === undefined || (!Object.hasOwn(charts, pathName(name)) && !(nested(own) && prefix !== name)) ? pathName(name) : pathName(prefix);
    for (const [on, chart] of Object.entries(entry!.charts ?? {})) {
      if (instances) {
        if (on !== SELF || nested(chart)) throw new Error(`"${entry!.label ?? made.use}" has states inside its states, and is in a group inside "${name}" that has several`);
        charts[path] = placedChart(chart, prefix, path, true);
        chartedOn[path] = prefix;
        continue;
      }
      const at = on === SELF ? path : inPlace(on, prefix, path);
      // States inside a state are those of a group's own copies, or of the whole: they are as they were made, one of them for all that use it.
      const copies = !nested(chart) && (prefix !== name || on !== SELF);
      charts[at] = placedChart(chart, prefix, path, copies);
      if (copies) chartedOn[at] = name;
      else if (on !== SELF && at.endsWith(PATH)) read.add((chartedOn[at] = at.slice(0, -PATH.length)));
    }
    const brought = placed(made.motion?.racks ?? entry!.racks ?? {}, prefix, path);
    for (const rack of Object.values(brought)) for (const from of "in" in rack ? Object.values(rack.in ?? {}) : []) {
      const group = typeof from === "string" ? readingOf(from)?.group : undefined;
      if (group !== undefined && group !== name) read.add(group);
    }
    Object.assign(racks, brought);
    if (made.motion !== undefined) for (const rack of Object.keys(brought)) given.add(rack);
    const contents = visit(withSets(answering(entry!.makes as Arrangement, made.motion), made.sets, registry), prefix, [...within, made.use]) as Arrangement;
    const out: Arrangement = {
      ...contents, ...(instances ? { instances: true as const, as: prefix } : {}), ...(just === undefined ? { open: true as const } : {}),
      ...(takes === undefined ? {} : { takes }),
      ...(made.knobs === undefined ? {} : { given: made.knobs }),
      ...(over === undefined ? {} : { alone: over }),
      ...(filled === undefined ? {} : { fill: filled }),
      ...(made.path === undefined ? {} : { path: made.path }),
      ...(made.where === undefined ? {} : { where: made.where }),
      ...(made.fit === undefined ? {} : { fit: made.fit }),
      ...(made.share === undefined ? {} : { share: made.share }),
      ...(made.align === undefined ? {} : { align: made.align }),
      ...(made.grow === undefined ? {} : { grow: made.grow }),
    };
    if (instances) groups[prefix] = out;
    return out;
  };
  const { parent, path, reach, ...made } = root;
  const out = visit({ ...made, ...(path === undefined ? {} : { path }) } as Made, name, []);
  if (Object.keys(racks).length === 0 && Object.keys(groups).length === 0 && !usesComponent(made as Made, registry)) return { root, racks, charts, chartedOn, groups, given };
  return { root: { ...(out as Arrangement), ...(parent === undefined ? {} : { parent }), ...(reach === undefined ? {} : { reach }) }, racks, charts, chartedOn, groups, given };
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

/** The slot `slot` of the entry `name`, as the entry leaves it. */
function holeOf(name: string, slot: string, registry: Registry): Hole | undefined {
  const find = (it: Made): Hole | undefined => {
    if (isHole(it)) return it.slot === slot ? it : undefined;
    for (const held of [...(isArrangement(it) ? Object.values(it.each) : []), ...(isEntryUse(it) || isArrangement(it) ? Object.values(it.fill ?? {}) : [])]) {
      const found = find(held);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  const entry = entryNamed(name, registry);
  return entry === undefined ? undefined : find(entry.makes as Made);
}
/** What the slot `slot` of the entry `name` holds until it is filled; undefined where that is nothing. */
export const standsIn = (name: string, slot: string, registry: Registry): Made | undefined => holeOf(name, slot, registry)?.else;
/** What the slot `slot` of the entry `name` is called by a person. */
export const slotCalled = (name: string, slot: string, registry: Registry): string => holeOf(name, slot, registry)?.called ?? slot;

/** Whether what a control is named is in a group of a placed root: held by its copies, or by what they hold, a slot's filler among them. */
export function belongsTo(name: string, root: Made): (group: string, component: string) => boolean {
  const holds = contentsOf(name, root);
  const inGroup = new Map<string, ReadonlySet<string>>();
  const thingsIn = (group: string): ReadonlySet<string> => {
    const had = inGroup.get(group);
    if (had !== undefined) return had;
    const out = new Set<string>();
    const add = (thing: string) => {
      if (out.has(thing)) return;
      out.add(thing);
      for (const [path, its] of holds) if (path === thing || path.startsWith(`${thing} › `)) its.forEach(add);
    };
    holds.get(group)?.forEach(add);
    inGroup.set(group, out);
    return out;
  };
  return (group, component) => component.startsWith(`${group} › `) || [...thingsIn(group)].some((thing) => component.startsWith(`${thing} (`) || component.startsWith(`${thing} › `));
}

/** Whether `to`, what a motion moves, is whatever a path holds ("row (held).scale"). */
export const isHeld = (to: string): boolean => to.includes(" (held).");

/** What the copies of every path in a placed group hold, each path and each thing by the start of its controls' names. */
function contentsOf(name: string, root: Made): Map<string, string[]> {
  interface Scope {
    readonly fill: Readonly<Record<string, Made>>;
    readonly name: string;
    readonly outer: Scope | undefined;
  }
  const out = new Map<string, string[]>();
  const visit = (made: Made, at: string, scope: Scope | undefined): string | undefined => {
    if (isHole(made)) {
      const filler = scope !== undefined && Object.hasOwn(scope.fill, made.slot) ? scope.fill[made.slot] : undefined;
      if (filler !== undefined) return visit(filler, `${scope!.name} › ${slotKey(made.slot)}`, scope!.outer);
      return made.else === undefined ? undefined : visit(made.else, at, scope);
    }
    if (isArrangement(made)) {
      const inside = made.open === true ? { fill: made.fill ?? {}, name: at, outer: scope } : scope;
      out.set(at, []);
      out.set(at, Object.entries(made.each).flatMap(([key, held]) => visit(held, `${at} › ${key}`, inside) ?? []));
    } else if (isEntryUse(made)) {
      for (const [slot, held] of Object.entries(made.fill ?? {})) visit(held, `${at} › ${slotKey(slot)}`, scope);
    }
    return at;
  };
  visit(root, name, undefined);
  return out;
}

/** What a behaviour hears, by name: all that feeds its inputs. */
export const heardIn = (use: BehaviourUse): string[] =>
  [...Object.values(use.in ?? {}), ...Object.values(use.adds ?? {}).flatMap((adds) => adds.map((add) => add.from))].filter((from): from is string => typeof from === "string");

/**
 * The motions among `racks` that move whatever a path holds, moving what it
 * does hold: each thing itself, or, for a property only a shape has (its
 * colour), every shape in it. A thing that has a motion of its own for the
 * same input does that instead. Those a use gave its component are kept to
 * what the component still has. Only those that change are given back.
 */
export function resolveHeld(racks: Readonly<Record<string, RackDefinition>>, placed: Readonly<Record<string, Placed>>, registry: Registry): Record<string, RackDefinition> {
  const given = new Set(Object.values(placed).flatMap((one) => [...one.given]));
  const asking = Object.entries(racks).filter((entry): entry is [string, BehaviourUse] => "behaviour" in entry[1] && (given.has(entry[0]) || (entry[1] as BehaviourUse).moves.some((move) => isHeld(move.to))));
  if (asking.length === 0) return {};
  const holds = new Map(Object.entries(placed).flatMap(([name, { root }]) => [...contentsOf(name, root)]));
  const has = new Map(Object.entries(placed).flatMap(([name, { root }]) => controlsOf(name, root, registry).map(({ component, slots }) => [component, new Set(slots.map((slot) => slot.property))] as const)));
  const brought = Object.values(placed).flatMap((one) => Object.entries(one.racks)).filter((entry): entry is [string, BehaviourUse] => "behaviour" in entry[1]);
  return Object.fromEntries(asking.map(([rack, use]): [string, RackDefinition] => {
    const heard = new Set(heardIn(use));
    const doesItsOwn = (thing: string) => brought.some(([name, own]) => name !== rack && name.startsWith(`${thing} › `) && heardIn(own).some((input) => heard.has(input)));
    const moves = new Map<string, BehaviourMove>();
    for (const move of use.moves) {
      const dot = move.to.indexOf(".");
      const [component, property] = [move.to.slice(0, dot), move.to.slice(dot + 1)];
      if (!isHeld(move.to)) {
        if (!given.has(rack) || has.get(component)?.has(property) === true) moves.set(move.to, move);
        continue;
      }
      for (const thing of holds.get(component.slice(0, -" (held)".length)) ?? []) {
        if (doesItsOwn(thing)) continue;
        const itself = [`${thing} (path)`, `${thing} (each)`].filter((name) => has.get(name)?.has(property) === true);
        const within = itself.length > 0 ? itself : [...has].filter(([name, its]) => name.startsWith(`${thing} › `) && name.endsWith(" (each)") && its.has(property)).map(([name]) => name);
        for (const name of within) moves.set(`${name}.${property}`, { ...move, to: `${name}.${property}` });
      }
    }
    // On something it moves, or the group it is in: a component keeps only the insides its motions move.
    const group = Object.entries(placed).find(([, one]) => Object.hasOwn(one.racks, rack))?.[0];
    const on = group === undefined || use.slots !== undefined ? use.on : [...moves.keys()][0]?.split(".")[0] ?? `${group} (path)`;
    return [rack, { ...use, on, moves: [...moves.values()] }];
  }));
}

/**
 * The component used at `path` of the group `name` put there as shapes and groups of its own, no longer an instance: its
 * motions and states are the entity's, named as they were while it was one. Why it cannot be, where it cannot.
 */
export function detachedAt(name: string, root: ArrangementRoot, path: readonly string[], registry: Registry): Placed | string {
  const use = path.reduce<Made | undefined>((made, key) => (made === undefined ? undefined : isArrangement(made) ? made.each[key] : undefined), root as Made);
  const entry = use !== undefined && isEntryUse(use) ? entryNamed(use.use, registry) : undefined;
  if (use === undefined || !isEntryUse(use) || !isComponent(entry)) return "it is no component";
  const label = entry!.label ?? use.use;
  if (entry!.knobs !== undefined) return `${label} takes values of its own, which only a component does`;
  if (use.fill !== undefined || use.over !== undefined) return `${label} has something in its slots, which only a component has`;
  const placed = withComponents(name, root, registry, [name, ...path].join(" › "));
  // A formula of its own that takes nothing goes by the component's name.
  if (JSON.stringify([placed.racks, placed.charts]).includes(`formula ${use.use} `)) return `${label} has formulas of its own`;
  return placed;
}
