// Drawing a scene: one shape per entity and per template instance, made the
// first time it is drawn and kept. Each frame, every shape is given its
// entity's exposed values and placed position; a template instance is shown
// only while it is live. So the number of rings drawn is set by the scene's
// template, not by the renderer.

import type * as THREE from "three/webgpu";
import { exposedValues, isLive, type Entity, type Scene } from "../../src/scene/index.ts";
import { SHAPES, type Shape } from "./shapes.ts";

export interface SceneDrawing {
  /**
   * Bring every shape up to date with the scene. An entity `shown` says no
   * to is not drawn, nor are the template instances it spawned.
   */
  sync(scene: Scene, shown?: (entity: string) => boolean): void;
}

/** The shape an entity names, checked against its surface; undefined if it names none. */
function kindOf(entity: Entity, shape: string | undefined) {
  if (shape === undefined) return undefined;
  const kind = Object.hasOwn(SHAPES, shape) ? SHAPES[shape] : undefined;
  if (kind === undefined) throw new Error(`no shape is called "${shape}"`);
  for (const property of kind.properties) {
    if (!entity.exposes.properties.includes(property)) throw new Error(`the shape "${shape}" draws "${property}", which the entity does not expose`);
  }
  return kind;
}

export function drawScene(stage: THREE.Scene): SceneDrawing {
  const shapes = new Map<string, Shape | null>();
  /** The shape kept under `key`, made on first use; null if the entity has no shape. */
  const shapeFor = (key: string, entity: Entity, shape: string | undefined): Shape | null => {
    let made = shapes.get(key);
    if (made === undefined) {
      const kind = kindOf(entity, shape);
      made = kind === undefined ? null : kind.make();
      if (made !== null) stage.add(...made.objects);
      shapes.set(key, made);
    }
    return made;
  };
  return {
    sync(scene, shown = () => true) {
      for (const [name, live] of Object.entries(scene.entities)) {
        const shape = shapeFor(name, live.entity, live.definition.shape);
        if (shape === null) continue;
        const on = shown(name);
        shape.show(on);
        if (on) shape.update(exposedValues(live.entity, live.state), scene.placed[name]!);
      }
      for (const [name, template] of Object.entries(scene.templates)) {
        template.pool.instances.forEach((instance, i) => {
          const shape = shapeFor(`${name} ${i}`, template.entity, template.definition.shape);
          if (shape === null) return;
          const parent = template.parents[i];
          const live = isLive(template.pool, instance) && (parent === undefined || shown(parent));
          shape.show(live);
          if (live) shape.update(exposedValues(template.entity, instance.state), template.placed[i]!);
        });
      }
    },
  };
}
