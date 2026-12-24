// Even out (docs/mockups/even-out.html): imported sounds brought close to one
// another in loudness, so they feel like one set, without changing what they
// are. Each sound is measured as ears hear it, and given one gain, in dB,
// toward the middle of the set: kept with the sound and applied as it plays,
// the file never rewritten.
//
// Loudness is integrated loudness after ITU-R BS.1770 (LUFS): each channel
// K-weighted (a shelf that lifts the top, as the head does, and a high-pass
// that drops the rumble ears barely hear), its mean square taken over 400 ms
// blocks every 100 ms, the channels' squares added, and the blocks gated:
// silence (under −70 LUFS) and stretches 10 LU under the rest left out. Not
// the loudest sample, which makes a knock and a pad look equal when they are not.
//
// Pure, like the wand: samples in, numbers out.

/** The most a gain lifts a sound, in dB: a quiet sound is lifted toward the set, not remade. */
export const MOST = 12;
/** The most a gain lowers a sound, in dB: further than it lifts, as bringing a loud one down to meet the rest only takes away. */
export const LEAST = -24;
/** The most the meeting level may be under the middle, in dB: one sound whose peak allows no lift does not silence the set. */
export const REACH = 12;
/** The highest a sound's peak may be played, in dB below full scale: a gain never takes it past, so nothing clips. */
export const CEILING = -1;
/** Gains are kept to this step, in dB: finer is not heard. */
export const STEP = 0.5;
/** The loudness of a sound with nothing in it to hear: left out of the set. */
export const SILENT = -Infinity;

/** The block loudness is measured over, and how often a block starts, in seconds. */
export const BLOCK = 0.4;
const HOP = 0.1;
/** The gates: absolute (silence), and relative to the loudness of what passes it. */
export const ABSOLUTE_GATE = -70;
const RELATIVE_GATE = -10;

/** dB from a linear amplitude, and back. */
export const decibels = (amplitude: number): number => (amplitude > 0 ? 20 * Math.log10(amplitude) : -Infinity);
export const amplitude = (db: number): number => Math.pow(10, db / 20);

/** A biquad's coefficients, normalised so a0 is 1. */
interface Biquad {
  readonly b0: number;
  readonly b1: number;
  readonly b2: number;
  readonly a1: number;
  readonly a2: number;
}

/**
 * BS.1770's two K-weighting stages for any sample rate: the head's shelf and
 * the high-pass. The standard gives them at 48 kHz; these are the analog
 * prototypes it was drawn from (as libebur128 does), so 44.1 kHz and others
 * match it too.
 */
export function kWeighting(rate: number): readonly [Biquad, Biquad] {
  // The shelf: +4 dB above about 1.7 kHz.
  let K = Math.tan((Math.PI * 1681.974450955533) / rate);
  let Q = 0.7071752369554196;
  const Vh = Math.pow(10, 3.999843853973347 / 20);
  const Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const shelf: Biquad = {
    b0: (Vh + (Vb * K) / Q + K * K) / a0,
    b1: (2 * (K * K - Vh)) / a0,
    b2: (Vh - (Vb * K) / Q + K * K) / a0,
    a1: (2 * (K * K - 1)) / a0,
    a2: (1 - K / Q + K * K) / a0,
  };
  // The high-pass, at about 38 Hz.
  K = Math.tan((Math.PI * 38.13547087602444) / rate);
  Q = 0.5003270373238773;
  a0 = 1 + K / Q + K * K;
  const highPass: Biquad = { b0: 1, b1: -2, b2: 1, a1: (2 * (K * K - 1)) / a0, a2: (1 - K / Q + K * K) / a0 };
  return [shelf, highPass];
}

/** `samples` through the K-weighting, as a new array. */
export function weighted(samples: Float32Array, rate: number): Float64Array {
  const out = Float64Array.from(samples);
  for (const { b0, b1, b2, a1, a2 } of kWeighting(rate)) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < out.length; i++) {
      const x = out[i]!;
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      out[i] = y;
    }
  }
  return out;
}

/** Loudness from a mean square (K-weighted, channels added), in LUFS. */
export const lufsOf = (meanSquare: number): number => (meanSquare > 0 ? -0.691 + 10 * Math.log10(meanSquare) : -Infinity);

/**
 * The K-weighted mean square, the channels' added (BS.1770 weighs left and
 * right alike), of blocks `block` seconds long starting every `hop` seconds:
 * block `i` runs from `i * hop`. A sound shorter than a block is one block of
 * its whole length.
 */
