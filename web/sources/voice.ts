// A shape's voice, played by touch (docs/voices-plan.md, mockup
// docs/mockups/voices.html), as data and the arithmetic of playing it.
//
// A touch has the parts a sound has: it lands, it is held, it lets go. So a
// behaviour is two tables and nothing else:
//
//   slots   what each part of a touch plays: rest (nobody touches), touch,
//           hold and let go, each empty or one block of the sequence system
//           (web/sources/sequence.ts), played on one spot of the sound
//   bends   what the rest of the touch (time held, across, up, speed,
//           strength) does to the steps as they are made
//
// BEHAVIOURS are such tables, and the player below knows none of them. Pure:
// `createPerformer` is told when a touch lands, moves and lifts, and asked,
// a little ahead of time, for the steps it makes. web/audio/played.ts sounds
// them, and tells the shape of the same steps.

import { block, drawn, inScale, valueAt, type Block, type Step } from "./sequence.ts";
import { ofRole, ROLE_LABELS, wholeOf, type SoundPart, type Stretch } from "./parts.ts";
import type { Part } from "./trim.ts";
import { checkTune, FIRST_TUNE, lastNote, nextNote, noteFor, type Coming, type Tune } from "./tune.ts";
import { checkBlend, fadeInto, LEAST_FADE, type Blend } from "./blend.ts";

export const SLOTS = ["rest", "touch", "hold", "go"] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_LABELS: Readonly<Record<Slot, string>> = { rest: "Rest", touch: "Touch", hold: "Held", go: "Let go" };

/** The stretch of the sound a slot plays: a phase, its attack and release together, or all of it. */
export const SPOTS = ["windup", "attack", "release", "hit", "region", "all"] as const;
export type Spot = (typeof SPOTS)[number];
export const SPOT_LABELS: Readonly<Record<Spot, string>> = { ...ROLE_LABELS, hit: "Hit and tail" };

/** How a slot plays: a block, the stretch of a sound it is best on, and whether its slopes start over once held past its last step. */
interface How {
  readonly block: Block;
  readonly spot: Spot;
  readonly round?: boolean;
  /** It reads the stretch on at its own speed, each step taking over from the last where that one was, and goes round its later part for as long as it is held: one unbroken sound (`voiceStep`). */
  readonly sustain?: boolean;
  /** It plays the voice's tune on the scene's beat, all of it or the note of the moment. Its block is its picture, and what plays where there is no tune. */
  readonly tune?: "all" | "note";
}
const still = (value: number) => ({ from: value, to: value });
const slope = (from: number, to: number) => ({ from, to });
const pattern = (cells: readonly number[]) => ({ varies: "pattern" as const, cells });
const wave = (rate: readonly [number, number], depth: number) => ({ varies: "wave" as const, rate, depth });
const chance = (depth: number) => ({ varies: "chance" as const, depth });

/** The ways a slot can play. A block's own phase is not read: the slot says which stretch. */
export const HOWS: Readonly<Record<string, How>> = {
  Once: { spot: "hit", block: block("all") },
  // The voice's own (web/sources/tune.ts): struck, note by note, or on a tail, sung.
  Tune: { spot: "hit", block: block("all", 8, 4, { pitch: pattern([0, 4, 7, 9, 7, 4, 2, 0]), length: still(1) }), round: true, tune: "all" },
  Note: { spot: "hit", block: block("all"), tune: "note" },
  Roll: { spot: "attack", block: block("all", 8, 2, { length: still(0.9), strength: pattern([1, 0.6, 0.8, 0.6]) }) },
  Rise: { spot: "windup", block: block("all", 20, 4, { strength: slope(0.35, 1), pitch: slope(-5, 12), place: slope(0, 0.85), gap: slope(1.6, 0.35), length: still(1.25) }) },
  Fall: { spot: "attack", block: block("all", 9, 3, { strength: slope(0.9, 0.06), gap: slope(1.5, 0.3), pitch: slope(0, -5), length: still(0.95) }) },
  Echo: { spot: "hit", block: block("all", 5, 3.5, { strength: slope(0.6, 0.08), length: still(1.6) }) },
  Arp: { spot: "release", block: block("all", 16, 4, { pitch: pattern([0, 7, 12, 19, 24, 19, 12, 7]), length: still(1.7), strength: pattern([1, 0.6, 0.8, 0.6]) }) },
  Skip: { spot: "hit", block: block("all", 16, 4, { strength: pattern([1, 0, 0, 1, 0, 0, 1, 0]), length: still(2) }) },
  Sparkle: { spot: "release", block: block("all", 16, 3, { pitch: { ...still(12), ...chance(1) }, strength: { ...still(0.9), ...chance(0.9) }, gap: chance(0.7), length: still(2) }) },
  // The stretch itself, held: no lane shapes it but strength.
  Sustain: { spot: "release", block: block("all", 32, 4, { length: still(2) }), sustain: true },
  Freeze: { spot: "release", block: block("all", 96, 4, { place: { ...still(0.16), ...wave([2, 2], 0.2) }, length: still(3.5) }) },
  Pulse: { spot: "release", block: block("all", 96, 5, { place: slope(0, 0.5), length: still(3), strength: wave([1, 9], 1) }) },
  Rewind: { spot: "all", block: block("all", 64, 3, { place: slope(0.95, 0), reverse: still(1), length: still(3) }), round: true },
  Beat: { spot: "attack", block: block("all", 8, 2, { strength: pattern([1, 0.55, 0, 0, 0, 0, 0, 0]), length: still(3) }), round: true },
  // Left alone: a note now and then, never the same twice running, none for the first few seconds.
  Muse: { spot: "hit", block: block("all", 8, 32, { strength: pattern([0, 0, 0.8, 0, 0.5, 0, 0, 0.65, 0, 0.45, 0, 0, 0.7, 0, 0.4, 0]), pitch: { ...still(7), ...chance(1) }, gap: chance(0.5), length: still(2) }) },
  Breathe: { spot: "release", block: block("all", 96, 4, { place: { ...still(0.1), ...wave([1, 1], 0.2) }, strength: { ...still(0.5), ...wave([1, 1], 1) }, length: still(3.5) }), round: true },
};
/** What suits each part of a touch, best first. */
const SUITS: Readonly<Record<Slot, readonly string[]>> = {
  rest: ["Tune", "Beat", "Breathe", "Muse", "Roll"],
  touch: ["Once", "Note", "Echo", "Roll", "Fall", "Rise"],
  hold: ["Sustain", "Tune", "Arp", "Roll", "Sparkle", "Freeze", "Pulse", "Rise", "Skip", "Rewind", "Beat"],
  go: ["Once", "Echo", "Fall", "Rise", "Roll"],
};
/** What could be done instead in a slot: every way there is, those that suit it first, each on what the slot plays now, or, where it plays nothing, on the stretch it is best on. */
export function proposed(slot: Slot, now?: Slotted): Slotted[] {
  const all = [...SUITS[slot], ...Object.keys(HOWS).filter((how) => !SUITS[slot].includes(how))];
  return all.map((how) => (now === undefined ? { how, spot: HOWS[how]!.spot } : { ...now, how }));
}

