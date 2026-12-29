// Edits to an entity's arrangements, as plain functions of its definition
// (docs/components-plan.md), so the pieces the focus bar is made of
// (components.ts) and the tests share them: add one from the library, change
// one, take one away, write one out as plain components, and dice or mutate
// a use's knobs within their ranges; and the stack (docs/stack-plan.md): an
// entry applied to a group (a step added, or a lone shape wrapped so it can
// take steps), a group repeated, a step moved, switched off or given a
// selector. And taking a component or a group away with all that hangs on it.

import { playedVoicesOf, strayVoices, voiceOf, voicesBy, wayTo } from "./voices.ts";
import { chartsTidied } from "./chart-edits.ts";
import { formulasRead, isState, playedBy, tidied } from "./motion-links.ts";
import { chartsBy, componentProperties, copyCentres, entryOf, expandRepeats, isArrangement, isBehaviour, isCurve, isEntryUse, isHeld, isHole, isMadeLink, isMadeNode, isMapping, isShapeMade, isUnseen, linedBy, pathName, readBy, propertiesOfComponents, propertiesOfEffects, type Arrangement, type ArrangementRoot, type ComponentUse, type EntityDefinition, type EntryGroup, type EntryUse, type Formula, type LibraryEntry, type Made, type NodeDefinition, type PathSettings, type RackDefinition, type Registry, type ShapeMade, type Step, slotKey, slotsOf, spacing, slotsOfEntry, withProperty, type Hole } from "../../src/scene/index.ts";
import { sidesOf } from "./shape-box.ts";
import { unlisted } from "./stacking.ts";
import type { Link } from "../../src/core/index.ts";

/** How many shapes the arrangement `name` makes in this (expanded) definition: its pivots and its path, unseen, are not counted. */
export function madeCount(definition: EntityDefinition, name: string): number {
  return Object.values(definition.components ?? {}).filter((use) => use.made === name && !isUnseen(use.kind)).length;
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
  const links = definition.links.filter((link) => !isMadeLink(link, definition));
  // And what its components brought, or it would outlive the last of them.
  const { arrangements: _old, reached: _reached, within: _within, holding: _holding, ...rest } = root === undefined ? unlisted(definition, new Set([name])) : definition;
  return { ...rest, components, nodes, links, ...(Object.keys(arrangements).length === 0 ? {} : { arrangements }) };
}

/**
 * What goes when the component or arrangement `name` is taken away: it, all
 * that is nested in it, and what an arrangement made. A made component goes
 * with its arrangement, which would only make it again.
 */
export function goneWith(definition: EntityDefinition, name: string): { components: Set<string>; arrangements: Set<string> } {
  const all = definition.components ?? {};
  const components = new Set<string>();
  const arrangements = new Set<string>();
  const made = all[name]?.made;
  if (made !== undefined) arrangements.add(made);
  else if (Object.hasOwn(all, name)) components.add(name);
  else if (Object.hasOwn(definition.arrangements ?? {}, name)) arrangements.add(name);
  for (let size = -1; size !== components.size + arrangements.size; ) {
    size = components.size + arrangements.size;
    // A voice goes with what it is on.
    for (const { name: voice, play: { on } } of playedVoicesOf(definition)) if (on !== undefined && (components.has(on) || arrangements.has(wayTo(on)[0]!))) components.add(voice);
    for (const [component, use] of Object.entries(all)) {
      if ((use.parent !== undefined && components.has(use.parent)) || (use.made !== undefined && arrangements.has(use.made))) components.add(component);
    }
    for (const [group, root] of Object.entries(definition.arrangements ?? {})) if (root.parent !== undefined && components.has(root.parent)) arrangements.add(group);
  }
  return { components, arrangements };
}

/** The path that holds what `to` moves, whatever that is (`isHeld`). */
const holderOf = (to: string): string => to.replace(/ \(held\)\..*$/, " (path)");

/** How many shapes and sounds go with the component `name` when it is taken away, besides itself. */
export function nestedCount(definition: EntityDefinition, name: string): number {
  return [...goneWith(definition, name).components].filter((c) => c !== name && !isUnseen(definition.components![c]!.kind)).length;
}

/**
 * The definition without the component or arrangement `name` and what is
 * nested in it, and the racks still running. Links, behaviours' moves and
 * mappings' targets on it go; a behaviour or mapping left with nothing to
 * move goes too, unless it is still needed (it announces events, which a
 * route may hear, or something reads it). What read one of its properties
 * reads that property's rest instead, from a node "was <property>", so the
 * entity's events still carry what they did.
 */
export function withoutComponent(written: EntityDefinition, racks: readonly string[], name: string, registry: Registry): { definition: EntityDefinition; racks: readonly string[] } {
  const gone = goneWith(written, name);
  const rests = propertiesOfComponents(written, registry);
  const isGone = (property: string) => (isHeld(property) ? gone.components.has(holderOf(property)) : Object.hasOwn(rests, property) && gone.components.has(property.split(".")[0]!));
  let definition = unlisted(written, gone.components);
  for (const group of gone.arrangements) definition = withArrangement(definition, group, undefined);
  const components = Object.fromEntries(Object.entries(definition.components ?? {}).filter(([component]) => !gone.components.has(component)));
  const links = definition.links.filter((link) => !isGone(link.to));

  let offered = definition.racks ?? {};
  /** Whether anything but the rack itself reads its node, a formula by its name among them. */
  const isRead = (rack: string) => {
    if (formulasRead(definition, rack)) return true;
    // A behaviour's own name and its knobs' ("pulse", its "rise") read nothing, though a rack may be called the same.
    const wired = (use: RackDefinition) => (isBehaviour(use) ? { ...use, behaviour: undefined, knobs: undefined } : use);
    const others = JSON.stringify([definition.nodes, links, definition.exposes.events, Object.entries(offered).filter(([other]) => other !== rack).map(([, use]) => wired(use))]);
    return others.includes(`"${rack}.`) || others.includes(`"${rack}"`);
  };
  const cut = (rack: string, use: RackDefinition): RackDefinition | undefined => {
    if (isMapping(use)) {
      const targets = use.targets.filter((target) => !isGone(target.to));
      return targets.length === use.targets.length ? use : targets.length > 0 || isRead(rack) ? { ...use, targets } : undefined;
    }
    if (isBehaviour(use)) {
      const moves = use.moves.filter((move) => !isGone(move.to));
      const stays = Object.keys(components)[0];
      // A state is the entity's, wherever it was put.
      if (isState(use) && stays !== undefined) return { ...use, on: gone.components.has(use.on) ? stays : use.on, moves };
      // What followed a property that went has nothing to follow.
      if (use.behaviour === "follows" && typeof use.in?.value === "string" && isGone(use.in.value) && !isRead(rack)) return undefined;
      // Nor what was played by a voice that went.
      if (Object.values(use.in ?? {}).some((from) => typeof from === "string" && gone.components.has(voiceOf(from)?.voice ?? "")) && !isRead(rack)) return undefined;
      if (moves.length === use.moves.length && !gone.components.has(use.on)) return use;
      if (moves.length > 0) {
        // Still moving another component: it is on that one now.
        const on = gone.components.has(use.on) ? moves.map((move) => move.to.split(".")[0]!).find((c) => Object.hasOwn(components, c)) ?? Object.keys(components)[0] : use.on;
        if (on !== undefined) return { ...use, on, moves };
      }
      if (moves.length === 0 && use.events === undefined && !isRead(rack)) return undefined;
      // It plays a motion that stays, or a formula reads it, and moves nothing itself: a motion still.
      const at = Object.keys(components)[0];
      if (moves.length === 0 && at !== undefined && (formulasRead(definition, rack) || playedBy(written, rack).some((played) => played.rack !== rack))) return { ...use, on: gone.components.has(use.on) ? at : use.on, moves };
      // On no component any more, but still needed: its motion by itself, under the same name.
      const { behaviour, on: _on, moves: _moves, about, in: given, knobs, events } = use;
      const own = moves.map((move): Link => {
        const { to, from, scale, blend, toward } = move;
        const output = from ?? Object.keys(registry.expressions![behaviour]!.outputs)[0]!;
        return { from: `${rack}.${output}`, to, scale: scale ?? 1, ...(blend === undefined ? {} : { blend }), ...(toward === undefined ? {} : { toward }) };
      });
      return { ...(about === undefined ? {} : { about }), nodes: { [rack]: { expression: behaviour, ...(given === undefined ? {} : { in: given }), ...(knobs === undefined ? {} : { knobs }) } }, links: own, ...(events === undefined ? {} : { events }) };
    }
    // A library rack names what it moves in its `drives`: with nothing left there, it goes.
    if ("rack" in use) {
      const drives = Object.entries((use.drives ?? {}) as Record<string, number>);
      const left = drives.filter(([property]) => !isGone(property));
      if (left.length === drives.length) return use;
      return left.length > 0 || isRead(rack) ? { ...use, drives: Object.fromEntries(left) } : undefined;
    }
    return { ...use, links: use.links.filter((link) => !isGone(link.to)) };
  };
  // Again while any go: what only played one that has gone goes after it.
  let kept = offered;
  for (let more = true; more; ) {
    const left = Object.entries(offered).flatMap(([rack, use]): [string, RackDefinition][] => {
      const after = cut(rack, use);
      return after === undefined ? [] : [[rack, after]];
    });
    more = left.length < Object.keys(offered).length;
    kept = Object.fromEntries(left);
    offered = Object.fromEntries(left.map(([rack]) => [rack, offered[rack]!]));
  }

  // What still reads a property that went reads its rest.
  const was: Record<string, NodeDefinition> = {};
  const ref = (text: string) => {
    if (!isGone(text)) return text;
    was[`was ${text}`] = { op: "add", a: rests[text]!.rest, b: 0 };
    return `was ${text}`;
  };
  const reread = <T>(value: T): T => {
    if (typeof value === "string") return ref(value) as T;
    if (Array.isArray(value)) return value.map(reread) as T;
    if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, inner]) => [ref(key), reread(inner)])) as T;
    return value;
  };
  const read = reread({ nodes: definition.nodes, links, racks: kept, events: definition.exposes.events });
  const left = tidied(written, {
    ...definition,
    components,
    nodes: { ...read.nodes, ...was },
    links: read.links,
    ...(definition.racks === undefined ? {} : { racks: read.racks }),
    exposes: { ...definition.exposes, events: read.events },
    ...(definition.charts === undefined ? {} : { charts: Object.fromEntries(Object.entries(definition.charts).filter(([on]) => !gone.components.has(on))) }),
  }, racks.filter((rack) => Object.hasOwn(kept, rack)));
  const all = expandRepeats(left.definition, registry);
  return chartsTidied(left.definition, left.racks, all.components ?? {}, propertiesOfComponents(all, registry), all.reached?.charts);
}

