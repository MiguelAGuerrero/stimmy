// Moves: what a block of a sequence does to the part it plays, by name, and
// the two or three controls that matter for each (docs/mockups/sound-parts.html).
// A move is a block's lanes to start from and nothing more, so everything it
// sets can be tuned after, lane by lane. A block keeps the name it was given;
// one with none (a preset's, or one made before moves) is named by its lanes.
// Pure.

import {
  BEAT_CHOICES, block, isGrains, LANE_KINDS, STEP_CHOICES, withLane,
  type Block, type Lane, type LaneName,
} from "./sequence.ts";

const FIFTHS = [0, 7, 12, 19, 24, 19, 12, 7];
const still = (value: number): Partial<Lane> => ({ from: value, to: value });
type Lanes = Partial<Record<LaneName, Partial<Lane>>>;

export type KnobName = "loudness" | "pitch" | "times" | "beats" | "climb" | "hurry" | "fade" | "notes" | "jumps" | "spot" | "pulses";
interface Move {
  readonly steps: number;
  readonly beats: number;
  readonly lanes: Lanes;
  readonly knobs: readonly KnobName[];
}
export const PLAIN = "Plain";
export const MOVES: Readonly<Record<string, Move>> = {
  [PLAIN]: { steps: 1, beats: 0, lanes: {}, knobs: ["loudness", "pitch"] },
  Rise: { steps: 20, beats: 4, lanes: { strength: { from: 0.35, to: 1 }, pitch: { from: -5, to: 12 }, place: { from: 0, to: 0.85 }, gap: { from: 1, to: 0.08 }, length: still(1.25) }, knobs: ["climb", "beats", "times"] },
  Repeat: { steps: 4, beats: 1, lanes: { length: still(0.85) }, knobs: ["times", "beats", "hurry"] },
  Melody: { steps: 16, beats: 4, lanes: { pitch: { varies: "pattern", cells: FIFTHS }, length: still(1.7), strength: { from: 1, to: 0.7, varies: "pattern", cells: [1, 0.6, 0.8, 0.6] } }, knobs: ["notes", "times", "beats"] },
  Fade: { steps: 8, beats: 4, lanes: { strength: { from: 0.7, to: 0.05 }, length: still(0.8), gap: { from: 0.85, to: 1.15 } }, knobs: ["fade", "times", "beats"] },
  Bounce: { steps: 14, beats: 5, lanes: { gap: { from: 1, to: 0.05 }, strength: { from: 1, to: 0.12 }, length: still(0.95), pitch: { from: 0, to: 5 } }, knobs: ["times", "beats", "climb"] },
  Rhythm: { steps: 16, beats: 4, lanes: { strength: { varies: "pattern", cells: [1, 0, 0, 1, 0, 0, 1, 0] }, length: still(2) }, knobs: ["times", "beats", "pitch"] },
  Shuffle: { steps: 16, beats: 4, lanes: { place: { ...still(0.45), varies: "chance", depth: 0.9 }, reverse: still(0.3), length: still(0.95) }, knobs: ["jumps", "times", "beats"] },
  Freeze: { steps: 96, beats: 4, lanes: { place: { ...still(0.16), varies: "wave", rate: [2, 2], depth: 0.2 }, length: still(3.5) }, knobs: ["spot", "beats", "pitch"] },
  Pulse: { steps: 96, beats: 5, lanes: { place: { from: 0, to: 0.5 }, length: still(3), strength: { varies: "wave", rate: [1, 9], depth: 1 } }, knobs: ["pulses", "beats", "pitch"] },
  Swell: { steps: 48, beats: 3, lanes: { place: { from: 0.9, to: 0 }, reverse: still(1), length: still(3) }, knobs: ["beats", "pitch"] },
};

/** What a block does, by name: the one it was given, or read from its lanes. */
export function moveOf(b: Block): string {
  if (b.move !== undefined && Object.hasOwn(MOVES, b.move)) return b.move;
  const { strength, pitch, place, gap, reverse } = b.lanes;
  if (isGrains(b)) return reverse.from >= 0.5 ? "Swell" : strength.varies === "wave" ? "Pulse" : "Freeze";
  if (place.varies === "chance") return "Shuffle";
  if (pitch.varies === "pattern" && pitch.cells.some((cell) => cell !== 0)) return "Melody";
  if (strength.varies === "pattern") return "Rhythm";
  if (b.steps === 1) return PLAIN;
  if (strength.to > strength.from) return "Rise";
  if (strength.to < strength.from) return gap.to < gap.from / 2 ? "Bounce" : "Fade";
  return "Repeat";
}

