// What the Layers panel does to an entity (docs/layers-plan.md), as data in
// and data out: a layer added in front of another, clipped to the one beneath
// it, given a mask, put in a group, moved among those beside it, into a group
// or out of one.
//
// A layer is one of the entity's own (a component or a group, by name) or one
// that the copies of a group hold (by the way down to it). A mask is a layer
// of its own behind the one it cuts, which is clipped to it; it goes where
// that goes, and the panel shows it on that one's row.

import { baseAt, chartsBy, controlName, expandRepeats, isArrangement, isEntryUse, isShapeMade, layerLook, layersOf, looksOf, pathName, placedWithin, withLayerLook, type Arrangement, type ArrangementRoot, type Clip, type ComponentUse, type EntityDefinition, type EntryUse, type Formula, type Layer, type Made, type PathSettings, type Registry } from "../../src/scene/index.ts";
import { addedAt, freshName, isFilter, madeAt, rackBy, ruleOf, withArrangement, withPathAt } from "./compose.ts";
import { isThere, playOf, voicesBy, wayTo } from "./voices.ts";
import { stacked } from "./stacking.ts";

/** Where layers are beside each other: the entity itself, or what a group's copies hold at `inner`. */
export interface Place {
  readonly group: string;
  readonly inner: readonly string[];
}
export interface LayerAt {
  /** Undefined for one of the entity's own. */
  readonly in?: Place | undefined;
  /** Its name there. */
  readonly key: string;
}

const isShape = (made: Made, registry: Registry): boolean => isShapeMade(made) || (isEntryUse(made) && registry.entries?.[made.use]?.group === "shape");

/** The component that stands for a layer: what its opacity, its blend and the rest are written on. */
export function componentOf(definition: EntityDefinition, { in: place, key }: LayerAt, registry: Registry): string {
  if (place === undefined) return Object.hasOwn(definition.components ?? {}, key) || !Object.hasOwn(definition.components ?? {}, pathName(key)) ? key : pathName(key);
  const made = madeAt(definition.arrangements![place.group]!, [...place.inner, key]);
  return made !== undefined && isShape(made, registry) ? controlName.each(place.group, place.inner, key) : controlName.path(place.group, [...place.inner, key]);
}

/** A layer among those beside it. */
interface Beside {
  /** Undefined for the drawing of what they are all nested in. */
  readonly key: string | undefined;
  readonly clip: boolean;
  readonly mask: boolean;
  readonly filter: boolean;
}
/** The layers beside `at`, itself among them, back to front. */
function beside(definition: EntityDefinition, { in: place, key }: LayerAt, registry: Registry): Beside[] {
  if (place !== undefined) {
    const level = madeAt(definition.arrangements![place.group]!, place.inner);
    if (level === undefined || !isArrangement(level) || ruleOf(level) !== "all") return [];
    return Object.entries(level.each).map(([key, made]) => {
      const looks = looksOf((isShapeMade(made) ? made : (made as EntryUse).path) ?? {});
      return { key, clip: looks.clip !== undefined, mask: looks.mask === true, filter: isFilter(made as EntryUse, registry) };
    });
  }
  const named = (layer: Layer) => (layer.use.made !== undefined && layer.component === pathName(layer.use.made) ? layer.use.made : layer.component);
  const found = (layers: readonly (Layer | null)[]): readonly (Layer | null)[] | undefined => {
    if (layers.some((layer) => layer !== null && named(layer) === key)) return layers;
    for (const layer of layers) {
      const within = layer === null || layer.use.made !== undefined ? undefined : found(layer.holds);
      if (within !== undefined) return within;
    }
    return undefined;
  };
  return (found(layersOf(expandRepeats(definition, registry), registry)) ?? []).map((layer) => (layer === null
    ? { key: undefined, clip: false, mask: false, filter: false }
    : { key: named(layer), clip: layer.use.clip !== undefined, mask: layer.use.mask === true, filter: registry.components?.[layer.use.kind]?.filter === true }));
}

/** What it is cut by, if it has a mask. */
export function maskOf(definition: EntityDefinition, at: LayerAt, registry: Registry): LayerAt | undefined {
  const all = beside(definition, at, registry);
  const k = all.findIndex((it) => it.key === at.key);
  const under = all[k - 1];
  return k >= 1 && all[k]!.clip && under?.mask === true ? { ...at, key: under.key! } : undefined;
}
/** What `at` is the mask of, if it is one. */
export function maskedBy(definition: EntityDefinition, at: LayerAt, registry: Registry): LayerAt | undefined {
  const all = beside(definition, at, registry);
  const k = all.findIndex((it) => it.key === at.key);
  const over = all[k + 1];
  return k >= 0 && all[k]!.mask && over?.clip === true && over.key !== undefined ? { ...at, key: over.key } : undefined;
}