/**
 * The definition with nothing left moving what an edit took away: a step
 * removed takes the links on its knobs with it, a shape swapped or a copy
 * fewer theirs. A behaviour or mapping left moving nothing goes, unless it
 * announces events. The same objects back when nothing was lost.
 */
export function pruned(written: EntityDefinition, running: readonly string[], registry: Registry): { definition: EntityDefinition; racks: readonly string[] } {
  // A voice goes with what it was on.
  const voiced = strayVoices(written).reduce((now: { definition: EntityDefinition; racks: readonly string[] }, voice) => withoutComponent(now.definition, now.racks, voice, registry), { definition: written, racks: running });
  const all = expandRepeats(voiced.definition, registry);
  // What a motion may be on: a component, or on the scene's root an effect.
  const components: Readonly<Record<string, unknown>> = { ...all.components, ...all.effects };
  const properties = { ...propertiesOfComponents(all, registry), ...propertiesOfEffects(all, registry) };
  const { definition, racks } = chartsTidied(voiced.definition, voiced.racks, components, properties, all.reached?.charts);
  // A property of a component by name; an entity's own have no dot.
  const lost = (property: string) => isHeld(property) ? !Object.hasOwn(components, holderOf(property)) : property.includes(".") && !Object.hasOwn(properties, property) && !Object.hasOwn(definition.properties, property);
  const kept: Record<string, RackDefinition> = {};
  let cut = false;
  for (const [rack, use] of Object.entries(definition.racks ?? {})) {
    kept[rack] = use;
    if (isBehaviour(use)) {
      const moves = use.moves.filter((move) => !lost(move.to));
      const plays = playedBy(definition, rack).some((played) => played.rack !== rack);
      const on = Object.hasOwn(components, use.on) ? use.on : moves[0]?.to.split(".")[0] ?? (plays ? Object.keys(components)[0] : undefined);
      if (moves.length === use.moves.length && on === use.on) continue;
      cut = true;
      if (on === undefined || (moves.length === 0 && use.events === undefined && !plays)) delete kept[rack];
      else kept[rack] = { ...use, on, moves };
    } else if (isMapping(use)) {
      const targets = use.targets.filter((target) => !lost(target.to));
      if (targets.length === use.targets.length) continue;
      cut = true;
      if (targets.length === 0) delete kept[rack];
      else kept[rack] = { ...use, targets };
    }
  }
  const links = definition.links.filter((link) => isMadeLink(link, definition) || !lost(link.to));
  if (!cut && links.length === definition.links.length) return { definition, racks };
  return tidied(definition, { ...definition, links, ...(definition.racks === undefined ? {} : { racks: kept }) }, racks.filter((rack) => definition.racks?.[rack] === undefined || Object.hasOwn(kept, rack)));
}

/** What the editor calls a component: a group's path by its group, what is nested in it by the names down to it, the rest by name. */
export function partLabel(definition: EntityDefinition, component: string): string {
  const use = definition.components?.[component];
  if (use?.made === undefined || !isUnseen(use.kind)) return component;
  const match = /^(.*) \((?:path|each|(.+), over)\)$/.exec(component);
  if (match === null) return component;
  return match[2] === undefined ? match[1]! : `${match[1]} · ${match[2]}`;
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
  // Its moves' nodes become the entity's own ("~name/…" to "name/…"), the others' are made afresh.
  const own = `~${name}/`;
  const rename = (ref: unknown) => (typeof ref === "string" && ref.startsWith(own) ? ref.slice(1) : ref);
  const nodes: Record<string, NodeDefinition> = {};
  for (const [id, node] of Object.entries(definition.nodes)) {
    if (id.startsWith(own)) nodes[id.slice(1)] = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, rename(value)])) as unknown as NodeDefinition;
    else if (!isMadeNode(id)) nodes[id] = node;
  }
  // So do its controls' links: what followed a control follows it still.
  const its = (link: Link) => typeof (link.from as unknown) === "string" && (link.from.startsWith(own) || !isMadeNode(link.from) && definition.components?.[link.from.slice(0, link.from.indexOf("."))]?.made === name);
  const links: Link[] = definition.links.filter((link) => !isMadeLink(link, definition) || its(link)).map((link) => ({ ...link, from: rename(link.from) as string }));
  const arrangements = { ...(definition.arrangements ?? {}) };
  delete arrangements[name];
  const { arrangements: _old, ...rest } = definition;
  // Its parts where it was.
  const parts = Object.keys(components).filter((component) => definition.components![component]!.made === name);
  const order = definition.order?.flatMap((listed) => (listed === name ? parts : [listed]));
  return { ...rest, components, nodes, links, ...(order === undefined ? {} : { order }), ...(Object.keys(arrangements).length === 0 ? {} : { arrangements }) };
}

