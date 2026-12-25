// The sounds a voice has of its own (src/library/sounds.ts), worked out in
// code: nothing is recorded, downloaded or licensed. Each is made when a voice
// first asks for it, then kept, and is the same every time: its chance is
// drawn from a fixed seed.
//
// A sound is two things. Struck, it is what a touch gives: a bell's ring, a
// gust, a splash. Held, it is the same sound going on for as long as it is
// wanted: a loop whose end runs into its start with no seam, as everything in
// it goes round a whole number of times. Notes are made at A3 (220 Hz), the
// note a voice starts with, and are played faster or slower for the others.
//
// `timbreOf` lays both out as one sound with the parts any sound has
// (web/sources/parts.ts): a wind-up, the hit and its tail, and after its end
// the held loop, for a voice played by touch to sustain on (web/sources/voice.ts).
//
// All of it is pure: arrays of samples, no Web Audio.

import type { Sound } from "../../src/library/index.ts";
import { amplitude, loudnessOf, peakOf } from "../sources/loudness.ts";
import type { Loop } from "../sources/voice.ts";

export const RATE = 44100;
/** Hertz a pitched sound is made at. */
const ROOT_HZ = 220;
/** Seconds: where the hit is, where its tail starts, and where the sound ends. */
export const PHASES = { attack: 0.8, release: 0.88, end: 2.4 } as const;
/** The held loop goes on past its end by this much of itself, read by a step that starts near it. */
export const OVER = 0.5;
/** How loud every one of them is, in LUFS: struck, over its first moments, and held. As the plain waves are. */
const STRUCK = -17;
export const HELD = -18;
const PEAK = 0.95;

type Samples = Float32Array<ArrayBuffer>;
const TAU = 2 * Math.PI;
const samplesIn = (seconds: number) => Math.round(seconds * RATE);
const made = (seconds: number, at: (t: number, i: number) => number): Samples => Float32Array.from({ length: samplesIn(seconds) }, (_, i) => at(i / RATE, i));

/** Numbers from 0 to 1, the same for the same seed. */
function drawnFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- What sounds are made of ----------------------------------------------------

/** One cycle of a wave, from how loud each of its overtones is. */
const CYCLE = 2048;
function cycle(high: (n: number) => number, most: number, random: () => number): Samples {
  const out = new Float32Array(CYCLE + 1);
  for (let n = 1; n <= most; n++) {
    const level = high(n);
    if (level < 1e-4) continue;
    // Anywhere in its turn, so the overtones do not all peak at once.
    const from = random() * TAU;
    for (let i = 0; i <= CYCLE; i++) out[i]! += level * Math.sin((TAU * n * i) / CYCLE + from);
  }
  return out;
}

interface Singer {
  /** Its pitch, against the note: rounded so that it goes round whole in the loop. */
  readonly ratio: number;
  readonly level: number;
  /** A wobble: hertz, and how far, as a share of the pitch. */
  readonly rate: number;
  readonly depth: number;
}
/** Several playing one wave together, a little apart, for a loop of `seconds`. */
function together(wave: Samples, singers: readonly Singer[], seconds: number): Samples {
  const out = new Float32Array(samplesIn(seconds));
  singers.forEach(({ ratio, level, rate, depth }, k) => {
    const hz = Math.round(ROOT_HZ * ratio * seconds) / seconds;
    const sway = Math.round(rate * seconds) / seconds;
    const swing = sway === 0 ? 0 : (hz * depth) / (TAU * sway);
    const from = (k * 0.618034) % 1;
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      const turn = hz * t + (swing === 0 ? 0 : swing * Math.sin(TAU * (sway * t + from))) + from + 64;
      const at = (turn - Math.floor(turn)) * CYCLE;
      const j = at | 0;
      out[i]! += level * (wave[j]! + (wave[j + 1]! - wave[j]!) * (at - j));
    }
  });
  return out;
}

