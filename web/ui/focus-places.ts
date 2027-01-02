// Where in a nest of groups the focus bar (focus.ts) is, and what each place is
// called: a level, a step, a copy, a slot, and the way down to them.

import { groupWeights, isArrangement, isCurve, isEntryUse, slotsOf, type Arrangement, type ArrangementRoot, type EntityDefinition, type EntryUse, type Made, type Override, type Registry, type ShapeMade } from "../../src/scene/index.ts";
import { shapeOf, shapeRowsOf } from "./components.ts";
import { madeAt, madeCount, pathAt } from "./compose.ts";
import { el } from "./dom.ts";
import type { Focus } from "./focus.ts";
import { type Place } from "./layer-edits.ts";
import { type LayerList } from "./layers-panel.ts";

/** An entity as a card: a repeated placement's copies are one. */
export interface EntityCard {
  readonly name: string;
  readonly label: string;
  /** What its eye hides, and whether it is hidden in Edit. */
  readonly key: string;
  readonly hidden: boolean;
}

/** Something a level holds, as a card: a touch goes to it. */
export interface Card {
  readonly label: string;
  readonly face: Node;
  readonly to: Focus;
  readonly entity?: string;
  /** Switched off. */
  readonly off?: boolean;
  /** A slot nothing fills yet. */
  readonly empty?: true;
  /** The slot it is in, by its key there: called by the slot's name, with what is in it beside that. */
  readonly slot?: { readonly at: Place; readonly key: string; readonly holds?: string };
  /** A slot not filled, drawn as what its template holds there until then. */
  readonly standing?: true;
  /** An entity's, to hide it in Edit. */
  readonly eye?: EntityCard;
  /** Its place among those it can be put in front of or behind, the front 0. */
  readonly layer?: { readonly at: number };
  /** How it blends, where that was chosen. */
  readonly blend?: string;
  /** What a touch does, where it is not to go to it. */
  readonly run?: () => void;
  /** The component open where it is used: put, hidden and taken away as the instance it is, once it is shut. */
  readonly core?: true;
  /** The shape of the group it is listed in, itself: no layer to hide, move or remove apart from the group. */
  readonly own?: true;
}

/** A pattern a group picks with: its chip, the name it gives the group, and its `where`. */
export interface Pattern {
  readonly label: string;
  readonly name: string;
  readonly about: string;
  readonly where: Override["where"];
}

/** A layer of a copy's cascade: the base or one group, what it sets that the copy shows, and whether it picks the copy. */
export interface Layer {
  readonly name: string;
  readonly over: number | undefined;
  readonly picks: boolean;
  readonly values: readonly { readonly label: string; readonly value: string; readonly overruled: boolean }[];
}

export const SHAPE_NAMES: Readonly<Record<string, string>> = { disc: "circle" };

/** The component a group is the main or an instance of. */
export const componentOfGroup = (root: ArrangementRoot | undefined): string | undefined => root?.main ?? (root !== undefined && isEntryUse(root) ? root.use : undefined);

/** What a group is called: its name, and how many copies it lays. */
export function groupLabel(definition: EntityDefinition, group: string, registry: Registry): string {
  const root = definition.arrangements?.[group];
  // A main and its instances go by the component's name, numbered where there are several.
  const its = componentOfGroup(root);
  if (its !== undefined && registry.entries?.[its]?.group === "component") {
    const same = Object.entries(definition.arrangements!).filter(([, other]) => componentOfGroup(other) === its);
    const n = [...same.filter(([, { main }]) => main !== undefined), ...same.filter(([, { main }]) => main === undefined)].findIndex(([name]) => name === group) + 1;
    return `${registry.entries[its].label ?? group}${n > 1 ? ` ${n}` : ""}`;
  }
  if (isCurve(root, registry)) return group;
  const count = root !== undefined && isArrangement(root) && typeof root.count === "number" ? root.count : madeCount(definition, group);
  return count > 1 ? `${group} ×${count}` : group;
}

/** A layout made to fill a room, where there is none to fill: at its own size. */
/** The slot a name on the way down stands for: what `slotKey` made it from. */
/** The components made in the slot `key` of a template at `place`, by how they are named: what a template is made of says nothing else of which slot each is in. What it matches of one is the place it is in. */
export const madeInSlot = ({ inner }: Place, key: string): RegExp => new RegExp(`^${[...inner, key].map((one) => `.*?\\d ${(slotName(one) ?? one).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?= |$)`).join("")}`);

/** Where what is let go of over a slot goes. */
export const inSlotAt = (place: Place, key?: string): LayerList => ({ list: `slot:${JSON.stringify([place.group, ...place.inner, ...(key === undefined ? [] : [key])])}`, place, slot: key === undefined ? {} : { key } });

export const slotName = (key: string): string | undefined => /^\[(.*)\]$/.exec(key)?.[1];

export const plainly = ({ fit: _fit, ...made }: Arrangement): Arrangement => made;

