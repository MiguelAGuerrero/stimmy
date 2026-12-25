// Which components have values of their own to list, and which values were
// changed from how the entity started, apart from the DOM so the tests can read it.

import { EACH, PATH, type ComponentUse, type EntityDefinition } from "../../src/scene/index.ts";
import type { Property } from "../../src/core/index.ts";

/**
 * Whether a component has values of its own to list. What an arrangement made is
 * its arrangement's; but its path has a place, a turn and a scale that can be
 * linked like any (docs/path-plan.md), and so has what its copies hold, and a
 * group that is one shape.
 */
export const hasLanes = (component: string, use: ComponentUse): boolean => use.made === undefined || use.kind === PATH || use.kind === EACH || use.made === component;

/** A property as `definition` writes it: on its component's or effect's use, or the entity's own; undefined where it keeps its kind's. */
export function written(definition: EntityDefinition, property: string): Partial<Property> | undefined {
  const dot = property.indexOf(".");
  const component = dot < 0 ? undefined : property.slice(0, dot);
  if (component !== undefined && Object.hasOwn(definition.components ?? {}, component)) return definition.components![component]!.properties?.[property.slice(dot + 1)];
  if (component !== undefined && Object.hasOwn(definition.effects ?? {}, component)) return definition.effects![component]!.properties?.[property.slice(dot + 1)];
  return definition.properties?.[property];
}

/** Whether a value was changed: any of its properties written otherwise than in what the entity started as. */
export function changed(definition: EntityDefinition, original: EntityDefinition, properties: readonly string[]): boolean {
  return properties.some((property) => JSON.stringify(written(definition, property)) !== JSON.stringify(written(original, property)));
}