/** What of a touch bends the steps: time held, speed and strength from 0 to 1, across and up from -1 to 1. */
export const BENDS = ["held", "across", "up", "speed", "strength"] as const;
export type Bend = (typeof BENDS)[number];
export const BEND_LABELS: Readonly<Record<Bend, string>> = { held: "Time held", across: "Across", up: "Up", speed: "Speed", strength: "Strength" };
export type Pulls = Readonly<Record<Bend, number>>;

/** What it bends. */
export const BENT = ["loudness", "pitch", "tempo", "place", "brightness", "length", "reverse"] as const;
export type Bent = (typeof BENT)[number];
export const BENT_LABELS: Readonly<Record<Bent, string>> = { loudness: "Loudness", pitch: "Pitch", tempo: "Tempo", place: "Place", brightness: "Brightness", length: "Length", reverse: "Reverse" };
/** One bend: what it changes, and how much, -1 to 1. */
export interface Pull {
  readonly to: Bent;
  readonly amount: number;
}
export const MOST_PULLS = 3;

export interface Slotted {
  /** One of HOWS. */
  readonly how: string;
  readonly spot: Spot;
  /** The one part it plays, by id, where it was picked: without it, or once that part is gone, the first of the spot's kind. */
  readonly part?: string;
}
/** What a voice plays when it is touched: kept as plain data on its component (`ComponentUse.plays`, src/scene/entity.ts). */
export interface Play {
  /** The sound it plays, by id; missing, a tone of its own. */
  readonly sound?: string;
  /** The component, or the arrangement, whose touches it answers; missing, all of its entity's. */
  readonly on?: string;
  readonly slots: Readonly<Partial<Record<Slot, Slotted>>>;
  readonly bends: Readonly<Partial<Record<Bend, readonly Pull[]>>>;
  /** How its moments meet (web/sources/blend.ts); missing, each as it is. */
  readonly blend?: Blend;
  /** The notes it knows, for a slot that plays them (`Tune`, `Note`). */
  readonly tune?: Tune;
  /** Several it knows, in place of `tune`: which it plays is its property `part`, so the voices of a group's copies may each have their own. */
  readonly tunes?: readonly Tune[];
}
/** `play` with the tune it plays as `part` is now. */
export const inPart = (play: Play, part: number | undefined): Play => {
  if (play.tunes === undefined || play.tunes.length === 0) return play;
  const { tunes, ...rest } = play;
  return { ...rest, tune: tunes[clamp(Math.round(part ?? 0), 0, tunes.length - 1)]! };
};
/** Whether a moment of `play` plays its tune. */
export const isTuned = (play: Pick<Play, "slots">): boolean => SLOTS.some((slot) => HOWS[play.slots[slot]?.how ?? ""]?.tune !== undefined);
/** `play`, with a tune to start from where it is to play one and has none. */
export const withTune = (play: Play): Play => (play.tune === undefined && isTuned(play) ? { ...play, tune: FIRST_TUNE } : play);
export type Behaviour = Pick<Play, "slots" | "bends">;

const plays = (how: string, spot: Spot): Slotted => ({ how, spot });
const by = (...pulls: readonly (readonly [Bent, number])[]): readonly Pull[] => pulls.map(([to, amount]) => ({ to, amount }));

