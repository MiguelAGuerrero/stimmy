import { componentKind, type SceneDefinition } from "../../src/scene/index.ts";
import { LIBRARY } from "../library.ts";

/** Whether anything in a scene has a voice: opened to play, its sound is started in the touch that opens it. */
export function sounds(scene: SceneDefinition | undefined): boolean {
  const all = [...Object.values(scene?.entities ?? {}), ...Object.values(scene?.templates ?? {})];
  return all.some(({ definition }) => Object.values(definition.components ?? {}).some((use) => {
    try {
      return componentKind(use, LIBRARY).heard === true;
    } catch {
      // One that cannot be opened says why when it is.
      return false;
    }
  }));
}
