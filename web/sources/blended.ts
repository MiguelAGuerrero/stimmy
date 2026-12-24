// What a blend (web/sources/blend.ts) comes to: each moment of a voice played
// by itself into numbers, as it is by a touch, and heard as ears hear it; from
// those, what brings the moments together, a whole touch as it will sound, how
// far it jumps where two of them meet, and other ways to play the same sound.
//
// Moments are measured as played, never by their part of the sound: steps that
// overlap are louder than what they read. Pure: samples in, numbers out.

import { MOST, LEAST, amplitude, decibels, weighted } from "./loudness.ts";
import { fadeInto, LEAST_FADE, type Blend } from "./blend.ts";
import { createPerformer, HOLD_AFTER, HOWS, slotAlone, SLOTS, UNBENT, type Behaviour, type Ground, type Slot, type Slotted, type VoiceStep } from "./voice.ts";
import { flatness } from "./hits.ts";

/** Seconds of a moment that are measured, and between two readings of its loudness. */
export const WINDOW = 1.6;
export const EVERY = 0.02;
/** A sound as it is measured. */
export interface Heard {
  readonly channel: Float32Array;
  readonly rate: number;
  readonly ground: Ground;
  /** How much louder it is played. */
  readonly gain: number;
  /** Seconds a beat. */
  readonly period: number;
}
export interface Measured {
  /** Its loudness as an amplitude, every `EVERY` seconds. */
  readonly env: readonly number[];
  /** Its loudest fifth of a second, and its highest sample, in dB. */
  readonly loud: number;
  readonly peak: number;
  /** About where its energy lies, in octaves. */
  readonly bright: number;
  /** Its pitch in semitones from A3; none where it is noise. */
  readonly note?: number;
  /** How surely that is its pitch, 0 to 1: how well it repeats there. */
  readonly sure: number;
  /** Seconds it takes to climb from a tenth to nine tenths of its peak. */
  readonly attack: number;
  /** How far it has fallen a fifth of a second after its first peak, in dB. */
  readonly falls: number;
  /** How like noise it is: 0 a pure tone, about 0.56 white noise (`flatness`). */
  readonly noisy: number;
  /** Whether it begins where the sound itself begins something: the sound is under half as loud just before. A cut from inside a ringing stretch starts at once too, and is no hit. */
  readonly begins: boolean;
}

/** A moment that begins with a hit: up in under 30 ms and well down again soon after. Such a one is never faded in. */
export const isHit = (it: Measured): boolean => it.begins && it.attack < 0.03 && it.falls >= 6;
/** Noisier than this has no pitch to match. */
const NOISE = 0.3;
/** How far a pitch is trusted, 0 to 1: nothing under the least that counts as a pitch, all of it where it repeats nearly exactly. */
export const trusted = (it: Measured): number => (it.note === undefined || it.noisy > NOISE ? 0 : clamp((it.sure - 0.75) / 0.15, 0, 1));

/** Quieter than this is silence. */
const FLOOR = -60;
const db = (v: number) => Math.max(FLOOR, decibels(v));
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const loops = (slot: Slot) => slot === "hold" || slot === "rest";
const TOUCH = { strength: 1, across: 0, up: 0, speed: 0.5 };

/** The first steps of a moment, from when it starts. */
function stepsOf(slot: Slot, play: Behaviour, { ground, period }: Heard): VoiceStep[] {
  const alone = slotAlone({ slots: play.slots, bends: play.bends }, slot);
  const performer = createPerformer({ play: () => alone, ground: () => ground, period: () => period, own: () => UNBENT });
  const steps: VoiceStep[] = [];
  if (slot === "rest") performer.resting(true, 0);
  else performer.down(0, TOUCH);
  // Let go is heard only after a hold.
  if (slot === "go") performer.lift(HOLD_AFTER);
  let from: number | undefined;
  for (let t = 0; t < WINDOW + 0.2 + HOLD_AFTER; t += EVERY) for (const step of performer.pump(t, EVERY).steps) {
    from ??= slot === "go" ? step.at : 0;
    if (step.at - from < WINDOW) steps.push({ ...step, at: step.at - from });
  }
  return steps;
}

