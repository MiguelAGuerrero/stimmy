// A scene's harmony: a key and a few chords that follow one another slowly,
// round and round, as data. One state for two renderings, as a voice is: the
// notes its voices play are drawn to the chord of the moment (web/audio/
// played.ts), and the chord's `lean` is given to the scene as an input, which
// links take to a hue like any other (web/vocabulary.ts: an input with
// `chords` is one). So what is heard and what is seen change together, and
// nothing played is ever out of key.
//
// A chord is its root, in semitones above the key, the notes above that root
// which fit it, and how far it leans: -1 cool, 1 warm, read as a scene likes.
// Pure: which chord it is depends on the beats gone by and nothing else.

export interface Chord {
  /** Semitones above the key. */
  readonly root: number;
  /** The notes that fit it, in semitones above its root, within an octave. */
  readonly tones: readonly number[];
  /** -1 to 1: what the scene's colours are given while it sounds. */
  readonly lean: number;
}

export interface Harmony {
  /** The key, as a MIDI note: only which of the twelve it is matters. */
  readonly key: number;
  /** Beats a chord lasts. */
  readonly beats: number;
  readonly chords: readonly Chord[];
}

/** Five notes on a minor chord, and on a major one: none of them clashes with another. */
const MINOR = [0, 3, 5, 7, 10];
const MAJOR = [0, 2, 4, 7, 9];

/** Home, down a third, up to the relative major, and a step below home: every note of the four is in one scale. */
export const CALM: Harmony = {
  key: 57,
  beats: 32,
  chords: [
    { root: 0, tones: MINOR, lean: 0 },
    { root: 8, tones: MAJOR, lean: -0.6 },
    { root: 3, tones: MAJOR, lean: 0.5 },
    { root: 10, tones: MAJOR, lean: 1 },
  ],
};

/** The chord sounding `beats` beats in: each lasts as long as the harmony says, and the last is followed by the first. */
export function chordAt(harmony: Harmony, beats: number): Chord | undefined {
  const count = harmony.chords.length;
  if (count === 0 || !(harmony.beats > 0) || !Number.isFinite(beats)) return harmony.chords[0];
  return harmony.chords[((Math.floor(beats / harmony.beats) % count) + count) % count];
}

/** The note of `chord` nearest the MIDI note `note`, in any octave: the lower of two as near. */
export function tuned(note: number, key: number, chord: Chord): number {
  if (chord.tones.length === 0 || !Number.isFinite(note)) return note;
  const root = key + chord.root;
  let best = note;
  let least = Infinity;
  for (const tone of chord.tones) {
    // The one of this tone's octaves nearest the note.
    const at = root + tone + 12 * Math.round((note - root - tone) / 12);
    const far = Math.abs(at - note);
    if (far < least - 1e-9 || (Math.abs(far - least) <= 1e-9 && at < best)) [best, least] = [at, far];
  }
  return best;
}

/** A harmony read from a scene, made safe; undefined for what is not one. */
export function checkHarmony(value: unknown): Harmony | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { key, beats, chords } = value as Record<string, unknown>;
  if (typeof key !== "number" || !Number.isFinite(key) || typeof beats !== "number" || !(beats > 0) || !Array.isArray(chords)) return undefined;
  const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const read = chords.flatMap((chord): Chord[] => {
    const { root, tones, lean } = (typeof chord === "object" && chord !== null ? chord : {}) as Record<string, unknown>;
    if (!number(root) || !Array.isArray(tones)) return [];
    return [{ root, tones: tones.filter(number), lean: number(lean) ? Math.max(-1, Math.min(1, lean)) : 0 }];
  });
  return read.length === 0 ? undefined : { key, beats, chords: read };
}