/** What a voice is listed under: the layer it is on. None on the whole entity, on one copy, or on what is not listed as a layer (a mask). */
export function voicedLayer(definition: EntityDefinition, voice: string, registry: Registry): LayerAt | undefined {
  const { on } = definition.components?.[voice]?.made === undefined ? playOf(definition, voice) ?? {} : {};
  if (on === undefined || !isThere(definition, on) || definition.components?.[on]?.made !== undefined && !Object.hasOwn(definition.arrangements ?? {}, on)) return undefined;
  const way = Object.hasOwn(definition.components ?? {}, on) || Object.hasOwn(definition.arrangements ?? {}, on) ? [on] : wayTo(on);
  const layers = way.map((key, k): LayerAt => (k === 0 ? { key } : { in: { group: way[0]!, inner: way.slice(1, k) }, key }));
  return layers.some((at) => maskedBy(definition, at, registry) !== undefined) ? undefined : layers.at(-1);
}
/** Whether it is clipped, or could be, to the one beneath it: there is one, that is no filter and has no mask of its own; and it has none itself. */
export function clippable(definition: EntityDefinition, at: LayerAt, registry: Registry): boolean {
  const all = beside(definition, at, registry);
  const k = all.findIndex((it) => it.key === at.key);
  if (k < 1 || all[k - 1]!.mask) return false;
  const base = baseAt(all, k, (it) => it);
  return base !== undefined && !base.mask && all[all.indexOf(base) - 1]?.mask !== true;
}
/** Whether it can have a mask: it is no other's edge, nor within one. */
export function maskable(definition: EntityDefinition, at: LayerAt, registry: Registry): boolean {
  const all = beside(definition, at, registry);
  const k = all.findIndex((it) => it.key === at.key);
  return k >= 0 && !all[k]!.clip && !all[k]!.mask && all[k + 1]?.clip !== true;
}

/** The names an entity's own layers go by, front first, masks and all. */
const named = (definition: EntityDefinition, registry: Registry): string[] => stacked(expandRepeats(definition, registry), registry).flatMap((it) => (it.mask === undefined ? [it.name] : [it.name, it.mask]));

/** What a layer added beside another starts with: the parent that one is nested in. */
const parentOf = (definition: EntityDefinition, key: string): string | undefined => definition.arrangements?.[key]?.parent ?? (definition.arrangements?.[key] === undefined ? definition.components?.[key]?.parent : undefined);

/** `made` put beside `at`, just in front of it or just behind; in front of everything where there is nothing chosen. */
export function putBeside(definition: EntityDefinition, at: LayerAt | undefined, made: Made, called: string, registry: Registry, behind = false): { readonly definition: EntityDefinition; readonly at: LayerAt } {
  const place = at?.in;
  if (place !== undefined) {
    const root = definition.arrangements![place.group]!;
    const level = madeAt(root, place.inner) as Arrangement;
    const key = fresh(Object.keys(level.each), called);
    const each = Object.fromEntries(Object.entries(level.each).flatMap(([one, held]): [string, Made][] => (one !== at!.key ? [[one, held]] : behind ? [[key, made], [one, held]] : [[one, held], [key, made]])));
    return { definition: withArrangement(definition, place.group, withPathAt(root, place.inner, { ...level, each })), at: { in: place, key } };
  }
  const key = freshName(definition, called);
  const parent = at === undefined ? undefined : parentOf(definition, at.key);
  const order = named(definition, registry);
  const it = at === undefined ? undefined : stacked(expandRepeats(definition, registry), registry).find((one) => one.name === at.key);
  const next = withArrangement(definition, key, { ...made, ...(parent === undefined ? {} : { parent }) } as ArrangementRoot);
  if (it === undefined) return { definition: { ...next, order: [key, ...order].reverse() }, at: { key } };
  const spots = it.whole.map((name) => order.indexOf(name));
  order.splice(behind ? Math.max(...spots) + 1 : Math.min(...spots), 0, key);
  return { definition: { ...next, order: order.reverse() }, at: { key } };
}
const fresh = (taken: readonly string[], base: string): string => {
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n++) if (!taken.includes(`${base} ${n}`)) return `${base} ${n}`;
};

/** Clipped to the one beneath it, or no more. */
export const withClip = (definition: EntityDefinition, at: LayerAt, clip: Clip | undefined, registry: Registry): EntityDefinition => {
  // One just put there has its components only once expanded.
  const now = expandRepeats(definition, registry);
  return withLayerLook(now, componentOf(now, at, registry), "clip", clip, registry);
};

