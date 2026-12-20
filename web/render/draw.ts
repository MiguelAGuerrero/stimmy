// Drawing a scene: the shapes of each entity and template instance, made the
// first time it is drawn and kept. An entity is made of components
// (docs/model-review.md, point 7), each drawn as its kind's shape from the
// component's own properties ("disc.radius" is the disc's radius), where
// `layout` (src/scene/entity.ts) places it: moved and scaled with its parent
// if it is nested, its reach measured from its parent's edge if anchored
// there. The renderer names no kind and no property: a kind's reach and its
// lengths come from the kind. A template instance is shown only while it is
// live, so the number of rings drawn is set by the scene's template, not by
// the renderer.

import type * as THREE from "three/webgpu";
import { LIBRARY } from "../../src/library/index.ts";
import { componentKind, exposedValues, isLive, layout, type ComponentPlace, type Entity, type EntityDefinition, type Position, type Scene } from "../../src/scene/index.ts";
import { SHAPES, type Shape } from "./shapes.ts";

export interface SceneDrawing {
  /**
   * Bring every shape up to date with the scene. An entity `shown` says no
   * to is not drawn, nor are the template instances it spawned.
   */
  sync(scene: Scene, shown?: (entity: string) => boolean): void;
}

/** One component's shape: its name, its kind's reach property, and its other lengths, which its scale multiplies. */
interface Part {
  readonly shape: Shape;
  readonly component: string;
  readonly reach: string;
  readonly lengths: readonly string[];
}

/** How the kind `name` is drawn, checked against what the entity exposes under `prefix`: every property the kind has. */
function makerOf(entity: Entity, name: string, prefix: string): () => Shape {
  const make = Object.hasOwn(SHAPES, name) ? SHAPES[name] : undefined;
  const kind = Object.hasOwn(LIBRARY.components ?? {}, name) ? LIBRARY.components![name] : undefined;
  if (make === undefined || kind === undefined) throw new Error(`no component kind is drawn as "${name}"`);
  for (const property of Object.keys(kind.properties)) {
    if (!entity.exposes.properties.includes(prefix + property)) throw new Error(`a ${name} draws "${prefix + property}", which the entity does not expose`);
  }
  return make;
}

/** The values one part is drawn with: its own, unprefixed; its reach as laid out, its other lengths scaled; and where it sits. */
function partValues(part: Part, values: Readonly<Record<string, number>>, place: ComponentPlace, at: Position): { values: Record<string, number>; at: Position } {
  const prefix = `${part.component}.`;
  const own: Record<string, number> = {};
  for (const [name, value] of Object.entries(values)) if (name.startsWith(prefix)) own[name.slice(prefix.length)] = value;
  for (const name of part.lengths) if (own[name] !== undefined) own[name] *= place.scale;
  own[part.reach] = place.reach;
  // Its turn as laid out: its parents' added to its own.
  own.angle = place.angle;
  return { values: own, at: { x: at.x + place.x, y: at.y + place.y } };
}

export function drawScene(stage: THREE.Scene): SceneDrawing {
  const made = new Map<string, readonly Part[]>();
  /** The parts kept under `key`, made on first use. */
  const partsFor = (key: string, entity: Entity, definition: EntityDefinition): readonly Part[] => {
    let parts = made.get(key);
    if (parts === undefined) {
      parts = Object.entries(definition.components ?? {}).map(([component, use]) => {
        const kind = componentKind(use, LIBRARY);
        const lengths = Object.entries(kind.properties).filter(([name, p]) => p.type === "length" && name !== kind.reach).map(([name]) => name);
        const shape = makerOf(entity, use.kind, `${component}.`)();
        stage.add(...shape.objects);
        return { shape, component, reach: kind.reach, lengths };
      });
      made.set(key, parts);
    }
    return parts;
  };
  const draw = (parts: readonly Part[], definition: EntityDefinition, on: boolean, values: () => Readonly<Record<string, number>>, at: Position) => {
    const all = on ? values() : {};
    const places = on ? layout(definition, all, LIBRARY) : {};
    for (const part of parts) {
      part.shape.show(on);
      if (!on) continue;
      const own = partValues(part, all, places[part.component]!, at);
      part.shape.update(own.values, own.at);
    }
  };
  return {
    sync(scene, shown = () => true) {
      for (const [name, live] of Object.entries(scene.entities)) {
        draw(partsFor(name, live.entity, live.definition), live.definition, shown(name), () => exposedValues(live.entity, live.state), scene.placed[name]!);
      }
      for (const [name, template] of Object.entries(scene.templates)) {
        template.pool.instances.forEach((instance, i) => {
          const parent = template.parents[i];
          const on = isLive(template.pool, instance) && (parent === undefined || shown(parent));
          draw(partsFor(`${name} ${i}`, template.entity, template.definition), template.definition, on, () => exposedValues(template.entity, instance.state), template.placed[i]!);
        });
      }
    },
  };
}
