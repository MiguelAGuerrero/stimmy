// A scene's own sounds: which of the library's are part of it, in the pad's
// order. Each points at a sound by id, so one sound can be in many scenes and
// an edit to it is heard in all of them. Kept with the scene if it is the
// person's own (mine.ts: deleted, brought back and numbered with it), and by
// name for a built-in one.

import { checkPad, type KitPad } from "../sources/kits.ts";
import { isMine, mineScenes, saveMineSounds } from "./mine.ts";

const KEY = "stimmy.sceneSounds";

/** Each built-in scene's sounds, by the scene's name; none if storage is refused or cannot be read. */
function builtIn(): Record<string, readonly KitPad[]> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    if (kept === null || typeof kept !== "object" || Array.isArray(kept)) return {};
    return Object.fromEntries(Object.entries(kept).flatMap(([name, stored]) => {
      const pad = checkPad(stored);
      return pad === undefined ? [] : [[name, pad]];
    }));
  } catch {
    return {};
  }
}

/** The scene's own sounds; undefined if it was never given any. */
export function sceneSounds(name: string): readonly KitPad[] | undefined {
  const all = isMine(name) ? undefined : builtIn();
  if (all === undefined) return checkPad(mineScenes()[name]?.sounds);
  return Object.hasOwn(all, name) ? all[name] : undefined;
}

/** Keep the scene's sounds. A message if they could not be (storage full or refused). */
export function saveSceneSounds(name: string, pad: readonly KitPad[]): string | undefined {
  try {
    if (isMine(name)) saveMineSounds(name, pad);
    else localStorage.setItem(KEY, JSON.stringify({ ...builtIn(), [name]: pad }));
    return undefined;
  } catch (error) {
    return `not saved: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** The scenes a sound is in, by name. */
export function scenesWith(sound: string): string[] {
  const has = (pad: readonly KitPad[] | undefined) => pad?.some((entry) => entry.sound === sound) === true;
  return [
    ...Object.entries(builtIn()).filter(([, pad]) => has(pad)).map(([name]) => name),
    ...Object.entries(mineScenes()).filter(([, entry]) => has(checkPad(entry.sounds))).map(([name]) => name),
  ];
}