/** `at` given a mask, a disc where it is. */
export function withMask(definition: EntityDefinition, at: LayerAt, registry: Registry): { readonly definition: EntityDefinition; readonly at: LayerAt } {
  const made = madeHere(definition, at);
  const place = made === undefined ? undefined : placeOf((made as EntryUse).path);
  const mask: Made = { use: "circle", knobs: { size: 60 }, path: { ...place, mask: true } };
  return putBeside(withClip(definition, at, "inside", registry), at, mask, "mask", registry, true);
}
/** `at` without its mask: whole again. */
export function withoutMask(definition: EntityDefinition, at: LayerAt, registry: Registry): EntityDefinition {
  const mask = maskOf(definition, at, registry);
  return mask === undefined ? definition : without(withClip(definition, at, undefined, registry), mask);
}
function without(definition: EntityDefinition, { in: place, key }: LayerAt): EntityDefinition {
  if (place === undefined) return withArrangement(definition, key, undefined);
  const root = definition.arrangements![place.group]!;
  const level = madeAt(root, place.inner) as Arrangement;
  const { [key]: _gone, ...each } = level.each;
  return withArrangement(definition, place.group, withPathAt(root, place.inner, { ...level, each }));
}

const madeHere = (definition: EntityDefinition, { in: place, key }: LayerAt): Made | undefined => {
  const root = definition.arrangements?.[place?.group ?? key];
  if (root === undefined) return undefined;
  if (place !== undefined) return madeAt(root, [...place.inner, key]);
  const { parent: _parent, reach: _reach, main: _main, ...made } = root;
  return made as Made;
};
const placeOf = ({ x, y, angle, scale }: PathSettings = {}): PathSettings => Object.fromEntries(Object.entries({ x, y, angle, scale }).filter(([, value]) => value !== undefined));
/** Whether it can go from one place to another: a group's, and not a component of the entity's own. */
export const movable = (definition: EntityDefinition, at: LayerAt): boolean => at.in !== undefined || Object.hasOwn(definition.arrangements ?? {}, at.key);
/** Whether layers can be put in what is there: a path whose copies hold all of what is in it. */
export const holdsLayers = (definition: EntityDefinition, place: Place): boolean => {
  const root = definition.arrangements?.[place.group];
  const level = root === undefined ? undefined : madeAt(root, place.inner);
  return level !== undefined && isArrangement(level) && ruleOf(level) === "all" && level.fit === undefined;
};

interface Frame {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly scale: number;
}
const HOME: Frame = { x: 0, y: 0, angle: 0, scale: 1 };
const compose = (a: Frame, b: Frame): Frame => {
  const t = (a.angle * Math.PI) / 180;
  return { x: a.x + a.scale * (b.x * Math.cos(t) - b.y * Math.sin(t)), y: a.y + a.scale * (b.x * Math.sin(t) + b.y * Math.cos(t)), angle: a.angle + b.angle, scale: a.scale * b.scale };
};
const inverse = (a: Frame): Frame => {
  const t = (-a.angle * Math.PI) / 180;
  const s = 1 / (a.scale || 1);
  return { x: -s * (a.x * Math.cos(t) - a.y * Math.sin(t)), y: -s * (a.x * Math.sin(t) + a.y * Math.cos(t)), angle: -a.angle, scale: s };
};
/** Where what is in `place` is laid out from, as far as it is one place: down through groups of one. */
function frameIn(definition: EntityDefinition, place: Place | undefined): Frame {
  if (place === undefined) return HOME;
  const root = definition.arrangements![place.group]!;
  let frame = HOME;
  for (let k = 0; k <= place.inner.length; k++) {
    const level = madeAt(root, place.inner.slice(0, k));
    if (level === undefined || !isArrangement(level) || level.count !== 1 || (level.steps ?? []).length > 0) return HOME;
    frame = compose(frame, { ...HOME, ...placeOf(k === 0 ? root.path : level.path) });
  }
  return frame;
}
const tidy = (n: number) => +n.toFixed(3) + 0;
const movedTo = (given: Made, by: Frame): Made => {
  const made = placedWithin(given);
  if (by === HOME) return made;
  const own = isShapeMade(made) ? made.properties ?? {} : (made as EntryUse).path ?? {};
  // A place that is a formula is each copy's to work out: left as it is written.
  if (["x", "y", "angle", "scale"].some((key) => typeof (own as Readonly<Record<string, unknown>>)[key] === "string")) return made;
  const { x, y, angle, scale } = compose(by, { ...HOME, ...placeOf(own as PathSettings) });
  const place = Object.fromEntries(Object.entries({ x: tidy(x), y: tidy(y), angle: tidy(angle), scale: tidy(scale) }).filter(([key, value]) => value !== HOME[key as keyof Frame]));
  if (isShapeMade(made)) {
    const { x: _x, y: _y, angle: _a, scale: _s, ...rest } = made.properties ?? {};
    return { ...made, properties: { ...rest, ...place } };
  }
  const { x: _x, y: _y, angle: _a, scale: _s, ...rest } = (made as EntryUse).path ?? {};
  const { path: _path, ...bare } = made as EntryUse;
  const path = { ...rest, ...place };
  return { ...bare, ...(Object.keys(path).length === 0 ? {} : { path }) } as Made;
};

