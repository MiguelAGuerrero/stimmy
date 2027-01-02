// What of the scene is being edited (docs/implementation-steps.md, steps 223,
// 235 and 418): lit on the canvas, where it is and as large as it is, with
// everything else dulled; or, in the component editor, by itself, in the
// middle and as large as fits.
//
// What is shown follows what is chosen (ui/focus.ts):
//
//   a part                  that component; with what it holds, if it draws
//                           nothing itself
//   what a path holds       one copy of it, the one touched last
//   a path inside another   one copy of that path, and what is on it
//   a group                 the group
//   a group of the copies   the path they are on: which copies are in it is
//   (a held shape's `over`) what is being chosen, so all of them show
//
// The top of the scene, and an effect on it, are the whole scene: nothing is
// left out. What there is to draw it with, the page knows (web/main.ts); this
// only says what, and how to frame a box.

import type { Link } from "../../src/core/index.ts";
import { componentKind, componentProperties, isSeen, pathName, type ComponentPlace, type EntityDefinition, type Registry } from "../../src/scene/index.ts";
import type { Focus } from "./focus.ts";
import { located } from "./focus-places.ts";

export interface Alone {
  /** What it is, whichever copy stands for it: another `id` is another part. */
  readonly id: string;
  /** The components drawn. None for a path with nothing on it: its guide is all there is of it. */
  readonly members: ReadonlySet<string>;
  /** Which copy of a nested path, or of what one holds, by the numbers in its name. */
  readonly chain?: readonly number[];
  /** What holds it, whose moving and turning carries it: the picture goes along, so a shape on a turning ring stays in view. */
  readonly holder?: string;
}

/**
 * What is tried while `focus` is what is chosen and its list is gone through:
 * a shape with all it holds, or the whole entity, which has no members;
 * anything else is `alone`, as it is by itself.
 */
export function wholeOf<T extends { readonly id: string; readonly members?: ReadonlySet<string> }>(definition: EntityDefinition, focus: Focus, alone: T, registry: Registry): T | { readonly id: string } {
  if (focus.at === "none") return { id: alone.id };
  if (focus.at !== "part" || focus.own === true) return alone;
  const components = definition.components ?? {};
  const held = Object.keys(components).filter((name) => isSeen(components[name]!, registry) && isIn(definition, name, focus.component));
  return { ...alone, members: new Set([...(alone.members ?? []), ...held]) };
}

/** Whether what is shown is in `root`: nothing of it is drawn that is not in that too. */
export function isWithin(now: { readonly id: string; readonly members?: ReadonlySet<string> }, root: { readonly id: string; readonly members?: ReadonlySet<string> }): boolean {
  if (root.members === undefined) return true;
  return now.members !== undefined && now.members.size > 0 && [...now.members].every((name) => root.members!.has(name));
}

/** A box round some of the scene, y down. */
export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** Whether a chain of copies is in `within`: the same copies, as far down as it goes. */
export const inCopy = (chain: readonly number[], within: readonly number[]): boolean => within.every((n, k) => chain[k] === n);

/**
 * What is shown by itself while `focus` is what is chosen, or undefined for
 * the whole entity. `touched` is the chain of the copy touched last; `places`
 * are its components', so that a copy too small to see never stands for the rest.
 */