/** A block doing `name` to the part it played before. */
export function withMove(b: Block, name: string): Block {
  const { steps, beats, lanes } = MOVES[name]!;
  return { ...block(b.phase, steps, beats, lanes, b.seed), ...(b.part === undefined ? {} : { part: b.part }), move: name };
}

/** A control of a move: a number of the block, on a list or from `min` to `max`. */
export interface Knob {
  readonly label: string;
  readonly list?: readonly number[];
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly get: (b: Block) => number;
  readonly set: (b: Block, value: number) => Block;
  readonly say: (value: number) => string;
}

/** The tunes a melody may play, in semitones. */
export const TUNES: readonly (readonly number[])[] = [[0, 12], [0, 7, 12], [0, 3, 7, 10], FIFTHS];
const percent = (value: number) => `${Math.round(value * 100)}%`;
const semitones = (value: number) => `${value > 0 ? "+" : ""}${Math.round(value)}`;
const beatsSaid = (beats: number) => (beats === 0 ? "Own length" : `${({ 0.25: "¼", 0.5: "½", 1.5: "1½" } as Record<number, string>)[beats] ?? beats} beat${beats > 1 ? "s" : ""}`);
const { pitch: PITCH } = LANE_KINDS;
const lane = (name: LaneName, change: (value: number, its: Lane) => Partial<Lane>) => (b: Block, value: number) => withLane(b, name, change(value, b.lanes[name]));
const listed = (list: readonly number[]) => ({ list, min: list[0]!, max: list.at(-1)!, step: 1 });

export const KNOBS: Readonly<Record<KnobName, Knob>> = {
  loudness: { label: "Loudness", min: 0.05, max: 1, step: 0.05, get: (b) => b.lanes.strength.from, set: lane("strength", still), say: percent },
  pitch: { label: "Pitch", min: PITCH.min, max: PITCH.max, step: 1, get: (b) => b.lanes.pitch.from, set: lane("pitch", still), say: semitones },
  times: { label: "Times", ...listed(STEP_CHOICES), get: (b) => b.steps, set: (b, steps) => ({ ...b, steps }), say: (value) => `${value}×` },
  beats: { label: "Lasts", ...listed(BEAT_CHOICES), get: (b) => b.beats, set: (b, beats) => ({ ...b, beats }), say: beatsSaid },
  climb: { label: "Pitch climbs", min: -12, max: PITCH.max, step: 1, get: (b) => b.lanes.pitch.to, set: lane("pitch", (to) => ({ to })), say: semitones },
  hurry: { label: "Speeds up", min: 0, max: 0.95, step: 0.05, get: (b) => 1 - Math.min(1, b.lanes.gap.to), set: lane("gap", (value) => ({ to: +(1 - value).toFixed(2) })), say: percent },
  fade: { label: "Fades to", min: 0, max: 1, step: 0.05, get: (b) => b.lanes.strength.to, set: lane("strength", (to) => ({ to })), say: percent },
  notes: { label: "Notes", ...listed(TUNES.map(({ length }) => length)), get: (b) => b.lanes.pitch.cells.length, set: lane("pitch", (n) => ({ varies: "pattern", cells: TUNES.find(({ length }) => length === n)! })), say: (value) => `${value} notes` },
  jumps: { label: "Jumps about", min: 0, max: 1, step: 0.05, get: (b) => b.lanes.place.depth, set: lane("place", (depth) => ({ depth })), say: percent },
  spot: { label: "Frozen at", min: 0, max: 0.95, step: 0.05, get: (b) => b.lanes.place.from, set: lane("place", still), say: percent },
  pulses: { label: "Speeds to", min: 0, max: 16, step: 1, get: (b) => b.lanes.strength.rate[1], set: lane("strength", (to, its) => ({ rate: [its.rate[0], to] })), say: (value) => `${value} pulses` },
};

/** Another move, its controls thrown: what a block plays, how high and how long are kept. `random` gives 0 to 1. */
export function surprised(b: Block, random: () => number): Block {
  const names = Object.keys(MOVES).filter((name) => name !== PLAIN && name !== moveOf(b));
  const name = names[Math.min(names.length - 1, Math.floor(random() * names.length))]!;
  let next: Block = { ...withMove(b, name), seed: 1 + Math.floor(random() * 9999) };
  for (const id of MOVES[name]!.knobs) {
    if (id === "pitch" || id === "beats") continue;
    const { list, min, max, step, set } = KNOBS[id];
    // Of the lists, not the ends: one step is no repeat, and 96 a buzz.
    const from = id === "times" ? list!.filter((n) => n >= 3 && n <= 20) : list;
    next = set(next, from === undefined ? +(min + Math.round((random() * (max - min)) / step) * step).toFixed(2) : from[Math.min(from.length - 1, Math.floor(random() * from.length))]!);
  }
  return next;
}
