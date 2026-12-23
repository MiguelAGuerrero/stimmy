// Kits (docs/mockups/kits.html): a named preset that loads a whole session
// into Play: its scene, its sounds in the pad's order, and its tempo. A kit
// points at sounds by id, so one sound can be in many kits and deleting a kit
// never deletes a sound. One kit is loaded at a time; with none, the pad has
// the person's own sounds (imported or made), or the presets,
// never the two together (the owner, step 205). Starter kits are defined here as recipes, by
// the synthesizer's preset names, and baked into sounds the first time one is
// loaded; changing one saves a copy, and the starter stays as it came.
//
// A scene has sounds of its own too (step 238, web/scenes/sounds.ts): a pad as
// a kit's is, filled from the library, which the scene opens with.
//
// Pure: no storage, no audio. The Sounds panel keeps kits (web/ui/kits.ts).

/** One sound on a kit's pad. */
export interface KitPad {
  /** A sound's id. */
  readonly sound: string;
  /** Whether it starts playing when the kit loads (a looping sound loops). Missing: it waits for a touch. */
  readonly starts?: boolean;
}

export interface Kit {
  readonly id: string;
  readonly name: string;
  /** A key of web/scenes/index.ts: "circle", "orbitals" ... */
  readonly scene: string;
  /** Beats a minute. */
  readonly tempo: number;
  /** Its sounds, in the pad's order, after the scene's shapes. */
  readonly pad: readonly KitPad[];
  /** The starter it was baked from, if it was: read-only, changed only as a copy. */
  readonly starter?: string;
  /** When it was made, for the list's order. */
  readonly added: number;
}

/** A starter kit: a scene, a tempo and the synthesizer's presets by name. */
export interface Starter {
  readonly key: string;
  readonly name: string;
  readonly scene: string;
  readonly tempo: number;
  readonly presets: readonly string[];
}

/** The kits that come with the app (the owner's choice, step 144): each preset a sound, made once when first loaded. */
export const STARTERS: readonly Starter[] = [
  { key: "soft", name: "Soft", scene: "circle", tempo: 70, presets: ["Chime", "Bubble", "Pad", "Pop"] },
  { key: "drums", name: "Drums", scene: "ripples", tempo: 100, presets: ["Kick", "Snare", "Clap", "Hat"] },
  { key: "synths", name: "Synths", scene: "lights", tempo: 90, presets: ["Wide pad", "Keys", "Sub", "Stab"] },
];

/** The tempo's range: the metronome's period, 0.3 to 2 s (web/main.ts). */
export const TEMPO = { min: 30, max: 200 } as const;
export const clampTempo = (bpm: number) => Math.round(Math.min(TEMPO.max, Math.max(TEMPO.min, Number.isFinite(bpm) ? bpm : 90)));

/** The person's own sounds, loaded in place of a kit. Not a kit's id: those are UUIDs. */
export const MINE = "mine";
/** The scene's own sounds, loaded in place of a kit. */
export const SCENE = "scene";

/**
 * The sounds that came with the app: those the starters were baked into. Any
 * other is the person's, imported or made. Read from the starters rather than
 * kept on each sound, so sounds kept before step 205 are told apart too.
 */
export const presetSounds = (kits: readonly Kit[]): Set<string> => new Set(kits.filter((kit) => kit.starter !== undefined).flatMap((kit) => kit.pad.map((entry) => entry.sound)));

/**
 * The sounds the pad plays, in order: the loaded kit's that are on this
 * device; or as they are listed, the person's own (`MINE`), or with nothing
 * loaded (Presets), those that came with the app.
 */
export function padSounds(view: Kit | typeof MINE | undefined, sounds: readonly string[], presets: ReadonlySet<string>): string[] {
  if (view === undefined) return sounds.filter((id) => presets.has(id));
  if (view === MINE) return sounds.filter((id) => !presets.has(id));
  const here = new Set(sounds);
  return view.pad.map((entry) => entry.sound).filter((id, i, all) => here.has(id) && all.indexOf(id) === i);
}

/** The kits a sound is in, in the kits' order. */
export const kitsWith = (kits: readonly Kit[], sound: string): Kit[] => kits.filter((kit) => kit.pad.some((entry) => entry.sound === sound));

/**
 * `pad` with `sound` moved `by` places among those on this device (`here`);
 * the rest, deleted but perhaps brought back, are kept at its end.
 */
export function movedAmong(pad: readonly KitPad[], here: ReadonlySet<string>, sound: string, by: number): KitPad[] {
  const shown = pad.filter((entry) => here.has(entry.sound));
  const from = shown.findIndex((entry) => entry.sound === sound);
  if (from < 0) return [...pad];
  const [entry] = shown.splice(from, 1);
  shown.splice(Math.min(shown.length, Math.max(0, from + by)), 0, entry!);
  return [...shown, ...pad.filter((entry) => !here.has(entry.sound))];
}

