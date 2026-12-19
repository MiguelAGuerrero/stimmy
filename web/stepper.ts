// The engine's clock: a fixed step. The page steps the scene 120 times a
// second, however fast the screen draws, so a pulse comes out the same on a
// 60 Hz phone and a 120 Hz one (docs/model-review.md, point 1). Each frame
// takes as many whole steps as the time since the last one covers; the time
// left over is carried to the next frame. Only the latest step is drawn.

/** Engine steps a second. Divides 60 and 120 Hz screens exactly. */
export const RATE = 120;
/** The length of one step, in seconds. */
export const STEP = 1 / RATE;
/** The most steps one frame takes, so a tab shown again does not run a long catch-up: 0.1 s. */
export const MOST_STEPS = 12;

/**
 * How many steps `elapsed` seconds cover, with `carry` seconds left over from
 * before, and what is left over now. Past `most` steps the rest is dropped.
 */
export function stepsFor(carry: number, elapsed: number, step = STEP, most = MOST_STEPS): { steps: number; carry: number } {
  const total = carry + Math.max(0, elapsed);
  // A hair over, so 1/60 s is two steps of 1/120 s and not one and a remainder.
  const steps = Math.floor(total / step + 1e-6);
  if (steps > most) return { steps: most, carry: 0 };
  return { steps, carry: Math.max(0, total - steps * step) };
}
