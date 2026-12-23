// What is in front of what, by hand (docs/layers-plan.md): an entity's shapes
// and groups as a list, front first as photo editors have it, and one moved in
// it. The order is the entity's (`EntityDefinition.order`); a shape takes what
// is nested in it along, and stays within what it is nested in.

import { layerName, layersOf, type EntityDefinition, type Layer, type Registry } from "../../src/scene/index.ts";

export interface Stacked {
  /** What the order calls it: a component's name, or a group's. */
  readonly name: string;
  /** How many shapes it is nested in. */
  readonly depth: number;
  /** It, and what is nested in it, front first. */
  readonly whole: readonly string[];
}

/** An entity's own shapes and its groups, front first. What draws nothing is left out: a voice, a group with nothing in it. */
export function stacked(definition: EntityDefinition, registry: Registry): Stacked[] {
  const out: Stacked[] = [];
  const list = (layer: Layer, depth: number): string[] => {
    const name = layerName(layer.component, layer.use);
    // What a group makes is its own to order.
    if (layer.use.made !== undefined) {
      out.push({ name, depth, whole: [name] });
      return [name];
    }
    const at = out.length;
    const whole: string[] = [];
    let own = at;
    for (const held of [...layer.holds].reverse()) {
      if (held === null) {
        own = out.length;
        whole.push(name);
      } else whole.push(...list(held, depth + 1));
    }
    out.splice(own, 0, { name, depth, whole });
    return whole;
  };
  for (const layer of layersOf(definition, registry).reverse()) list(layer, 0);
  return out;
}

/** `definition` with `name`, and what is nested in it, put where `above` of the others are in front of it. */
export function restacked(definition: EntityDefinition, name: string, above: number, registry: Registry): EntityDefinition {
  const now = stacked(definition, registry);
  const { whole } = now.find((it) => it.name === name)!;
  const others = now.map((it) => it.name).filter((it) => !whole.includes(it));
  return { ...definition, order: [...others.slice(0, above), ...whole, ...others.slice(above)].reverse() };
}

/** `definition` without `gone` in its order: something added later by the same name is in front, as anything new is. */
export function unlisted(definition: EntityDefinition, gone: ReadonlySet<string>): EntityDefinition {
  return definition.order?.some((name) => gone.has(name)) === true ? { ...definition, order: definition.order.filter((name) => !gone.has(name)) } : definition;
}