export function aloneOf(definition: EntityDefinition, focus: Focus, touched: readonly number[], places: Readonly<Record<string, ComponentPlace>>, registry: Registry): Alone | undefined {
  const components = definition.components ?? {};
  const seen = (name: string) => {
    return isSeen(components[name]!, registry);
  };
  /** A layer that changes what is beneath it is nothing by itself: the whole scene shows. */
  const filters = (names: readonly string[]) => names.every((name) => componentKind(components[name]!, registry).filter === true);
  if (focus.at === "part") {
    const use = components[focus.component];
    if (use === undefined) return undefined;
    // One that draws nothing itself is there for what it holds, so that is what shows.
    const own = componentProperties(use, registry);
    const faded = own.alpha?.rest === 0 || own[componentKind(use, registry).reach ?? ""]?.rest === 0;
    const held = !seen(focus.component) || faded ? Object.keys(components).filter((name) => seen(name) && isIn(definition, name, focus.component)) : [];
    if (held.length === 0 && (!seen(focus.component) || filters([focus.component]))) return undefined;
    const root = use.made === undefined ? undefined : definition.arrangements?.[use.made];
    const found = root === undefined ? undefined : located(root, use.made!, focus.component);
    // A copy is the same part as what it is a copy of.
    const id = found?.key === undefined ? JSON.stringify(["part", focus.component]) : idOf(use.made!, found.inner, found.key);
    return { id, members: new Set([focus.component, ...held].filter(seen)), ...(found === undefined ? {} : { chain: found.chain }), ...holderOf(use.parent) };
  }
  if (!("group" in focus)) return undefined;
  const root = definition.arrangements?.[focus.group];
  if (root === undefined) return undefined;
  const inner = focus.inner ?? [];
  const key = focus.at === "held" && focus.over === undefined ? focus.key : undefined;
  const made = Object.keys(components).filter((name) => components[name]!.made === focus.group && seen(name));
  const id = idOf(focus.group, inner, key);
  if (inner.length === 0 && key === undefined) {
    if (made.length > 0 && filters(made)) return undefined;
    return { id, members: new Set(made), ...holderOf(root.parent) };
  }
  // The components of every copy of it, and which copy each is in.
  const depth = inner.length + (key === undefined ? 0 : 1);
  const copies = made.flatMap((name) => {
    const at = located(root, focus.group, name);
    if (at === undefined || !inner.every((n, k) => at.inner[k] === n)) return [];
    if (key !== undefined && (at.key !== key || at.inner.length !== inner.length)) return [];
    return [{ name, chain: at.chain.slice(0, depth) }];
  });
  const thrown = [...inner.keys(), inner.length].slice(0, depth).some((k) => (levelAt(root, inner.slice(0, k)) as { readonly emits?: unknown } | undefined)?.emits !== undefined);
  const reach = (name: string) => places[name]?.reach ?? 0;
  const most = copies.reduce((far, { name }) => Math.max(far, reach(name)), 0);
  const chain = copies.find((c) => touched.length >= depth && inCopy(touched, c.chain))?.chain ?? copies.find((c) => reach(c.name) >= most / 2)?.chain ?? inner.map((_, k) => touched[k] ?? 1);
  // What is thrown comes and goes: one copy of it would be nowhere half the time, so all of them stand for it.
  const members = copies.filter((c) => thrown || inCopy(c.chain, chain)).map((c) => c.name);
  // Nothing in it yet to see by itself: it shows where it is.
  if (filters(members)) return undefined;
  return { id, members: new Set(members), chain, ...holderOf(key === undefined ? holderOfPath(definition, focus.group, members) : components[members[0] ?? ""]?.parent) };
}

/** What is at `inner`, down from a group's root. */
const levelAt = (root: object, inner: readonly string[]): unknown => inner.reduce<unknown>((at, key) => (at as { readonly each?: Readonly<Record<string, unknown>> } | undefined)?.each?.[key], root);

/** Whether a component is nested in `holder`, at any depth. */
function isIn(definition: EntityDefinition, name: string, holder: string): boolean {
  for (let at = definition.components?.[name]?.parent; at !== undefined; at = definition.components?.[at]?.parent) if (at === holder) return true;
  return false;
}

const idOf = (group: string, inner: readonly string[], key: string | undefined): string => JSON.stringify(["group", group, ...inner, ...(key === undefined ? [] : [key])]);
const holderOf = (holder: string | undefined): { holder?: string } => (holder === undefined ? {} : { holder });

/**
 * What holds one copy of a nested path, by what is on it: a copy that turns
 * by itself is a component they all sit in, held by another; one at rest has
 * none, and they sit in the group's own path.
 */
function holderOfPath(definition: EntityDefinition, group: string, names: readonly string[]): string | undefined {
  const parent = (name: string | undefined) => (name === undefined ? undefined : definition.components?.[name]?.parent);
  let shared: string[] | undefined;
  for (const name of names) {
    const own: string[] = [];
    for (let at = parent(name); at !== undefined; at = parent(at)) own.push(at);
    shared = shared === undefined ? own : shared.filter((one) => own.includes(one));
  }
  const nearest = shared?.[0];
  return nearest === pathName(group) ? nearest : parent(nearest);
}

