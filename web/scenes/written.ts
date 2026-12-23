// A running scene as it would be written down: what is kept as it is edited
// (scenes/mine.ts), and what Undo goes back to. What arrangements made is left
// out, and a repeated placement stays one placement, its copies' edits on it.

import type { Placement, Scene, SceneDefinition } from "../../src/scene/index.ts";
import { unmade } from "../ui/compose.ts";

/** The entity that stands for the placement `name` in the running scene: itself, or, repeated, its first copy; none if it is gone. */
export function standsFor(world: Scene, scene: SceneDefinition, name: string): string | undefined {
  const at = scene.entities[name]?.repeat === undefined ? name : `${name} 1`;
  return world.entities[at] === undefined ? undefined : at;
}

/** `scene` as it is now in `world`. `placed` is the scene with its repeats made, as it was opened: how far a copy has moved since. */
export function sceneWritten(scene: SceneDefinition, placed: SceneDefinition["entities"], world: Scene): SceneDefinition {
  const entities = Object.entries(scene.entities).flatMap(([name, placement]): [string, Placement][] => {
    const at = standsFor(world, scene, name);
    if (at === undefined) return [];
    const { definition, racks, position } = world.entities[at]!;
    const from = placed[at]!.position;
    // A copy moves its whole group by the same amount (`moveEntity`), so the first says how far the pattern has gone.
    const now = at === name ? position : { x: placement.position.x + position.x - from.x, y: placement.position.y + position.y - from.y };
    return [[name, { ...placement, definition: unmade(definition), racks: [...racks], position: now }]];
  });
  return { ...scene, entities: Object.fromEntries(entities) };
}

/** Where the entity that stands for `name` goes for its placement to be at `position`. */
export function placedAt(scene: SceneDefinition, placed: SceneDefinition["entities"], name: string, at: string, position: Placement["position"]): Placement["position"] {
  if (at === name) return position;
  const [was, from] = [scene.entities[name]!.position, placed[at]!.position];
  return { x: from.x + position.x - was.x, y: from.y + position.y - was.y };
}