/** Motions and the rest that name a layer, or what is in it, by where it was, naming it where it is. */
function renamed(definition: EntityDefinition, from: LayerAt, to: LayerAt, shape: boolean): EntityDefinition {
  const way = ({ in: place, key }: LayerAt) => (place === undefined ? [key] : [place.group, ...place.inner, key]).join(" › ");
  const [was, now] = [way(from), way(to)];
  const alone = (at: LayerAt, name: string) => (at.in === undefined ? name : `${name} (each)`);
  const name = (component: string) => (shape && component === alone(from, was) ? alone(to, now) : component === was || component.startsWith(`${was} (`) || component.startsWith(`${was} › `) ? `${now}${component.slice(was.length)}` : component);
  const charted = definition.charts === undefined ? definition : { ...definition, charts: chartsBy(definition.charts, name) };
  const next = voicesBy(charted, (on) => (on === was || on.startsWith(`${was} › `) ? `${now}${on.slice(was.length)}` : on));
  return definition.racks === undefined ? next : { ...next, racks: Object.fromEntries(Object.entries(definition.racks).map(([rack, does]) => [rack, rackBy(does, name)])) };
}

/** Clips that have nothing to be clipped to any more, dropped. */
function settled(definition: EntityDefinition, near: LayerAt, registry: Registry): EntityDefinition {
  const all = beside(definition, near, registry);
  let next = definition;
  all.forEach((it, k) => {
    if (it.key === undefined || !it.clip || all[k - 1]?.mask === true) return;
    const base = baseAt(all, k, (one) => one);
    if (base === undefined || all[all.indexOf(base) - 1]?.mask === true || base.mask) next = withClip(next, { ...near, key: it.key }, undefined, registry);
  });
  return next;
}

/**
 * `at` moved to `place` (undefined: the entity itself), so that `above` of the
 * others there, masks not counted, are in front of it. It looks the same
 * where it goes, as far as the group it leaves and the one it joins are one
 * copy each; what moves it goes on moving it.
 */
export function movedLayer(definition: EntityDefinition, at: LayerAt, place: Place | undefined, above: number, registry: Registry): { readonly definition: EntityDefinition; readonly at: LayerAt } {
  const same = JSON.stringify(at.in ?? null) === JSON.stringify(place ?? null);
  const mask = maskOf(definition, at, registry);
  const pair = (key: string) => {
    const its = maskOf(definition, { in: place, key }, registry);
    return its === undefined ? [key] : [key, its.key];
  };
  if (same && place === undefined) {
    const list = stacked(expandRepeats(definition, registry), registry);
    const it = list.find((one) => one.name === at.key)!;
    // Among those it is beside: what is nested in them goes with them.
    const around = beside(definition, at, registry).flatMap((one) => (one.key === undefined || one.mask || one.key === at.key ? [] : [one.key])).reverse();
    const order = named(definition, registry).filter((name) => !it.whole.includes(name));
    const next = around[above];
    const spot = next !== undefined ? Math.min(...list.find((one) => one.name === next)!.whole.map((name) => order.indexOf(name))) : around.length === 0 ? 0 : Math.max(...list.find((one) => one.name === around.at(-1))!.whole.map((name) => order.indexOf(name))) + 1;
    order.splice(spot, 0, ...it.whole);
    return { definition: settled({ ...definition, order: order.reverse() }, at, registry), at };
  }
  const things = [at, ...(mask === undefined ? [] : [mask])];
  const taken = things.map((one) => ({ from: one, made: madeHere(definition, one)! }));
  let next = definition;
  if (!same) for (const { from } of taken) next = without(next, from);
  const by = same ? HOME : compose(inverse(frameIn(definition, place)), frameIn(definition, at.in));
  let end = at;
  if (place === undefined) {
    const order = named(next, registry);
    const list = stacked(expandRepeats(next, registry), registry).filter((it) => it.depth === 0);
    const before = list[above];
    const spot = before === undefined ? order.length : Math.min(...before.whole.map((name) => order.indexOf(name)));
    const keys = taken.map(({ from, made }) => {
      const key = freshName(next, from.key);
      const { where: _w, fit: _f, share: _s, align: _a, grow: _g, ...bare } = movedTo(made, by);
      next = renamed(withArrangement(next, key, bare as ArrangementRoot), from, { key }, isShape(made, registry));
      return key;
    });
    order.splice(spot, 0, ...keys);
    next = { ...next, order: order.reverse() };
    end = { key: keys[0]! };
  } else {
    const root = next.arrangements![place.group]!;
    const level = madeAt(root, place.inner) as Arrangement;
    const others = Object.fromEntries(Object.entries(level.each).filter(([key]) => !same || !things.some((one) => one.key === key)));
    const had = Object.keys(others);
    const keys = taken.map(({ from }) => {
      const key = same ? from.key : fresh(had, from.key);
      had.push(key);
      return key;
    });
    const shown = beside(definition, { in: place, key: "" }, registry).filter((it) => !it.mask && !(same && it.key === at.key)).map((it) => it.key!).reverse();
    const front = [...shown.slice(0, above).flatMap(pair), ...keys, ...shown.slice(above).flatMap(pair)];
    const held: Record<string, Made> = { ...others, ...Object.fromEntries(taken.map(({ made }, k) => [keys[k]!, movedTo(made, by)])) };
    next = withArrangement(next, place.group, withPathAt(root, place.inner, { ...level, each: Object.fromEntries(front.reverse().map((key) => [key, held[key]!])) }));
    if (!same) taken.forEach(({ from, made }, k) => (next = renamed(next, from, { in: place, key: keys[k]! }, isShape(made, registry))));
    end = { in: place, key: keys[0]! };
  }
  // A clip meant something where it was, unless its mask came along.
  if (!same && mask === undefined) next = withClip(next, end, undefined, registry);
  return { definition: settled(next, end, registry), at: end };
}

