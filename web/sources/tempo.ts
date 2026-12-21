// Tempo and measures, for aligning what loops record (docs/loops-plan.md,
// "Alignment"). A beat is the metronome's period; a measure is four beats;
// the grid is a sixteenth note, a quarter of a beat. Pure.

/** Beats in a measure (4/4). */
export const BEATS_PER_BAR = 4;
/** The grid loops align to, in beats: a 1/16 note. */
export const SIXTEENTH = 1 / 4;
/** Seconds between two taps of tap tempo after which the count starts again. */
export const TAP_RESET = 2;
/** How many of the latest gaps tap tempo averages. */
const TAP_GAPS = 4;

/** The sixteenth of the measure `beats` falls in, 0 to 15. */
export function sixteenthOf(beats: number): number {
  const inBar = ((beats % BEATS_PER_BAR) + BEATS_PER_BAR) % BEATS_PER_BAR;
  return Math.min(BEATS_PER_BAR / SIXTEENTH - 1, Math.floor(inBar / SIXTEENTH));
}

/** Beats a minute from a period in seconds. */
export const bpm = (period: number) => 60 / period;

/**
 * Tap tempo: the times of the taps so far (seconds), the latest last. A
 * period, once three taps have come close enough together; else none.
 */
export function tapTempo(times: readonly number[]): number | undefined {
  // Only the run of taps since the last long gap counts.
  let from = times.length - 1;
  while (from > 0 && times[from]! - times[from - 1]! <= TAP_RESET) from--;
  const run = times.slice(from).slice(-(TAP_GAPS + 1));
  if (run.length < 3) return undefined;
  return (run.at(-1)! - run[0]!) / (run.length - 1);
}

// The adaptive grid (docs/loops-plan.md, "Alignment"). Times are placed on
// lines counted in whole ticks, TICKS a beat, so every grid's lines are exact
// and nothing drifts over a long loop. Each beat of a recording chooses the
// grid that fits its taps best, the simpler grids first: a finer one only
// wins where the taps clearly need it. A tap far from every line of its
// beat's grid is left as played, so a deliberate push or lag survives.

/** Ticks in a beat: 12 holds eighths (6), sixteenths (3) and eighth triplets (4) exactly. */
export const TICKS = 12;

/** A grid a beat can choose: its lines every `step` ticks, and how much it must fit better to be chosen over the plainest. */
export interface Grid {
  readonly name: string;
  readonly step: number;
  /** In shares of the tolerance squared: 0 for the plainest. */
  readonly cost: number;
}

/** The grids, plainest first: eighths, sixteenths, eighth triplets. */
export const GRIDS: readonly Grid[] = [
  { name: "1/8", step: 6, cost: 0 },
  { name: "1/16", step: 3, cost: 0.25 },
  { name: "1/3", step: 4, cost: 0.35 },
];

/** How far, in seconds, a tap may be from a line and still be taken to mean it: about a finger's wobble. */
export const TOLERANCE = 0.06;
/** At most this share of a beat, so at a fast tempo a tap is never pulled past half a sixteenth. */
const MOST_TOLERANCE = 0.1;

/** The tolerance in beats at a period (seconds a beat). */
export const toleranceAt = (period: number) => Math.min(TOLERANCE / period, MOST_TOLERANCE);

/** The beat a time belongs to: a tap just before a beat is that beat's, early. */
const beatOf = (t: number) => Math.floor(t + 1 / 8);

/** The nearest line of `grid` to `t`, in ticks. */
const nearestTick = (t: number, grid: Grid) => Math.round((t * TICKS) / grid.step) * grid.step;

export interface Aligned {
  /** Each time where it lands: on a line (ticks ÷ TICKS), or as it was. */
  readonly times: number[];
  /** The grid each beat chose, by beat. */
  readonly grids: Map<number, string>;
}

/**
 * Align times (in beats, on the shared clock). Only those marked as `votes`
 * choose their beat's grid (a tap's start; a release follows); every time is
 * moved to its beat's grid if within `tolerance` beats of a line. `strict`
 * (the looper's rule since step 146): every vote lands on its grid's nearest
 * line however far it was; a release or a change of strength still moves only
 * when close, so a hold keeps about the length it was played.
 */
export function alignAdaptive(times: readonly number[], votes: readonly boolean[], tolerance: number, strict = false): Aligned {
  const byBeat = new Map<number, number[]>();
  times.forEach((t, i) => {
    if (!votes[i]) return;
    const beat = beatOf(t);
    byBeat.set(beat, [...(byBeat.get(beat) ?? []), t]);
  });
  const miss = tolerance * tolerance;
  const grids = new Map<number, string>();
  const chosen = new Map<number, Grid>();
  for (const [beat, taps] of byBeat) {
    let best = GRIDS[0]!;
    let bestScore = Infinity;
    for (const grid of GRIDS) {
      // Each tap costs its distance squared, or the whole tolerance if it is too far to mean a line.
      let score = grid.cost * miss;
      for (const t of taps) {
        const d = Math.abs(t - nearestTick(t, grid) / TICKS);
        // Strict, a far tap is still moved, so it counts by how far: the grid nearest it wins.
        score += d <= tolerance || strict ? d * d : miss;
      }
      if (score < bestScore - 1e-12) [best, bestScore] = [grid, score];
    }
    grids.set(beat, best.name);
    chosen.set(beat, best);
  }
  const placed = times.map((t, i) => {
    // A beat no tap chose (a release after the last tap of its beat) follows the plainest grid.
    const grid = chosen.get(beatOf(t)) ?? GRIDS[0]!;
    const tick = nearestTick(t, grid);
    return (strict && votes[i]) || Math.abs(t - tick / TICKS) <= tolerance ? tick / TICKS : t;
  });
  return { times: placed, grids };
}
