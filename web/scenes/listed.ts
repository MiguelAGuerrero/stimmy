// Scenes kept before layers (docs/layers-plan.md), brought forward. Until then
// what was in front went by its kind, whatever the list said: rings and lines
// at the back, then bodies, then glows, each in the list's order. Now the list
// is the order, so theirs is written out to look as it did. A thing is drawn
// whole now, so where two things' parts were drawn in turns, each goes by the
// one of its parts that was furthest back.

import { expandRepeats, isArrangement, isEntryUse, layerName, layersOf, type ArrangementRoot, type ComponentUse, type EntityDefinition, type Layer, type Made, type SceneDefinition } from "../../src/scene/index.ts";
import { LIBRARY } from "../../src/library/index.ts";

/** Where each kind was drawn. */
const WAS: Readonly<Record<string, number>> = { ring: 1, line: 1, disc: 2, polygon: 2, form: 2, free: 2, glow: 3 };
const NOWHERE = Infinity;

const wasAt = (it: Layer): number => Math.min(...it.holds.map((held) => (held === null ? (it.seen ? own(it.use) : NOWHERE) : wasAt(held))));
/** Kept with some, by hand. */
const own = (use: { readonly kind: string }): number => (use as { layer?: number }).layer ?? WAS[use.kind] ?? 2;
const steadily = <T>(all: readonly T[], at: (it: T) => number): T[] => all.map((it) => ({ it, at: at(it) })).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).map(({ it }) => it);

/** What a path's copies hold, in the order it was drawn in. */
function heldAt(made: Made): number {
  for (let k = 0; k < 64 && isEntryUse(made); k++) {
    const entry = LIBRARY.entries?.[made.use];
    if (entry === undefined) return 2;
    made = entry.makes as Made;
  }
  if (isArrangement(made)) return Math.min(...Object.values(made.each).map(heldAt), NOWHERE);
  return "kind" in made ? own(made) : 2;
}
function madeListed<T extends Made | ArrangementRoot>(made: T): T {
  const { layer: _layer, ...it } = made as T & { layer?: number };
  if (!isArrangement(it as unknown as Made)) return it as unknown as T;
  const each = (it as unknown as { each: Record<string, Made> }).each;
  return { ...it, each: Object.fromEntries(steadily(Object.entries(each), ([, held]) => heldAt(held)).map(([key, held]) => [key, madeListed(held)])) } as unknown as T;
}

/** `definition` with the order its parts were drawn in, written out if it is not the one they are listed in. */
export function asDrawn(definition: EntityDefinition): EntityDefinition {
  if (definition.order !== undefined) return definition;
  const names = (all: readonly (Layer | null)[], of: Layer | undefined, sorted: boolean): string[] =>
    (sorted ? steadily(all, (it) => (it === null ? (of!.seen ? own(of!.use) : -1) : wasAt(it))) : all).flatMap((it) =>
      it === null ? [layerName(of!.component, of!.use)] : it.holds.length === 1 && it.holds[0] === null ? [layerName(it.component, it.use)] : names(it.holds, it, sorted));
  const layers = layersOf(expandRepeats(definition, LIBRARY), LIBRARY);
  // What copies hold is listed with their group.
  const listed = (sorted: boolean) => [...new Set(names(layers, undefined, sorted))].filter((name) => Object.hasOwn(definition.components ?? {}, name) || Object.hasOwn(definition.arrangements ?? {}, name));
  const order = listed(true);
  const plain = ({ layer: _layer, ...use }: ComponentUse & { layer?: number }): ComponentUse => use;
  return {
    ...definition,
    ...(definition.components === undefined ? {} : { components: Object.fromEntries(Object.entries(definition.components).map(([name, use]) => [name, plain(use)])) }),
    ...(definition.arrangements === undefined ? {} : { arrangements: Object.fromEntries(Object.entries(definition.arrangements).map(([name, root]) => [name, madeListed(root)])) }),
    ...(order.join("\n") === listed(false).join("\n") ? {} : { order }),
  };
}

/** The scene with every entity's parts, and its entities, in the order they were drawn in. */
export function sceneAsDrawn(scene: SceneDefinition): SceneDefinition {
  if (typeof scene.entities !== "object" || scene.entities === null) return scene;
  const front = (definition: EntityDefinition) => Math.min(...layersOf(expandRepeats(definition, LIBRARY), LIBRARY).map(wasAt), NOWHERE);
  try {
    const entities = steadily(Object.entries(scene.entities), ([, placement]) => front(placement.definition));
    return {
      ...scene,
      entities: Object.fromEntries(entities.map(([name, placement]) => [name, { ...placement, definition: asDrawn(placement.definition) }])),
      ...(scene.templates === undefined ? {} : { templates: Object.fromEntries(Object.entries(scene.templates).map(([name, template]) => [name, { ...template, definition: asDrawn(template.definition) }])) }),
    };
  } catch {
    // One that cannot be opened says why when it is.
    return scene;
  }
}