/** `definition` ready for `at` to be taken away: its mask gone, and what was clipped to it whole. */
export function beforeGone(definition: EntityDefinition, at: LayerAt, registry: Registry): EntityDefinition {
  const all = beside(definition, at, registry);
  const k = all.findIndex((it) => it.key === at.key);
  let next = withoutMask(definition, at, registry);
  if (k >= 0 && !all[k]!.clip) for (let j = k + 1; all[j]?.clip === true; j++) next = withClip(next, { ...at, key: all[j]!.key! }, undefined, registry);
  return next;
}

/** `definition` with all of it as one picture this faint. */
export function withEntityOpacity(definition: EntityDefinition, opacity: number): EntityDefinition {
  const { exposes } = definition;
  const own = definition.properties.opacity;
  return { ...definition, properties: { ...definition.properties, opacity: { ...own, rest: opacity, range: { min: 0, max: 1 } } }, exposes: exposes.properties.includes("opacity") ? exposes : { ...exposes, properties: [...exposes.properties, "opacity"] } };
}

/** Whether what is at `place` is a group and nothing more (as `grouped` makes one): one copy, laid out by nothing, that others can be put in as it is. */
export function plainGroup(definition: EntityDefinition, place: Place): boolean {
  const root = definition.arrangements?.[place.group];
  const level = root === undefined ? undefined : madeAt(root, place.inner);
  return level !== undefined && isArrangement(level) && level.count === 1 && (level.steps ?? []).length === 0 && level.emits === undefined && holdsLayers(definition, place);
}

/** Whether what is at `place` has slots to give things to: a layout has; a plain group has none, and shows them only where it was given something by them before, to see it and take it away. */
export function hasSlots(definition: EntityDefinition, place: Place): boolean {
  if (!plainGroup(definition, place)) return true;
  const root = definition.arrangements![place.group]!;
  if (Object.keys((madeAt(root, place.inner) as Arrangement).gives ?? {}).length > 0) return true;
  // A curve over one copy says nothing: a wave from the touch is what any motion linked to a group starts as.
  const heard = place.inner.length > 0 ? [] : Object.values(root.reach ?? {});
  return heard.some(({ delay = 0, strength = 1 }) => (typeof delay !== "object" && delay !== 0) || (typeof strength !== "object" && strength !== 1));
}

/** `at` put in a group of its own, in its place: one copy, laid out by nothing, to put others in. */
export const grouped = (definition: EntityDefinition, at: LayerAt, registry: Registry): { readonly definition: EntityDefinition; readonly at: LayerAt } => groupedAll(definition, [at], registry);

/** `ats` without those in another of them: that one brings them. */
export function outermost(ats: readonly LayerAt[]): LayerAt[] {
  const way = ({ in: place, key }: LayerAt) => (place === undefined ? [key] : [place.group, ...place.inner, key]);
  return ats.filter((at) => !ats.some((other) => other !== at && way(other).length < way(at).length && way(other).every((name, k) => way(at)[k] === name)));
}

