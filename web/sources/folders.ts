// The library's folders (the owner, step 251: "Presets are just named groups,
// so think folders, that you can import as a whole"): a name and the sounds
// in it. A folder points at sounds by id, so one sound can be in many, and
// deleting a folder never deletes a sound. The presets' folders are defined
// here as recipes, by the synthesizer's preset names, and baked into sounds
// the first time one is heard or imported; the person's are made from what a
// scene has. A scene's own sounds (web/scenes/sounds.ts) are listed the same way.
//
// Until step 251 a folder was a kit, which loaded a scene and a tempo too:
// one kept then is read as a folder of its sounds.
//
// Pure: no storage, no audio. The library shows them (web/ui/sound-library.ts).

/** One sound in a folder, or in a scene. */
export interface PadEntry {
  /** A sound's id. */
  readonly sound: string;
}

export interface Folder {
  readonly id: string;
  readonly name: string;
  readonly pad: readonly PadEntry[];
  /** The presets it was baked from, if it was: read-only. */
  readonly starter?: string;
  /** When it was made, for the list's order. */
  readonly added: number;
}

/** A folder of the synthesizer's presets, by name, and the tempo (beats a minute) they are baked at. */
export interface Presets {
  readonly key: string;
  readonly name: string;
  readonly tempo: number;
  readonly presets: readonly string[];
}

/** The folders that come with the app: each preset a sound, made once when first asked for. */
export const PRESET_FOLDERS: readonly Presets[] = [
  { key: "soft", name: "Soft", tempo: 70, presets: ["Chime", "Bubble", "Pad", "Pop"] },
  { key: "drums", name: "Drums", tempo: 100, presets: ["Kick", "Snare", "Clap", "Hat"] },
  { key: "synths", name: "Synths", tempo: 90, presets: ["Wide pad", "Keys", "Sub", "Stab"] },
  { key: "sweeps", name: "Sweeps", tempo: 90, presets: ["Riser", "Fall", "Whoosh"] },
];

/** The tempo's range: the metronome's period, 0.3 to 2 s (web/main.ts). */
export const TEMPO = { min: 30, max: 200 } as const;
export const clampTempo = (bpm: number) => Math.round(Math.min(TEMPO.max, Math.max(TEMPO.min, Number.isFinite(bpm) ? bpm : 90)));

/** The sounds that came with the app: those the presets' folders were baked into. Any other is the person's, imported or made. */
export const presetSounds = (folders: readonly Folder[]): Set<string> => new Set(folders.filter((folder) => folder.starter !== undefined).flatMap((folder) => folder.pad.map((entry) => entry.sound)));

/** The person's folders, oldest first. */
export const yourFolders = (folders: readonly Folder[]): Folder[] => folders.filter((folder) => folder.starter === undefined).sort((a, b) => a.added - b.added);

/** The person's folders a sound is in. */
export const foldersWith = (folders: readonly Folder[], sound: string): Folder[] => yourFolders(folders).filter((folder) => folder.pad.some((entry) => entry.sound === sound));

/** `pad` with those of `sounds` it does not have, at its end; the same pad if it has them all. */
export function withSounds(pad: readonly PadEntry[], sounds: readonly string[]): readonly PadEntry[] {
  const has = new Set(pad.map((entry) => entry.sound));
  const fresh = [...new Set(sounds)].filter((sound) => !has.has(sound));
  return fresh.length === 0 ? pad : [...pad, ...fresh.map((sound) => ({ sound }))];
}

/** `pad` without `sound`. */
export const withoutSound = (pad: readonly PadEntry[], sound: string): readonly PadEntry[] => pad.filter((entry) => entry.sound !== sound);

/**
 * `pad` with `sound` moved `by` places among those on this device (`here`);
 * the rest, deleted but perhaps brought back, are kept at its end.
 */
export function movedAmong(pad: readonly PadEntry[], here: ReadonlySet<string>, sound: string, by: number): PadEntry[] {
  const shown = pad.filter((entry) => here.has(entry.sound));
  const from = shown.findIndex((entry) => entry.sound === sound);
  if (from < 0) return [...pad];
  const [entry] = shown.splice(from, 1);
  shown.splice(Math.min(shown.length, Math.max(0, from + by)), 0, entry!);
  return [...shown, ...pad.filter((entry) => !here.has(entry.sound))];
}

/** A pad read from storage, made safe: its fields typed, without repeats. Undefined if it is not one. */
export function checkPad(stored: unknown): PadEntry[] | undefined {
  if (!Array.isArray(stored)) return undefined;
  const sounds = (stored as ({ sound?: unknown } | null)[]).map((entry) => entry?.sound).filter((sound): sound is string => typeof sound === "string");
  return [...withSounds([], sounds)];
}

/** A folder read from storage, made safe. */
export function checkFolder(stored: unknown): Folder | undefined {
  if (typeof stored !== "object" || stored === null) return undefined;
  const it = stored as Record<string, unknown>;
  const pad = checkPad(it.pad);
  if (typeof it.id !== "string" || typeof it.name !== "string" || pad === undefined) return undefined;
  return {
    id: it.id,
    name: it.name,
    pad,
    ...(typeof it.starter === "string" ? { starter: it.starter } : {}),
    added: typeof it.added === "number" ? it.added : 0,
  };
}
