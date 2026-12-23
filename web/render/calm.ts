// Reduce Motion (the device's setting, after Apple's guidance): in Play a
// scene moves less. What turns holds still, what moves or grows goes half as
// far from its rest, and colour, brightness and how much shows change in
// full, so a touch is still answered, by a fade and a shift of colour more
// than by movement. Drawing only: the engine's values are as they are.

import { componentProperties, type EntityDefinition, type Registry } from "../../src/scene/index.ts";

/** How far lengths and scales still go from their rest. */
export const CALM_SHARE = 0.5;

/** A property that moves less: its rest, and the share of its way from it that is kept. */
export type Still = readonly [property: string, rest: number, share: number];

const SCALES: ReadonlySet<string> = new Set(["scale", "stretch", "wide", "tall", "along"]);

/** The properties of `definition`'s components that move less, each with its rest. */
export function stillsOf(definition: EntityDefinition, registry: Registry): Still[] {
  const out: Still[] = [];
  for (const [name, use] of Object.entries(definition.components ?? {})) {
    for (const [property, { type, rest }] of Object.entries(componentProperties(use, registry))) {
      if (type === "angle") out.push([`${name}.${property}`, rest, 0]);
      else if (type === "length" || SCALES.has(property)) out.push([`${name}.${property}`, rest, CALM_SHARE]);
    }
  }
  return out;
}

/** `values` moved less, in place. */
export function calmed(values: Record<string, number>, stills: readonly Still[]): Record<string, number> {
  for (const [property, rest, share] of stills) {
    const value = values[property];
    if (value !== undefined) values[property] = rest + (value - rest) * share;
  }
  return values;
}