/** Behaviours to start from, as data. */
export const BEHAVIOURS: Readonly<Record<string, Behaviour>> = {
  Pluck: { slots: { touch: plays("Once", "hit") }, bends: { strength: by(["loudness", 0.8]), across: by(["pitch", 0.5]) } },
  "Wind up": { slots: { hold: plays("Rise", "windup"), go: plays("Once", "hit") }, bends: { held: by(["loudness", 0.4]), up: by(["brightness", 0.4]) } },
  Arp: { slots: { touch: plays("Once", "attack"), hold: plays("Arp", "release"), go: plays("Once", "release") }, bends: { across: by(["pitch", 0.5]), up: by(["tempo", 0.4]) } },
  Song: { slots: { touch: plays("Note", "hit"), hold: plays("Tune", "release"), go: plays("Note", "release") }, bends: { across: by(["pitch", 0.5]), up: by(["brightness", 0.4]) } },
  "Music box": { slots: { rest: plays("Tune", "hit"), touch: plays("Note", "hit") }, bends: { strength: by(["loudness", 0.6]) } },
  Roll: { slots: { hold: plays("Roll", "attack"), go: plays("Once", "hit") }, bends: { up: by(["tempo", 0.7]), across: by(["pitch", 0.3]) } },
  Bounce: { slots: { touch: plays("Once", "attack"), go: plays("Fall", "attack") }, bends: { held: by(["pitch", 0.5]), strength: by(["loudness", 0.6]) } },
  Echo: { slots: { touch: plays("Once", "hit"), go: plays("Echo", "hit") }, bends: { across: by(["pitch", 0.5]), held: by(["length", 0.5]) } },
  Sustain: { slots: { touch: plays("Once", "attack"), hold: plays("Sustain", "release"), go: plays("Once", "release") }, bends: { across: by(["pitch", 0.5]), up: by(["brightness", 0.6]) } },
  Freeze: { slots: { touch: plays("Once", "attack"), hold: plays("Freeze", "release"), go: plays("Once", "release") }, bends: { across: by(["place", 0.5]), up: by(["pitch", 0.5]) } },
  Scrub: { slots: { hold: plays("Freeze", "all") }, bends: { across: by(["place", 1]), speed: by(["loudness", 0.6]), up: by(["pitch", 0.3]) } },
  Bow: { slots: { hold: plays("Freeze", "release") }, bends: { speed: by(["loudness", 1]), across: by(["pitch", 0.5]), up: by(["brightness", 0.8]) } },
  Wheel: { slots: { rest: plays("Roll", "attack"), hold: plays("Roll", "attack") }, bends: { speed: by(["loudness", 1], ["tempo", 0.8]), up: by(["pitch", 0.3]) } },
  Rewind: { slots: { hold: plays("Rewind", "all"), go: plays("Once", "hit") }, bends: { up: by(["tempo", 0.4]), held: by(["loudness", 0.4]) } },
  Tremble: { slots: { touch: plays("Once", "attack"), hold: plays("Pulse", "release"), go: plays("Once", "release") }, bends: { across: by(["pitch", 0.4]), up: by(["brightness", 0.6]) } },
  Skip: { slots: { hold: plays("Skip", "hit"), go: plays("Once", "hit") }, bends: { across: by(["pitch", 0.5]), up: by(["tempo", 0.4]), held: by(["length", -0.4]) } },
  Sparkle: { slots: { touch: plays("Once", "attack"), hold: plays("Sparkle", "release"), go: plays("Once", "release") }, bends: { up: by(["tempo", 0.5]), across: by(["pitch", 0.3]) } },
  Heartbeat: { slots: { rest: plays("Beat", "attack"), hold: plays("Beat", "attack") }, bends: { held: by(["tempo", 0.4]), up: by(["pitch", 0.3]) } },
  Hum: { slots: { rest: plays("Breathe", "release"), hold: plays("Freeze", "release"), go: plays("Once", "hit") }, bends: { held: by(["pitch", 0.29]), up: by(["brightness", 0.6]) } },
};
export const FIRST_BEHAVIOUR = "Pluck";

/** The behaviour a voice has now, by name; undefined once it is changed by hand. Which hit, or which tail, fills it is no change: a behaviour says only the kind. */
export function behaviourOf(play: Behaviour): string | undefined {
  const written = (it: Behaviour) => JSON.stringify([SLOTS.map((slot) => [it.slots[slot]?.how, it.slots[slot]?.spot]), BENDS.map((bend) => (it.bends[bend] ?? []).map(({ to, amount }) => [to, amount]))]);
  const now = written(play);
  return Object.keys(BEHAVIOURS).find((name) => written(BEHAVIOURS[name]!) === now);
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const objectOf = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});

/** A voice's `plays` read from a scene, made safe: what is not known is left out. Undefined for a voice with none, which sounds by itself. */
export function checkPlay(value: unknown): Play | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const given = objectOf(value);
  const tunes = (Array.isArray(given.tunes) ? given.tunes : []).flatMap((one) => checkTune(one) ?? []);
  const [slots, bends, blend, tune] = [objectOf(given.slots), objectOf(given.bends), checkBlend(given.blend), checkTune(given.tune)];
  return {
    ...(typeof given.sound === "string" ? { sound: given.sound } : {}),
    ...(typeof given.on === "string" ? { on: given.on } : {}),
    ...(blend === undefined ? {} : { blend }),
    ...(tune === undefined ? {} : { tune }),
    ...(tunes.length === 0 ? {} : { tunes }),
    slots: Object.fromEntries(SLOTS.flatMap((slot) => {
      const { how, spot, part } = objectOf(slots[slot]);
      return typeof how === "string" && Object.hasOwn(HOWS, how) ? [[slot, { how, spot: SPOTS.find((s) => s === spot) ?? "hit", ...(typeof part === "string" ? { part } : {}) }]] : [];
    })),
    bends: Object.fromEntries(BENDS.flatMap((bend) => {
      const pulls = (Array.isArray(bends[bend]) ? (bends[bend] as unknown[]) : []).flatMap((pull) => {
        const { to, amount } = objectOf(pull);
        const known = BENT.find((it) => it === to);
        return known !== undefined && typeof amount === "number" && Number.isFinite(amount) ? [{ to: known, amount: clamp(amount, -1, 1) }] : [];
      }).slice(0, MOST_PULLS);
      return pulls.length === 0 ? [] : [[bend, pulls]];
    })),
  };
}

// ---- Bending -----------------------------------------------------------------

/** What is done to every step: by a touch (`bentBy`), and by the voice's own properties, which links move. */
export interface Shaped {
  /** Times as loud, as often and as long. */
  readonly loudness: number;
  readonly tempo: number;
  readonly length: number;
  /** Semitones. */
  readonly pitch: number;
  /** Further into the stretch it plays, as a share of it. */
  readonly place: number;
  /** 0, dark, to 1, open. */
  readonly brightness: number;
  /** Likelier to play backwards. */
  readonly reverse: number;
}
export const UNBENT: Shaped = { loudness: 1, tempo: 1, length: 1, pitch: 0, place: 0, brightness: 1, reverse: 0 };