export function blockSquares(channels: readonly Float32Array[], rate: number, block: number, hop: number): number[] {
  const length = channels[0]?.length ?? 0;
  if (length === 0) return [];
  const size = Math.min(length, Math.round(block * rate));
  const step = Math.max(1, Math.round(hop * rate));
  const squares: number[] = [];
  for (let start = 0; start + size <= length; start += step) squares.push(0);
  for (const channel of channels) {
    const k = weighted(channel, rate);
    // A running sum of squares, so each block is two lookups.
    const sums = new Float64Array(length + 1);
    for (let i = 0; i < length; i++) sums[i + 1] = sums[i]! + k[i]! * k[i]!;
    for (let b = 0; b < squares.length; b++) squares[b]! += (sums[b * step + size]! - sums[b * step]!) / size;
  }
  return squares;
}

/**
 * The integrated loudness of a sound, in LUFS, from its channels (each the
 * same length, at `rate`). A sound shorter than a block is one block of its
 * whole length, so a click is measured too. SILENT if nothing passes the gate.
 */
export function loudnessOf(channels: readonly Float32Array[], rate: number): number {
  const audible = blockSquares(channels, rate, BLOCK, HOP).filter((square) => lufsOf(square) > ABSOLUTE_GATE);
  if (audible.length === 0) return SILENT;
  const gate = lufsOf(audible.reduce((sum, square) => sum + square, 0) / audible.length) + RELATIVE_GATE;
  const kept = audible.filter((square) => lufsOf(square) > gate);
  return lufsOf(kept.reduce((sum, square) => sum + square, 0) / kept.length);
}

/** The loudest sample of any channel, from 0 to 1 (and over, for a file that clips). */
export function peakOf(channels: readonly Float32Array[]): number {
  let peak = 0;
  for (const channel of channels) for (let i = 0; i < channel.length; i++) peak = Math.max(peak, Math.abs(channel[i]!));
  return peak;
}

/** A sound as measured: its loudness in LUFS and its peak, 0 to 1. */
export interface Measure {
  readonly loudness: number;
  readonly peak: number;
}

/** The middle of the set: the median of its loudness, sounds with nothing to hear left out. Undefined with none. */
export function middleOf(measures: readonly Measure[]): number | undefined {
  const heard = measures.map((m) => m.loudness).filter(Number.isFinite).sort((a, b) => a - b);
  if (heard.length === 0) return undefined;
  const half = heard.length / 2;
  return heard.length % 2 === 1 ? heard[Math.floor(half)]! : (heard[half - 1]! + heard[half]!) / 2;
}

/**
 * The level the set meets at, in LUFS: the middle, unless a sound cannot be
 * lifted that far, its peak already near the ceiling (as most sound effects
 * come, made as loud as they go). Then it is the loudest level every sound
 * can reach, so the sounds truly match and the set plays quieter; never more
 * than REACH under the middle. Undefined with nothing to hear.
 */
export function meetingOf(measures: readonly Measure[]): number | undefined {
  const middle = middleOf(measures);
  if (middle === undefined) return undefined;
  const reach = measures.filter((m) => Number.isFinite(m.loudness)).map((m) => m.loudness + Math.min(MOST, headroomOf(m.peak)));
  return Math.max(middle - REACH, Math.min(middle, ...reach));
}

/** The most a sound may be lifted before its peak passes the ceiling, in dB, kept to the step. */
export const headroomOf = (peak: number): number => (peak > 0 ? Math.floor((CEILING - decibels(peak)) / STEP) * STEP : MOST);

/** `gain` kept to what a sound may take: from LEAST to MOST, on the step, and no higher than its headroom. */
export function fitGain(gain: number, peak: number): number {
  const stepped = Math.round(clamp(gain, LEAST, MOST) / STEP) * STEP;
  return Math.max(LEAST, Math.min(stepped, headroomOf(peak))) + 0;
}

/** What Even out suggests for one sound: its gain, and whether its peak held it under what it needed. */
export interface Suggestion {
  readonly gain: number;
  readonly held: boolean;
}

/**
 * A gain for each sound toward `middle`: from LEAST to MOST, within its headroom, on the
 * step. A sound with nothing to hear is left at 0.
 */
export function suggest(measures: readonly Measure[], middle: number): Suggestion[] {
  return measures.map(({ loudness, peak }) => {
    if (!Number.isFinite(loudness)) return { gain: 0, held: false };
    const wanted = Math.round(clamp(middle - loudness, LEAST, MOST) / STEP) * STEP;
    const gain = fitGain(wanted, peak);
    return { gain, held: gain < wanted };
  });
}

/** How far apart the loudest and quietest of `levels` are, in dB; 0 for fewer than two. */
export function spreadOf(levels: readonly number[]): number {
  const heard = levels.filter(Number.isFinite);
  return heard.length < 2 ? 0 : Math.max(...heard) - Math.min(...heard);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