/** The level a focus is on: the same for a group and a step of it opened, so going between them keeps its place. */
/** The row of a list that is what `to` goes to. */
export function rowId(to: Focus): string {
  if (to.at === "held") return JSON.stringify([to.group, ...(to.inner ?? []), to.key]);
  if (to.at === "group" && to.inner !== undefined) return JSON.stringify([to.group, ...to.inner]);
  return "";
}

export function levelKey(focus: Focus): string {
  if (focus.at === "group" || focus.at === "step") return JSON.stringify(["level", focus.group, focus.inner ?? []]);
  return JSON.stringify(focus);
}

/**
 * What a touch in the scene goes to from `focus`, a level at a time
 * (docs/mockups/nested-links.html): a group first, then the path in it that
 * was touched, then what that holds. `path` is the names down to what was
 * touched, `holds` whether the last is what a path's copies hold rather than
 * a path. Touched in another branch, the level where they part.
 */
export function steppedInto(focus: Focus, group: string, path: readonly string[], holds: boolean): Focus {
  if (!("group" in focus) || focus.group !== group) return { at: "group", group };
  const here = focus.at === "held" ? [...(focus.inner ?? []), focus.key] : focus.inner ?? [];
  let shared = 0;
  while (shared < here.length && here[shared] === path[shared]) shared++;
  const to = path.slice(0, shared + 1);
  if (holds && to.length === path.length) return { at: "held", group, inner: to.slice(0, -1), key: to.at(-1)! };
  return { at: "group", group, inner: to };
}

/** What an opened step is called in the trail. */
export function stepLabel(level: ArrangementRoot, step: number | "count" | "use" | "along"): string {
  if (step === "count") return isArrangement(level) && level.emits !== undefined ? "throws" : "how many";
  if (step === "along") return "offset";
  if (typeof step === "string") return step;
  const it = isArrangement(level) ? level.steps?.[step] : undefined;
  return it !== undefined && isEntryUse(it) ? it.use : "step";
}

/** What a touch outside goes back to: a level up, and from a group to nothing. */
export function steppedOut(focus: Focus): Focus {
  if (!("group" in focus)) return { at: "none" };
  const { group } = focus;
  const inner = focus.inner ?? [];
  if (focus.at === "held") return focus.over === undefined ? { at: "group", group, inner } : { at: "held", group, inner, key: focus.key };
  if (focus.at !== "group") return { at: "group", group, inner };
  return inner.length === 0 ? { at: "none" } : { at: "group", group, inner: inner.slice(0, -1) };
}

/** A made component's name as a person reads it: "circle 8 dot" in the group circle is copy 8's dot. */
export function copyLabel(component: string, group: string): string {
  if (!component.startsWith(`${group} `)) return component;
  const match = /^(\d+)(?: (.+))?$/.exec(component.slice(group.length + 1));
  if (match === null) return component;
  return match[2] === undefined || match[2] === group ? `copy ${match[1]}` : `copy ${match[1]} · ${match[2]}`;
}

/** The shape of the entity's own that a shape or a group of it is nested in, if it is. */
export function nestedIn(definition: EntityDefinition, name: string): string | undefined {
  const parent = (definition.arrangements?.[name] ?? definition.components?.[name])?.parent;
  return parent === undefined || definition.components?.[parent] === undefined || definition.components[parent]!.made !== undefined ? undefined : parent;
}

/** Cards by their place, those with none after. */
export const inOrder = (cards: readonly Card[]): Card[] => [...cards.filter((card) => card.layer !== undefined).sort((a, b) => a.layer!.at - b.layer!.at), ...cards.filter((card) => card.layer === undefined)];

/** What a kind's shape is called as a row of its own, where that is not the kind's name. */
/** The level of a component open at `inner` that it is gone into at: the one group it is, or all of it where it is several things. */
export function coreAt(root: ArrangementRoot, inner: readonly string[]): readonly string[] {
  const made = madeAt(root, inner);
  const held = made === undefined || !isArrangement(made) ? [] : Object.entries(made.each);
  return held.length === 1 && isArrangement(held[0]![1]) ? [...inner, held[0]![0]] : inner;
}

/**
 * Where a made component sits in its group, read from its name ("ring 3 ring
 * 2 star" in the group ring: copy 3's ring, its copy 2's star): the nested
 * paths down to it, and how it reads ("star · copy 3.2").
 */
