// Where a group's copies are now. A definition keeps each copy's place at
// rest (reach.ts); a scene running moves them: along their path, by a layout's
// knob, or each for itself. What asks which copy a touch landed on, or draws
// them, asks here, so it answers for what is seen.

import { layout, type ComponentPlace, type EntityDefinition, type Registry } from "./entity.ts";
import type { Scope } from "./formula.ts";

interface Placed {
  readonly x: number;
  readonly y: number;
}
interface Within extends Placed {
  readonly angle: number;
  readonly scale: number;
}

/** A place, in a frame it is outside of. */
export function within(place: Placed, frame: Within | undefined): Placed {
  const [x, y] = [place.x - (frame?.x ?? 0), place.y - (frame?.y ?? 0)];
  const turn = (-(frame?.angle ?? 0) * Math.PI) / 180;
  const scale = frame?.scale || 1;
  return { x: (x * Math.cos(turn) - y * Math.sin(turn)) / scale, y: (x * Math.sin(turn) + y * Math.cos(turn)) / scale };
}

/** A group of copies: what each is named after, the component they are nested in, where in that, and their places at rest there. */
export interface Group {
  readonly name: string;
  readonly on: string | undefined;
  readonly frame?: Within;
  readonly copies: readonly Scope[];
  /** What each copy is called, if not by the group's name and its number: a component's instances. */
  readonly names?: readonly string[] | undefined;
}

/** By how much a copy must have moved to have moved at all: less is how numbers round. */
const MOVED = 1e-6;

/** The component that stands for each copy: what holds it all, else the first thing on it. */
interface Stands {
  readonly part: string;
  /** Where it is at rest, in the group's frame. */
  readonly at: Placed;
}
const standsKept = new WeakMap<EntityDefinition, { readonly rests: Readonly<Record<string, ComponentPlace>>; readonly groups: Map<string, readonly (Stands | undefined)[]> }>();

function standsOf(group: Group, definition: EntityDefinition, registry: Registry): readonly (Stands | undefined)[] {
  let kept = standsKept.get(definition);
  if (kept === undefined) standsKept.set(definition, (kept = { rests: layout(definition, {}, registry), groups: new Map() }));
  const { rests, groups } = kept;
  let stands = groups.get(group.name);
  if (stands === undefined) {
    const first = new Map<number, string>();
    const start = `${group.name} `;
    for (const part in rests) {
      if (!part.startsWith(start)) continue;
      const i = Number(/^\d+(?= |$)/.exec(part.slice(start.length))?.[0] ?? 0) - 1;
      if (i >= 0 && !first.has(i)) first.set(i, part);
    }
    stands = group.copies.map((_, i) => {
      const pivot = `${group.names?.[i] ?? `${group.name} ${i + 1}`} (pivot)`;
      const part = Object.hasOwn(rests, pivot) ? pivot : first.get(i);
      return part === undefined ? undefined : { part, at: inGroup(rests[part]!, group, rests) };
    });
    groups.set(group.name, stands);
  }
  return stands;
}
const inGroup = (place: Placed, group: Group, places: Readonly<Record<string, ComponentPlace>>): Placed => within(within(place, group.on === undefined ? undefined : places[group.on]), group.frame);

/**
 * Each copy of `group` with its `x` and `y` where it is now, in the group's
 * frame, from where the entity's components are (`layout`). The same copies
 * where none has moved; the rest of a copy's numbers say which it is, and stay.
 */
export function copiesNow(group: Group, definition: EntityDefinition, places: Readonly<Record<string, ComponentPlace>>, registry: Registry): readonly Scope[] {
  const stands = standsOf(group, definition, registry);
  let moved = false;
  const out = group.copies.map((copy, i) => {
    const its = stands[i];
    const place = its === undefined ? undefined : places[its.part];
    if (place === undefined) return copy;
    const now = inGroup(place, group, places);
    const [dx, dy] = [now.x - its!.at.x, now.y - its!.at.y];
    if (!(Math.abs(dx) > MOVED || Math.abs(dy) > MOVED)) return copy;
    moved = true;
    return { ...copy, x: copy.x! + dx, y: copy.y! + dy };
  });
  return moved ? out : group.copies;
}