/**
 * What a library entry gives when it is added to an entity: a use of it, or
 * for a step (a place), an empty path laid out by it, twelve slots holding
 * nothing until it is filled (`filled`) with a shape, another path or a group.
 */
export function rootFor(entryName: string, entry: LibraryEntry): ArrangementRoot {
  if (entry.group === "shape" || entry.group === "composition" || entry.group === "component") return { use: entryName };
  if (entry.needs === "emits") return { count: 24, emits: { life: 2 }, steps: [{ use: entryName }], each: {} };
  if (entry.container !== undefined) return { ...withRule({ count: entryName === "cells" ? 9 : entryName === "stack" ? 2 : 3, steps: [{ use: entryName }], each: {} }, entryName === "cells" ? "all" : "one each") };
  return { count: 12, steps: [{ use: entryName }], each: {} };
}

/** The layouts offered to start from, each a layout's entry with a count: its rooms empty, a slot each where they are few. */
export const STARTERS: readonly { readonly label: string; readonly use: string; readonly count: number; readonly columns?: number; readonly rule: Rule }[] = [
  { label: "row", use: "row", count: 2, rule: "one each" },
  { label: "column", use: "column", count: 2, rule: "one each" },
  { label: "cells", use: "cells", count: 9, columns: 3, rule: "all" },
  { label: "stack", use: "stack", count: 2, rule: "one each" },
];

/**
 * The emitters offered to start from (docs/particles-plan.md): each throws a
 * shape of the library its own way. More copies than its rate needs, so
 * something may pour faster.
 */
export const EMITTERS: readonly { readonly label: string; readonly about: string; readonly root: Arrangement }[] = [
  { label: "fountain", about: "sparks thrown up, falling", root: { count: 60, emits: { rate: 18, life: 1.8 }, steps: [{ use: "flies", knobs: { speed: 330, spread: 40, fall: 330 } }, { use: "comes and goes" }], each: { spark: { use: "star", knobs: { size: 7 } } } } },
  { label: "sparks", about: "thrown every way from the middle", root: { count: 50, emits: { rate: 14, life: 1.8 }, steps: [{ use: "flies" }, { use: "comes and goes" }], each: { spark: { use: "circle", knobs: { size: 5 } } } } },
  { label: "pinwheel", about: "arms that wind, scatter and wind again", root: { count: 90, emits: { rate: 24, life: 3 }, steps: [{ use: "winds" }, { use: "comes and goes" }], each: { spark: { use: "petal", knobs: { size: 9 } } } } },
  { label: "rain", about: "let go along a line, falling", root: { count: 50, emits: { rate: 9, life: 4 }, steps: [{ use: "falls" }, { use: "comes and goes" }], each: { drop: { use: "drop", knobs: { size: 7 } } } } },
  { label: "bubbles", about: "rising, and swaying as they rise", root: { count: 40, emits: { rate: 5, life: 6 }, steps: [{ use: "falls", knobs: { speed: -100, height: -260, sway: 16 } }, { use: "comes and goes" }], each: { bubble: { use: "solid ring", knobs: { size: 9 } } } } },
  { label: "tap burst", about: "a ring of sparks from the middle at each tap", root: { count: 6, emits: { life: 1.2, on: "tap" }, steps: [], each: { burst: { count: 12, steps: [{ use: "ring", knobs: { radius: "170 * (1 - (1 - age / life) ^ 3)" } }, { use: "face out" }], each: { spark: { kind: "form", properties: { radius: "9 * (1 - age / life)", points: 2, pinch: 0.7, round: 0.7, "fill.h": "360 * hash(parent.throw)" } } } } } } },
];

/** A group that filled the scene, as large as it says from now on: its layout's width and height the scene's, to start from. */
export function fixedSize(root: ArrangementRoot, room: { readonly w: number; readonly h: number } | undefined, registry: Registry): ArrangementRoot {
  if (!isArrangement(root) || root.fit !== "fill") return root;
  const { fit: _fit, ...rest } = root;
  const steps = (root.steps ?? []).map((step): Step => (isEntryUse(step) && registry.entries?.[step.use]?.container !== undefined && room !== undefined && room.w > 0 && room.h > 0 ? { ...step, knobs: { ...step.knobs, width: room.w, height: room.h } } : step));
  return { ...rest, steps } as ArrangementRoot;
}

/** One of the layouts, as a group to add. */
export function starterRoot({ use, count, columns, rule }: (typeof STARTERS)[number]): ArrangementRoot {
  // In the scene it fills it, as a page's first box does: laid out again as the scene's size changes.
  return { ...withRule({ count, steps: [columns === undefined ? { use } : { use, knobs: { columns } }], each: {} }, rule), fit: "fill" };
}

/** How thick a new path is drawn. */
export const CURVE_STROKE = 6;
/** A path as it is added: its line drawn, and nothing along it until something is put there (the owner, step 416: "sometimes I just want to create a curve"). */
export const curveOf = (entryName: string): Arrangement => ({ count: 12, steps: [{ use: entryName }], each: {}, path: { strokeWidth: CURVE_STROKE } });
/** With nothing along it: its line, drawn again if it was not. */
export function clearedCurve(path: Arrangement): Arrangement {
  const { gives: _gives, ...rest } = path;
  const drawn = (path.path?.strokeWidth ?? 0) > 0 || (path.path?.fillAmount ?? 0) > 0;
  return { ...rest, each: {}, ...(drawn ? {} : { path: { ...path.path, strokeWidth: CURVE_STROKE } }) };
}
/** The layouts that are a line, to add as paths. */
export const pathsIn = (registry: Registry): [string, LibraryEntry][] => entriesIn(registry, "place").filter(([, entry]) => entry.line !== undefined && entry.former !== true);
/** Those that only say where copies go (a grid, seeds), with no line and no rooms. */
export const spreadsIn = (registry: Registry): [string, LibraryEntry][] => entriesIn(registry, "place").filter(([, entry]) => entry.line === undefined && entry.container === undefined && entry.needs !== "emits");
/** What an entry is called. */
export const entryLabel = (name: string, registry: Registry): string => registry.entries?.[name]?.label ?? name;

/** A path to nest in another's slots: a layout's copies, holding nothing yet. */
export function emptyPath(entryName: string, registry?: Registry): Arrangement {
  const entry = registry?.entries?.[entryName];
  if (entry?.line !== undefined) return { ...curveOf(entryName), count: 6 };
  if (entry?.container !== undefined) return { ...(rootFor(entryName, entry) as Arrangement), fit: "fill" };
  return { count: 6, steps: [{ use: entryName }], each: {} };
}

/** One level of what a group holds, outermost first: an arrangement's count and its layout's name, or what it ends in. */
export interface Holding {
  readonly label: string;
  /** An arrangement holding nothing: where the next fill goes. */
  readonly empty?: true;
}

/**
 * What a group holds, level by level, down the one thing each copy holds: a
 * ring of spirals of circles is ring ×6, spiral ×8, circle. The chain stops
 * at an entry's use (a composition is one thing) or where a copy holds more
 * than one thing.
 */
export function holdings(root: ArrangementRoot): Holding[] {
  const out: Holding[] = [];
  let made: Made = unrooted(root).made;
  for (let k = 0; k < 32; k++) {
    if (!isArrangement(made)) {
      out.push({ label: childName(made) });
      break;
    }
    const layout = (made.steps ?? []).find((step) => isEntryUse(step) && step.off !== true) as EntryUse | undefined;
    const held = Object.values(made.each);
    out.push({ label: `${layout?.use ?? "group"} ×${typeof made.count === "number" ? made.count : "…"}`, ...(held.length === 0 ? { empty: true as const } : {}) });
    if (held.length !== 1) break;
    made = held[0]!;
  }
  return out;
}