/** Whether `ats` can be put in one group (`groupedAll`): each can be moved, and what is clipped goes with what it is clipped to. */
export function groupable(definition: EntityDefinition, ats: readonly LayerAt[], registry: Registry): boolean {
  const all = outermost(ats);
  return all.length > 0 && all.every((at) => {
    if (!movable(definition, at) || (at.in === undefined ? parentOf(definition, at.key) !== undefined : !holdsLayers(definition, at.in))) return false;
    const by = beside(definition, at, registry);
    const k = by.findIndex((it) => it.key === at.key);
    if (k < 0 || by[k]!.mask) return false;
    if (!by[k]!.clip || by[k - 1]?.mask === true) return true;
    const base = baseAt(by, k, (it) => it);
    return all.some((other) => other.key === base?.key && JSON.stringify(other.in) === JSON.stringify(at.in));
  });
}

/** `ats`, front first, put in one group where the first of them is, in that order, each where it was seen. */
export function groupedAll(definition: EntityDefinition, ats: readonly LayerAt[], registry: Registry): { readonly definition: EntityDefinition; readonly at: LayerAt } {
  const all = outermost(ats);
  const put = putBeside(definition, all[0], { count: 1, steps: [], each: {} }, "group", registry);
  return { definition: moveEach(put.definition, all, placeIn(put.at), 0, registry).definition, at: put.at };
}
/** What `at` holds, as a place to put things. */
const placeIn = ({ in: place, key }: LayerAt): Place => (place === undefined ? { group: key, inner: [] } : { group: place.group, inner: [...place.inner, key] });

/** `movedLayer` for several, front first: together, in that order, with `above` of those that stay in front of them. */
function moveEach(definition: EntityDefinition, all: readonly LayerAt[], place: Place | undefined, above: number, registry: Registry): { readonly definition: EntityDefinition; readonly ats: readonly LayerAt[] } {
  const listed = (it: Place | undefined) => JSON.stringify(it ?? null);
  const clips = all.map((at) => (maskOf(definition, at, registry) === undefined ? layerLook(definition, componentOf(definition, at, registry), "clip", registry) : undefined));
  // Of those there already, how many that stay are in front of each: until it is moved, it is in the way of those before it.
  const there = all.map((at) => {
    if (listed(at.in) !== listed(place)) return undefined;
    const front = beside(definition, at, registry).filter((it) => it.key !== undefined && !it.mask).map((it) => it.key!).reverse();
    return front.slice(0, front.indexOf(at.key)).filter((key) => !all.some((other) => other.key === key && listed(other.in) === listed(at.in))).length;
  });
  let next = definition;
  const ats = all.map((at, k) => {
    const waiting = there.filter((before, j) => j > k && before !== undefined && before < above).length;
    const moved = movedLayer(expandRepeats(next, registry), at, place, above + k + waiting, registry);
    next = moved.definition;
    return moved.at;
  });
  // Clipped to one that came too, it still is.
  ats.forEach((at, k) => {
    if (clips[k] === undefined) return;
    const now = expandRepeats(next, registry);
    const by = beside(now, at, registry);
    const base = baseAt(by, by.findIndex((it) => it.key === at.key), (it) => it);
    if (base !== undefined && ats.some((other) => other.key === base.key)) next = withClip(next, at, clips[k], registry);
  });
  return { definition: next, ats };
}

/**
 * `at` put in a slot of the layout at `place`, in place of what is there, or, with no `key`, in every slot of one that
 * holds nothing: in the middle of its room, as `fit` has it there, with what moves it. A main stays where it is and an
 * instance of it goes in; the rest leave where they were.
 */