/** Steps mixed into samples, as web/audio/sequence.ts plays them. */
function mixed(steps: readonly VoiceStep[], { channel, rate, gain }: Heard, to: number): Float32Array {
  const out = new Float32Array(Math.round(WINDOW * to));
  for (const step of steps) {
    const start = Math.round(step.at * to);
    const long = Math.min(out.length - start, Math.floor(step.lasts * to));
    const [rise, fall] = step.grain ? [step.lasts / 2, step.lasts / 2] : [0.0015, Math.min(0.014, step.lasts / 3)];
    const peak = step.strength * gain * (step.grain ? 0.55 : 1);
    for (let i = 0; i < long; i++) {
      const t = i / to;
      let read = step.from + (step.reversed ? step.lasts - t : t) * step.rate;
      if (step.round !== undefined && !step.reversed && read > step.round[1]) read = step.round[0] + ((read - step.round[0]) % Math.max(0.02, step.round[1] - step.round[0]));
      const at = read * rate;
      const k = Math.floor(at);
      const a = channel[k] ?? 0;
      out[start + i]! += (a + ((channel[k + 1] ?? 0) - a) * (at - k)) * peak * Math.min(1, t / rise, (step.lasts - t) / fall);
    }
  }
  return out;
}

/** The pitch of a sound, by how it repeats where it is loudest; undefined where that is not clear. */
export function pitchOf(samples: Float32Array, rate: number): number | undefined {
  return pitched(samples, rate)?.note;
}
/** The pitch, and how well the sound repeats there. */
export function pitched(samples: Float32Array, rate: number): { readonly note: number; readonly sure: number } | undefined {
  const size = Math.round(rate * 0.02);
  const windows: [number, number][] = [];
  for (let i = 0; i + size <= samples.length; i += size) {
    let sum = 0;
    for (let j = i; j < i + size; j++) sum += samples[j]! ** 2;
    windows.push([sum, i]);
  }
  const [least, most] = [Math.floor(rate / 900), Math.floor(rate / 70)];
  const notes: number[] = [];
  const sures: number[] = [];
  for (const [sum, i] of windows.sort((a, b) => b[0] - a[0]).slice(0, 6)) {
    const n = Math.min(samples.length - i, Math.round(rate * 0.045));
    if (sum < 1e-6) continue;
    const alike: number[] = [];
    let best = 0;
    for (let lag = least; lag < Math.min(n / 2, most); lag++) {
      let [x, a, b] = [0, 1e-9, 1e-9];
      for (let j = 0; j < n - lag; j += 2) {
        const [p, q] = [samples[i + j]!, samples[i + j + lag]!];
        x += p * q;
        a += p * p;
        b += q * q;
      }
      alike[lag] = x / Math.sqrt(a * b);
      best = Math.max(best, alike[lag]!);
    }
    if (best < 0.75) continue;
    // The shortest way it repeats nearly as well: longer ones are octaves under it.
    for (let lag = least + 1; lag < alike.length; lag++) if (alike[lag]! > best * 0.94 && alike[lag]! >= alike[lag - 1]! && alike[lag]! >= (alike[lag + 1] ?? 0)) {
      notes.push(12 * Math.log2(rate / lag / 220));
      sures.push(best);
      break;
    }
  }
  notes.sort((a, b) => a - b);
  sures.sort((a, b) => a - b);
  return notes.length > 2 && notes.at(-2)! - notes[1]! < 2 ? { note: notes[notes.length >> 1]!, sure: sures[sures.length >> 1]! } : undefined;
}