/** A tone in a struck thing: its pitch against the note, how loud, and how fast it dies, a second. */
type Tone = readonly [ratio: number, level: number, dies: number];
/** Tones struck together, each dying away at its own speed. */
function struckTones(tones: readonly Tone[], seconds: number, hz = ROOT_HZ): Samples {
  const out = new Float32Array(samplesIn(seconds));
  tones.forEach(([ratio, level, dies]) => {
    // Each from its last two, so no sine is worked out twice.
    const w = (TAU * hz * ratio) / RATE;
    const less = Math.exp(-dies / RATE);
    const [a, b] = [2 * less * Math.cos(w), less * less];
    let [last, now] = [0, level * Math.sin(w) * less];
    for (let i = 1; i < out.length; i++) {
      out[i]! += now;
      const next = a * now - b * last;
      last = now;
      now = next;
    }
  });
  return out;
}
/** The same tones kept going, each swelling and sinking a little by itself: rubbed rather than struck. */
function rubbedTones(tones: readonly Tone[], seconds: number, sways = 1): Samples {
  const out = new Float32Array(samplesIn(seconds));
  tones.forEach(([ratio, level], k) => {
    const hz = Math.round(ROOT_HZ * ratio * seconds) / seconds;
    const sway = Math.max(1, Math.round(sways * seconds) + (k % 3)) / seconds;
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      out[i]! += level * Math.sin(TAU * hz * t + k) * (0.8 + 0.2 * Math.sin(TAU * sway * t + k * 2));
    }
  });
  return out;
}

const noise = (seconds: number, random: () => number): Samples => made(seconds, () => random() * 2 - 1);

type Passes = "low" | "high" | "band";
/**
 * A filter whose pitch may move. Round a loop it begins as the end of the loop
 * leaves it, so the two meet.
 */
function filtered(from: Samples, passes: Passes, hz: number | ((t: number) => number), sharp = 0.7, loops = true): Samples {
  const out = new Float32Array(from.length);
  const gOf = (at: number) => Math.tan((Math.PI * Math.min(at, RATE * 0.45)) / RATE);
  const k = 1 / sharp;
  let [s1, s2] = [0, 0];
  let g = 0;
  let [a1, a2] = [0, 0];
  for (let i = loops ? -Math.min(from.length, samplesIn(0.2)) : 0; i < from.length; i++) {
    const at = i < 0 ? i + from.length : i;
    // It moves slowly, so it is looked at now and then.
    if (g === 0 || (typeof hz !== "number" && at % 32 === 0)) {
      g = gOf(typeof hz === "number" ? hz : hz(at / RATE));
      a1 = 1 / (1 + g * (g + k));
      a2 = g * a1;
    }
    const v3 = from[at]! - s2;
    const v1 = a1 * s1 + a2 * v3;
    const v2 = s2 + a2 * s1 + g * a2 * v3;
    s1 = 2 * v1 - s1;
    s2 = 2 * v2 - s2;
    if (i >= 0) out[at] = passes === "low" ? v2 : passes === "band" ? k * v1 : from[at]! - k * v1 - v2;
  }
  return out;
}

const mixed = (...parts: readonly (readonly [Samples, number])[]): Samples => {
  const out = new Float32Array(Math.max(...parts.map(([it]) => it.length)));
  for (const [it, level] of parts) for (let i = 0; i < it.length; i++) out[i]! += it[i]! * level;
  return out;
};
const shaped = (from: Samples, by: (t: number) => number): Samples => from.map((v, i) => v * by(i / RATE));
/** `what` laid into `into` from `at` seconds, going round its end where it `loops`. */
function lay(into: Samples, what: Samples, at: number, level: number, loops: boolean): void {
  const start = samplesIn(at);
  const long = loops ? what.length : Math.min(what.length, into.length - start);
  for (let i = 0; i < long; i++) into[(start + i) % into.length]! += what[i]! * level;
}
/** A slow wander from 0 to 1 that ends where it began. */
const wander = (seconds: number, turns: readonly number[], from = 0) => (t: number) => 0.5 + turns.reduce((sum, n, k) => sum + Math.sin((TAU * n * t) / seconds + from + k * 1.9), 0) / (2 * turns.length);

