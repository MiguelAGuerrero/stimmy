// A scene's own sounds: which of the library's are part of it, in the pad's
// order. Each points at a sound by id, so one sound can be in many scenes and
// an edit to it is heard in all of them. Kept with the scene if it is the
// person's own (mine.ts: deleted, brought back and numbered with it), and by
// name for a built-in one or a component being edited. Its tempo is kept the same way.

import { checkPad, clampTempo, type PadEntry } from "../sources/folders.ts";
import { isMine, mineScenes, saveMineTempo, saveMineSounds } from "./mine.ts";

const KEY = "stimmy.sceneSounds";
const TEMPOS = "stimmy.sceneTempo";

/** Each built-in scene's sounds, by the scene's name; none if storage is refused or cannot be read. */
function builtIn(): Record<string, readonly PadEntry[]> {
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
export function sceneSounds(name: string): readonly PadEntry[] | undefined {
  const all = isMine(name) ? undefined : builtIn();
  if (all === undefined) return checkPad(mineScenes()[name]?.sounds);
  return Object.hasOwn(all, name) ? all[name] : undefined;
}

/** Keep the scene's sounds. A message if they could not be (storage full or refused). */
export function saveSceneSounds(name: string, pad: readonly PadEntry[]): string | undefined {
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
  const has = (pad: readonly PadEntry[] | undefined) => pad?.some((entry) => entry.sound === sound) === true;
  return [
    ...Object.entries(builtIn()).filter(([, pad]) => has(pad)).map(([name]) => name),
    ...Object.entries(mineScenes()).filter(([, entry]) => has(checkPad(entry.sounds))).map(([name]) => name),
  ];
}

function tempos(): Record<string, unknown> {
  try {
    const kept = JSON.parse(localStorage.getItem(TEMPOS) ?? "{}") as unknown;
    return kept !== null && typeof kept === "object" && !Array.isArray(kept) ? (kept as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** The scene's tempo in beats a minute, if it was ever set. */
export function sceneTempo(name: string): number | undefined {
  const all = isMine(name) ? undefined : tempos();
  const kept = all === undefined ? mineScenes()[name]?.tempo : Object.hasOwn(all, name) ? all[name] : undefined;
  return typeof kept === "number" ? clampTempo(kept) : undefined;
}

/** Keep the scene's tempo; where storage is refused, it is for this visit. */
export function saveSceneTempo(name: string, bpm: number): void {
  try {
    if (isMine(name)) saveMineTempo(name, clampTempo(bpm));
    else localStorage.setItem(TEMPOS, JSON.stringify({ ...tempos(), [name]: clampTempo(bpm) }));
  } catch { /* storage refused or full: for this visit */ }
}

/** Forget what is kept by name for a component that was deleted: the next of its number starts afresh. */
export function forgetScene(name: string): void {
  try {
    const { [name]: _sounds, ...sounds } = builtIn();
    const { [name]: _tempo, ...rest } = tempos();
    localStorage.setItem(KEY, JSON.stringify(sounds));
    localStorage.setItem(TEMPOS, JSON.stringify(rest));
  } catch { /* storage refused: nothing was kept */ }
}
