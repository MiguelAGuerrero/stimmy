// A shape or a group made again beside itself, as a plain function of the
// definition: all that is in it, what moves it, and where it is in the order,
// a little to the side so that it is seen. One the copies of a group hold goes
// to the next slot nothing fills, or one more, where they take turns.

import { componentProperties, isArrangement, isBehaviour, isEntryUse, isHole, isMadeLink, isMapping, isShapeMade, spacing, slotsOf, type Arrangement, type ArrangementRoot, type ComponentUse, type EntityDefinition, type Formula, type Made, type PathSettings, type RackDefinition, type Registry } from "../../src/scene/index.ts";
import { freshName, goneWith, madeAt, pathSplit, placedIn, rackBy, ruleOf, withArrangement, withPathAt } from "./compose.ts";
import { putBeside, type LayerAt } from "./layer-edits.ts";
import type { Play } from "../sources/voice.ts";
import { heardBy, playedVoicesOf, wayTo, withPlay } from "./voices.ts";
import { isState } from "./motion-links.ts";
import { stacked } from "./stacking.ts";

/** How far to the side, and down. */
const ASIDE = 24;

export interface Duplicated {
  readonly definition: EntityDefinition;
  readonly racks: readonly string[];
  readonly at: LayerAt;
}

const moved = (value: Formula | undefined, by: number): Formula => (value === undefined ? by : typeof value === "number" ? value + by : `(${value}) + ${by}`);
const pathMoved = (path: PathSettings | undefined, by: number): PathSettings => ({ ...path, x: (path?.x ?? 0) + by, y: (path?.y ?? 0) + by });

/** Whether what is at `at` can be made again: not in a component's slot, nor where a rule's slots are all filled, nor with states of its own, as each copy has but one thing with those. */
export function canDuplicate(definition: EntityDefinition, { in: place, key }: LayerAt, registry: Registry): boolean {
  if (place === undefined) return true;
  const root = definition.arrangements![place.group]!;
  const level = madeAt(root, place.inner);
  const held = level !== undefined && isArrangement(level) ? level.each[key] : undefined;
  if (held === undefined || isHole(held) || !isArrangement(level!)) return false;
  if (isEntryUse(held) && registry.entries?.[held.use]?.charts !== undefined) return false;
  return held.where === undefined || Object.values(level.each).some(isHole) || (ruleOf(level) === "one each" && typeof level.count === "number");
}

/** What is at `at` made again, or undefined where it cannot be (`canDuplicate`). */
export function duplicated(definition: EntityDefinition, racks: readonly string[], at: LayerAt, registry: Registry): Duplicated | undefined {
  if (!canDuplicate(definition, at, registry)) return undefined;
  return at.in === undefined ? ownAgain(definition, racks, at.key, registry) : heldAgain(definition, racks, at.in, at.key, registry);
}

