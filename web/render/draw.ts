// Drawing a scene: the shapes of each entity and template instance, made the
// first time it is drawn and kept. An entity made of components
// (docs/model-review.md, point 7) has one shape per component, drawn from
// the component's own properties ("disc.radius" is the disc's radius) at the
// entity's place moved by the component's x and y, its lengths times its
// scale. An entity that names a single `shape` instead has that one shape,
// drawn from its own properties. A template instance is shown only while it
// is live, so the number of rings drawn is set by the scene's template, not
// by the renderer.

import type * as THREE from "three/webgpu";
import { COMPONENTS } from "../../src/library/index.ts";
import { exposedValues, isLive, type Entity, type EntityDefinition, type Position, type Scene } from "../../src/scene/index.ts";
import { SHAPES, type Shape } from "./shapes.ts";

export interface SceneDrawing {
  /**
   * Bring every shape up to date with the scene. An entity `shown` says no
   * to is not drawn, nor are the template instances it spawned.
   */
  sync(scene: Scene, shown?: (entity: string) => boolean): void;
}

/** One shape of an entity: drawn from the properties under `prefix`, its lengths named in `lengths`. */
interface Part {
  readonly shape: Shape;
  readonly prefix: string;
  readonly lengths: readonly string[];
}

/** How the kind `name` is drawn, checked against what the entity exposes under `prefix`: every property the kind has. */
function makerOf(entity: Entity, name: string, prefix: string): () => Shape {
  const make = Object.hasOwn(SHAPES, name) ? SHAPES[name] : undefined;
  const kind = Object.hasOwn(COMPONENTS, name) ? COMPONENTS[name] : undefined;
  if (make === undefined || kind === undefined) throw new Error(`no component kind is drawn as "${name}"`);
  for (const property of Object.keys(kind.properties)) {
    if (!entity.exposes.properties.includes(prefix + property)) throw new Error(`a ${name} draws "${prefix + property}", which the entity does not expose`);
  }
  return make;
}

/** The values one part is drawn with: its own, unprefixed, lengths scaled, and where it sits. */
function partValues(part: Part, values: Readonly<Record<string, number>>, at: Position): { values: Record<string, number>; at: Position } {
  if (part.prefix === "") return { values: { ...values }, at };
  const own: Record<string, number> = {};
  for (const [name, value] of Object.entries(values)) if (name.startsWith(part.prefix)) own[name.slice(part.prefix.length)] = value;
  const scale = own.scale ?? 1;
  for (const name of part.lengths) if (own[name] !== undefined) own[name] *= scale;
  return { values: own, at: { x: at.x + (own.x ?? 0), y: at.y + (own.y ?? 0) } };
}

export function drawScene(stage: THREE.Scene): SceneDrawing {
  const made = new Map<string, readonly Part[]>();
  /** The parts kept under `key`, made on first use. */
  const partsFor = (key: string, entity: Entity, definition: EntityDefinition): readonly Part[] => {
    let parts = made.get(key);
    if (parts === undefined) {
      const plan: { name: string; prefix: string; lengths: string[] }[] = [];
      const components = Object.entries(definition.components ?? {});
      if (components.length > 0) {
        for (const [component, use] of components) {
          const kind = Object.hasOwn(COMPONENTS, use.kind) ? COMPONENTS[use.kind]! : undefined;
          const lengths = Object.entries(kind?.properties ?? {}).filter(([, p]) => p.type === "length").map(([n]) => n);
          plan.push({ name: use.kind, prefix: `${component}.`, lengths });
        }
      }
      parts = plan.map(({ name, prefix, lengths }) => {
        const shape = makerOf(entity, name, prefix)();
        stage.add(...shape.objects);
        return { shape, prefix, lengths };
      });
      made.set(key, parts);
    }
    return parts;
  };
  const draw = (parts: readonly Part[], on: boolean, values: () => Readonly<Record<string, number>>, at: Position) => {
    const all = on ? values() : {};
    for (const part of parts) {
      part.shape.show(on);
      if (!on) continue;
      const own = partValues(part, all, at);
      part.shape.update(own.values, own.at);
    }
  };
  return {
    sync(scene, shown = () => true) {
      for (const [name, live] of Object.entries(scene.entities)) {
        draw(partsFor(name, live.entity, live.definition), shown(name), () => exposedValues(live.entity, live.state), scene.placed[name]!);
      }
      for (const [name, template] of Object.entries(scene.templates)) {
        template.pool.instances.forEach((instance, i) => {
          const parent = template.parents[i];
          const on = isLive(template.pool, instance) && (parent === undefined || shown(parent));
          draw(partsFor(`${name} ${i}`, template.entity, template.definition), on, () => exposedValues(template.entity, instance.state), template.placed[i]!);
        });
      }
    },
  };
}
