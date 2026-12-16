// Step 1 of the modulation core: link data to properties.
//
// There is no time, no stream and no state here. Given a patch and the current
// input values, every property resolves to: rest + sum(input * scale).

/** A named number that sits at `rest` when nothing is acting on it. */
export interface Property {
  readonly rest: number;
}

/** How strongly, and in which direction, one input moves one property. */
export interface Link {
  readonly from: string;
  readonly to: string;
  readonly scale: number;
}

/** The full description of what exists and what is connected. Plain data. */
export interface Patch {
  readonly properties: Readonly<Record<string, Property>>;
  readonly links: readonly Link[];
}

/**
 * Resolve every property in the patch for the given input values.
 * An input that no value was supplied for counts as zero.
 */
export function resolve(
  patch: Patch,
  inputs: Readonly<Record<string, number>>,
): Record<string, number> {
  const values: Record<string, number> = {};
  for (const [name, property] of Object.entries(patch.properties)) {
    values[name] = property.rest;
  }
  for (const link of patch.links) {
    const current = values[link.to];
    if (current === undefined) {
      throw new Error(`Link from "${link.from}" targets unknown property "${link.to}"`);
    }
    values[link.to] = current + (inputs[link.from] ?? 0) * link.scale;
  }
  return values;
}
