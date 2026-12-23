// What a delay node remembers: a value, each time it changed.
//
// `past` is [time, value, time, value, ...], oldest first, on the patch's own
// clock. A value that keeps still adds nothing, so a delay of something still
// holds one pair, and changes nothing more: its patch can rest.

/** Note that the value was `value` at `time`. The first noted counts as having always been. */
export function note(past: number[], time: number, value: number): void {
  if (past.length === 0 || past[past.length - 1] !== value) past.push(time, value);
}

/** What the value was at `time`, forgetting all from before it. */
export function valueAt(past: number[], time: number): number {
  let gone = 0;
  while (gone + 2 < past.length && past[gone + 2]! <= time) gone += 2;
  if (gone > 0) past.splice(0, gone);
  return past[1]!;
}

/** The end of a step at `time`, `dt` long: note `value`, and give what the next step reads, `seconds` before it. */
export function delayed(past: number[], time: number, dt: number, seconds: number, value: number): number {
  note(past, time, value);
  // Half a step over, so that adding up steps cannot round to the one before.
  return valueAt(past, time + dt * 1.5 - seconds);
}
