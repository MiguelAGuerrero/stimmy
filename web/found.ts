// What a touch finds: the thing under it to go to, for what goes to what is
// touched (`goesToTouch`), the scene's camera first of all. It is the shape
// touched, or as much of what holds it as still fits a nearer view: a petal's
// flower, not the petal, and with its stem where that is short enough. What is
// larger is behind everything (a sky, a hill), and nothing to go to.

import { isUnseen, layersOf, type ComponentPlace, type EntityDefinition, type Layer, type Registry } from "../src/scene/index.ts";
import { targetIn } from "./voice-touch.ts";

/** How far a thing may reach from its middle and still be gone to, in the scene's pixels: past this it would not fit a view half as near again. */
export const FITS = 130;

export interface Found {
  readonly x: number;
  readonly y: number;
}

/** What a touch at `at`, from the entity's middle, finds in it as it is laid out now, from the same middle. */
export function foundIn(definition: EntityDefinition, at: { readonly x: number; readonly y: number }, places: Readonly<Record<string, ComponentPlace>>, registry: Registry): Found | undefined {
  const { components = {}, arrangements = {} } = definition;
  // Back to front: of those it is on, the one in front; on none, the one whose edge is nearest.
  const front = new Map<string, number>();
  const walk = (layers: readonly (Layer | null)[], self?: string): void => {
    for (const layer of layers) {
      if (layer !== null) walk(layer.holds, layer.component);
      else if (self !== undefined) front.set(self, front.size);
    }
  };
  walk(layersOf(definition, registry));
  let best: { name: string; on: boolean; by: number } | undefined;
  for (const [name, place] of Object.entries(places)) {
    const use = components[name];
    if (use === undefined || !(place.reach > 0) || isUnseen(use.kind)) continue;
    const edge = Math.hypot(at.x - place.x, at.y - place.y) - place.reach;
    const on = edge <= 0;
    const by = on ? front.get(name) ?? 0 : -edge;
    if (best === undefined || (on && !best.on) || (on === best.on && by >= best.by)) best = { name, on, by };
  }
  if (best === undefined) return undefined;
  const fits = (name: string) => {
    const it = targetIn(definition, name, places);
    return it !== undefined && it.reach <= FITS ? it : undefined;
  };
  // One of a group's copies stands for the group: a star of a whole sky of them is not a thing by itself.
  let name: string | undefined = components[best.name]!.made ?? best.name;
  let found: Found | undefined;
  while (name !== undefined) {
    const it = fits(name);
    if (it === undefined) break;
    found = { x: it.x, y: it.y };
    const up: string | undefined = Object.hasOwn(arrangements, name) ? arrangements[name]!.parent : components[name]?.parent;
    name = up === undefined ? undefined : components[up]?.made ?? up;
  }
  return found;
}
