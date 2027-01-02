// A component edited where it is used (docs/scene-local-plan.md, "Edited where
// it is used"). While it is open, that one use is the component's own shapes
// and motions, there in the scene, so everything that edits a group edits
// them; what is made of them is the component, and every other instance of it
// follows. What is kept of the scene is the use, as it was (`folded`).

import { detachedAt, isArrangement, isBehaviour, isEntryUse, isMapping, type Arrangement, type ArrangementRoot, type EntityDefinition, type EntryUse, type LibraryEntry, type Made, type PathSettings, type RackDefinition, type Registry } from "../src/scene/index.ts";
import { definitionOf, partFrom, withoutPlace, type Part } from "./parts.ts";
import { madeAt, pathSplit, withArrangement, withPathAt } from "./ui/compose.ts";
import { located } from "./ui/focus-places.ts";

/** A component open where it is used. */
export interface OpenPlace {
  readonly entity: string;
  readonly group: string;
  /** The way down the group to the use. */
  readonly inner: readonly string[];
  readonly key: string;
  /** The group as it was, where the group is itself the use; else the use. */
  readonly was: ArrangementRoot | EntryUse;
  /** The entity's motions that are not the component's. */
  readonly outer: ReadonlySet<string>;
}
/** An entity, and the motions that are on. */
export interface Written {
  readonly definition: EntityDefinition;
  readonly racks: readonly string[];
}

/** What everything of the component open there is named under. */
const prefixOf = ({ group, inner }: Pick<OpenPlace, "group" | "inner">): string => [group, ...inner].join(" › ");
const isUnder = (name: string, prefix: string): boolean => name.startsWith(`${prefix} › `) || name.startsWith(`${prefix} (`);
const each = <T>(value: T, change: (text: string) => string): T => {
  if (typeof value === "string") return change(value) as T;
  if (Array.isArray(value)) return value.map((one) => each(one, change)) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, each(inner, change)])) as T;
};
const put = (definition: EntityDefinition, group: string, inner: readonly string[], made: ArrangementRoot | Made): EntityDefinition =>
  withArrangement(definition, group, inner.length === 0 ? made as ArrangementRoot : withPathAt(definition.arrangements![group]!, inner, made as Arrangement | EntryUse));

/** The component used at `inner` of a group opened there; why not, where it cannot be. */
export function openedAt({ definition, racks }: Written, entity: string, group: string, inner: readonly string[], registry: Registry): (Written & { readonly open: OpenPlace }) | string {
  const root = definition.arrangements?.[group];
  const use = root === undefined ? undefined : madeAt(root, inner);
  if (root === undefined || use === undefined || !isEntryUse(use)) return "it is no component";
  const entry = registry.entries?.[use.use];
  // What a copy of it has for itself is not the component's to show here.
  if (Object.keys(entry?.charts ?? {}).length > 0 || JSON.stringify(entry?.makes ?? {}).includes('"plays":')) return "its voices and states are changed in its main";
  const { sets: _sets, motion: _motion, ...plain } = (inner.length === 0 ? root : use) as EntryUse;
  const at = inner.length === 0 ? plain as ArrangementRoot : withPathAt(root, inner, plain as EntryUse);
  const placed = detachedAt(group, at, inner, registry);
  if (typeof placed === "string") return placed;
  const outer = Object.fromEntries(Object.entries(definition.racks ?? {}).filter(([name]) => !Object.hasOwn(placed.racks, name)));
  const now = withArrangement({ ...definition, racks: { ...outer, ...placed.racks } }, group, placed.root);
  // Its slots stay its own, not what holds it's.
  const shown = put(now, group, inner, { ...madeAt(placed.root, inner)!, ...(inner.length === 0 ? { ...(root.parent === undefined ? {} : { parent: root.parent }), ...(root.path === undefined ? {} : { path: root.path }) } : {}), open: true } as Made);
  return {
    definition: shown,
    racks: [...racks.filter((name) => !Object.hasOwn(placed.racks, name)), ...Object.keys(placed.racks)],
    open: { entity, group, inner: [...inner], key: use.use, was: inner.length === 0 ? root : use, outer: new Set(Object.keys(outer)) },
  };
}

/** The component's arrangement where it is open; undefined where it is gone from there. */
export function madeIn(definition: EntityDefinition, open: OpenPlace): Arrangement | undefined {
  const root = definition.arrangements?.[open.group];
  const made = root === undefined ? undefined : madeAt(root, open.inner);
  return made !== undefined && isArrangement(made) && made.open === true ? made : undefined;
}

/** The motions of the component open there: those it came with, and any made since that move something of it. */
function motionsOf({ definition }: Written, open: OpenPlace): string[] {
  const prefix = prefixOf(open);
  const moves = (rack: RackDefinition) => (isBehaviour(rack) ? [rack.on, ...rack.moves.map((move) => move.to)] : isMapping(rack) ? rack.targets.map((target) => target.to) : []);
  return Object.entries(definition.racks ?? {}).filter(([name, rack]) => !open.outer.has(name) && (name.startsWith(`${prefix} › `) || moves(rack).some((to) => isUnder(to, prefix)))).map(([name]) => name);
}