/** Whether a group's innermost path holds nothing yet. */
export const holdsNothing = (root: ArrangementRoot): boolean => holdings(root).at(-1)?.empty === true;

/**
 * A group with `filler` put in its innermost path (docs/path-plan.md,
 * "Filling a path"): down the one thing each copy holds to the last
 * arrangement, whose copies then each hold `filler` in place of what they
 * held. A group that is one shape or one use is returned as it is.
 */
export function filled(root: ArrangementRoot, filler: Made, name = childName(filler)): ArrangementRoot {
  const { made, back } = unrooted(root);
  const into = (at: Made): Made => {
    if (!isArrangement(at)) return at;
    const held = Object.entries(at.each);
    if (held.length === 1 && isArrangement(held[0]![1])) return { ...at, each: { [held[0]![0]]: into(held[0]![1]) } };
    return { ...at, each: { [name]: filler } };
  };
  if (!isArrangement(made)) return root;
  return back(into(made) as Arrangement);
}

/**
 * The group `source` moved into the group `target`'s innermost path: what it
 * made, steps and all, held by each of the target's copies, and the source no
 * longer a group of its own (one thing: editing it inside changes every copy).
 * Where the source sat, and its path's place, are its own and left behind.
 */
export function movedInto(definition: EntityDefinition, target: string, source: string, fit: (made: Made) => Made = (made) => made, at?: readonly string[]): EntityDefinition {
  const arrangements = definition.arrangements ?? {};
  const into = arrangements[target];
  const moved = arrangements[source];
  if (into === undefined || moved === undefined || target === source) throw new Error(`no group to move ${source} into ${target}`);
  return withArrangement(withArrangement(definition, source, undefined), target, at === undefined ? filled(into, fit(unrooted(moved).made), source) : addedAt(into, at, fit(unrooted(moved).made), source));
}

/**
 * The path inside a group at `keys` (docs/path-plan.md, "Filling a path"):
 * down what its copies hold, one name a level (`[]` is the group itself, as
 * an arrangement); undefined where there is no arrangement there.
 */
export function pathAt(root: ArrangementRoot, keys: readonly string[]): Arrangement | undefined {
  const made = madeAt(root, keys);
  return made !== undefined && isArrangement(made) ? made : undefined;
}

/** What a thing holds, by name: a path what its copies hold, a use what fills its slots (`slotKey`). */
const heldIn = (made: Made): Readonly<Record<string, Made>> =>
  isArrangement(made) ? made.each : isEntryUse(made) ? Object.fromEntries(Object.entries(made.fill ?? {}).map(([slot, held]) => [slotKey(slot), held])) : {};

/** `made` holding `held` under `key`, or nothing there when that is undefined. */
function holdingAt<T extends Made>(made: T, key: string, held: Made | undefined): T {
  if (isArrangement(made)) {
    const { [key]: _was, ...others } = made.each;
    // In its place among the others.
    return { ...made, each: held === undefined ? others : { ...made.each, [key]: held } };
  }
  const slot = key.slice(1, -1);
  const { [slot]: _was, ...others } = (made as EntryUse).fill ?? {};
  const fill = held === undefined ? others : { ...(made as EntryUse).fill, [slot]: held };
  const { fill: _fill, ...rest } = made as EntryUse;
  return { ...rest, ...(Object.keys(fill).length === 0 ? {} : { fill }) } as unknown as T;
}

/** What is at `keys` in a group: down what its paths' copies hold and what fills its components' slots. */
export function madeAt(root: ArrangementRoot, keys: readonly string[]): Made | undefined {
  let made: Made = unrooted(root).made;
  for (const key of keys) {
    const held: Made | undefined = heldIn(made)[key];
    if (held === undefined) return undefined;
    made = held;
  }
  return made;
}

/** A group with the path at `keys` changed to `path`; for `[]` the group itself, where it sits and its path's place kept. */
export function withPathAt(root: ArrangementRoot, keys: readonly string[], path: Arrangement | EntryUse): ArrangementRoot {
  const { made, back } = unrooted(root);
  const into = (at: Made, k: number): Made => {
    if (k === keys.length) return path;
    const held = heldIn(at)[keys[k]!];
    if (held === undefined) throw new Error(`nothing is held at ${keys.slice(0, k + 1).join(" › ")}`);
    return holdingAt(at, keys[k]!, into(held, k + 1));
  };
  return back(into(made, 0) as Arrangement | EntryUse);
}

/** A name for something new in a copy: its own, else "name 2", "name 3" … among what the copy already holds. */
function freshChild(each: Readonly<Record<string, Made>>, base: string): string {
  if (!Object.hasOwn(each, base)) return base;
  for (let n = 2; ; n++) if (!Object.hasOwn(each, `${base} ${n}`)) return `${base} ${n}`;
}

/**
 * `filler` put on every copy of the path at `keys`, beside what each already
 * holds (a ring's copies holding a spiral, and a star too), or in place of
 * the thing named `replace`.
 */
export function addedAt(root: ArrangementRoot, keys: readonly string[], filler: Made, name = childName(filler), replace?: string): ArrangementRoot {
  const path = madeAt(root, keys);
  if (path === undefined || !(isArrangement(path) || isEntryUse(path))) throw new Error(`no path at ${keys.join(" › ") || "the group"}`);
  // A component's slot, or in place of what is there: held by the copies that held it, placed as it was in their rooms.
  if (replace !== undefined && isEntryUse(path)) return withPathAt(root, keys, holdingAt(path, replace, filler));
  if (!isArrangement(path)) throw new Error("a component holds only what fills its slots");
  if (replace !== undefined) {
    const was = path.each[replace];
    // A slot gives way to what fills it, which has its own name.
    const others = Object.keys(path.each).filter((key) => key !== replace);
    const named = was !== undefined && isHole(was) ? freshChild(Object.fromEntries(others.map((key) => [key, filler])), name) : replace;
    const each = Object.fromEntries(Object.entries(path.each).map(([key, held]) => (key === replace ? [named, { ...placedIn(held), ...filler }] : [key, held])));
    return withPathAt(root, keys, { ...path, each });
  }
  return withPathAt(root, keys, { ...path, each: { ...path.each, [freshChild(path.each, name)]: filler } });
}

/** What the copies of the path at `keys` hold, with the thing named `name` taken off. */
export function takenOffAt(root: ArrangementRoot, keys: readonly string[], name: string, registry?: Registry): ArrangementRoot {
  const path = madeAt(root, keys);
  if (path === undefined) return root;
  if (isEntryUse(path)) return withPathAt(root, keys, holdingAt(path, name, undefined));
  if (!isArrangement(path)) return root;
  const was = path.each[name];
  // One of what its copies take turns at: their slot is empty again.
  if (was?.where !== undefined && !isHole(was)) return withPathAt(root, keys, withRule(path, ruleOf(path), name));
  const { [name]: _gone, ...each } = path.each;
  // The last thing off a line leaves the line, drawn, or nothing would be seen of it.
  if (registry !== undefined && Object.keys(each).length === 0 && linedBy(path, registry) !== undefined) return withPathAt(root, keys, clearedCurve(path));
  return withPathAt(root, keys, { ...path, each });
}

/** How a thing held reads as a chip: a path its layout and count, else its name. */
export function heldLabel(name: string, made: Made, registry: Registry): string {
  if (!isArrangement(made)) return name;
  const layout = (made.steps ?? []).find((step) => isEntryUse(step) && step.off !== true) as EntryUse | undefined;
  const called = layout === undefined ? name : entryLabel(layout.use, registry);
  return isCurve(made, registry) ? called : `${called} ×${typeof made.count === "number" ? made.count : "…"}`;
}

