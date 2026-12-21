// Guards at the edges of a step: what is read in and what memory keeps is
// always a finite number (docs/architecture-audit.md, finding 2).

/**
 * An input as a step reads it: 0 if none was given, and 0 if it is not a
 * finite number, so one bad reading (a NaN from a silent clip, an empty
 * analysis) is a still input for one step rather than a value carried on.
 */
export function finiteInput(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) ? value : 0;
}

/**
 * What a memory node (`previous`, `latch`) keeps: `value` if it is finite,
 * else what it held, so a non-finite value never stays in memory.
 */
export function keepFinite(value: number, held: number): number {
  return Number.isFinite(value) ? value : held;
}