/** What a touch does to a step. Across and up go both ways; what cannot go below nothing reads them from 0 to 1. */
export function bentBy(bends: Play["bends"], pulls: Pulls): Shaped {
  const out: { -readonly [K in keyof Shaped]: Shaped[K] } = { ...UNBENT };
  for (const bend of BENDS) {
    const x = pulls[bend];
    const share = bend === "across" || bend === "up" ? (x + 1) / 2 : x;
    for (const { to, amount } of bends[bend] ?? []) {
      const scale = amount >= 0 ? 1 - amount + amount * share : 1 + amount * share;
      if (to === "loudness" || to === "brightness") out[to] *= scale;
      // Slid across, it steps through a scale rather than sliding off key.
      else if (to === "pitch") out.pitch += bend === "across" ? inScale(24 * amount * x) : 24 * amount * x;
      else if (to === "tempo") out.tempo *= 2 ** (3 * amount * x);
      else if (to === "length") out.length *= 2 ** (2 * amount * x);
      else out[to] += amount * share;
    }
  }
  return out;
}

// ---- Steps --------------------------------------------------------------------

/** The sound a voice plays, as its steps read it. */
export interface Ground {
  readonly part: Part;
  readonly parts: readonly SoundPart[];
  /** How loud it is at `t` seconds, 0 to 1 against its loudest. */
  readonly peak: (t: number) => number;
  /** Where the whole of its audio ends: a hit and a tail that are apart in it are laid together after this (`joinedOf`). */
  readonly end: number;
  /** Seconds one cycle of the sound lasts at `t`, where it has a pitch: grains are read whole cycles apart, so they add up and do not cancel. */
  readonly cycle?: (t: number) => number | undefined;
  /** The same sound held, laid after its end, where it has one: a sustain of its tail goes round this. */
  readonly loop?: Loop;
}
/** A stretch whose end runs into its start: where it is, in seconds, and how long once round is. What follows its end, for half as long again, is its start once more. */
export interface Loop {
  readonly start: number;
  readonly long: number;
}

/** A step made by a voice, `at` the clock's seconds. */
export interface VoiceStep extends Step {
  /** Which moment of a touch plays it; or a part of the sound, heard by itself. */
  readonly slot: Slot | "part";
  readonly brightness: number;
  /** Seconds until the next. */
  readonly gap: number;
  /** It reads the sound's loop (`Ground.loop`), on from where the step before was. */
  readonly loops?: true;
  /** Made by a slot that is fading under the next. */
  readonly leaving?: true;
}

/** From this many steps, a block is grains: a held tone, not hits. */
const GRAINS = 24;
/** A stretch is read no closer to its end than this. */
const NOTHING = 0.03;
/** The least between two hits, and between two grains, however they are hurried. */
const LEAST_GAP = 0.03;
const LEAST_GRAIN = 0.014;
/** Seconds between the steps of a sustain: each lasts two of these, so one fades out exactly as the next fades in. */
const SUSTAIN_GAP = 0.08;
/** A sustain goes round from this far into its stretch, past how it begins. */
const SUSTAIN_FROM = 0.3;
/** What is quiet in the sound itself (a wind-up, a held tail) is brought up to be heard, at most this many times. */
const MOST_LIFT = 6;
/** How loud a loop is taken to be, whichever it is: they are all made as loud as each other. */
const LOOP_PEAK = 0.4;

/**
 * The parts a slot plays: the one picked; else the first of its kind; for a hit
 * and its tail both, the tail that follows the hit before any other. Of a kind
 * there is none of, a hit. None where it plays all of the sound.
 */
export function partsPlayed({ spot, part }: Pick<Slotted, "spot" | "part">, { parts }: Pick<Ground, "parts">): readonly SoundPart[] {
  const picked = part === undefined ? undefined : parts.find(({ id }) => id === part);
  if (picked !== undefined) return [picked];
  if (spot === "all") return [];
  const hit = ofRole(parts, "attack")[0];
  if (spot !== "hit") return [ofRole(parts, spot)[0] ?? hit].filter((it) => it !== undefined);
  if (hit === undefined) return [];
  const tails = ofRole(parts, "release");
  const tail = tails.find((it) => follows(hit, it)) ?? tails[0];
  return tail === undefined ? [hit] : [hit, tail];
}
const follows = (hit: SoundPart, tail: SoundPart) => Math.abs(tail.start - hit.end) < NOTHING;

/** A hit and its tail where they are apart in the sound: as one, after its end, where they are laid together (audio/played.ts), and where in it the one turns into the other. */
export function joinedOf(ground: Pick<Ground, "parts" | "end">): { readonly hit: SoundPart; readonly tail: SoundPart; readonly start: number; readonly turn: number; readonly end: number } | undefined {
  const [hit, tail] = partsPlayed({ spot: "hit" }, ground);
  if (hit === undefined || tail === undefined || follows(hit, tail)) return undefined;
  const turn = ground.end + hit.end - hit.start;
  return { hit, tail, start: ground.end, turn, end: turn + tail.end - tail.start };
}
/** Where in the sound itself `t` is read from, which may be after its end (`joinedOf`). */
export function placeOf(ground: Pick<Ground, "parts" | "end">, t: number): number {
  const joined = t < ground.end ? undefined : joinedOf(ground);
  return joined === undefined ? t : t < joined.turn ? joined.hit.start + t - joined.start : joined.tail.start + t - joined.turn;
}

/** The stretch of the sound a slot plays: `partsPlayed` as one. */
export function stretchOf(slotted: Pick<Slotted, "spot" | "part">, ground: Pick<Ground, "parts" | "part" | "end">): Stretch {
  const [one, tail] = partsPlayed(slotted, ground);
  if (one === undefined) return wholeOf(ground.part);
  if (tail === undefined) return one;
  const { start, end } = joinedOf(ground) ?? { start: one.start, end: tail.end };
  return { ...one, start, end };
}