const plural = (name: string): string => `${name}${/(s|x|z|ch|sh)$/.test(name) ? "es" : "s"}`;

/** What a path's row says it is (docs/mockups/group-or-path.html): a path, and what is on it. None for what is not one. */
export function pathSaid(made: Made | ArrangementRoot | undefined, registry: Registry): string | undefined {
  if (linedBy(made, registry) === undefined) return undefined;
  const { count, each } = made as Arrangement;
  const held = Object.entries(each).filter(([, it]) => !isHole(it));
  const n = typeof count === "number" ? count : undefined;
  if (held.length === 0) return "Path";
  if (held.length > 1) return `Path · ${held.length} ${ruleOf(made as Arrangement) === "all" ? "on each of" : "across"} ${n ?? "its places"}`;
  const [key, it] = held[0]!;
  const name = madeName(it, registry, key);
  // What someone named is said as they named it.
  if (isEntryUse(it) && registry.entries?.[it.use]?.group === "component") return `Path · ${name}${n === undefined ? "" : ` ×${n}`} on it`;
  return `Path · ${n === undefined ? plural(name) : n === 1 ? `1 ${name}` : `${n} ${plural(name)}`} on it`;
}

/** Over what a layout's copies hold, in its list: that it is on its places, never beside them. None for what lays nothing out: a group, a template, an emitter. */
export function placesSaid(made: Made | ArrangementRoot, registry: Registry): string | undefined {
  if (!isArrangement(made as Made) || (made as Arrangement).emits !== undefined) return undefined;
  const { count, steps } = made as Arrangement;
  if (linedBy(made, registry) === undefined && count === 1 && (steps ?? []).length === 0) return undefined;
  const places = typeof count !== "number" ? "places" : count === 1 ? "one place" : `${count} places`;
  return `${ruleOf(made as Arrangement) !== "all" ? "Across" : count === 1 ? "On" : "On each of"} its ${places}`;
}

/** The library's entries in a group, by name, in the library's order. */
export function entriesIn(registry: Registry, group: EntryGroup): [string, LibraryEntry][] {
  return Object.entries(registry.entries ?? {}).filter(([, entry]) => entry.group === group && !isFilter(entry.makes, registry));
}

/** The shapes offered: all but those another took the place of. */
export const shapesIn = (registry: Registry): [string, LibraryEntry][] => entriesIn(registry, "shape").filter(([, entry]) => entry.former !== true && !isPictured(entry));
/** The images offered, each a shape too. */
export const imagesOffered = (registry: Registry): [string, LibraryEntry][] => entriesIn(registry, "shape").filter(([, entry]) => isPictured(entry));
const isPictured = (entry: LibraryEntry): boolean => (entry.makes as { readonly kind?: string }).kind === "image";

/** Whether something made draws nothing and changes what is beneath it (docs/layers-plan.md): a layer like a shape, and listed apart. */
export function isFilter(made: LibraryEntry["makes"] | undefined, registry: Registry): boolean {
  if (made === undefined) return false;
  if ("use" in made) return isFilter(registry.entries?.[made.use]?.makes, registry);
  return "kind" in made && registry.components?.[made.kind]?.filter === true;
}
/** The layers that change what is beneath them, by name. */
export const filtersIn = (registry: Registry): [string, LibraryEntry][] => Object.entries(registry.entries ?? {}).filter(([, entry]) => isFilter(entry.makes, registry));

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
  return isEntryUse(made) ? made.use : isShapeMade(made) ? made.kind : isHole(made) ? made.slot : "group";
}

/** A root without where it is nested, its path and who answers it, and a way to put them back. */
function unrooted(root: ArrangementRoot): { made: Made; back: (made: Arrangement | EntryUse) => ArrangementRoot } {
  const { parent, path, reach, main, ...made } = root;
  return { made: made as Made, back: (next) => ({ ...next, ...(main === undefined ? {} : { main }), ...(parent === undefined ? {} : { parent }), ...(path === undefined ? {} : { path }), ...(reach === undefined ? {} : { reach }) }) };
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
  const once: Arrangement = { count: entry.group === "place" ? 12 : 1, steps: [step], each: { [childName(made)]: made } };
  return back({ ...once, each: { [childName(made)]: roomFor(made, spacing(copyCentres(once as ArrangementRoot, registry)), registry) } });
}

/** What names a thing in a group, or what is in it (its motions, its states, its voices), named again by where it is now. */
function calledAgain(definition: EntityDefinition, to: (component: string) => string): EntityDefinition {
  const racks = definition.racks === undefined ? {} : { racks: Object.fromEntries(Object.entries(definition.racks).map(([rack, does]) => [rack, rackBy(does, to)])) };
  return { ...definition, ...racks, ...(definition.charts === undefined ? {} : { charts: chartsBy(definition.charts, to) }) };
}
/** `component`, on or in what was at `was`, now that that is at `now`. */
const movedName = (component: string, was: string, now: string): string => (component === was || component.startsWith(`${was} (`) || component.startsWith(`${was} › `) ? `${now}${component.slice(was.length)}` : component);

/** One thing at `inner` in a group laid out in copies by `layout`: what moved it moves each copy. */
export function laidOut(definition: EntityDefinition, group: string, inner: readonly string[], layout: string, registry: Registry): EntityDefinition {
  const root = definition.arrangements![group]!;
  const made = madeAt(root, inner);
  if (made === undefined || isHole(made) || isArrangement(made)) return definition;
  // Which copies hold it, and how it takes its room, are the whole's.
  const sits = placedIn(made);
  const { where: _where, fit: _fit, share: _share, align: _align, grow: _grow, ...thing } = made;
  const next = { ...applyEntry(thing as ArrangementRoot, layout, registry), ...sits } as ArrangementRoot;
  const was = [group, ...inner].join(" › ");
  const now = `${was} › ${Object.keys((next as Arrangement).each)[0]!}`;
  const shaped = isShapeMade(made) || registry.entries?.[(made as EntryUse).use]?.group === "shape";
  const to = (component: string) => (shaped && inner.length === 0 && component === group ? `${now} (each)` : movedName(component, was, now));
  const by = (count: Formula) => withArrangement(calledAgain(definition, to), group, withPathAt(root, inner, { ...next, count } as ArrangementRoot));
  // Of something large, a sunflower's three hundred seeds, as many as a scene can hold.
  const fits = [6, 3, 2].filter((count) => count < Number((next as Arrangement).count));
  let laid = by((next as Arrangement).count);
  for (const count of fits) {
    try {
      expandRepeats(laid, registry);
      break;
    } catch {
      laid = by(count);
    }
  }
  return laid;
}

/** What a layout's copies hold, where that is one thing, the same on all of them: what is left with no layout. */
export function heldAlone(made: Made | ArrangementRoot | undefined): { readonly key: string; readonly made: Made } | undefined {
  if (made === undefined || !isArrangement(made) || made.emits !== undefined || (made as ArrangementRoot).main !== undefined) return undefined;
  const [only, ...more] = Object.entries(made.each);
  return only === undefined || more.length > 0 || isHole(only[1]) || only[1].where !== undefined ? undefined : { key: only[0], made: only[1] };
}

