// The scene's camera (docs/effects-plan.md, "The camera"): an effect of its
// root that changes where the scene is seen from, not the picture once drawn.
// Its values are properties like any other, so motions and states move them.
// Here, what they come to on the screen: a place in the scene goes there by
// `seenAt`, and a touch comes back by `unturned` and then the view's own place
// and scale, as it always has.

import { effectProperties, type EntityDefinition, type Registry } from "../../src/scene/index.ts";

/** Where a scene is seen from: what is in the middle of the view, how near, and how far it is turned, in radians, clockwise. */
export interface Camera {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
  readonly turn: number;
}

/** A view of the scene: where its origin is on the screen, how large its pixel, and how far it is turned about that origin. */
export interface View {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly turn: number;
}

/** The root's camera as `values` have it now, the root placed at `at`: undefined with none, or one that changes nothing. */
export function cameraNow(definition: EntityDefinition, values: Readonly<Record<string, number>>, at: { readonly x: number; readonly y: number }, registry: Registry): Camera | undefined {
  for (const [name, use] of Object.entries(definition.effects ?? {})) {
    if (use.off === true || registry.effects?.[use.kind]?.view !== true) continue;
    const of = (key: string) => values[`${name}.${key}`]!;
    const mix = of("mix");
    if (!(mix > 0)) return undefined;
    // Between two sizes, as many times larger at every step of the way.
    return { x: (at.x + of("x")) * mix, y: (at.y + of("y")) * mix, zoom: of("zoom") ** mix, turn: (of("angle") * mix * Math.PI) / 180 };
  }
  return undefined;
}

/** Where the root's camera rests, from the root's middle: what goes to a touch is measured from there. */
export function cameraRest(definition: EntityDefinition, registry: Registry): { x: number; y: number } {
  const use = Object.values(definition.effects ?? {}).find((it) => it.off !== true && registry.effects?.[it.kind]?.view === true);
  if (use === undefined) return { x: 0, y: 0 };
  const { x, y } = effectProperties(use, registry);
  return { x: x!.rest, y: y!.rest };
}

/** The scene as it stands, its origin at (`x`, `y`) and `scale`, seen through `camera`: what the camera is on is where the origin was. */
export function seenThrough(still: { readonly x: number; readonly y: number; readonly scale: number }, camera: Camera | undefined): View {
  if (camera === undefined) return { x: still.x, y: still.y, scale: still.scale, turn: 0 };
  const scale = still.scale * camera.zoom;
  const [cos, sin] = [Math.cos(camera.turn), Math.sin(camera.turn)];
  return { x: still.x - (camera.x * cos - camera.y * sin) * scale, y: still.y - (camera.x * sin + camera.y * cos) * scale, scale, turn: camera.turn };
}

/** Where a place in the scene is on the screen. */
export function seenAt({ x, y, scale, turn }: View, at: { readonly x: number; readonly y: number }): { x: number; y: number } {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return { x: x + (at.x * cos - at.y * sin) * scale, y: y + (at.x * sin + at.y * cos) * scale };
}

/** A point of the screen, as it would be were the view not turned: the scene is then straight under it. */
export function unturned({ x, y, turn }: View, at: { readonly x: number; readonly y: number }): { x: number; y: number } {
  if (turn === 0) return { x: at.x, y: at.y };
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [dx, dy] = [at.x - x, at.y - y];
  return { x: x + dx * cos + dy * sin, y: y + dy * cos - dx * sin };
}