/** Step `i` of a slot, at `at`: which stretch it reads, how, and when the next one comes. */
export function voiceStep(slot: VoiceStep["slot"], slotted: Slotted, i: number, at: number, by: Shaped, own: Shaped, ground: Ground, period: number, turned?: number): VoiceStep {
  const { block: b, round, sustain } = HOWS[slotted.how] ?? HOWS.Once!;
  const { start, end, role } = stretchOf(slotted, ground);
  const size = end - start;
  const value = (name: Parameters<typeof valueAt>[1]) => valueAt(b, name, i, round);
  const grain = b.steps >= GRAINS;
  const once = b.steps === 1;
  const semitones = clamp(value("pitch") + by.pitch + own.pitch, -36, 48);
  const rate = 2 ** (semitones / 12);
  const even = ((b.beats > 0 ? b.beats * period : size) / b.steps) * value("gap");
  // A sustain's steps are a fixed time apart, whatever the tempo: closer in a stretch too short for that.
  const loop = sustain && role === "release" ? ground.loop : undefined;
  const gap = loop !== undefined ? Math.min(SUSTAIN_GAP, loop.long / (4 * rate)) : sustain ? clamp(size / 8, 0.02, SUSTAIN_GAP) : once ? even : Math.max(grain ? LEAST_GRAIN : LEAST_GAP, even / (by.tempo * own.tempo));
  const place = clamp(value("place") + by.place + own.place, 0, 1);
  // Grains are read from a little either side of their place, so they do not buzz at one pitch.
  const shake = grain ? (drawn(i * 13 + 5) - 0.5) * 0.012 : 0;
  let from = clamp(start + size * Math.min(0.97, place) + shake, start, Math.max(start, end - NOTHING));
  // Grains whose waves are in step add up to a held tone, where grains from anywhere cancel and add by chance,
  // 48 times a second, and it sounds rough: each is read from the nearest place that is in step with the rest.
  const cycle = grain && !sustain ? ground.cycle?.(placeOf(ground, from)) : undefined;
  if (cycle !== undefined && cycle > 0) {
    // Where the wave is as this grain starts: by how far the grains before it have read, each at its own speed, so
    // they stay in step as the pitch glides; with none to go by, from the clock all the grains share.
    const phase = ((((turned ?? at * rate)) % cycle) + cycle) % cycle;
    const whole = start + phase + Math.round((from - start - phase) / cycle) * cycle;
    from = whole < start ? whole + cycle : whole > Math.max(start, end - NOTHING) ? whole - cycle : whole;
  }
  if (loop !== undefined) from = loop.start + ((turned ?? i * gap * rate) % loop.long);
  else if (sustain) {
    // Each step starts where the last one was a gap on, so where two overlap they read the same sound, and as one fades
    // out and the other in they add up to it unbroken. Once through, then round its later part: one join a round.
    const on = gap * rate;
    const last = Math.max(start, end - 2 * on - NOTHING);
    const first = Math.floor((last - start) / on) + 1;
    const back = start + SUSTAIN_FROM * (last - start);
    const round = Math.max(1, Math.floor((last - back) / on) + 1);
    from = i < first ? start + i * on : back + ((i - first) % round) * on;
  }
  const long = by.length * own.length;
  const left = ((loop === undefined ? end : loop.start + 1.5 * loop.long) - from) / rate;
  const lasts = Math.max(0.01, once ? left * Math.min(1, long) : Math.min((grain ? Math.max(gap, 0.02) : gap) * (sustain ? 2 : value("length") * long), left));
  // Played higher, a stretch is over sooner: a step that would then stop before the next begins goes round its later part instead.
  const wanted = gap * value("length") * long;
  const rounds = !grain && !once && wanted > left + 1e-6 && size > 0.12;
  // A loop is as loud as it is all the way round: what is quiet in it, between two waves of the sea, stays so.
  const near = loop !== undefined ? LOOP_PEAK : Math.max(ground.peak(placeOf(ground, from)), ground.peak(placeOf(ground, from + NOTHING)), 0.01);
  const lift = grain || role === "windup" || slotted.spot === "windup" ? clamp(0.75 / near, 1, MOST_LIFT) : 1;
  return {
    row: 0, block: 0, index: i, at, lasts: rounds ? wanted : lasts, ...(rounds ? { round: [Math.max(from, Math.min(start + 0.4 * size, end - 0.08)), end - NOTHING / 2] as const } : {}), from, rate, semitones, grain, joins: false, joined: false,
    strength: value("strength") * by.loudness * own.loudness * lift,
    reversed: drawn(i * 17 + 3) < value("reverse") + by.reverse + own.reverse,
    slot, brightness: clamp(by.brightness * own.brightness, 0, 1), gap, ...(loop === undefined ? {} : { loops: true as const }),
  };
}

/** Seconds a struck note takes to be let go at its end, and the longest a sung one takes to come or go. */
const LET_GO = 0.14;
/** A sung note is this much of itself as it begins, so one after another of a kind is heard as two. */
const BEGINS = 0.45;
/** A note of a tune struck at `at`: as `Once`, at its pitch, and let go once it has lasted. */
function struckNote(slot: Slot, slotted: Slotted, i: number, at: number, by: Shaped, own: Shaped, ground: Ground, period: number, { note, strength, lasts }: Coming): VoiceStep {
  const step = voiceStep(slot, { ...slotted, how: "Once" }, i, at, { ...by, pitch: by.pitch + note, length: 1 }, { ...own, length: 1 }, ground, period);
  const long = lasts * period * by.length * own.length + LET_GO;
  return { ...step, strength: step.strength * strength, ...(long < step.lasts ? { lasts: long, fades: LET_GO } : {}) };
}

/** What a slot plays by itself, once through and with nothing bending it: its picture. `tune`: the voice's, for one that plays it. */
export function blockOf(slot: Slot, slotted: Slotted, ground: Ground, period: number, tune?: Tune): VoiceStep[] {
  if (tune !== undefined && HOWS[slotted.how]?.tune === "all") return tune.notes.map((note, i) => struckNote(slot, slotted, i, note.at * period, UNBENT, UNBENT, ground, period, { ...note, on: note.at }));
  const steps: VoiceStep[] = [];
  for (let i = 0, at = 0; i < (HOWS[slotted.how] ?? HOWS.Once!).block.steps; i++) {
    const step = voiceStep(slot, slotted, i, at, UNBENT, UNBENT, ground, period);
    steps.push(step);
    at += step.gap;
  }
  return steps;
}