/** The layout at `inner` in a group gone, and one of what it held in its place: what moved the copies moves that; what moved the layout goes with it, but for its place. */
export function notLaidOut(definition: EntityDefinition, group: string, inner: readonly string[], registry: Registry): EntityDefinition {
  const root = definition.arrangements![group]!;
  const level = inner.length === 0 ? root : madeAt(root, inner);
  const only = heldAlone(level);
  if (level === undefined || only === undefined) return definition;
  const { where: _where, fit: _fit, share: _share, align: _align, grow: _grow, ...had } = only.made;
  // Made small to go between the others, it is as large again as one is added; in a room, that says how large.
  const around = inner.length === 0 ? undefined : madeAt(root, inner.slice(0, -1));
  const size = isEntryUse(had as Made) ? (had as EntryUse).knobs?.size ?? registry.entries?.[(had as EntryUse).use]?.knobs?.size?.default : undefined;
  const { size: _size, ...knobs } = (had as EntryUse).knobs ?? {};
  const large = typeof size === "number" && (around === undefined || (isArrangement(around) && around.count === 1)) ? byItself({ ...had, knobs } as Made, registry) as EntryUse : undefined;
  const thing = large !== undefined && Number(large.knobs?.size) > (size as number) ? large : had;
  // Its line and how its copies are spread are the layout's; where it is stays.
  const { strokeWidth: _width, fillAmount: _amount, along: _along, wide: _wide, tall: _tall, ...place } = (level as Arrangement).path ?? {};
  const path = { ...(thing as Arrangement).path, ...Object.fromEntries(Object.entries(place).filter(([name]) => !/^(stroke|inside)\./.test(name))) };
  const next = { ...thing, ...placedIn(level), ...(Object.keys(path).length === 0 ? {} : { path }), ...(inner.length > 0 || root.parent === undefined ? {} : { parent: root.parent }) } as ArrangementRoot;
  const now = [group, ...inner].join(" › ");
  const was = `${now} › ${only.key}`;
  const shaped = isShapeMade(only.made) || (isEntryUse(only.made) && registry.entries?.[only.made.use]?.group === "shape");
  const to = (component: string) => {
    if (shaped && inner.length === 0 && (component === `${was} (each)` || component === pathName(group))) return group;
    if (shaped && component === pathName(now)) return `${now} (each)`;
    return movedName(component, was, now);
  };
  return withArrangement(calledAgain(definition, to), group, inner.length === 0 ? next : withPathAt(root, inner, next));
}

/** A layout of several things with no layout: a group of them, one of each. */
export function unplaced(path: Arrangement, registry: Registry): Arrangement {
  const { gives: _gives, fit: _fit, path: settings, ...rest } = path;
  const { strokeWidth: _width, fillAmount: _amount, along: _along, wide: _wide, tall: _tall, ...place } = settings ?? {};
  const steps = (path.steps ?? []).filter((step) => !isEntryUse(step) || !["place", "turn"].includes(entryOf(step.use, registry).group));
  return { ...rest, count: 1, steps, ...(Object.keys(place).length === 0 ? {} : { path: place }) };
}

/** A group repeated: six of it round a ring, each holding the group as it was (nested, so its own steps still apply inside). */
export function repeatGroup(root: ArrangementRoot, registry: Registry): ArrangementRoot {
  const { made, back } = unrooted(root);
  // Six round a ring are as far apart as it is from its middle.
  return back({ count: 6, steps: [{ use: "ring", knobs: { radius: 120 } }], each: { [childName(made)]: roomFor(made, 120, registry) } });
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
  const { reached: _reached, within: _within, holding: _holding, ...written } = definition;
  return {
    ...written,
    components: Object.fromEntries(Object.entries(definition.components ?? {}).filter(([, use]) => use.made === undefined)),
    nodes: Object.fromEntries(Object.entries(definition.nodes).filter(([id]) => !isMadeNode(id))),
    links: definition.links.filter((link) => !isMadeLink(link, definition)),
  };
}

/** A group with its innermost path holding nothing again: where its slots are, whatever fills them now. */
export function emptied(root: ArrangementRoot): ArrangementRoot {
  const { made, back } = unrooted(root);
  const into = (at: Made): Made => {
    if (!isArrangement(at)) return at;
    const held = Object.entries(at.each);
    if (held.length === 1 && isArrangement(held[0]![1])) return { ...at, each: { [held[0]![0]]: into(held[0]![1]) } };
    return { ...at, each: {} };
  };
  return isArrangement(made) ? back(into(made) as Arrangement) : root;
}

/** How long the longer side of a shape added by itself is, in pixels, whatever the shape: seen well on a phone, its handles clear of it. */
const ALONE = 120;
/** A shape as it is added by itself, not to a path: large enough to see and to take hold of, and as large as any other; anything else, as it is. */
export function byItself<M extends Made | ArrangementRoot>(made: M, registry: Registry): M {
  if (!isEntryUse(made as Made)) return made;
  const { use, knobs } = made as EntryUse;
  const entry = entryOf(use, registry);
  const spec = entry.knobs?.size;
  if (entry.group !== "shape" || spec === undefined || knobs?.size !== undefined) return made;
  const sized = (size: number): M => ({ ...made, knobs: { ...(knobs ?? {}), size } });
  // A size is from a circle's middle to its edge, to a square's corner, a line's whole length: what it comes to is measured.
  const longest = longerSide(sized(ALONE) as EntryUse, registry);
  return sized(Math.min(spec.max, longest > 0 ? +((ALONE * ALONE) / longest).toFixed(2) : ALONE / 2));
}

/** How long the longer side of a library shape's box is, in pixels; 0 for one that has none. */
function longerSide(shape: EntryUse, registry: Registry): number {
  const { components = {} } = expandRepeats({ properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { shape } }, registry);
  return Math.max(0, ...Object.values(components).map((use) => {
    const kind = registry.components?.[use.kind];
    if (kind === undefined) return 0;
    const sides = sidesOf(kind, Object.fromEntries(Object.entries(componentProperties(use, registry)).map(([key, { rest }]) => [key, rest])));
    return sides === undefined ? 0 : Math.max(sides.right - sides.left, sides.bottom - sides.top);
  }));
}

/** Round the colour wheel by the golden angle: each next hue as far from all those before as can be. */
const NEXT_HUE = 137.5;
/** `definition` with the shape `name`, the `k`th thing in its scene, in a hue of its own, so that one put over another is told from it; the first, and what has no fill, as it is. */
export function hued(definition: EntityDefinition, name: string, k: number, registry: Registry): EntityDefinition {
  if (k === 0) return definition;
  const all = expandRepeats(definition, registry);
  const rest = propertiesOfComponents(all, registry)[`${name}.fill.h`]?.rest;
  if (rest === undefined) return definition;
  const hue = +((rest + NEXT_HUE * k) % 360).toFixed(1);
  const out = withProperty(all, `${name}.fill.h`, { rest: hue }, registry);
  // Nobody chose it: a group round it that has a colour gives it that.
  const shape = out.arrangements?.[name];
  return shape === undefined || !isShapeMade(shape as Made) ? out : { ...out, arrangements: { ...out.arrangements, [name]: { ...shape, starts: { ...(shape as Made as ShapeMade).starts, "fill.h": hue } } as unknown as ArrangementRoot } };
}

/** A shape that is to be repeated `room` apart, made smaller if its copies would run together. */
function roomFor(made: Made, room: number, registry: Registry): Made {
  if (!isEntryUse(made) || typeof made.knobs?.size !== "number") return made;
  const next = fitted(made, room, registry) as EntryUse;
  return (next.knobs?.size as number) < made.knobs.size ? next : made;
}

/**
 * What fills a path, sized to its slots `room` apart, so neighbours do not
 * swallow each other: a shape's size a third of the way to the next slot; a
 * group (a nested path, or one moved in) drawn in, its copies' places scaled
 * by a last step, to reach under half way. Only ever made smaller; a room of
 * 0 (one slot) leaves it as it is.
 */
