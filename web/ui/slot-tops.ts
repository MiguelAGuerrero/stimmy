// A layout's height or width curve drawn on the scene over what is in its
// slots: where the end of each comes to for a share of its slot, whatever lays
// the slots out, and so where a dot of the curve is, and what a finger on
// one makes it (web/ui/slots.ts has the same curve on a lane).

import { evaluate, givenEach, isArrangement, isHole, LOOKS, type Across, type ArrangementRoot, type EntityDefinition, type Registry } from "../../src/scene/index.ts";
import { copiesOf } from "./reach.ts";

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The curve of a group's slots, along their order, with where it is at rest in the frame of the group's path; undefined where there is none to draw. */
export interface Tops {
  readonly curve: Across;
  /** Where the end is (the top, or the right), `at` of the way along the slots, for a height or width of `value`. */
  readonly top: (at: number, value: number) => Point;
  /** The stretches from a slot to one not beside it: a grid's next row. */
  readonly breaks: readonly (readonly [number, number])[];
}

/** The property each is of what is drawn, and its box's ends that way. */
const SIDES = { height: { property: "tall", far: "top", near: "bottom", align: 1 }, width: { property: "stretch", far: "right", near: "left", align: 0 } } as const;

export function topsOf(definition: EntityDefinition, group: string, look: keyof typeof SIDES, registry: Registry): Tops | undefined {
  const root: ArrangementRoot | undefined = definition.arrangements?.[group];
  if (root === undefined || !isArrangement(root)) return undefined;
  const curve = root.gives?.[look];
  if (typeof curve !== "object" || curve.along !== "order") return undefined;
  const spots = copiesOf(root, registry).map((copy) => ({ x: copy.x!, y: copy.y!, u: copy.u! }));
  if (spots.length < 2) return undefined;
  const { property, far, near, align: side } = SIDES[look];
  const shares = givenEach(curve, spots, LOOKS[look]);
  const tops: ((value: number) => Point)[] = [];
  const ways: Point[] = [];
  for (let i = 0; i < spots.length; i++) {
    // The first thing on the copy that has a height of its own to be given.
    const held = Object.entries(root.each).find(([key, made]) => !isHole(made) && made.own?.includes(look) !== true && definition.components?.[`${group} ${i + 1} ${key}`]?.properties?.[property] !== undefined);
    if (held === undefined) return undefined;
    const use = definition.components![`${group} ${i + 1} ${held[0]}`]!;
    // On a pivot of its own (its place moves), it is not in the path's frame.
    if (use.parent !== `${group} (path)`) return undefined;
    const kind = registry.components![use.kind]!;
    const rests = Object.fromEntries([...Object.entries(kind.properties).map(([key, { rest }]) => [key, rest] as const), ...Object.entries(use.properties ?? {}).map(([key, property]) => [key, (property as { readonly rest?: number }).rest ?? 0] as const)]) as Record<string, number>;
    if (kind.box === undefined || !(shares[i]! > 0)) return undefined;
    const now = rests[property]!;
    const whole = now / shares[i]!;
    const [end, start] = [evaluate(kind.box[far], { ...rests, [property]: 1 }), evaluate(kind.box[near], { ...rests, [property]: 1 })];
    // What it stands on: the end away, the middle or the near one, as it is aligned in its slot.
    const to = held[1].align?.[side] ?? 0;
    const [low, high] = [Math.min(end, start), Math.max(end, start)];
    const foot = (low + high) / 2 + (to * (high - low)) / 2;
    const [turn, scale] = [((rests.angle ?? 0) * Math.PI) / 180, rests.scale ?? 1];
    const way = side === 1 ? { x: -Math.sin(turn), y: Math.cos(turn) } : { x: Math.cos(turn), y: Math.sin(turn) };
    ways.push(way);
    tops.push((value) => {
      const size = value * whole;
      const by = ((now - size) * foot + size * end) * scale;
      return { x: (rests.x ?? 0) + way.x * by, y: (rests.y ?? 0) + way.y * by };
    });
  }
  // Grown the way the slots run (heights in a column), its ends would lie over one another along one line.
  if (spots.slice(1).every((p, i) => Math.abs((p.x - spots[i]!.x) * ways[i]!.x + (p.y - spots[i]!.y) * ways[i]!.y) > 0.9 * Math.hypot(p.x - spots[i]!.x, p.y - spots[i]!.y))) return undefined;
  const top = (at: number, value: number): Point => {
    const on = Math.min(Math.max(at, 0), 1) * (tops.length - 1);
    const k = Math.min(Math.floor(on), tops.length - 2);
    const [a, b] = [tops[k]!(value), tops[k + 1]!(value)];
    return { x: a.x + (b.x - a.x) * (on - k), y: a.y + (b.y - a.y) * (on - k) };
  };
  const gaps = spots.slice(1).map((p, i) => Math.hypot(p.x - spots[i]!.x, p.y - spots[i]!.y));
  const breaks = gaps.flatMap((gap, i) => (gaps.length > 1 && [gaps[i - 1], gaps[i + 1]].every((beside) => beside === undefined || gap > beside * 1.3) ? [[i / gaps.length, (i + 1) / gaps.length] as const] : []));
  return { curve, top, breaks };
}

/** The height, or width, a finger at `to` makes the dot `at` of the way along. */
export function heightAt({ top }: Tops, at: number, to: Point): number {
  const [low, high] = [top(at, 0), top(at, 1)];
  const [dx, dy] = [high.x - low.x, high.y - low.y];
  const long = dx * dx + dy * dy;
  return long === 0 ? 0 : Math.min(1, Math.max(0, ((to.x - low.x) * dx + (to.y - low.y) * dy) / long));
}