/** How a sound comes in and dies away: seconds to its loudest, and how fast it dies, a second, down to what it `keeps`. */
const goes = (comes: number, dies: number, keeps = 0) => (t: number) => (t < comes ? Math.sin((Math.PI / 2) * (t / comes)) : keeps + (1 - keeps) * Math.exp(-(t - comes) * dies));
const LONG = PHASES.end - PHASES.attack;
/** A held sound struck: it comes in, and goes on into its own loop. */
const begun = (held: Samples, comes: number, dies: number, keeps = 0): Samples => {
  const by = goes(comes, dies, keeps);
  return made(LONG, (t, i) => held[i % held.length]! * by(t));
};
/** A short thump or tick of noise at the front of a hit. */
const knock = (hz: number, sharp: number, dies: number, random: () => number, seconds = 0.12): Samples => shaped(filtered(noise(seconds, random), "band", hz, sharp, false), (t) => Math.exp(-t * dies));
/** One hit again and again, as fast and as hard as a hand would, round a loop: how a thing that only strikes is held. */
function rolled(hit: Samples, seconds: number, times: number, random: () => number): Samples {
  const out = new Float32Array(samplesIn(seconds));
  for (let k = 0; k < times; k++) lay(out, hit, ((k + (random() - 0.5) * 0.1 + 1) % times) * (seconds / times), 0.6 + 0.4 * random(), true);
  return out;
}

// ---- Each of them ----------------------------------------------------------------

interface Made {
  readonly struck: Samples;
  readonly held: Samples;
}
type Random = () => number;

/** What a throat lets through: how loud it is near each of its peaks. */
const throat = (peaks: readonly (readonly [hz: number, wide: number, level: number])[]) => (hz: number) => peaks.reduce((sum, [at, wide, level]) => sum + level / (1 + ((hz - at) / wide) ** 2), 0);
const AH = throat([[700, 130, 1], [1150, 150, 0.55], [2700, 260, 0.16], [3400, 320, 0.1]]);
const MM = throat([[250, 110, 1], [900, 260, 0.1], [2100, 400, 0.025]]);
const crowd = (count: number, apart: number, depth: number): Singer[] => Array.from({ length: count }, (_, k) => ({ ratio: 2 ** (((k / Math.max(1, count - 1) - 0.5) * apart) / 1200), level: 1 / Math.sqrt(count), rate: 4.6 + ((k * 0.37) % 1) * 1.4, depth }));

const sung = (count: number, apart: number, depth: number, voice: (hz: number) => number, falls: number, breath: number, random: Random): Samples => {
  const seconds = 4;
  const wave = cycle((n) => voice(n * ROOT_HZ) / n ** falls, 24, random);
  return mixed([together(wave, crowd(count, apart, depth), seconds), 1], [filtered(noise(seconds, random), "band", 1500, 0.8), breath]);
};

const BOWL: readonly Tone[] = [[1, 1, 0.9], [1.0045, 0.8, 0.9], [2.71, 0.55, 1.4], [2.722, 0.4, 1.4], [5.16, 0.22, 2.4], [5.19, 0.16, 2.6], [8.4, 0.06, 5]];
const BELL: readonly Tone[] = [[0.5, 0.35, 0.7], [1, 0.8, 1], [1.183, 0.45, 1.3], [1.506, 0.3, 1.7], [2, 0.75, 1.5], [2.514, 0.25, 2.6], [3.011, 0.28, 2.8], [4.166, 0.2, 4], [5.433, 0.12, 6], [6.796, 0.07, 9]];
const GLASS: readonly Tone[] = [[2, 1, 2.2], [2.004, 0.5, 2], [4.64, 0.35, 3.6], [8.5, 0.16, 6], [13.1, 0.06, 11]];
const KALIMBA: readonly Tone[] = [[1, 1, 2.6], [2.01, 0.12, 4], [5.42, 0.16, 11], [9.2, 0.07, 24], [14.4, 0.03, 40]];
const MARIMBA: readonly Tone[] = [[1, 1, 4.6], [3.98, 0.32, 13], [9.9, 0.12, 32], [16, 0.03, 60]];
/** A string plucked a fifth of the way along: no overtone that is still there is heard, and the high ones die first. */
const HARP: readonly Tone[] = Array.from({ length: 22 }, (_, k): Tone => [(k + 1) * Math.sqrt(1 + 0.00012 * (k + 1) ** 2), Math.abs(Math.sin(((k + 1) * Math.PI) / 5.3)) / (k + 1) ** 1.15, 1.5 + 0.55 * k]);