// ---- Playing -------------------------------------------------------------------

/** Where a touch is on what it plays, and how fast it goes. */
export interface Touch {
  readonly strength: number;
  readonly across: number;
  readonly up: number;
  readonly speed: number;
}
/** A slot's sound is to stop, fading over so many seconds. */
export interface Hush {
  readonly slot: Slot;
  readonly over: number;
  /** It goes on under what comes next: down to this share of its loudness, to ring out there; or 0, still playing as it fades (its steps then say `leaving`). */
  readonly under?: number;
}

/** Seconds a touch is held to be held all the way. */
const HELD_FOR = 2.5;
/** What is held starts this long after a touch that plays something itself. */
export const HOLD_AFTER = 0.2;
/** Resting again this long after letting go. */
const REST_AFTER = 0.5;
/** The shortest a touch is: a beat from a sound or the metronome lands and lifts in one step. */
const SHORTEST_TOUCH = 0.1;
/** A tune nobody touches is made this much ahead, in seconds: nothing bends it, so a slow frame need not be heard in it. */
const RESTS_AHEAD = 0.15;
/** Quieter than this is a rest. */
const SILENT = 0.015;

export interface Performer {
  /** A touch lands (again, if one is on), is moved, and lifts. */
  down(now: number, touch: Touch): void;
  move(touch: Touch): void;
  lift(now: number): void;
  /** Whether it plays what it does at rest. */
  resting(on: boolean, now: number): void;
  /** Stop everything: what it plays was changed, or it is no longer heard. */
  reset(): void;
  /** What is to be sounded up to `ahead` seconds from `now`, and what is to fade. Call at least that often. */
  pump(now: number, ahead: number): { readonly steps: readonly VoiceStep[]; readonly hush: readonly Hush[] };
  readonly touched: boolean;
  /** Whether it plays, or still moves by itself (a flick dying away). */
  readonly busy: boolean;
}

