// What a sound is like as it is heard: the signal a scene's rules may go by, so
// that another sound makes another picture (docs/heard-plan.md). A sound's marks
// say when something happens in it; this says what it is, read from its audio:
//
//   loud    0 to 1, of the loudest it gets
//   high    0 (a deep kick) to 1 (a hat, a glint): where the middle of its
//           spectrum is, as an ear spaces pitches
//   rough   0 (a pure tone) to 1 (noise): how full its spectrum is, between its lines
//
// It says nothing of what any of that looks like: that is the scene's to say.
//
// It is worked out where the sound has got to and not before, a look every
// 10 ms, kept; and each look is of what comes next, so that a hit is known for
// what it is on the step it lands rather than after.

import { transform } from "./hits.ts";

export interface Heard {
  readonly loud: number;
  readonly high: number;
  readonly rough: number;
}
export interface Ear {
  /** What is heard `at` seconds into the sound. */
  at(seconds: number): Heard;
}

const HOP = 0.01;
/** How much sound a look takes in: enough to tell a kick's pitch from what is under it. */
const LOOK = 0.046;
/** What is lowest and highest, in hertz. */
const LOWEST = 70;
const HIGHEST = 7000;
/** How much of what it covers a sound fills: a tone or a chord at most, and noise. Fewer lines than these cover no less. */
const TONE = 0.25;
const NOISE = 0.7;
const NARROW = 24;
export const SILENT: Heard = { loud: 0, high: 0, rough: 0 };
const within = (v: number) => Math.min(1, Math.max(0, v));

/** An ear for `samples`, recorded at `rate` a second. */
export function createEar(samples: ArrayLike<number>, rate: number): Ear {
  const size = 2 ** Math.round(Math.log2(rate * LOOK));
  const window = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  const kept = new Map<number, Heard>();
  let loudest: number | undefined;
  /** How loud it is over the look that begins at `from`. */
  const level = (from: number) => {
    let sum = 0;
    for (let i = Math.max(0, from); i < Math.min(from + size, samples.length); i++) sum += samples[i]! * samples[i]!;
    return Math.sqrt(sum / size);
  };
  const look = (hop: number): Heard => {
    if (loudest === undefined) {
      loudest = 0;
      for (let from = 0; from < samples.length; from += size / 2) loudest = Math.max(loudest, level(from));
    }
    const from = Math.round(hop * HOP * rate);
    const now = level(from);
    if (loudest === 0 || now < 1e-5) return SILENT;
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    for (let i = 0; i < size; i++) re[i] = (samples[from + i] ?? 0) * window[i]!;
    transform(re, im);
    const last = Math.min(size / 2 - 1, Math.floor((12000 * size) / rate));
    let all = 0;
    const strength = new Float64Array(last + 1);
    for (let k = 1; k <= last; k++) all += strength[k] = Math.hypot(re[k]!, im[k]!);
    /** Where a share of all there is lies below. */
    const below = (share: number) => {
      let [sum, k] = [0, 0];
      while (k < last && (sum += strength[++k]!) < all * share);
      return k;
    };
    const [from10, middle, to90] = [below(0.1), below(0.5), below(0.9)];
    const high = within(Math.log((middle * rate) / size / LOWEST) / Math.log(HIGHEST / LOWEST));
    // A tone is a few lines with nothing between; noise fills all it covers.
    let [sum, squares] = [0, 0];
    for (let k = from10; k <= to90; k++) {
      sum += strength[k]!;
      squares += strength[k]! ** 2;
    }
    const filled = (sum * sum) / squares / Math.max(to90 - from10 + 1, NARROW);
    return { loud: within(now / loudest), high, rough: within((filled - TONE) / (NOISE - TONE)) };
  };
  return {
    at(seconds) {
      const hop = Math.max(0, Math.round(seconds / HOP));
      let heard = kept.get(hop);
      if (heard === undefined) kept.set(hop, (heard = look(hop)));
      return heard;
    },
  };
}

/** One sound that is playing, this step. */
export interface Sounding extends Heard {
  /** How strongly a hit in it lands, 0 if none does. */
  readonly lands: number;
}
export interface Listening {
  readonly lands: number;
  readonly heard: Heard;
}

/**
 * All that sounds, told as one: a value each step, whatever plays together. A
 * step on which a hit lands tells of the sound it is in, whatever else is
 * louder; between hits it is what is heard most. Hits that land together are
 * told one after another, a step apart, the strongest first.
 */
export function createListener(): (playing: readonly Sounding[]) => Listening {
  let waiting: Sounding[] = [];
  return (playing) => {
    const landed = playing.filter(({ lands }) => lands > 0).sort((a, b) => b.lands - a.lands);
    waiting = [...waiting, ...landed].slice(0, MOST);
    const next = waiting.shift();
    if (next !== undefined) return { lands: next.lands, heard: next };
    const all = playing.reduce((sum, { loud }) => sum + loud, 0);
    if (all <= 0) return { lands: 0, heard: SILENT };
    const share = (of: "high" | "rough") => playing.reduce((sum, one) => sum + one[of] * one.loud, 0) / all;
    return { lands: 0, heard: { loud: Math.max(...playing.map(({ loud }) => loud)), high: share("high"), rough: share("rough") } };
  };
}
/** At most this many hits wait to be told of. */
const MOST = 6;