export function putInSlot(definition: EntityDefinition, at: LayerAt, place: Place, key: string | undefined, fit: (made: Made) => Made, registry: Registry): { readonly definition: EntityDefinition; readonly at: LayerAt } {
  const main = at.in === undefined ? definition.arrangements![at.key]!.main : undefined;
  const { where: _w, fit: _f, share: _s, align: _a, grow: _g, ...held } = placedWithin(main === undefined ? madeHere(definition, at)! : { use: main }) as Made & { readonly where?: unknown };
  const made = roomy(centred(held as Made), registry);
  let next = main === undefined ? without(beforeGone(definition, at, registry), at) : definition;
  const before = next.arrangements![place.group]!;
  const root = addedAt(before, place.inner, fit(made), at.key, key);
  next = withArrangement(next, place.group, root);
  const [was, now] = [before, root].map((it) => madeAt(it, place.inner)!);
  // A slot left empty in a layout of one's own gives way to what fills it, by that one's name; a template's keeps its own.
  const name = !isArrangement(now!) ? key! : Object.keys(now.each).find((one) => !Object.hasOwn((was as Arrangement).each, one)) ?? key!;
  const end: LayerAt = { in: place, key: name };
  if (main !== undefined) return { definition: next, at: end };
  next = renamed(next, at, end, isShape(made, registry));
  return { definition: withoutEmptied(next, at, registry), at: end };
}
/** `made` where it is put, not to one side of it, nor larger or smaller than its room has it. */
function centred(made: Made): Made {
  const bare = <T extends object>(own: T | undefined) => {
    const { x: _x, y: _y, scale: _s, ...rest } = (own ?? {}) as Record<string, unknown>;
    return rest;
  };
  if (isShapeMade(made)) return { ...made, properties: bare(made.properties) } as Made;
  const { path, ...rest } = made as EntryUse;
  const left = bare(path);
  return { ...rest, ...(Object.keys(left).length === 0 ? {} : { path: left }) } as Made;
}
/** A library shape without its size, which is over what fits it: as large as it was made to be seen alone, it would run out of its room. */
function roomy(made: Made, registry: Registry): Made {
  if (!isEntryUse(made) || registry.entries?.[made.use]?.group !== "shape" || made.knobs?.size === undefined) return made;
  const { knobs: { size: _size, ...knobs }, ...rest } = made as EntryUse & { readonly knobs: Readonly<Record<string, Formula>> };
  return { ...rest, ...(Object.keys(knobs).length === 0 ? {} : { knobs }) } as Made;
}
/** `definition` without the groups `at` left with nothing in them. */
function withoutEmptied(definition: EntityDefinition, at: LayerAt, registry: Registry): EntityDefinition {
  let next = definition;
  for (let from = at.in; from !== undefined; from = from.inner.length === 0 ? undefined : { group: from.group, inner: from.inner.slice(0, -1) }) {
    if (!plainGroup(next, from) || Object.keys((madeAt(next.arrangements![from.group]!, from.inner) as Arrangement).each).length > 0 || spokenOf(next, from)) break;
    const own: LayerAt = from.inner.length === 0 ? { key: from.group } : { in: { group: from.group, inner: from.inner.slice(0, -1) }, key: from.inner.at(-1)! };
    next = without(beforeGone(expandRepeats(next, registry), own, registry), own);
  }
  return next;
}

/** Several layers dragged together, front first, to `place`, with `above` of those that stay there in front; a group they leave with nothing in it goes, as in Figma. */
export function movedAll(definition: EntityDefinition, ats: readonly LayerAt[], place: Place | undefined, above: number, registry: Registry): { readonly definition: EntityDefinition; readonly ats: readonly LayerAt[] } {
  const all = outermost(ats);
  const moved = moveEach(definition, all, place, above, registry);
  return { definition: all.reduce((next, at) => withoutEmptied(next, at, registry), moved.definition), ats: moved.ats };
}
/** Whether a motion, a state, a voice or anything else but its place in the list names what is at `place`: it is not only a group. */
function spokenOf({ arrangements, components, order: _order, ...rest }: EntityDefinition, { group, inner }: Place): boolean {
  const { [group]: _own, ...others } = arrangements ?? {};
  const uses = Object.values(components ?? {}).filter((use) => use.made !== group);
  const name = JSON.stringify([group, ...inner].join(" › ")).slice(0, -1);
  const said = JSON.stringify([rest, uses]);
  return Object.values(others).some((it) => it.parent === group) || ['"', " (", " ›", "."].some((end) => said.includes(name + end));
}

/** `definition` with every layer but `at`, what is in it and what it is nested in not drawn, and it as it is by itself: its picture in the panel. `mine` says which components are its own. */
export function onlyLayer(expanded: EntityDefinition, mine: (component: string) => boolean): EntityDefinition {
  const components = expanded.components ?? {};
  const keep = new Set<string>();
  for (const name of Object.keys(components)) if (mine(name)) for (let at: string | undefined = name; at !== undefined && !keep.has(at); at = components[at]?.parent) keep.add(at);
  const nestedIn = (name: string) => components[name]?.parent !== undefined && mine(components[name]!.parent!);
  const { blend: _whole, ...entity } = expanded;
  return { ...entity, components: Object.fromEntries(Object.entries(components).map(([name, use]) => {
    if (!keep.has(name)) return [name, { ...use, hidden: true as const }];
    const { hidden: _h, clip, mask, blend, ...plain } = use;
    return [name, nestedIn(name) ? { ...plain, ...looksOf({ clip, mask, blend, hidden: _h }) } : plain];
  })) };
}