/** A drop's ring in water: a small tone that rises as it closes. */
const drop = (hz: number, rises: number, dies: number, seconds = 0.16): Samples => made(seconds, (t) => Math.sin(TAU * hz * (t + (rises * t * t) / 2)) * Math.exp(-dies * t) * Math.min(1, t / 0.0015));
const CHIMES = [4, 4.49, 5.04, 5.99, 6.73, 8];
/** One of a set of wind chimes. */
const chime = (k: number): Samples => struckTones([[1, 1, 3], [2.756, 0.35, 6], [5.4, 0.1, 12]], 1.4, ROOT_HZ * CHIMES[k]!);
/** A bird's call: a few quick whistles, each bent its own way. */
function call(random: Random): Samples {
  const notes = 2 + Math.floor(random() * 4);
  const out = new Float32Array(samplesIn(notes * 0.13 + 0.05));
  const [base, bend] = [2300 + random() * 1700, (random() - 0.35) * 2200];
  for (let k = 0; k < notes; k++) {
    const long = 0.05 + random() * 0.06;
    let turn = 0;
    lay(out, made(long, (t) => {
      const u = t / long;
      turn += (base + bend * u + 260 * Math.sin(TAU * 27 * t)) / RATE;
      return Math.sin(TAU * turn) * Math.sin(Math.PI * u) ** 0.8;
    }), k * 0.12, 0.6 + 0.4 * random(), false);
  }
  return out;
}
const crackle = (random: Random): Samples => knock(1400 + 4200 * random(), 1.5, 260 + 500 * random(), random, 0.03);

/** Some of a kind, each a little unlike the rest: enough that none is heard to come again. */
const several = (count: number, what: (random: Random) => Samples, random: Random): readonly Samples[] => Array.from({ length: count }, () => what(random));
/** `count` of `these`, anywhere round a loop, some near and most far. */
function strewn(seconds: number, count: number, these: readonly Samples[], random: Random): Samples {
  const out = new Float32Array(samplesIn(seconds));
  for (let k = 0; k < count; k++) lay(out, these[Math.floor(random() * these.length)]!, random() * seconds, 0.12 + 0.88 * random() ** 3, true);
  return out;
}