/** One moment, played by itself. */
export function measured(slot: Slot, play: Behaviour, sound: Heard): Measured {
  const to = sound.rate / Math.max(1, Math.round(sound.rate / 22050));
  const steps = stepsOf(slot, play, sound);
  const samples = mixed(steps, sound, to);
  const opens = steps.reduce<VoiceStep | undefined>((first, step) => (first === undefined || step.at < first.at ? step : first), undefined);
  const level = (from: number, until: number) => {
    let sum = 0;
    const [a, b] = [Math.max(0, Math.round(from * sound.rate)), Math.min(sound.channel.length, Math.round(until * sound.rate))];
    for (let i = a; i < b; i++) sum += sound.channel[i]! ** 2;
    return b > a ? Math.sqrt(sum / (b - a)) : 0;
  };
  const begins = opens !== undefined && !opens.reversed && !opens.grain && level(opens.from - 0.03, opens.from) < 0.5 * level(opens.from, opens.from + 0.03);
  const ears = weighted(samples, to);
  const size = Math.round(EVERY * to);
  const env: number[] = [];
  let [energy, change, peak] = [0, 0, 0];
  for (let i = 0; i < ears.length; i += size) {
    let sum = 0;
    for (let j = i; j < Math.min(ears.length, i + size); j++) {
      const v = ears[j]!;
      sum += v * v;
      change += (v - (ears[j - 1] ?? 0)) ** 2;
      peak = Math.max(peak, Math.abs(samples[j]!));
    }
    energy += sum;
    env.push(Math.sqrt(sum / size));
  }
  let loud = 0;
  for (let i = 0; i + 10 <= env.length; i++) loud = Math.max(loud, env.slice(i, i + 10).reduce((sum, v) => sum + v * v, 0) / 10);
  const pitch = pitched(samples, to);
  // How fast it comes up, in the samples as they are, 2 ms at a time.
  const fine = Math.max(1, Math.round(0.002 * to));
  const tops: number[] = [];
  for (let i = 0; i < samples.length; i += fine) {
    let top = 0;
    for (let j = i; j < Math.min(samples.length, i + fine); j++) top = Math.max(top, Math.abs(samples[j]!));
    tops.push(top);
  }
  const [tenth, most] = [tops.findIndex((v) => v >= 0.1 * peak), tops.findIndex((v) => v >= 0.9 * peak)];
  // Its first peak, in the first tenth of a second it sounds, and where it is a fifth of a second on.
  const first = env.findIndex((v) => v > 0.05 * Math.max(...env, 1e-9));
  const early = Math.max(0, ...env.slice(Math.max(0, first), Math.max(0, first) + 5));
  const later = env.slice(Math.max(0, first) + 9, Math.max(0, first) + 13);
  const falls = early <= 0 || later.length === 0 ? 0 : db(early) - db(later.reduce((sum, v) => sum + v, 0) / later.length);
  return {
    env,
    loud: db(Math.sqrt(loud)),
    peak: db(peak),
    bright: Math.log2(energy > 1e-9 ? Math.max(50, (to / (2 * Math.PI)) * Math.sqrt(change / energy)) : 1000),
    ...(pitch === undefined ? {} : { note: pitch.note }),
    sure: pitch?.sure ?? 0,
    attack: peak <= 0 || most < 0 ? 0 : Math.max(0, most - Math.max(0, tenth)) * (fine / to),
    falls,
    noisy: flatness(samples, to),
    begins,
  };
}

/** Measures kept for one sound: the same moment is asked for by every picture. */
export function createMeasures(sound: Heard): (slot: Slot, play: Behaviour) => Measured | undefined {
  const kept = new Map<string, Measured>();
  return (slot, play) => {
    if (play.slots[slot] === undefined) return undefined;
    const key = JSON.stringify([slot, play.slots[slot], play.bends]);
    let it = kept.get(key);
    if (it === undefined) kept.set(key, (it = measured(slot, play, sound)));
    return it;
  };
}
export type Measures = ReturnType<typeof createMeasures>;

/** What a blend does to one moment: dB, semitones, and dB above 2 kHz. */
export interface Dress {
  readonly gain: number;
  readonly pitch: number;
  readonly shelf: number;
}
const BARE: Dress = { gain: 0, pitch: 0, shelf: 0 };
/** A pitch further off than this many semitones is meant. */
const NEAR_KEY = 3;

