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
  /** It, what is nested in it and its mask, front first. */
  readonly whole: readonly string[];
  /** What it is cut by: a group just behind it that is only its mask, and is not listed by itself. */
  readonly mask?: string;
}

/** An entity's own shapes and its groups, front first. What draws nothing is left out: a voice, a group with nothing in it. */
export function stacked(definition: EntityDefinition, registry: Registry): Stacked[] {
  const out: Stacked[] = [];
  const nameOf = (layer: Layer) => layerName(layer.component, layer.use);
  /** Layers beside each other, front first, each with its mask. */
  const beside = (layers: readonly (Layer | null)[], depth: number, own: () => string): string[] => {
    const whole: string[] = [];
    for (let k = layers.length - 1; k >= 0; k--) {
      const layer = layers[k]!;
      if (layer === null) {
        whole.push(own());
        continue;
      }
      const under = layers[k - 1];
      const mask = layer.use.clip !== undefined && under?.use.mask === true ? nameOf(under) : undefined;
      whole.push(...list(layer, depth, mask));
      if (mask !== undefined) k--;
    }
    return whole;
  };
  const list = (layer: Layer, depth: number, mask: string | undefined): string[] => {
    const name = nameOf(layer);
    const cut = mask === undefined ? {} : { mask };
    const with_ = mask === undefined ? [] : [mask];
    // What a group makes is its own to order.
    if (layer.use.made !== undefined) {
      out.push({ name, depth, whole: [name, ...with_], ...cut });
      return [name, ...with_];
    }
    const at = out.length;
    let own = at;
    const whole = [...beside(layer.holds, depth + 1, () => {
      own = out.length;
      return name;
    }), ...with_];
    out.splice(own, 0, { name, depth, whole, ...cut });
    return whole;
  };
  beside(layersOf(definition, registry), 0, () => "");
  return out;
}

/** `definition` with `name`, and what is nested in it, put where `above` of the others are in front of it. */
export function restacked(definition: EntityDefinition, name: string, above: number, registry: Registry): EntityDefinition {
  const now = stacked(definition, registry);
  const { whole } = now.find((it) => it.name === name)!;
  const others = now.filter((it) => !whole.includes(it.name)).map((it) => (it.mask === undefined ? [it.name] : [it.name, it.mask]));
  return { ...definition, order: [...others.slice(0, above).flat(), ...whole, ...others.slice(above).flat()].reverse() };
}

/** `definition` without `gone` in its order: something added later by the same name is in front, as anything new is. */
export function unlisted(definition: EntityDefinition, gone: ReadonlySet<string>): EntityDefinition {
  return definition.order?.some((name) => gone.has(name)) === true ? { ...definition, order: definition.order.filter((name) => !gone.has(name)) } : definition;
}