const MAKES: Readonly<Record<Exclude<Sound, Plain>, (random: Random) => Made>> = {
  hum: (random) => {
    const held = sung(2, 6, 0.0025, MM, 0.7, 0.02, random);
    return { held, struck: begun(held, 0.05, 1.7) };
  },
  choir: (random) => {
    const held = sung(6, 22, 0.006, AH, 0.55, 0.05, random);
    return { held, struck: begun(held, 0.07, 1.5) };
  },
  strings: (random) => {
    const wave = cycle((n) => (1 / n) * (0.6 + throat([[480, 220, 0.8], [1200, 500, 0.5], [2800, 900, 0.5]])(n * ROOT_HZ)) * Math.exp(-n / 16), 36, random);
    const held = mixed([together(wave, crowd(6, 26, 0.0035), 4), 1], [filtered(noise(4, random), "band", 2600, 0.7), 0.05]);
    return { held, struck: begun(held, 0.06, 1.6) };
  },
  organ: (random) => {
    const pipes: Readonly<Record<number, number>> = { 1: 1, 2: 0.7, 3: 0.4, 4: 0.42, 6: 0.16, 8: 0.2, 12: 0.05 };
    const wave = cycle((n) => pipes[n] ?? 0, 12, random);
    const held = mixed([together(wave, [{ ratio: 1, level: 1, rate: 0, depth: 0 }, { ratio: 1.0028, level: 0.55, rate: 0, depth: 0 }], 4), 1]);
    return { held, struck: mixed([begun(held, 0.02, 1.4), 1], [knock(1800, 1, 60, random), 0.4]) };
  },
  flute: (random) => {
    const wave = cycle((n) => [1, 0.32, 0.13, 0.05, 0.02][n - 1] ?? 0, 5, random);
    // An octave up, where a flute is.
    const held = mixed([shaped(together(wave, [{ ratio: 2, level: 1, rate: 5, depth: 0.004 }], 4), (t) => 1 + 0.12 * Math.sin(TAU * 5 * t)), 1], [filtered(noise(4, random), "band", 900, 1.2), 0.22]);
    return { held, struck: mixed([begun(held, 0.045, 1.6), 1], [knock(1500, 1.2, 28, random, 0.2), 0.7]) };
  },
  glass: () => ({ held: rubbedTones(GLASS, 4), struck: struckTones(GLASS, LONG) }),
  bowl: (random) => ({ held: rubbedTones(BOWL, 4, 0.5), struck: mixed([struckTones(BOWL, LONG), 1], [knock(600, 1, 60, random), 0.5]) }),
  bell: (random) => ({ held: rubbedTones(BELL, 4), struck: mixed([struckTones(BELL, LONG), 1], [knock(3200, 1, 120, random), 0.5]) }),
  kalimba: (random) => {
    const hit = mixed([struckTones(KALIMBA, LONG), 1], [knock(420, 1.4, 70, random), 0.8]);
    return { struck: hit, held: rolled(hit, 4, 28, random) };
  },
  marimba: (random) => {
    const hit = mixed([struckTones(MARIMBA, LONG), 1], [knock(700, 1.2, 90, random), 0.7]);
    return { struck: hit, held: rolled(hit, 4, 44, random) };
  },
  harp: (random) => {
    const hit = struckTones(HARP, LONG);
    return { struck: hit, held: rolled(hit, 4, 32, random) };
  },
  keys: () => {
    // A tine and its pickup: a tone bent by another, less as it rings, with a small bell at the front.
    const tone = (t: number, bends: number, tine: number) => Math.sin(TAU * ROOT_HZ * t + bends * Math.sin(TAU * ROOT_HZ * t)) + tine * Math.sin(TAU * ROOT_HZ * 14 * t);
    return {
      struck: made(LONG, (t) => tone(t, 0.25 + 1.5 * Math.exp(-t * 5), 0.22 * Math.exp(-t * 16)) * Math.exp(-t * 1.5) * Math.min(1, t / 0.002)),
      held: made(4, (t) => tone(t, 0.6 + 0.2 * Math.sin(TAU * t * 0.5), 0) * (0.82 + 0.18 * Math.sin(TAU * 4.5 * t))),
    };
  },
  wind: (random) => {
    const seconds = 6;
    const [gust, turn] = [wander(seconds, [1, 2, 5]), wander(seconds, [1, 3, 4], 2)];
    const air = noise(seconds, random);
    const held = mixed(
      [shaped(filtered(air, "band", (t) => 320 + 620 * gust(t), 2.4), (t) => 0.3 + 0.9 * gust(t)), 1],
      [shaped(filtered(air, "band", (t) => 900 + 900 * turn(t), 7), (t) => 0.1 + 0.5 * turn(t) ** 2), 0.5],
      [filtered(air, "low", 260), 0.5],
    );
    const puff = filtered(noise(LONG, random), "band", (t) => 380 + 1100 * Math.exp(-(((t - 0.22) / 0.3) ** 2)), 1.6, false);
    return { held, struck: shaped(puff, goes(0.16, 2.6)) };
  },
  sea: (random) => {
    const seconds = 6;
    // One wave a loop, coming in slowly and drawing back.
    const swell = (t: number) => Math.exp(2.2 * (Math.sin((TAU * t) / seconds - 0.9 + 0.5 * Math.sin((TAU * t) / seconds)) - 1));
    const water = noise(seconds, random);
    const held = mixed([shaped(filtered(water, "low", (t) => 380 + 2600 * swell(t)), (t) => 0.25 + swell(t)), 1], [shaped(filtered(water, "high", 3800), (t) => 0.05 + swell(t - 0.5) ** 2), 0.16]);
    const crash = filtered(noise(LONG, random), "low", (t) => 500 + 4200 * Math.exp(-t * 2.4), 0.7, false);
    return { held, struck: shaped(crash, goes(0.09, 2.1)) };
  },
  rain: (random) => {
    const seconds = 6;
    const patter = several(40, (r) => (r() < 0.75 ? knock(2400 + 5200 * r(), 1.2, 420, r, 0.02) : drop(900 + 2100 * r(), 2, 70, 0.06)), random);
    const held = mixed([strewn(seconds, 1100, patter, random), 1], [filtered(noise(seconds, random), "high", 2600), 0.035]);
    const splash = new Float32Array(samplesIn(LONG));
    for (let k = 0; k < 90; k++) lay(splash, patter[k % patter.length]!, (LONG - 0.1) * random() ** 2.6, 0.3 + 0.7 * random(), false);
    return { held, struck: shaped(splash, goes(0.001, 1.6)) };
  },
  water: (random) => {
    const seconds = 6;
    const bubble = (r: Random) => drop(420 + 1500 * r() ** 1.6, 2 + 7 * r(), 24 + 40 * r());
    const held = mixed([strewn(seconds, 230, several(40, bubble, random), random), 1], [filtered(noise(seconds, random), "band", 900, 0.6), 0.03]);
    const plop = new Float32Array(samplesIn(LONG));
    [[0, 480, 9, 17, 1], [0.09, 760, 6, 26, 0.5], [0.16, 1050, 6, 30, 0.35], [0.27, 640, 5, 26, 0.28], [0.41, 1320, 4, 34, 0.18]].forEach(([at, hz, rises, dies, level]) => lay(plop, drop(hz!, rises!, dies!, 0.3), at!, level!, false));
    return { held, struck: plop };
  },
  fire: (random) => {
    const seconds = 6;
    const licks = wander(seconds, [2, 5, 9]);
    const held = mixed([strewn(seconds, 150, several(40, crackle, random), random), 1.5], [shaped(filtered(noise(seconds, random), "low", 420), (t) => 0.4 + 0.8 * licks(t)), 0.75], [filtered(noise(seconds, random), "band", 1500, 0.6), 0.05]);
    const flare = shaped(filtered(noise(LONG, random), "band", (t) => 300 + 900 * Math.exp(-t * 4), 0.8, false), goes(0.05, 3.4));
    for (let k = 0; k < 26; k++) lay(flare, crackle(random), (LONG - 0.1) * random() ** 1.8, 0.3 + 0.9 * random(), false);
    return { held, struck: flare };
  },
  purr: (random) => {
    // In, and out: 25 beats a second, a little faster going out.
    const seconds = 3;
    const fur = filtered(noise(seconds, random), "band", 260, 0.8);
    const beats = (t: number) => 25 * t + 0.4 * Math.sin((TAU * t) / seconds);
    const breath = (t: number) => 0.45 + 0.55 * Math.abs(Math.sin((Math.PI * t) / seconds)) ** 0.7;
    const held = shaped(mixed([fur, 1], [filtered(fur, "high", 500), 0.6]), (t) => breath(t) * Math.exp(-6 * (beats(t) - Math.floor(beats(t)))));
    return { held, struck: begun(held, 0.03, 2) };
  },
  crickets: (random) => {
    const seconds = 6;
    // Three of them, each at its own pitch and pace: three quick pulses, and a rest.
    const chirp = (hz: number) => made(0.12, (t) => Math.sin(TAU * hz * t) * Math.sin(Math.PI * Math.min(1, ((t * 25) % 1) / 0.75)) ** 2);
    const held = new Float32Array(samplesIn(seconds));
    [[4300, 8, 1, 0], [4650, 9, 0.5, 0.21], [3900, 6, 0.32, 0.4]].forEach(([hz, times, level, from]) => {
      for (let k = 0; k < times!; k++) lay(held, chirp(hz!), (from! + (k * seconds) / times! + 0.02 * random()) % seconds, level! * (0.8 + 0.2 * random()), true);
    });
    const struck = new Float32Array(samplesIn(LONG));
    lay(struck, chirp(4300), 0, 1, false);
    lay(struck, chirp(4300), 0.24, 0.5, false);
    return { held: mixed([held, 1], [filtered(noise(seconds, random), "band", 5200, 3), 0.02]), struck };
  },
  birds: (random) => {
    const struck = new Float32Array(samplesIn(LONG));
    lay(struck, call(random), 0, 1, false);
    return { held: strewn(8, 15, several(9, call, random), random), struck };
  },
  chimes: (random) => {
    const struck = new Float32Array(samplesIn(LONG));
    [0, 0.07, 0.17, 0.26, 0.41, 0.6].forEach((at, k) => lay(struck, chime([2, 4, 0, 5, 3, 1][k]!), at, 1 - 0.12 * k, false));
    return { held: strewn(8, 34, CHIMES.map((_, k) => chime(k)), random), struck };
  },
  drum: (random) => {
    let turn = 0;
    const skin = made(LONG, (t) => {
      turn += (110 * (1 + 0.7 * Math.exp(-t * 38))) / RATE;
      return Math.sin(TAU * turn) * Math.exp(-t * 6.5) + 0.35 * Math.sin(TAU * turn * 1.59) * Math.exp(-t * 11) + 0.2 * Math.sin(TAU * turn * 2.3) * Math.exp(-t * 16);
    });
    const hit = mixed([skin, 1], [knock(1100, 0.8, 85, random), 1.1]);
    return { struck: hit, held: rolled(hit, 4, 36, random) };
  },
  wood: (random) => {
    const hit = mixed([struckTones([[4, 1, 34], [6.6, 0.6, 48], [10.4, 0.25, 80]], LONG), 1], [knock(2200, 1, 220, random), 0.8]);
    return { struck: hit, held: rolled(hit, 4, 32, random) };
  },
  shaker: (random) => {
    const seeds = filtered(noise(0.3, random), "high", 4200, 0.8, false);
    const shake = shaped(seeds, (t) => 0.3 * Math.exp(-(((t - 0.03) / 0.018) ** 2)) + Math.exp(-(((t - 0.085) / 0.02) ** 2)) + 0.25 * Math.exp(-Math.max(0, t - 0.1) * 26) * Math.min(1, Math.max(0, t - 0.08) / 0.02));
    const struck = new Float32Array(samplesIn(LONG));
    lay(struck, shake.slice(samplesIn(0.03)), 0, 1, false);
    return { struck, held: rolled(shake, 4, 32, random) };
  },
  pop: (random) => {
    let turn = 0;
    const lip = made(0.14, (t) => {
      turn += (320 + 900 * Math.min(1, t / 0.05) ** 1.5) / RATE;
      return Math.sin(TAU * turn) * Math.min(1, t / 0.002) * Math.exp(-t * 34);
    });
    const struck = new Float32Array(samplesIn(LONG));
    lay(struck, mixed([lip, 1], [knock(1800, 1, 300, random, 0.03), 0.5]), 0, 1, false);
    return { struck, held: rolled(lip, 4, 34, random) };
  },
};