function ownAgain(definition: EntityDefinition, racks: readonly string[], key: string, registry: Registry): Duplicated {
  const { components, arrangements } = goneWith(definition, key);
  const names = new Map<string, string>();
  let next = definition;
  // Every name first: what is nested in one of them is nested in its copy.
  const taken = { ...definition, components: { ...definition.components }, arrangements: { ...definition.arrangements } };
  const name = (was: string, into: Record<string, unknown>) => {
    const now = freshName(taken, was.replace(/ \d+$/, ""));
    names.set(was, now);
    into[now] = {};
  };
  for (const group of arrangements) name(group, taken.arrangements);
  const own = [...components].filter((component) => definition.components![component]!.made === undefined);
  for (const component of own) name(component, taken.components);
  const to = (component: string): string => {
    const own = names.get(component);
    if (own !== undefined) return own;
    // What a group made is named by the group.
    const group = [...arrangements].find((group) => component.startsWith(`${group} (`) || component.startsWith(`${group} › `));
    return group === undefined ? component : `${names.get(group)}${component.slice(group.length)}`;
  };
  /** What a voice is on: a component, or a group and what is in it. */
  const toWay = (on: string): string => [to(wayTo(on)[0]!), ...wayTo(on).slice(1)].join(" › ");
  const nested = (parent: string | undefined) => (parent === undefined ? {} : { parent: to(parent) });

  const added = Object.fromEntries(own.map((component): [string, ComponentUse] => {
    const use = definition.components![component]!;
    const on = (use.plays as Play | undefined)?.on;
    const it = { ...use, ...nested(use.parent), ...(on === undefined ? {} : { plays: { ...use.plays, on: toWay(on) } }) };
    const place = componentProperties(use, registry);
    if (component !== key || place.x === undefined || place.y === undefined) return [to(component), it];
    const aside = (axis: "x" | "y") => ({ ...use.properties?.[axis], rest: (use.properties?.[axis]?.rest ?? place[axis]!.rest) + ASIDE });
    return [to(component), { ...it, properties: { ...use.properties, x: aside("x"), y: aside("y") } }];
  }));
  next = { ...next, components: { ...next.components, ...added } };
  for (const group of arrangements) {
    const { main, ...root } = definition.arrangements![group]!;
    // Of a main there is one: made again, it is an instance of it.
    if (main !== undefined) {
      const { place } = pathSplit(root.path);
      next = withArrangement(next, to(group), { use: main, ...nested(root.parent), path: group === key ? pathMoved(place, ASIDE) : place ?? {} });
      continue;
    }
    next = withArrangement(next, to(group), { ...root, ...nested(root.parent), ...(group === key ? { path: pathMoved(root.path, ASIDE) } : {}) } as ArrangementRoot);
  }

  // In front of what it is a copy of, its own in the order they were.
  const order = stacked(definition, registry).reverse().flatMap((it) => (it.mask === undefined ? [it.name] : [it.mask, it.name]));
  const whole = order.filter((one) => names.has(one));
  const last = order.lastIndexOf(whole.at(-1)!);
  if (whole.length > 0) next = { ...next, order: [...order.slice(0, last + 1), ...whole.map(to), ...order.slice(last + 1)] };
  return { ...movedAlike(definition, next, racks, to), at: { key: to(key) } };
}

function heldAgain(definition: EntityDefinition, racks: readonly string[], place: NonNullable<LayerAt["in"]>, key: string, registry: Registry): Duplicated {
  const { group, inner } = place;
  const root = definition.arrangements![group]!;
  const level = madeAt(root, inner) as Arrangement;
  const held = level.each[key] as Exclude<Made, { slot: string }>;
  let made: { definition: EntityDefinition; at: LayerAt };
  if (held.where === undefined) {
    const room = spacing(slotsOf(root, registry, inner).slots);
    const by = Number.isFinite(room) && room > 0 ? Math.min(ASIDE, Math.max(2, Math.round(room / 4))) : ASIDE;
    const aside = (isShapeMade(held)
      ? { ...held, properties: { ...held.properties, x: moved(held.properties?.x, by), y: moved(held.properties?.y, by) } }
      : { ...held, path: pathMoved(held.path, by) }) as Made;
    made = putBeside(definition, { in: place, key }, aside, key.replace(/ \d+$/, ""), registry);
  } else {
    // Its copies take turns: the next slot nothing fills, or one more where each is its own.
    const hole = Object.entries(level.each).find(([, one]) => isHole(one));
    const base = key.replace(/ \d+$/, "");
    let name = base;
    for (let n = 2; Object.hasOwn(level.each, name); n++) name = `${base} ${n}`;
    const slot = hole === undefined ? { where: `i == ${level.count}` } : placedIn(hole[1]);
    const its = { ...held, ...slot } as Made;
    const each = hole === undefined ? { ...level.each, [name]: its } : Object.fromEntries(Object.entries(level.each).map(([one, was]) => (one === hole[0] ? [name, its] : [one, was])));
    const path: Arrangement = { ...level, each, ...(hole === undefined ? { count: (level.count as number) + 1 } : {}) };
    made = { definition: withArrangement(definition, group, withPathAt(root, inner, path)), at: { in: place, key: name } };
  }
  const was = [group, ...inner, key].join(" › ");
  const now = [group, ...inner, made.at.key].join(" › ");
  const to = (component: string) => (component === was || component.startsWith(`${was} (`) || component.startsWith(`${was} › `) ? `${now}${component.slice(was.length)}` : component);
  // Its voices too, each a component beside it.
  const voices = new Map<string, string>();
  let next = made.definition;
  for (const { name, play } of playedVoicesOf(definition)) {
    if (play.on !== was && play.on?.startsWith(`${was} › `) !== true) continue;
    const copy = freshName(next, name.replace(/ \d+$/, ""));
    voices.set(name, copy);
    next = withPlay({ ...next, components: { ...next.components, [copy]: definition.components![name]! } }, copy, { ...play, on: `${now}${play.on.slice(was.length)}` });
  }
  return { ...movedAlike(definition, next, racks, (component) => voices.get(component) ?? to(component)), at: made.at };
}