/** `kit` with `sound` added at the end of its pad; the same kit if it is there already. */
export function withSound(kit: Kit, sound: string): Kit {
  if (kit.pad.some((entry) => entry.sound === sound)) return kit;
  return { ...kit, pad: [...kit.pad, { sound }] };
}

/** `kit` without `sound`; the same kit if it was not there. */
export function withoutSound(kit: Kit, sound: string): Kit {
  if (!kit.pad.some((entry) => entry.sound === sound)) return kit;
  return { ...kit, pad: kit.pad.filter((entry) => entry.sound !== sound) };
}

/** `kit` with `sound` moved `by` places along its pad (−1 earlier, +1 later), kept within it. */
export function moved(kit: Kit, sound: string, by: number): Kit {
  const from = kit.pad.findIndex((entry) => entry.sound === sound);
  if (from < 0) return kit;
  const to = Math.min(kit.pad.length - 1, Math.max(0, from + by));
  if (to === from) return kit;
  const pad = [...kit.pad];
  const [entry] = pad.splice(from, 1);
  pad.splice(to, 0, entry!);
  return { ...kit, pad };
}

/** `kit` with `sound` set to start playing when it loads, or not. */
export function withStart(kit: Kit, sound: string, starts: boolean): Kit {
  return { ...kit, pad: kit.pad.map((entry) => (entry.sound !== sound ? entry : starts ? { sound, starts: true } : { sound })) };
}

/** A name not yet taken: `name`, else "name 2", "name 3" ... */
export function freeName(name: string, kits: readonly Kit[]): string {
  const taken = new Set(kits.map((kit) => kit.name));
  if (!taken.has(name)) return name;
  for (let n = 2; ; n++) if (!taken.has(`${name} ${n}`)) return `${name} ${n}`;
}

/**
 * A change to a kit, kept: a kit of the person's is changed in place; a
 * starter is copied first, as "Drums (yours)", and the copy changed, so the
 * starter stays as it came. `id` and `added` are the copy's, if one is made.
 */
export function changed(kit: Kit, change: (kit: Kit) => Kit, kits: readonly Kit[], id: string, added: number): Kit {
  const next = change(kit);
  if (next === kit || kit.starter === undefined) return next;
  const { starter: _starter, ...rest } = next;
  return { ...rest, id, added, name: freeName(`${kit.name} (yours)`, kits) };
}

/** Kits as listed: the person's first, oldest first, then the starters in the app's order. */
export function listed(kits: readonly Kit[]): { yours: Kit[]; starters: (Kit | Starter)[] } {
  const yours = kits.filter((kit) => kit.starter === undefined).sort((a, b) => a.added - b.added);
  const starters = STARTERS.map((starter) => kits.find((kit) => kit.starter === starter.key) ?? starter);
  return { yours, starters };
}

/** A pad read from storage, made safe: its fields typed, without repeats. Undefined if it is not one. */
export function checkPad(stored: unknown): KitPad[] | undefined {
  if (!Array.isArray(stored)) return undefined;
  const seen = new Set<string>();
  const pad: KitPad[] = [];
  for (const entry of stored as unknown[]) {
    const sound = (entry as { sound?: unknown } | null)?.sound;
    if (typeof sound !== "string" || seen.has(sound)) continue;
    seen.add(sound);
    pad.push((entry as { starts?: unknown }).starts === true ? { sound, starts: true } : { sound });
  }
  return pad;
}

/** A kit read from storage, made safe: its fields typed and in range, its pad without repeats. */
export function checkKit(stored: unknown): Kit | undefined {
  if (typeof stored !== "object" || stored === null) return undefined;
  const it = stored as Record<string, unknown>;
  if (typeof it.id !== "string" || typeof it.name !== "string" || typeof it.scene !== "string") return undefined;
  const pad = checkPad(it.pad);
  if (pad === undefined) return undefined;
  return {
    id: it.id,
    name: it.name,
    scene: it.scene,
    tempo: clampTempo(Number(it.tempo)),
    pad,
    ...(typeof it.starter === "string" ? { starter: it.starter } : {}),
    added: typeof it.added === "number" ? it.added : 0,
  };
}

/** The colours kits and their sounds are told apart by (docs/mockups/kits.html). */
export const KIT_COLOURS = ["#ffc46b", "#b08cff", "#6bdfb0", "#ff8c9a", "#6bc4ff"] as const;
/** A steady colour for an id: the same each visit, spread over the palette. */
export function colourOf(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return KIT_COLOURS[hash % KIT_COLOURS.length]!;
}