/** What brings the moments of a voice together, by moment. */
export function dressed(play: Behaviour, blend: Blend | undefined, measures: Measures): Readonly<Record<Slot, Dress>> {
  const all = SLOTS.flatMap((slot) => {
    const it = measures(slot, play);
    return it === undefined || it.loud <= FLOOR ? [] : [{ slot, it }];
  });
  const out = Object.fromEntries(SLOTS.map((slot) => [slot, BARE])) as Record<Slot, Dress>;
  if (blend === undefined || all.length === 0) return out;
  const mean = (of: (it: Measured) => number) => all.reduce((sum, { it }) => sum + of(it), 0) / all.length;
  const [meet, tone] = [mean((it) => it.loud), mean((it) => it.bright)];
  // The key is the first moment whose pitch can be trusted at all.
  const key = (["hold", "touch", "go", "rest"] as const).map((slot) => all.find((one) => one.slot === slot)?.it).find((it) => it !== undefined && trusted(it) > 0);
  const lead = key?.note;
  for (const { slot, it } of all) {
    const away = lead === undefined || it.note === undefined ? 0 : ((((lead - it.note + 6) % 12) + 12) % 12) - 6;
    out[slot] = {
      gain: clamp((meet - it.loud) * blend.match, LEAST, clamp(-1 - it.peak, 0, MOST)),
      // Moved only as far as both pitches are sure: a drum or a breath is left where it is.
      pitch: Math.abs(away) <= NEAR_KEY ? away * blend.pitch * Math.min(trusted(it), key === undefined ? 0 : trusted(key)) : 0,
      shelf: clamp(-6 * (it.bright - tone) * blend.tone, -12, 6),
    };
  }
  return out;
}

/** How loud a moment starts, in dB. */
export const startsAt = (it: Measured): number => db(Math.max(...it.env.slice(0, 8)));
/** How far from its own loudness a moment comes in, in dB, where `before` was heard: at what it met, but never silent, so a touch is answered at once. */
export const enters = (slot: Slot, before: number, own: number, hit = false): number => (hit ? 0 : before < -45 ? (slot === "hold" ? -14 : 0) : clamp(before - own, -14, 6));
export const ease = (u: number): number => (u >= 1 ? 1 : u <= 0 ? 0 : u * u * (3 - 2 * u));
/** How loud what leaves still is, `u` of the way through its fade. */
export const leaving = (u: number): number => (u <= 0 ? 1 : u >= 1 ? 0 : u < 0.5 ? 1 - 1.3 * u : 0.7 * (1 - u));

export interface Join {
  readonly slot: Slot;
  /** How much louder it is after than before, in dB. */
  readonly jump: number;
}
/** A whole touch as it sounds. */
export interface Whole {
  readonly slots: readonly Slot[];
  /** When each moment starts and ends, in seconds. */
  readonly spans: Readonly<Partial<Record<Slot, readonly [number, number]>>>;
  /** Each moment's loudness, and all of them together, every `EVERY` seconds. */
  readonly of: Readonly<Partial<Record<Slot, readonly number[]>>>;
  readonly all: readonly number[];
  readonly joins: readonly Join[];
}
/** A jump this large, in dB, is heard as one. */
export const JUMP = 6;
export const jumpsIn = (whole: Whole): number => whole.joins.filter(({ jump }) => Math.abs(jump) >= JUMP).length;

const isOnce = (slotted: Slotted | undefined) => slotted !== undefined && HOWS[slotted.how]?.block.steps === 1;