/**
 * `next` with what moves the things `to` renames moving their copies too: a
 * motion on nothing else is made again, for the copy to be changed by itself;
 * one that moves other things as well, or is a state, moves the copy with them.
 */
function movedAlike(definition: EntityDefinition, next: EntityDefinition, racks: readonly string[], to: (component: string) => string): Omit<Duplicated, "at"> {
  const its = (property: string) => {
    const dot = property.indexOf(".");
    // What a held thing's property is called has a dot of its own only after its name.
    const component = dot < 0 ? property : property.slice(0, dot);
    return to(component) === component ? undefined : `${to(component)}${dot < 0 ? "" : property.slice(dot)}`;
  };
  const alike = <T extends { readonly to: string }>(all: readonly T[]): T[] => all.flatMap((one) => {
    const now = its(one.to);
    return now === undefined ? [] : [{ ...one, to: now }];
  });
  const offered = Object.entries(definition.racks ?? {});
  /** The motions and mappings that are the copied thing's alone, and what their copies are called. */
  const again = new Map<string, string>();
  const names = new Set(offered.map(([rack]) => rack));
  for (const [rack, use] of offered) {
    const on = isMapping(use) ? use.targets : isBehaviour(use) && !isState(use) ? [...use.moves, { to: use.on }] : [];
    // One switched off stays the first one's: a motion an edit brings runs.
    if (!racks.includes(rack) || on.length === 0 || on.some((one) => its(one.to) === undefined)) continue;
    const base = rack.replace(/ \d+$/, "");
    let n = 2;
    while (names.has(`${base} ${n}`)) n++;
    names.add(`${base} ${n}`);
    again.set(rack, `${base} ${n}`);
  }
  const all: Record<string, RackDefinition> = {};
  for (const [rack, use] of offered) {
    const copy = again.get(rack);
    if (copy !== undefined) {
      all[rack] = use;
      all[copy] = heardBy(rackBy(use, (name) => (to(name) !== name ? to(name) : again.get(name) ?? name)), to);
    } else if (isMapping(use)) all[rack] = { ...use, targets: [...use.targets, ...alike(use.targets)] };
    else if (isBehaviour(use)) all[rack] = { ...use, moves: [...use.moves, ...alike(use.moves)] };
    else if ("rack" in use) {
      const drives = (use.drives ?? {}) as Record<string, number>;
      const more = Object.entries(drives).flatMap(([property, amount]) => (its(property) === undefined ? [] : [[its(property)!, amount]]));
      all[rack] = more.length === 0 ? use : { ...use, drives: { ...drives, ...Object.fromEntries(more) } };
    } else all[rack] = { ...use, links: [...use.links, ...alike(use.links)] };
  }
  const links = [...next.links, ...alike(definition.links.filter((link) => !isMadeLink(link, definition)))];
  return {
    definition: { ...next, links, ...(definition.racks === undefined ? {} : { racks: all }) },
    racks: [...racks, ...racks.flatMap((rack) => again.get(rack) ?? [])],
  };
}
