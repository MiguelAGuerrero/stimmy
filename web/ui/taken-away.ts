// Taking a part of how a shape looks away: its fill, its stroke or its shadow
// (the owner: "I can't take away appearance properties. I can't nullify them").
// Off, a part draws nothing; and where a kind has none of it to begin with, as
// with a stroke, what was written of it is gone too, so the shape says nothing
// of it any more, unless a group round it gives it one: then it says it has
// none. A fill is there until it is said not to be: that is written.

import { controlsOf, isBehaviour, withProperty, withoutControl, type ComponentKind, type EntityDefinition, type Registry } from "../../src/scene/index.ts";
import { unlink } from "./links.ts";
import type { Knob } from "./entity-graph.ts";

/** What goes with the amount `by` in `kind`: a stroke's colour, a shadow's colour, place and blur. */
const goingWith = (kind: ComponentKind, by: string): string[] => Object.entries(kind.properties).flatMap(([key, spec]) => (spec.with === by ? [key] : []));

/** What a part is given as it is added by hand: all of a fill, a tenth of a stroke's most, most of a shadow. */
export function amountOn(kind: ComponentKind, by: string): number {
  const { rest, range } = kind.properties[by]!;
  const most = range?.max ?? 1;
  return rest > 0 ? rest : most > 1 ? most / 10 : 0.7;
}

export interface Taken {
  readonly definition: EntityDefinition;
  readonly racks: readonly string[];
}

/**
 * `definition` with the part of `component` that goes by its amount `by` taken away: none of it, and no motion giving
 * it any. `inState`, only the amount is changed: the state open says it has none, and the shape is as it was.
 */
export function withoutLook(definition: EntityDefinition, racks: readonly string[], component: string, by: string, kind: ComponentKind, registry: Registry, inState = false): Taken {
  const property = `${component}.${by}`;
  const off = withProperty(definition, property, { ...definition.components?.[component]?.properties?.[by] as object, rest: 0 }, registry);
  if (inState) return { definition: off, racks };
  let next: Taken = { definition: off, racks };
  for (const [rack, use] of Object.entries(definition.racks ?? {})) {
    if (isBehaviour(use) && use.moves.some(({ to }) => to === property)) next = unlink(next.definition, next.racks, rack, { property } as Knob);
  }
  const made = next.definition.components?.[component]?.made;
  let root = made === undefined ? undefined : next.definition.arrangements?.[made];
  if (made === undefined || root === undefined) return next;
  for (const key of goingWith(kind, by)) root = withoutControl(made, root, component, key, registry);
  // Left unsaid where that is none of it: a group round it that gives it some is answered with a 0 of its own.
  const unsaid = withoutControl(made, root, component, by, registry);
  const left = controlsOf(made, unsaid, registry).find((control) => control.component === component)?.slots.find(({ property: name }) => name === by)?.kind.rest;
  if (left === 0) root = unsaid;
  return { ...next, definition: { ...next.definition, arrangements: { ...next.definition.arrangements, [made]: root } } };
}