// ---- As a voice plays them -------------------------------------------------------

/** `samples` as loud as `to`, by how loud `of` it is, no higher than PEAK. */
export const levelled = (samples: Samples, to: number, of = samples): Samples => {
  const by = Math.min(amplitude(to - loudnessOf([of], RATE)), PEAK / peakOf([samples]));
  return samples.map((v) => v * by);
};

/** Seconds of nothing between a sound and its loop. */
const BETWEEN = 0.05;
/** `sound` with a loop of it laid after its end, and OVER of the loop again. */
export function withLoop(sound: Samples, held: Samples): { readonly whole: Samples; readonly loop: Loop } {
  const from = sound.length + samplesIn(BETWEEN);
  const whole = new Float32Array(from + Math.round(held.length * (1 + OVER)));
  whole.set(sound);
  for (let i = from; i < whole.length; i++) whole[i] = held[(i - from) % held.length]!;
  return { whole, loop: { start: from / RATE, long: held.length / RATE } };
}

export interface Timbre {
  /** All of it: wind-up, hit and tail by PHASES, then the held loop, and OVER of it again. */
  readonly whole: Samples;
  /** From the hit on: a struck note. */
  readonly struck: Samples;
  /** The loop alone. */
  readonly held: Samples;
  readonly loop: Loop;
}

