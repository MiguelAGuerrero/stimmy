// The sounds a voice may have of its own (`wave`, src/library/components.ts),
// by name: five plain waves, then notes, nature and hits. A voice keeps the
// number of its sound, so a new one goes at the end of the list and none is
// taken out; the groups are how they are shown. How each is made is the audio
// renderer's (web/audio/timbres.ts): the engine knows nothing of sound.

export const SOUNDS = [
  "sine", "triangle", "square", "sawtooth", "noise",
  "hum", "choir", "strings", "organ", "flute", "glass", "bowl", "bell", "kalimba", "marimba", "harp", "keys",
  "wind", "sea", "rain", "water", "fire", "purr", "crickets", "birds", "chimes",
  "drum", "wood", "shaker", "pop",
] as const;
export type Sound = (typeof SOUNDS)[number];

export const SOUND_GROUPS: Readonly<Record<string, readonly Sound[]>> = {
  Notes: ["hum", "choir", "strings", "organ", "flute", "glass", "bowl", "bell", "kalimba", "marimba", "harp", "keys"],
  Nature: ["wind", "sea", "rain", "water", "fire", "purr", "crickets", "birds", "chimes"],
  Hits: ["drum", "wood", "shaker", "pop"],
  Waves: ["sine", "triangle", "square", "sawtooth", "noise"],
};

/** The number of the sound called `name`: what a voice's `wave` is set to. */
export const soundNumber = (name: Sound): number => SOUNDS.indexOf(name);
/** The sound a voice's `wave` says, rounded to one there is; a triangle where it says none. */
export const soundOfNumber = (wave = 1): Sound => SOUNDS[Number.isFinite(wave) ? Math.min(SOUNDS.length - 1, Math.max(0, Math.round(wave))) : 0]!;