export function fitted(made: Made, room: number, registry: Registry): Made {
  if (!(room > 0)) return made;
  if (isEntryUse(made)) {
    const entry = entryOf(made.use, registry);
    const spec = entry.knobs?.size;
    if (entry.group !== "shape" || spec === undefined) return made;
    const size = Math.round(Math.min(spec.max, Math.max(Math.max(spec.min, 2), room * 0.35)));
    return { ...made, knobs: { ...(made.knobs ?? {}), size } };
  }
  if (!isArrangement(made)) return made;
  let reach = 0;
  try {
    for (const p of copyCentres(made as ArrangementRoot, registry)) reach = Math.max(reach, Math.hypot(p.x, p.y));
  } catch {
    return made;
  }
  const k = Math.floor(((room * 0.45) / reach) * 1000) / 1000;
  if (!(reach > 0) || !(k < 1)) return made;
  return { ...made, steps: [...(made.steps ?? []), { set: { x: `x * ${k}`, y: `y * ${k}` } }] };
}

// ---------------------------------------------------------------- slots (docs/slots-plan.md)

/** Where a thing held is: which copies hold it, and how it takes its room. */
export function placedIn({ where, fit, share, align, grow }: Made): Pick<Made, "where" | "fit" | "share" | "align" | "grow"> {
  return {
    ...(where === undefined ? {} : { where }), ...(fit === undefined ? {} : { fit }), ...(share === undefined ? {} : { share }),
    ...(align === undefined ? {} : { align }), ...(grow === undefined ? {} : { grow }),
  } as Pick<Made, "where" | "fit" | "share" | "align" | "grow">;
}

/** How a path's copies take turns: the same in all, or by a rule that says which slot each is. */
export type Rule = "all" | "every other" | "ends" | "one each";
export const RULES: readonly Rule[] = ["all", "every other", "ends", "one each"];
/** The most copies that may each be a slot of their own. */
const ONE_EACH = 12;

/** A rule's slots, by name, and the copies each is. */
export function slotsBy(rule: Rule, count: number): readonly { readonly slot: string; readonly where: string }[] {
  if (rule === "every other") return [{ slot: "odd", where: "i % 2 == 0" }, { slot: "even", where: "i % 2 == 1" }];
  if (rule === "ends") return [{ slot: "ends", where: "i == 0 or i == n - 1" }, { slot: "middle", where: "i > 0 and i < n - 1" }];
  return rule === "one each" ? Array.from({ length: Math.min(ONE_EACH, count) }, (_, i) => ({ slot: `slot ${i + 1}`, where: `i == ${i}` })) : [];
}

const countOf = (path: Arrangement): number => (typeof path.count === "number" ? path.count : 12);
/** The rules a path may have: one each only while there are few enough. */
export const rulesFor = (path: Arrangement): readonly Rule[] => (countOf(path) < 2 ? [] : RULES.filter((rule) => rule !== "one each" || countOf(path) <= ONE_EACH));

/** The rule a path is by; undefined where what it holds follows none of them. */
export function ruleOf(path: Arrangement): Rule | undefined {
  const wheres = Object.values(path.each).map((held) => held.where);
  if (wheres.every((where) => where === undefined)) return "all";
  if (wheres.every((where) => typeof where === "string" && /^i == \d+$/.test(where))) return "one each";
  return RULES.find((rule) => {
    const slots = slotsBy(rule, 2).map(({ where }) => where);
    return slots.length > 0 && wheres.every((where) => slots.includes(where as string));
  });
}

/** Whether a layout gives its copies rooms of their own: a row, a column, cells, a stack. */
export const givesRooms = (path: Arrangement, registry: Registry): boolean =>
  (path.steps ?? []).some((step) => isEntryUse(step) && step.off !== true && registry.entries?.[step.use]?.container !== undefined);

/** A path by `rule`: what it holds goes to its slots in turn, those left over empty. `without` one, whose slot is empty again. */
export function withRule(path: Arrangement, rule: Rule | undefined, without?: string): Arrangement {
  if (rule === undefined) {
    const { [without ?? ""]: _gone, ...each } = path.each;
    return { ...path, each };
  }
  const slots = slotsBy(rule, countOf(path));
  const had = Object.entries(path.each).filter(([key, held]) => key !== without && !isHole(held));
  if (rule === "all") {
    const [first] = had;
    if (first === undefined) return { ...path, each: {} };
    const { where: _where, ...held } = first[1];
    return { ...path, each: { [first[0]]: held as Made } };
  }
  const same = ruleOf(path) === rule;
  const each: Record<string, Made> = {};
  slots.forEach(({ slot, where }, k) => {
    // By a rule it was already by, each stays where it is.
    const its = same ? had.find(([, held]) => held.where === where) : had[k];
    if (its !== undefined) each[its[0]] = { ...its[1], where } as Made;
    else each[freshChild(each, slot)] = { slot, where, fit: "fit" } satisfies Hole;
  });
  return { ...path, each };
}

/** Whether a layout's slots are each their own and all still empty, so one thing may go in every one of them. */
export function allAlike(made: Made): made is Arrangement {
  return isArrangement(made) && ruleOf(made) === "one each" && Object.values(made.each).length > 1 && Object.values(made.each).every(isHole);
}

/** `filler` in every slot of the layout at `keys`, in place of a slot each: the group, and what it is called there. */
export function inEverySlot(root: ArrangementRoot, keys: readonly string[], filler: Made, name = childName(filler)): { readonly root: ArrangementRoot; readonly key: string } {
  const path = withRule(madeAt(root, keys) as Arrangement, "all");
  const key = freshChild(path.each, name);
  return { root: withPathAt(root, keys, { ...path, each: { [key]: filler } }), key };
}

/** A thing as it first sits in a room: as its library entry says, standing at the foot of a row's and at the start of a column's where it fills it, so one made lower or narrower stands in line; else fitted. */
export function inRoom(made: Made, level: Made, registry: Registry): Made {
  const how = isEntryUse(made) ? registry.entries?.[made.use]?.fit : undefined;
  if (how !== "fill") return { ...made, fit: how ?? "fit" } as Made;
  const by = isArrangement(level) ? (level.steps ?? []).flatMap((step) => (isEntryUse(step) && step.off !== true ? [registry.entries?.[step.use]?.container] : [])).find((one) => one !== undefined) : undefined;
  return { ...made, fit: how, ...(by === "row" ? { align: [0, 1] } : by === "column" ? { align: [-1, 0] } : {}) } as Made;
}

/** How far apart what a level holds is, or would be: a plain curve's copies are nowhere yet, so as if there were some. */
export function roomIn(root: ArrangementRoot, registry: Registry, inner: readonly string[]): number {
  const level = inner.length === 0 ? root : pathAt(root, inner);
  const held = isCurve(level, registry) ? { ...(level as Arrangement), each: { dot: { kind: "disc" } } } as Arrangement : undefined;
  return spacing(slotsOf(held === undefined ? root : inner.length === 0 ? held as ArrangementRoot : withPathAt(root, inner, held), registry, inner).slots);
}
/** The slots at `keys` nothing fills yet, by the names they are filled by: a path's, or a component's. */
export function emptySlots(root: ArrangementRoot, keys: readonly string[], registry: Registry, bare = false): string[] {
  const made = madeAt(root, keys);
  if (made === undefined) return [];
  if (isEntryUse(made)) return slotsOfEntry(made.use, registry, bare).filter((slot) => made.fill?.[slot] === undefined).map(slotKey);
  return isArrangement(made) ? Object.entries(made.each).filter(([, held]) => isHole(held)).map(([key]) => key) : [];
}

/** Another layout in place of a path's: its first place step, or one put first. What it holds is fitted in the rooms of one that gives them. */
export function laidOutBy(path: Arrangement, layout: string, registry: Registry): Arrangement {
  const steps = path.steps ?? [];
  const at = steps.findIndex((step) => isEntryUse(step) && registry.entries?.[step.use]?.group === "place");
  const next: Arrangement = { ...path, steps: at < 0 ? [{ use: layout }, ...steps] : steps.map((step, k) => (k === at ? { use: layout } : step)) };
  if (registry.entries?.[layout]?.container === undefined) return next;
  return { ...next, each: Object.fromEntries(Object.entries(next.each).map(([key, held]) => [key, held.fit === undefined ? ({ ...held, fit: "fit" } as Made) : held])) };
}