/** The five plain waves: an oscillator's, or noise (`toneSamples`, played.ts). */
export type Plain = "sine" | "triangle" | "square" | "sawtooth" | "noise";
export const isPlain = (sound: Sound): sound is Plain => !Object.hasOwn(MAKES, sound);

const kept = new Map<Sound, Timbre>();
/** Who waits for each that is still to be made. */
const waited = new Map<Exclude<Sound, Plain>, (() => void)[]>();
let making = false;
/**
 * One of the sounds if it is made; else it is made soon, one at a time between
 * frames, and `then` is told: a scene is drawn before its sounds are made.
 */
export function timbreSoon(sound: Exclude<Sound, Plain>, then?: () => void): Timbre | undefined {
  const it = kept.get(sound);
  if (it !== undefined) return it;
  const waiting = waited.get(sound);
  if (waiting === undefined) waited.set(sound, then === undefined ? [] : [then]);
  else if (then !== undefined) waiting.push(then);
  const next = () => {
    const [one] = waited;
    making = one !== undefined;
    if (one === undefined) return;
    timbreOf(one[0]);
    waited.delete(one[0]);
    for (const told of one[1]) told();
    setTimeout(next, 0);
  };
  if (!making) {
    making = true;
    setTimeout(next, 0);
  }
  return undefined;
}
/** One of the sounds that is no plain wave, made the first time it is asked for. */
export function timbreOf(sound: Exclude<Sound, Plain>): Timbre {
  let it = kept.get(sound);
  if (it === undefined) {
    const makes = MAKES[sound](drawnFrom([...sound].reduce((sum, c) => sum * 31 + c.charCodeAt(0), 7)));
    const soft = samplesIn(0.1);
    // Its end is let down, so it does not stop short.
    const struck = levelled(makes.struck.map((v, i, all) => v * Math.min(1, (all.length - 1 - i) / soft)), STRUCK, makes.struck.subarray(0, samplesIn(0.5)));
    const held = levelled(makes.held, HELD);
    const [front, end] = [samplesIn(PHASES.attack), samplesIn(PHASES.end)];
    const whole = new Float32Array(end);
    // It swells from nothing out of its own held sound, and is let go of just before the hit.
    for (let i = 0; i < front; i++) whole[i] = held[i % held.length]! * 1.2 * (i / front) ** 2 * Math.min(1, (front - i) / samplesIn(0.008));
    whole.set(struck.subarray(0, end - front), front);
    kept.set(sound, (it = { ...withLoop(whole, held), struck, held }));
  }
  return it;
}