/** A tap, or a touch that is held, with `blend`; with none, as voices play without one. */
export function whole(play: Behaviour, blend: Blend | undefined, measures: Measures, tap = false): Whole {
  const slots = SLOTS.filter((slot) => play.slots[slot] !== undefined && !(tap && (slot === "go" || slot === "hold") && play.slots.touch !== undefined));
  const dress = dressed(play, blend, measures);
  const spans: Partial<Record<Slot, readonly [number, number]>> = {};
  let end = 0;
  for (const slot of slots) {
    const long = slot === "go" ? 1.4 : slot !== "touch" ? 1.2 : tap ? 0.12 : play.slots.hold === undefined ? 1.2 : HOLD_AFTER;
    spans[slot] = [end, (end += long)];
  }
  const count = Math.ceil(end / EVERY - 1e-6);
  const lift = spans.go?.[0] ?? end;
  const of: Partial<Record<Slot, number[]>> = {};
  const all = new Array<number>(count).fill(0);
  const fade = (slot: Slot | undefined) => Math.max(LEAST_FADE, slot === undefined || blend === undefined ? 0 : fadeInto(slot, blend));
  slots.forEach((slot, k) => {
    const [from] = spans[slot]!;
    const it = measures(slot, play)!;
    const start = Math.round(from / EVERY);
    const next = slots[k + 1];
    const rings = (slot === "touch" || slot === "go") && isOnce(play.slots[slot]);
    const before = db(Math.max(0, ...all.slice(Math.max(0, start - 10), start)));
    const over = blend !== undefined && k > 0 && fadeInto(slot, blend) > LEAST_FADE ? fadeInto(slot, blend) : 0;
    const off = over === 0 ? 0 : enters(slot, before, startsAt(it) + dress[slot].gain, isHit(it));
    // When it is taken away; a part played once rings on under what comes next instead, unless there is no blend.
    const out = slot === "rest" ? (next === undefined ? end : spans[next]![0]) : slot === "hold" || (slot === "touch" && (!rings || blend === undefined)) ? lift : Infinity;
    const under = blend !== undefined && rings && next !== undefined ? spans[next]![0] : Infinity;
    const line = (of[slot] = new Array<number>(count).fill(0));
    for (let i = start; i < count; i++) {
      const [t, n] = [i * EVERY, i - start];
      const v = it.env[loops(slot) ? n % it.env.length : n] ?? 0;
      line[i] = v * amplitude(dress[slot].gain + off * (1 - ease((n * EVERY) / Math.max(over, 0.01)))) * leaving((t - out) / fade(slot === "rest" ? next : "go")) * (under === Infinity ? 1 : 1 - (1 - blend!.over) * ease((t - under) / fade(next)));
      all[i] = Math.hypot(all[i]!, line[i]!);
    }
  });
  const joins = slots.slice(1).map((slot, k) => {
    const start = Math.round(spans[slot]![0] / EVERY);
    const last = slots[k]!;
    const before = db(Math.max(0, ...all.slice(Math.max(0, start - 10), start)));
    const after = db(Math.max(0, ...all.slice(start, start + 6)));
    const own = (which: Slot) => measures(which, play)!.loud + dress[which].gain;
    // After a pause there is nothing to jump from: one moment is held to the other.
    return { slot, jump: Math.round(before < -38 ? own(slot) - own(last) : Math.max(-45, after) - before) };
  });
  return { slots, spans, of, all, joins };
}

/** Quieter than this, a moment of a remix would not be heard, in dB under the loudest. */
const FAINT = 26;
/**
 * Other ways to play the same sound: a behaviour and a part for each moment,
 * drawn by `random` from `pools`, those whose moments already sit closest
 * first, one for each way of holding. What it does at rest stays as it is.
 */
export function remixes(play: Behaviour, pools: Readonly<Record<"touch" | "hold" | "go", readonly Slotted[]>>, measures: Measures, random: () => number, most = 7): Behaviour["slots"][] {
  const pick = <T,>(from: readonly T[]) => from[Math.floor(random() * from.length)]!;
  const found: { readonly slots: Behaviour["slots"]; readonly far: number }[] = [];
  if (pools.touch.length === 0 || pools.go.length === 0) return [];
  for (const hold of pools.hold) for (let k = 0; k < 8; k++) {
    const slots = { ...(play.slots.rest === undefined ? {} : { rest: play.slots.rest }), touch: pick(pools.touch), hold, go: pick(pools.go) };
    const it = { slots, bends: play.bends };
    const louds = (["touch", "hold", "go"] as const).map((slot) => measures(slot, it)!.loud);
    if (Math.min(...louds) < Math.max(...louds) - FAINT || Math.min(...louds) <= FLOOR) continue;
    found.push({ slots, far: whole(it, undefined, measures).joins.reduce((sum, { jump }) => sum + Math.abs(jump), 0) });
  }
  const seen = new Set<string>();
  return found.sort((a, b) => a.far - b.far).filter(({ slots }) => !seen.has(slots.hold!.how) && seen.add(slots.hold!.how)).slice(0, most).map(({ slots }) => slots);
}