/** The properties of a component's place and how much of it shows: a group's, once it is one. */
const OF_THE_GROUP = ["x", "y", "angle", "scale", "opacity"] as const;

/** The group a shape was taken out into (`apart`): an unseen point that holds it and what was nested in it. */
export const groupName = (shape: string): string => `${shape} group`;

/** The shape a group was made round (`apart`), if `name` is such a group. */
export function groupedRound(definition: EntityDefinition, name: string): string | undefined {
  const use = definition.components?.[name];
  if (use === undefined || use.kind !== "pivot" || use.made !== undefined || !name.endsWith(" group")) return undefined;
  const shape = name.slice(0, -" group".length);
  return definition.components?.[shape]?.parent === name ? shape : undefined;
}

/**
 * Whether the shape `name`, which holds others, can be taken apart from them (`apart`): nothing moves its place or its
 * opacity by name (a link, a motion, a mapping, what it exposes), and it is not clipped, a mask, or made by an arrangement.
 * What moves its place moves all it holds, and must go on doing so.
 */
export function separable(definition: EntityDefinition, name: string): boolean {
  const use = definition.components?.[name];
  if (use === undefined || use.made !== undefined || use.clip !== undefined || use.mask !== undefined) return false;
  // A group already, or a path: nothing of its own to take out of it.
  if (use.kind === "pivot" || use.kind === "path" || use.kind === "each") return false;
  if (!Object.values(definition.components ?? {}).some((other) => other.parent === name) && !Object.values(definition.arrangements ?? {}).some((it) => it.parent === name)) return false;
  if (Object.hasOwn(definition.components ?? {}, groupName(name))) return false;
  const { components: _components, ...rest } = definition;
  const written = JSON.stringify(rest);
  return !OF_THE_GROUP.some((key) => written.includes(`${name}.${key}"`));
}

/**
 * The shape `name` and what was nested in it, as a real group (the owner, step 296): an unseen point, `groupName`,
 * where the shape was, with the shape's place, opacity and blend; in it the shape, at rest, and beside it what the
 * shape held, each still measured from the shape's edge where it was (`around`). Nothing is drawn differently until
 * the shape or the group is changed: the shape's place is then its own.
 */
export function apart(definition: EntityDefinition, name: string): EntityDefinition {
  if (!separable(definition, name)) return definition;
  const group = groupName(name);
  const shape = definition.components![name]!;
  const { parent, anchor, around, blend, hidden, properties = {}, ...kept } = shape;
  const theGroups = Object.fromEntries(OF_THE_GROUP.flatMap((key) => (properties[key] === undefined ? [] : [[key, properties[key]]])));
  const itsOwn = Object.fromEntries(Object.entries(properties).filter(([key]) => !(OF_THE_GROUP as readonly string[]).includes(key)));
  const components: Record<string, ComponentUse> = {};
  for (const [at, use] of Object.entries(definition.components!)) {
    if (at === name) {
      components[group] = { kind: "pivot", properties: theGroups, ...(parent === undefined ? {} : { parent }), ...(blend === undefined ? {} : { blend }), ...(hidden === undefined ? {} : { hidden }) };
      // Measured from the edge of what it was nested in, as before.
      components[name] = { ...kept, properties: itsOwn, parent: group, ...(anchor === undefined ? {} : { anchor, ...(anchor === "edge" ? { around: around ?? parent! } : {}) }) };
    } else if (use.parent === name) components[at] = { ...use, parent: group, ...(use.anchor === "edge" && use.around === undefined ? { around: name } : {}) };
    else components[at] = use;
  }
  const arrangements = definition.arrangements === undefined ? undefined : Object.fromEntries(Object.entries(definition.arrangements).map(([at, it]) => [at, it.parent === name ? { ...it, parent: group } : it]));
  // In front of what, as it was: the group where the shape was, and the shape behind all it held.
  let order = definition.order;
  if (order?.includes(name) === true) {
    const held = new Set(Object.entries(definition.components!).filter(([, use]) => use.parent === name).map(([at]) => at));
    const without = order.map((at) => (at === name ? group : at));
    const first = without.findIndex((at) => held.has(at));
    order = first < 0 ? without : [...without.slice(0, first), name, ...without.slice(first)];
  }
  return { ...definition, components, ...(arrangements === undefined ? {} : { arrangements }), ...(order === undefined ? {} : { order }) };
}

/** Every shape of `definition` that holds others and can be, as a real group (`apart`). */
export function allApart(definition: EntityDefinition): EntityDefinition {
  let out = definition;
  for (const name of Object.keys(definition.components ?? {})) out = apart(out, name);
  return out;
}