/** Both boxes in one. */
export const joined = (a: Box, b: Box): Box => ({ left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) });

/** The most a part is enlarged. */
const LARGEST = 32;

/** Where the scene's origin goes, and how large its pixel, for `box` to fill `room`: never enlarged past `LARGEST`. */
export function framed(box: Box, room: Box): { x: number; y: number; scale: number } {
  const scale = Math.min(LARGEST, (room.right - room.left) / Math.max(box.right - box.left, 0.1), (room.bottom - room.top) / Math.max(box.bottom - box.top, 0.1));
  return { x: (room.left + room.right) / 2 - ((box.left + box.right) / 2) * scale, y: (room.top + room.bottom) / 2 - ((box.top + box.bottom) / 2) * scale, scale };
}

/** A view of the scene: where its origin is on the screen, and how large its pixel. */
export interface Framing {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

/**
 * The view `t` of the way from `from` to `to`, for `point` of the scene to go
 * straight from where one has it to where the other does, larger or smaller by
 * as many times at every step: never past either.
 */
export function between(from: Framing, to: Framing, point: { readonly x: number; readonly y: number }, t: number): Framing {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const scale = from.scale * (to.scale / from.scale) ** t;
  const along = (a: number, b: number, p: number) => (a + p * from.scale) * (1 - t) + (b + p * to.scale) * t - p * scale;
  return { x: along(from.x, to.x, point.x), y: along(from.y, to.y, point.y), scale };
}

/** A property's name says what of a shape it is; its turn and place make it no larger. */
const NO_LARGER = /\.(x|y|angle|start|along|opacity)$|\.(l|c|h)$/;

/**
 * `values` with everything that is added to its lengths added whole: how large
 * a thing gets when it is played, whatever it is at the moment. `rests` are
 * its properties at rest. A value that something mixes or sets is as it is.
 */
export function atFullest(values: Readonly<Record<string, number>>, rests: Readonly<Record<string, number>>, links: readonly Pick<Link, "to" | "scale" | "blend">[]): Record<string, number> {
  const out: Record<string, number> = { ...values };
  const most: Record<string, number> = {};
  for (const { to, scale, blend } of links) {
    if ((blend !== undefined && blend !== "add") || !(scale > 0) || rests[to] === undefined || NO_LARGER.test(to)) continue;
    most[to] = (most[to] ?? rests[to]) + scale;
  }
  for (const [name, value] of Object.entries(most)) out[name] = Math.max(value, values[name] ?? 0);
  return out;
}

/** `box` about its own middle, no larger than `most` either way. */
export function within(box: Box, most: { readonly width: number; readonly height: number }): Box {
  const [cx, cy] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
  const [w, h] = [Math.min((box.right - box.left) / 2, most.width / 2), Math.min((box.bottom - box.top) / 2, most.height / 2)];
  return { left: cx - w, right: cx + w, top: cy - h, bottom: cy + h };
}

/**
 * `box` with what it lies on, `behind`: seen up close, that would fill the
 * view edge to edge and nothing could be told. Only what holds the whole of
 * it, and is itself no more than half the `canvas`: a background is one
 * however far off it is seen.
 */
export function onto(box: Box, behind: readonly Box[], canvas: { readonly width: number; readonly height: number }): Box {
  const under = behind.filter((b) =>
    b.left < box.left && b.right > box.right && b.top < box.top && b.bottom > box.bottom && b.right - b.left <= canvas.width / 2 && b.bottom - b.top <= canvas.height / 2);
  return under.reduce(joined, box);
}

/** Smaller than this share of what is framed, after an edit, it is framed anew. */
const LOST = 1 / 3;

/**
 * Whether what is framed by `box` is to be framed anew, now that it fills
 * `now`: it reaches past what shows, `spare` round the box, or, once `edited`,
 * it is lost in it. Else the frame stays: made larger, it is seen larger.
 */
export function outgrown(box: Box, now: Box, spare: { readonly x: number; readonly y: number }, edited: boolean): boolean {
  const past = now.left < box.left - spare.x || now.right > box.right + spare.x || now.top < box.top - spare.y || now.bottom > box.bottom + spare.y;
  const size = (b: Box) => Math.max(b.right - b.left, b.bottom - b.top);
  return past || (edited && size(now) < size(box) * LOST);
}