/** One voice as it is played: what it plays, on what sound, at what beat and with what done to it, each read as steps are made. */
export function createPerformer(read: { readonly play: () => Behaviour & Pick<Play, "blend" | "tune">; readonly ground: () => Ground; readonly period: () => number; readonly own: () => Shaped; /** Which beat it is at `t`: from 0 at the clock's own start, if not told. */ readonly beat?: (t: number) => number }): Performer {
  const pulls: Record<Bend, number> = { held: 0, across: 0, up: 0, speed: 0, strength: 1 };
  interface Run {
    i: number;
    next: number;
    /** How far the sound has been read through by the steps before, in its own seconds (`voiceStep`). */
    turned?: number;
    /** Of a tune: the beat it has been played up to, and the beat it began on, where it does not go by the scene's. */
    upTo?: number;
    readonly from?: number;
    /** Let go: as the touch was then. */
    readonly as?: Pulls;
  }
  const runs = new Map<Slot, Run>();
  /** What still plays as it fades, and until when. */
  let left: { readonly slot: Slot; readonly slotted: Slotted; readonly run: Run; readonly until: number }[] = [];
  let hushes: Hush[] = [];
  let touch: { at: number; speed: number; hold?: number; lifting?: number } | undefined;
  let rests = false;
  let last: number | undefined;

  const beatAt = (t: number) => (read.beat === undefined ? t / read.period() : read.beat(t));
  const start = (slot: Slot, at: number, as?: Pulls) => {
    // Let go, or a tap that plays all of it, begins it; at rest and held it is joined where it has got to.
    if (read.play().slots[slot] !== undefined) runs.set(slot, { i: 0, next: at, ...(slot === "touch" || slot === "go" ? { from: beatAt(at) } : {}), ...(as === undefined ? {} : { as }) });
  };
  /** What `run` of a slot that plays the tune makes up to `to`: whether it is over. */
  const sing = (slot: Slot, slotted: Slotted, run: Run, now: number, to: number, bends: Play["bends"], tune: Tune, steps: VoiceStep[]): boolean => {
    const period = read.period();
    const by = () => bentBy(bends, run.as ?? (slot === "rest" ? { ...pulls, strength: 1 } : pulls));
    const ground = read.ground();
    if (run.next >= to) return false;
    const push = (step: VoiceStep) => {
      if (step.strength >= SILENT) steps.push(step);
      run.i++;
    };
    if (HOWS[slotted.how]!.tune === "note") {
      const at = Math.max(run.next, now);
      const note = noteFor(tune, beatAt(at));
      if (note !== undefined) push(struckNote(slot, slotted, run.i, at, by(), read.own(), ground, period, note));
      return true;
    }
    const from = run.from ?? 0;
    const beat = beatAt(now) - from;
    // By the clock, not by how long it has played: the beat may have been set anew, or the page held up.
    const timeOf = (on: number) => now + (on - beat) * period;
    if (slotted.spot !== "release") {
      if (run.upTo === undefined) {
        const first = Math.max(run.next, now);
        run.upTo = beatAt(first) - from - (slot === "rest" ? 0.1 : 0);
        // Held, it is heard at once: the note that has got furthest, if there is some of it to come.
        const on = slot === "hold" ? lastNote(tune, run.upTo) : undefined;
        if (on !== undefined && on.on < run.upTo - 1e-6 && run.upTo < on.on + on.lasts / 2) push(struckNote(slot, slotted, run.i, first, by(), read.own(), ground, period, on));
      }
      if (beat > run.upTo + 0.5 || run.upTo > beatAt(to) - from + 1) run.upTo = beat;
      for (let note = nextNote(tune, run.upTo); note !== undefined; note = nextNote(tune, run.upTo)) {
        if (run.from !== undefined && note.on >= tune.beats - 1e-9) return true;
        const at = timeOf(note.on);
        if (at >= to) break;
        push(struckNote(slot, slotted, run.i, Math.max(at, now), by(), read.own(), ground, period, note));
        // Those that come together do.
        for (const other of tune.notes) if (other.at === note.at && other.note !== note.note) push(struckNote(slot, slotted, run.i, Math.max(at, now), by(), read.own(), ground, period, { ...note, ...other }));
        run.upTo = note.on + 1e-6;
      }
      return false;
    }
    // Sung: the tail held, each step at the note of its moment, and one begun just as a note is.
    while (run.next < to) {
      const at = Math.max(run.next, now);
      const on = beatAt(at) - from;
      if (run.from !== undefined && on >= tune.beats) return true;
      const [note, coming] = [lastNote(tune, on + 1e-4), nextNote(tune, on + 1e-3)];
      const until = coming === undefined ? Infinity : timeOf(coming.on);
      const step = voiceStep(slot, { ...slotted, how: "Sustain" }, run.i, at, { ...by(), pitch: by().pitch + (note?.note ?? 0) }, read.own(), ground, period, run.turned ?? 0);
      // A step begins as each note does, and none is too short to be heard on the way there.
      const far = until - at;
      const gap = Math.max(LEAST_GRAIN, far <= step.gap ? far : far < step.gap + LEAST_GAP ? far / 2 : step.gap);
      const [since, rest] = note === undefined ? [Infinity, -1] : [(on - note.on) * period, (note.on + note.lasts - on) * period];
      run.turned = (run.turned ?? 0) + gap * step.rate;
      run.next = at + gap;
      const strength = rest < gap / 2 ? 0 : step.strength * note!.strength * (since < step.gap * 0.75 ? BEGINS : 1);
      push({ ...step, gap, lasts: 2 * gap, strength });
    }
    return false;
  };
  const stop = (slot: Slot, over = 0.03) => {
    runs.delete(slot);
    hushes.push({ slot, over });
  };
  /** `slot` gives way to `into`: under a blend it goes on beneath it; without one it stops, over `cut` seconds, or where that is undefined is left to ring. */
  const giveWay = (slot: Slot, into: Slot, now: number, cut?: number) => {
    const { slots, blend } = read.play();
    const slotted = slots[slot];
    if (blend === undefined || slotted === undefined) return cut === undefined ? undefined : stop(slot, cut);
    const over = Math.max(LEAST_FADE, fadeInto(into, blend));
    const run = runs.get(slot);
    runs.delete(slot);
    // Played once, it is all made already: it rings on, quieter.
    if ((slot === "touch" || slot === "go") && HOWS[slotted.how]!.block.steps === 1) return void hushes.push({ slot, over, ...(blend.over < 0.02 ? {} : { under: blend.over }) });
    hushes.push({ slot, over, under: 0 });
    if (run !== undefined) left.push({ slot, slotted, run, until: now + over });
  };
  const lifted = (now: number) => {
    // Letting go is the end of a hold: a tap, lifted before a hold would begin, plays its touch and nothing after it.
    // A voice with nothing on its touch holds from the first instant, so the shortest touch of it is a hold let go.
    const held = touch !== undefined && (read.play().slots.touch === undefined || now - touch.at >= HOLD_AFTER - 1e-9);
    touch = undefined;
    const { slots } = read.play();
    if (slots.hold !== undefined) {
      if (slots.go === undefined || !held) stop("hold", 0.05);
      else giveWay("hold", "go", now, 0.05);
    }
    if (slots.go !== undefined && held) {
      if (slots.touch !== undefined) giveWay("touch", "go", now, 0.05);
      start("go", now, { ...pulls });
    }
    if (rests && !runs.has("rest")) start("rest", now + REST_AFTER);
  };

  return {
    down(now, { strength, across, up, speed }) {
      const { slots } = read.play();
      giveWay("go", slots.touch === undefined ? "hold" : "touch", now, 0.03);
      if (touch !== undefined) stop("hold");
      Object.assign(pulls, { strength, across, up, held: 0 });
      touch = { at: now, speed };
      if (slots.hold !== undefined) {
        if (runs.has("rest")) giveWay("rest", slots.touch === undefined ? "hold" : "touch", now, 0.12);
        touch.hold = now + (slots.touch === undefined ? 0 : HOLD_AFTER);
      }
      start("touch", now);
    },
    move({ across, up, speed }) {
      if (touch === undefined) return;
      Object.assign(pulls, { across, up });
      touch.speed = speed;
    },
    lift(now) {
      if (touch !== undefined) touch.lifting = Math.max(now, touch.at + SHORTEST_TOUCH);
    },
    resting(on, now) {
      if (on === rests) return;
      rests = on;
      if (!on) stop("rest", 0.12);
      else if (touch === undefined || read.play().slots.hold === undefined) start("rest", now);
    },
    reset() {
      runs.clear();
      left = [];
      touch = undefined;
      rests = false;
      last = undefined;
      hushes = SLOTS.map((slot) => ({ slot, over: 0.03 }));
      Object.assign(pulls, { held: 0, across: 0, up: 0, speed: 0, strength: 1 });
    },
    pump(now, ahead) {
      const dt = clamp(now - (last ?? now), 0, 0.1);
      last = now;
      if (touch?.lifting !== undefined && now >= touch.lifting) lifted(now);
      if (touch !== undefined) {
        pulls.held = Math.min(1, (now - touch.at) / HELD_FOR);
        if (touch.hold !== undefined && now + ahead >= touch.hold) {
          // A touch played once goes under what is held; any other goes on with it.
          const { slots } = read.play();
          if (slots.touch !== undefined && HOWS[slots.touch.how]!.block.steps === 1) giveWay("touch", "hold", now);
          start("hold", touch.hold);
          delete touch.hold;
        }
        pulls.speed += (touch.speed - pulls.speed) * (1 - Math.exp(-dt / (touch.speed > pulls.speed ? 0.03 : 0.15)));
      } else {
        // A flick goes on and dies away; the rest comes back to where it rests.
        pulls.speed = pulls.speed < 0.01 ? 0 : pulls.speed * Math.exp(-dt / 1.1);
        pulls.held *= Math.exp(-dt / 1.2);
        for (const way of ["across", "up"] as const) pulls[way] *= Math.exp(-dt / 0.6);
      }
      const play = read.play();
      const steps: VoiceStep[] = [];
      for (const [slot, run] of runs) {
        const slotted = play.slots[slot];
        if (slotted === undefined) {
          stop(slot);
          continue;
        }
        const once = slot === "touch" || slot === "go";
        if (play.tune !== undefined && HOWS[slotted.how]!.tune !== undefined) {
          if (sing(slot, slotted, run, now, now + (slot === "rest" ? Math.max(ahead, RESTS_AHEAD) : ahead), play.bends, play.tune, steps)) runs.delete(slot);
          continue;
        }
        const count = HOWS[slotted.how]!.block.steps;
        while (run.next < now + ahead) {
          // Late (the page was busy): from now on, not all that was missed at once.
          const at = Math.max(run.next, now);
          const by = bentBy(play.bends, run.as ?? (slot === "rest" ? { ...pulls, strength: 1 } : pulls));
          const step = voiceStep(slot, slotted, run.i, at, by, read.own(), read.ground(), read.period(), run.turned ?? 0);
          run.turned = (run.turned ?? 0) + step.gap * step.rate;
          if (step.strength >= SILENT) steps.push(step);
          run.i++;
          run.next = at + step.gap;
          if (once && run.i >= count) {
            runs.delete(slot);
            break;
          }
        }
      }
      for (const { slot, slotted, run, until } of left) if (play.tune !== undefined && HOWS[slotted.how]!.tune !== undefined) {
        const made: VoiceStep[] = [];
        sing(slot, slotted, run, now, Math.min(until, now + ahead), play.bends, play.tune, made);
        steps.push(...made.map((step) => ({ ...step, leaving: true as const })));
      } else while (run.next < Math.min(until, now + ahead)) {
        const at = Math.max(run.next, now);
        const step = voiceStep(slot, slotted, run.i++, at, bentBy(play.bends, run.as ?? pulls), read.own(), read.ground(), read.period(), run.turned ?? 0);
        run.turned = (run.turned ?? 0) + step.gap * step.rate;
        if (step.strength >= SILENT) steps.push({ ...step, leaving: true });
        run.next = at + step.gap;
      }
      left = left.filter(({ until, run }) => run.next < until && until > now);
      const hush = hushes;
      hushes = [];
      return { steps, hush };
    },
    get touched() {
      return touch !== undefined;
    },
    get busy() {
      return touch !== undefined || runs.size > 0 || left.length > 0 || pulls.speed > 0;
    },
  };
}

