// Layers: an entity's components in the order they are drawn, each whole
// (docs/layers-plan.md). What is listed later is in front, and a component is
// drawn with everything nested in it, nothing from outside between them. So
// an entity is a tree: a component, the ones nested in it, and where among
// them it is drawn itself.
//
// `EntityDefinition.order` lists siblings back to front where that is not the
// order they are written in. A group (an arrangement) goes by its own name
// there. A component before its own parent in the list is drawn behind it.

import { componentKind, componentProperties, type ComponentUse, type EntityDefinition, type Registry } from "./entity.ts";
import { pathName } from "./arrange.ts";

/** One component as a layer: what is in it, back to front, itself among them where `null` is. */
export interface Layer {
  readonly component: string;
  readonly use: ComponentUse;
  /** Whether it draws anything itself: a path, a pivot and what is only heard do not. */
  readonly seen: boolean;
  readonly holds: readonly (Layer | null)[];
}

/** What `order` calls a component: a group's own is the group's name. */
export const layerName = (component: string, use: ComponentUse): string => (use.made !== undefined && component === pathName(use.made) ? use.made : component);

/** Whether a component draws something itself: its kind is seen, or is while one of its properties rests above 0 (a path with a stroke). */
export function isSeen(use: ComponentUse, registry: Registry): boolean {
  const kind = componentKind(use, registry);
  return kind.heard !== true && (kind.unseen !== true || kind.filter === true || (kind.seenBy !== undefined && (componentProperties(use, registry)[kind.seenBy]?.rest ?? 0) > 0));
}

/** An entity's layers, back to front. What draws nothing and holds nothing is left out. */
export function layersOf(definition: EntityDefinition, registry: Registry): Layer[] {
  const components = definition.components ?? {};
  const nested = new Map<string | undefined, string[]>();
  for (const [name, use] of Object.entries(components)) {
    const beside = nested.get(use.parent);
    if (beside === undefined) nested.set(use.parent, [name]);
    else beside.push(name);
  }
  const places = new Map((definition.order ?? []).map((name, at) => [name, at]));
  const placeOf = (component: string) => places.get(layerName(component, components[component]!));
  const within = (parent: string | undefined): (Layer | null)[] => {
    // One the list does not name is in front of those it does, a parent behind what it holds.
    const own = parent === undefined ? undefined : placeOf(parent) ?? -1;
    const all: { at: number; layer: Layer | null }[] = own === undefined ? [] : [{ at: own, layer: null }];
    for (const component of nested.get(parent) ?? []) {
      const use = components[component]!;
      const seen = isSeen(use, registry);
      const holds = nested.has(component) ? within(component) : [null];
      if (seen || holds.some((held) => held !== null)) all.push({ at: placeOf(component) ?? Infinity, layer: { component, use, seen, holds } });
    }
    // Not a subtraction: two the list does not name are both at infinity.
    return all.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).map(({ layer }) => layer);
  };
  return within(undefined) as Layer[];
}

/** Whether a component is not drawn because it, or something it is nested in, is hidden. */
export function isHidden(definition: EntityDefinition, component: string): boolean {
  for (let at: string | undefined = component; at !== undefined; at = definition.components?.[at]?.parent) if (definition.components?.[at]?.hidden === true) return true;
  return false;
}

/**
 * What the layer at `at` of `beside`, back to front, is clipped to if it is
 * clipped: the nearest beneath it that is not clipped itself. None where there
 * is nothing beneath, or a filter is in between, which has already changed it.
 */
export function baseAt<T>(beside: readonly T[], at: number, how: (it: T) => { readonly clip: boolean; readonly filter: boolean }): T | undefined {
  for (let k = at - 1; k >= 0; k--) {
    const { clip, filter } = how(beside[k]!);
    if (!clip) return filter ? undefined : beside[k];
  }
  return undefined;
}
