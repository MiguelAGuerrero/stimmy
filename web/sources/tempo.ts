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