/** The component as it is where it is open. */
export function editedIn(now: Written, open: OpenPlace): Pick<Part, "makes" | "racks"> {
  const made = madeIn(now.definition, open);
  if (made === undefined) throw new Error("it is not open there");
  const prefix = prefixOf(open);
  const names = motionsOf(now, open).filter((name) => now.racks.includes(name));
  const bare = new Map(names.filter((name) => name.startsWith(`${prefix} › `)).map((name) => [name, name.slice(prefix.length + 3)]));
  // One made since goes by a name nothing else here has: its main, in the same entity, has it too.
  const made_ = names.filter((name) => !bare.has(name));
  const taken = new Set([...open.outer, ...made_, ...bare.values()]);
  for (const name of made_) {
    const base = name.replace(/ \d+$/, "");
    let own = base;
    for (let n = 2; taken.has(own); n++) own = `${base} ${n}`;
    taken.add(own);
    bare.set(name, own);
  }
  const named = [...bare].sort(([a], [b]) => b.length - a.length);
  // The other way round from how a use is put in its place (`placed`, src/scene/component.ts).
  const back = (text: string): string => {
    for (const [name, own] of named) if (text.startsWith(`${name}.`)) return own + text.slice(name.length);
    return text === prefix ? "@" : ["", " ", "("].reduce((at, before) => (before === "" ? (isUnder(at, prefix) ? `@${at.slice(prefix.length)}` : at) : at.replaceAll(`${before}${prefix} › `, `${before}@ › `).replaceAll(`${before}${prefix} (`, `${before}@ (`)), text);
  };
  return {
    makes: { count: made.count, each: made.each, ...(made.steps === undefined ? {} : { steps: made.steps }) } as Arrangement,
    racks: Object.fromEntries([...bare].map(([name, own]) => [own, each(now.definition.racks![name]!, back)])),
  };
}

/** The entity as it is kept: the use where it was, and none of the component's motions. The same, where it is gone from there. */
export function folded(now: Written, open: OpenPlace): Written {
  if (madeIn(now.definition, open) === undefined) return now;
  const gone = new Set(motionsOf(now, open));
  const { racks: offered, ...rest } = now.definition;
  const racks = Object.fromEntries(Object.entries(offered ?? {}).filter(([name]) => !gone.has(name)));
  return {
    definition: put({ ...rest, ...(offered === undefined ? {} : { racks }) }, open.group, open.inner, open.was),
    racks: now.racks.filter((name) => !gone.has(name)),
  };
}

/** The main of the component `key`, where an entity has it, made as `entry` is now; the entity as it is, where it has none or it is so already. */
export function withMain(now: Written, group: string, entry: LibraryEntry, registry: Registry): Written {
  const { definition, racks } = now;
  const was = partFrom(withoutPlace(definition, group), racks, [group], registry);
  if (JSON.stringify([was.makes, was.racks]) === JSON.stringify([entry.makes, entry.racks ?? {}])) return now;
  const makes = entry.makes as Arrangement;
  const [[name, made] = [], ...more] = Object.entries(makes.each);
  if (name === undefined || more.length > 0 || !(isArrangement(made!) || isEntryUse(made!))) throw new Error(`${entry.label ?? group} is one group`);
  const { parent, main, path } = definition.arrangements![group]!;
  const { place } = pathSplit(path);
  const its = definitionOf({ label: "", makes: { ...makes, each: { [group]: made! } }, racks: each(entry.racks ?? {}, (text) => (name === group ? text : text.replace(`@ › ${name}`, `@ › ${group}`))) }, { ...definition, arrangements: {}, components: {} });
  const spread: PathSettings = { ...place, ...(made as Arrangement).path };
  const others = Object.fromEntries(Object.entries(definition.racks ?? {}).filter(([rack]) => !was.own.includes(rack)));
  const taken = Object.keys(its.definition.racks ?? {}).find((rack) => Object.hasOwn(others, rack));
  if (taken !== undefined && JSON.stringify(others[taken]) !== JSON.stringify(its.definition.racks![taken])) throw new Error(`another motion is called ${taken}`);
  const root = { ...its.definition.arrangements![group]!, ...(Object.keys(spread).length === 0 ? {} : { path: spread }), ...(parent === undefined ? {} : { parent }), ...(main === undefined ? {} : { main }) } as ArrangementRoot;
  return {
    definition: withArrangement({ ...definition, racks: { ...others, ...its.definition.racks } }, group, root),
    racks: [...racks.filter((rack) => !was.own.includes(rack)), ...its.racks.filter((rack) => !racks.includes(rack) || was.own.includes(rack))],
  };
}

/** How many copies of the component `key` an entity draws, as it runs: its main, and each copy of what uses it or has it open. */
export function drawnOf(definition: EntityDefinition, key: string, open?: OpenPlace): number {
  let all = 0;
  for (const [group, root] of Object.entries(definition.arrangements ?? {})) {
    const its = open?.group === group && open.key === key ? open : undefined;
    if (root.main === key || (isEntryUse(root) && root.use === key) || its?.inner.length === 0) {
      all++;
      continue;
    }
    const seen = new Set<string>();
    for (const [name, { made }] of Object.entries(definition.components ?? {})) {
      const at = made === group ? located(root, group, name) : undefined;
      if (at === undefined) continue;
      const way = [...at.inner, ...(at.key === undefined ? [] : [at.key])];
      const held = madeAt(root, way);
      const depth = its !== undefined && its.inner.every((one, k) => way[k] === one) ? its.inner.length : held !== undefined && isEntryUse(held) && held.use === key ? way.length : 0;
      if (depth > 0) seen.add(`${way.slice(0, depth).join("/")} ${at.chain.slice(0, depth).join(".")}`);
    }
    all += seen.size;
  }
  return all;
}