/** A touch made without a finger, to hear what a voice does with it: how long it is down, how fast it goes, and where from and to. */
export interface Gesture {
  readonly lasts: number;
  readonly speed?: number;
  readonly across?: readonly [number, number];
  readonly up?: readonly [number, number];
  readonly strength?: number;
  /** Another after it, and how long after it lets go. */
  readonly then?: Gesture & { readonly after: number };
}
/** One for each thing that bends a voice, made so that what it bends is heard: a tap is soft, then hard. */
export const GESTURES = {
  Tap: { lasts: 0.08, strength: 0.3, then: { after: 0.5, lasts: 0.08 } },
  Hold: { lasts: 2.4 },
  Across: { lasts: 1.8, speed: 0.5, across: [-1, 1] },
  Up: { lasts: 1.8, speed: 0.5, up: [-1, 1] },
  Flick: { lasts: 0.18, speed: 1, across: [-0.6, 0.6] },
} as const satisfies Readonly<Record<string, Gesture>>;
export type GestureName = keyof typeof GESTURES;
/** What each is the gesture of. */
export const GESTURE_BENDS: Readonly<Record<GestureName, Bend>> = { Tap: "strength", Hold: "held", Across: "across", Up: "up", Flick: "speed" };
/** The touch that makes each part of a voice heard, that part alone: at rest there is none, for as long. As fast as a sketch's, since a part may sound only by its speed. */
export const PART_GESTURES: Readonly<Record<Slot, Gesture>> = { rest: { lasts: 2.4 }, touch: { lasts: 0.3, speed: 0.7 }, hold: { lasts: 1.8, speed: 0.7 }, go: { lasts: 0.22, speed: 0.7 } };
/** Where a gesture's touch is `t` seconds in; undefined once it has let go. */
export function gestureAt({ lasts, speed = 0, across, up, strength = 1 }: Gesture, t: number): Touch | undefined {
  if (t >= lasts) return undefined;
  const on = (way: readonly [number, number] | undefined) => (way === undefined ? 0 : way[0] + (way[1] - way[0]) * clamp(t / lasts, 0, 1));
  return { strength, across: on(across), up: on(up), speed };
}
/** `play` with `slot` alone. */
export const slotAlone = <P extends Behaviour>(play: P, slot: Slot): P => ({ ...play, slots: play.slots[slot] === undefined ? {} : { [slot]: play.slots[slot] } });

/** Where a sketch's touch lands and lifts, and where it ends, in seconds. */
export const SKETCHED = { down: 0.3, up: 1.9, end: 3.1 };
/** The steps a touch of about a second and a half would play: a behaviour's picture. */
export function sketch(play: Behaviour, ground: Ground, period: number): VoiceStep[] {
  const performer = createPerformer({ play: () => play, ground: () => ground, period: () => period, own: () => UNBENT });
  const touch: Touch = { strength: 1, across: 0, up: 0, speed: 0.7 };
  const steps: VoiceStep[] = [];
  let [down, up] = [false, false];
  performer.resting(true, 0);
  for (let t = 0; t < SKETCHED.end; t += 0.02) {
    if (!down && t >= SKETCHED.down) {
      down = true;
      performer.down(t, touch);
    } else if (!up && t >= SKETCHED.up) {
      up = true;
      performer.lift(t);
    }
    steps.push(...performer.pump(t, 0.02).steps);
  }
  return steps;
}
