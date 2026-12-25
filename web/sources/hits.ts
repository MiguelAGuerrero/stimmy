/**
 * Hits found in a sound by how its spectrum changes, not by how loud it gets: a quiet hat over a
 * bass, a pluck no louder than its pad and a new note in a held line all begin something, and
 * none makes the whole louder. After Böck, Krebs and Schedl (2012) and SuperFlux (Böck and
 * Widmer, 2013): the sound in bands every 10 ms on a log scale, how much each band grew over the
 * largest of its neighbours two frames back, and the peaks of that sum.
 * See docs/voice-blend-plan.md.
 */

/** Seconds between two looks at the sound. */
export const HIT_HOP = 0.01;
const SIZE = 1024;

export interface Hit {
  /** When it begins, in seconds. */
  readonly at: number;
  /** How sharply the spectrum changed, 0 to 1 of the sharpest in the sound. */
  readonly strength: number;
}

export interface HitSettings {
  /** How far over what came before a peak must stand, as a share of the sharpest. */
  readonly share: number;
  /** The least seconds between two hits; of two closer, the sharper is kept. */
  readonly apart: number;
}
export const HITS: HitSettings = { share: 0.12, apart: 0.03 };

export function transform(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const r = re[i]!, m = im[i]!;
      re[i] = re[j]!; im[i] = im[j]!;
      re[j] = r; im[j] = m;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(angle * k), s = Math.sin(angle * k), a = i + k, b = a + len / 2;
        const xr = re[b]! * c - im[b]! * s, xi = re[b]! * s + im[b]! * c;
        re[b] = re[a]! - xr; im[b] = im[a]! - xi;
        re[a] = re[a]! + xr; im[a] = im[a]! + xi;
      }
    }
  }
}

/** The sound in quarter-octave bands from 40 Hz, a frame every hop, each on a log scale. */
function bands(samples: ArrayLike<number>, rate: number): Float64Array[] {
  const edges: number[] = [];
  for (let f = 40; f < rate / 2; f *= 2 ** 0.25) edges.push(f);
  const bandOf = new Int16Array(SIZE / 2).fill(-1);
  for (let k = 1, j = 0; k < SIZE / 2; k++) {
    const f = (k * rate) / SIZE;
    while (j < edges.length && edges[j]! <= f) j++;
    bandOf[k] = j - 1 < edges.length - 1 ? j - 1 : -1;
  }
  const window = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  const hop = Math.max(1, Math.round(rate * HIT_HOP));
  const frames: Float64Array[] = [];
  for (let at = -SIZE / 2; at + SIZE / 2 < samples.length; at += hop) {
    const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
    for (let i = 0; i < SIZE; i++) re[i] = (samples[at + i] ?? 0) * window[i]!;
    transform(re, im);
    const frame = new Float64Array(Math.max(0, edges.length - 1));
    for (let k = 1; k < SIZE / 2; k++) {
      const j = bandOf[k]!;
      if (j >= 0) frame[j] = frame[j]! + Math.hypot(re[k]!, im[k]!);
    }
    frames.push(frame.map((v) => Math.log(1 + 20 * v)));
  }
  return frames;
}

/** How much the spectrum grew at each frame: the curve whose peaks are hits. */
export function changeCurve(samples: ArrayLike<number>, rate: number): number[] {
  const frames = bands(samples, rate);
  return frames.map((frame, n) => {
    const past = frames[n - 2] ?? frames[n - 1];
    let sum = 0;
    for (let j = 0; j < frame.length; j++) {
      sum += past === undefined ? frame[j]! : Math.max(0, frame[j]! - Math.max(past[j - 1] ?? 0, past[j]!, past[j + 1] ?? 0));
    }
    return sum;
  });
}

/** The hits of a change curve: its peaks that stand over the middle of what came just before. */
export function hitsIn(curve: readonly number[], settings: HitSettings = HITS): Hit[] {
  let top = 0;
  for (let n = 1; n < curve.length; n++) top = Math.max(top, curve[n]!);
  if (top <= 0) return [];
  const over = Math.max(0.8, settings.share * top);
  const apart = Math.max(1, Math.round(settings.apart / HIT_HOP));
  const found: { n: number; value: number }[] = [];
  for (let n = 0; n < curve.length - 3; n++) {
    const value = curve[n]!;
    let peak = true;
    for (let m = Math.max(0, n - 3); m < Math.min(curve.length, n + 4) && peak; m++) peak = curve[m]! <= value;
    if (!peak) continue;
    const before = curve.slice(Math.max(0, n - 10), n).sort((a, b) => a - b);
    if (value < (before.length > 0 ? before[before.length >> 1]! : 0) + over) continue;
    const last = found[found.length - 1];
    if (last !== undefined && n - last.n < apart) {
      if (value > last.value) found[found.length - 1] = { n, value };
    } else found.push({ n, value });
  }
  return found.map(({ n, value }) => ({ at: n * HIT_HOP, strength: Math.min(1, value / top) }));
}

/** Every hit in a sound. */
export function findHits(samples: ArrayLike<number>, rate: number, settings: HitSettings = HITS): Hit[] {
  return hitsIn(changeCurve(samples, rate), settings);
}

/**
 * How like noise a sound is, from 0 (a pure tone) to about 0.56 (white noise): how flat its
 * spectrum is between 100 Hz and 8 kHz, the loud stretches counting for more.
 */
export function flatness(samples: ArrayLike<number>, rate: number): number {
  const [low, high] = [Math.max(1, Math.ceil((100 * SIZE) / rate)), Math.min(SIZE / 2 - 1, Math.floor((8000 * SIZE) / rate))];
  const window = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  let [sum, weight] = [0, 0];
  for (let at = 0; at + SIZE <= samples.length || at === 0; at += SIZE / 2) {
    const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
    for (let i = 0; i < SIZE; i++) re[i] = (samples[at + i] ?? 0) * window[i]!;
    transform(re, im);
    let [logs, mean] = [0, 0];
    for (let k = low; k <= high; k++) {
      const power = re[k]! * re[k]! + im[k]! * im[k]!;
      logs += Math.log(power + 1e-12);
      mean += power;
    }
    const n = high - low + 1;
    mean /= n;
    if (mean > 1e-9) {
      sum += mean * (Math.exp(logs / n) / mean);
      weight += mean;
    }
  }
  return weight > 0 ? sum / weight : 0;
}