/** What a thing held is called by a person: a component by its own name. */
export function madeName(made: Made, registry: Registry, otherwise: string): string {
  return isEntryUse(made) && registry.entries?.[made.use]?.group === "component" ? registry.entries[made.use]!.label ?? otherwise : otherwise;
}

/** Every string in `value` that names a thing on `from`, by `to`. */
function reread<T>(value: T, to: (component: string) => string): T {
  if (typeof value === "string") return readBy(value, to) as T;
  if (Array.isArray(value)) return value.map((item) => reread(item, to)) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, reread(inner, to)])) as T;
}
/** A rack with what it is on, reads and moves named by `to`; what it is made of keeps its words. */
export function rackBy(rack: RackDefinition, to: (component: string) => string): RackDefinition {
  if (isBehaviour(rack)) {
    const { events: _events, ...use } = rack;
    return { ...use, on: to(use.on), moves: reread(use.moves, to), ...(use.in === undefined ? {} : { in: reread(use.in, to) }), ...(use.adds === undefined ? {} : { adds: reread(use.adds, to) }) };
  }
  return isMapping(rack) ? { ...rack, map: reread(rack.map, to), targets: reread(rack.targets, to) } : rack;
}

/** A group's path in two: where it is and how it shows, which is the whole's when it is put inside something or saved as a component, and the shape of the path, which goes in with it. */
export function pathSplit(path: PathSettings | undefined): { readonly place?: PathSettings; readonly shape?: PathSettings } {
  const { along, wide, tall, ...place } = path ?? {};
  const shape = Object.fromEntries(Object.entries({ along, wide, tall }).filter(([, value]) => value !== undefined));
  return { ...(Object.keys(place).length === 0 ? {} : { place }), ...(Object.keys(shape).length === 0 ? {} : { shape }) };
}

/**
 * What is at `at` in a group (`[]` is all of it) put inside `into`: the first
 * room of a layout, the first slot of a component, or every copy of a path,
 * and that in its place. What moved it moves it there. The group and the way
 * down to what took its place are given too, and the next slot to fill.
 */
export function wrappedIn(definition: EntityDefinition, group: string, at: readonly string[], into: string, registry: Registry): { readonly definition: EntityDefinition; readonly group: string; readonly at: readonly string[]; readonly next: string | undefined } {
  const root = definition.arrangements![group]!;
  const whole = at.length === 0;
  const { parent, path, main: _main, ...bare } = root;
  const made = whole ? (bare as Made) : madeAt(root, at);
  if (made === undefined || isHole(made)) throw new Error("there is nothing here to put in a layout");
  // How it sits in the slot it is in goes to what takes its place.
  const { where, fit, share, align, grow, ...rest } = made;
  const sits = Object.fromEntries(Object.entries({ where, fit, share, align, grow }).filter(([, value]) => value !== undefined));
  const entry = entryOf(into, registry);
  const shaped = isShapeMade(made) || (isEntryUse(made) && registry.entries?.[made.use]?.group === "shape");
  // A library shape's size is over what fits it: as large as it was made to be seen alone, it would run out of its room.
  const { size: _size, ...knobs } = (made as EntryUse).knobs ?? {};
  const { knobs: _knobs, ...plain } = rest as EntryUse;
  const thing = shaped && isEntryUse(made) ? { ...plain, ...(Object.keys(knobs).length === 0 ? {} : { knobs }) } : rest;
  const name = at.at(-1)?.replace(/^\[(.*)\]$/, "$1") ?? group;
  let outer: Made;
  let key: string;
  if (entry.group === "component" || entry.group === "composition") {
    const slot = slotsOfEntry(into, registry)[0];
    if (slot === undefined) throw new Error(`${entry.label ?? into} has no slot to fill`);
    key = slotKey(slot);
    outer = { use: into, fill: { [slot]: { ...thing, fit: "fit" } as Made } };
  } else {
    const empty = rootFor(into, entry) as Arrangement;
    const [first] = Object.entries(empty.each);
    key = name;
    if (first !== undefined) outer = { ...empty, each: Object.fromEntries(Object.entries(empty.each).map(([slot, held]) => (slot === first[0] ? [key, { ...placedIn(held), ...thing, fit: "fit" }] : [slot, held]))) as Record<string, Made> };
    // Cells all alike, or a path: every copy holds it, fitted where it has a room.
    else outer = { ...empty, count: entry.container === undefined ? 6 : empty.count, each: { [key]: { ...thing, fit: "fit" } as Made } };
  }
  // Its place in the scene is the whole's; how its copies are spread along its path is its own.
  const { place: placed, shape: spread } = pathSplit(path);
  if (whole && spread !== undefined) {
    const put = { ...madeAt(outer as ArrangementRoot, [key])!, path: spread } as Made;
    outer = holdingAt(outer, key, put);
  }
  // Each is called what it is: what takes its place by its layout, and it by the name it had.
  const said = entry.group !== "place" ? (entry.label ?? into).toLowerCase().replace(/[^a-z0-9 ]/g, "").trim() || "component" : into;
  const holder = whole ? undefined : madeAt(root, at.slice(0, -1));
  const taken = whole ? freshName(definition, said) : holder !== undefined && isArrangement(holder) ? freshChild(holder.each, said) : at.at(-1)!;
  const next = whole
    ? ({ ...outer, ...(placed === undefined ? {} : { path: placed }), ...(parent === undefined ? {} : { parent }) } as ArrangementRoot)
    : holder !== undefined && isArrangement(holder)
      ? withPathAt(root, at.slice(0, -1), { ...holder, each: Object.fromEntries(Object.entries(holder.each).map(([one, held]) => (one === at.at(-1) ? [taken, { ...outer, ...sits } as Made] : [one, held]))) })
      : addedAt(root, at.slice(0, -1), { ...outer, ...sits } as Made, undefined, taken);
  const on = whole ? taken : group;
  const outside = whole ? [] : [...at.slice(0, -1), taken];
  // What names it, or a thing in it, by where it was.
  const was = [group, ...at].join(" › ");
  const now = [on, ...outside, key].join(" › ");
  const alone = whole && shaped;
  const to = (component: string) => (alone && component === group ? `${now} (each)` : component === was || component.startsWith(`${was} (`) || component.startsWith(`${was} › `) ? `${now}${component.slice(was.length)}` : component);
  const racks = definition.racks === undefined ? {} : { racks: Object.fromEntries(Object.entries(definition.racks).map(([rack, does]) => [rack, rackBy(does, to)])) };
  if (definition.charts !== undefined) definition = { ...definition, charts: chartsBy(definition.charts, to) };
  definition = voicesBy(definition, (on) => (on === was || on.startsWith(`${was} › `) ? `${now}${on.slice(was.length)}` : on));
  if (!whole) return { definition: withArrangement({ ...definition, ...racks }, group, next), group, at: outside, next: emptySlots(next, outside, registry, true)[0] };
  const without = withArrangement({ ...definition, ...racks }, group, undefined);
  // In its place among the groups, and in front of what it was.
  const arrangements = Object.fromEntries(Object.entries(definition.arrangements!).map(([one, was_]) => (one === group ? [taken, next] : [one, was_])));
  const order = definition.order === undefined ? {} : { order: definition.order.map((one) => (one === group ? taken : one)) };
  return { definition: { ...without, arrangements, ...order }, group: taken, at: outside, next: emptySlots(next, outside, registry, true)[0] };
}
