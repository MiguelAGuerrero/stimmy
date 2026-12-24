// What an entity looks like this frame, worked out once and shared: where each
// of its components is, and how far it reaches. Laying a scene out costs as
// much as a step of the engine where it has hundreds of components, and many
// ask: which shape a finger is on, what a drag is a share of, the voices a
// touch plays, at every one of a frame's steps. A finger moves once a frame,
// so where it is on a shape is asked of the shape once a frame too.

import { layout, reachIn, type ComponentPlace, type EntityDefinition, type Registry, type Scene } from "../src/scene/index.ts";

export interface Surfaces {
  /** A frame begins: what was worked out is worked out again, when it is next asked for. */
  fresh(): void;
  /** Where each component of `name` is, from its entity's middle. Written over each frame: read it, never keep it. */
  places(name: string): Readonly<Record<string, ComponentPlace>>;
  /** How far `name` reaches from its middle: 0 if nothing of it is seen. */
  reach(name: string): number;
  /** Another each frame: what is worked out from `places` is good as long as it is the same. */
  readonly frame: number;
}

interface Surface {
  readonly definition: EntityDefinition;
  readonly state: unknown;
  readonly places: Record<string, ComponentPlace>;
  frame: number;
  reach: number | undefined;
}

export function createSurfaces(world: Scene, registry: Registry): Surfaces {
  const kept = new Map<string, Surface>();
  let frame = 0;
  const now = (name: string): Surface => {
    const { definition, state } = world.entities[name]!;
    let its = kept.get(name);
    // Edited, or made again: another, at once.
    if (its === undefined || its.definition !== definition || its.state !== state) kept.set(name, (its = { definition, state, places: {}, frame: -1, reach: undefined }));
    if (its.frame !== frame) {
      layout(definition, state.values, registry, its.places);
      its.frame = frame;
      its.reach = undefined;
    }
    return its;
  };
  return {
    fresh: () => void frame++,
    places: (name) => now(name).places,
    reach(name) {
      const its = now(name);
      return (its.reach ??= reachIn(its.places));
    },
    get frame() {
      return frame;
    },
  };
}