export function located(root: ArrangementRoot, group: string, component: string): { inner: string[]; label: string; key: string | undefined; chain: number[] } | undefined {
  if (!component.startsWith(`${group} `)) return undefined;
  let rest = component.slice(group.length + 1);
  let made: Made | undefined = pathAt(root, []);
  const inner: string[] = [];
  const copies: string[] = [];
  let last = group;
  let held_: string | undefined;
  while (made !== undefined && isArrangement(made)) {
    const match = /^(\d+)(?: (.+))?$/.exec(rest);
    if (match === null) return undefined;
    copies.push(match[1]!);
    const after = match[2];
    if (after === undefined) break;
    // The longest name the copy holds that the rest begins with.
    const key: string | undefined = Object.keys(made.each).filter((name) => after === name || after.startsWith(`${name} `)).sort((a, b) => b.length - a.length)[0];
    if (key === undefined) return undefined;
    last = key;
    const held: Made = made.each[key]!;
    if (!isArrangement(held)) {
      held_ = key;
      break;
    }
    inner.push(key);
    made = held;
    rest = after.slice(key.length + 1);
  }
  return { inner, label: `${last} · copy ${copies.join(".")}`, key: held_, chain: copies.map(Number) };
}

export const ORDINAL = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

/**
 * The pattern copies tapped by hand suggest (docs/mockups/fill-groups.html, 5):
 * two or more, evenly spaced (the 1st and 3rd: every 2nd), when that pattern
 * picks more than they are. Undefined for anything else.
 */
export function guessed(group: Override, all: readonly number[]): Pattern | undefined {
  if (typeof group.where !== "string" || !/^i == \d+( or i == \d+)+$/.test(group.where)) return undefined;
  const members = [...group.where.matchAll(/i == (\d+)/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
  const gap = members[1]! - members[0]!;
  if (gap < 2 || members.some((m, k) => k > 0 && m - members[k - 1]! !== gap)) return undefined;
  const start = (members[0]! % gap) + 1;
  if (all.filter((i) => i % gap === start - 1).length === members.length) return undefined;
  const name = `every ${ORDINAL(gap)}${start === 1 ? "" : ` from the ${ORDINAL(start)}`}`;
  return { label: name, name, about: name, where: { use: "every other", knobs: { every: gap, start } } };
}

/**
 * Where a copy's values come from (docs/mockups/fill-groups.html, 4), as
 * DevTools' Computed: the base, then each group in order, a value struck
 * when a later group that picks the copy sets it too. The base shows only
 * what some group sets; a group that does not pick it says so.
 */
export function cascade(root: ArrangementRoot, inner: readonly string[], key: string, chain: readonly number[], registry: Registry): Layer[] | undefined {
  const level = inner.length === 0 ? root : pathAt(root, inner);
  if (level === undefined || !isArrangement(level)) return undefined;
  const held = level.each[key];
  if (held === undefined || isArrangement(held)) return undefined;
  const groups = (held as EntryUse | ShapeMade).over ?? [];
  if (groups.length === 0) return undefined;
  const of = shapeOf(held, registry);
  if (of === undefined) return undefined;
  const copy = (slotsOf(root, registry, inner).copies ?? []).find((c) => c.chain.length === chain.length && c.chain.every((n, k) => n === chain[k]));
  if (copy === undefined) return undefined;
  const weights = groupWeights(groups, copy.scope, registry);
  const picks = weights.map((w) => w > 0);
  const rows = shapeRowsOf(of);
  const labelOf = (property: string) => rows.find((r) => r.key === property)?.label ?? property;
  const show = (value: unknown) => (typeof value === "number" ? String(+value.toFixed(2)) : String(value));
  // The last layer that sets each property wholly for this copy: what is before it is overruled (a weighted one mixes, and overrules nothing).
  const winner = new Map<string, number>();
  groups.forEach((g, k) => {
    if (weights[k] === 1) for (const property of Object.keys(g.set)) winner.set(property, k);
  });
  const touched = [...new Set(groups.flatMap((g) => Object.keys(g.set)))];
  const layers: Layer[] = [{ name: key, over: undefined, picks: true, values: touched.map((property) => ({ label: labelOf(property), value: show(rows.find((r) => r.key === property)?.base ?? ""), overruled: winner.has(property) })) }];
  groups.forEach((g, k) => {
    const w = weights[k] ?? 0;
    layers.push({ name: g.weighted === true && w > 0 && w < 1 ? `${g.name} ×${+w.toFixed(2)}` : g.name, over: k, picks: picks[k] === true, values: Object.entries(g.set).map(([property, value]) => ({ label: labelOf(property), value: show(value), overruled: picks[k] === true && winner.has(property) && winner.get(property)! > k })) });
  });
  return layers;
}

export function cascadeView(layers: readonly Layer[], open: (over: number | undefined) => void): HTMLElement {
  const box = el("div", "focus-cascade");
  for (const layer of layers) {
    const line = el("button", `cascade-layer${layer.picks ? "" : " none"}`, el("span", "cascade-name", layer.name));
    line.type = "button";
    line.title = `Open ${layer.name}`;
    if (!layer.picks) line.append(el("span", "cascade-value", "not this copy"));
    else if (layer.values.length === 0) line.append(el("span", "cascade-value", "sets nothing yet"));
    else for (const v of layer.values) line.append(el(v.overruled ? "s" : "span", "cascade-value", `${v.label} ${v.value}`));
    line.addEventListener("click", () => open(layer.over));
    box.append(line);
  }
  return box;
}
