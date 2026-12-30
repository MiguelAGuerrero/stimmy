// What a log node remembers: each thing that happened, when, and what was so
// of it then, on the patch's own clock.
//
// `kept` is [time, value, value ..., time, value ...], oldest first, as many
// values a time as the log `keeps` names. A plain list of numbers, so a state
// still saves as JSON.

import type { LogNode } from "./graph.ts";

/** How many numbers one happening takes. */
export const strideOf = (node: LogNode): number => 1 + node.keeps.length;

/**
 * The end of a step at `time`, `dt` long: take in what happened, `read(k, 0)`
 * whether the `k`th of the log's sources did and `read(k, f)` the `f`th it
 * keeps, and forget what is past its time or its room. Gives how many it holds.
 */
export function logged(kept: number[], node: LogNode, time: number, dt: number, read: (k: number, field: number) => number): number {
  const stride = strideOf(node);
  let gone = 0;
  while (gone < kept.length && time - kept[gone]! > node.lasts) gone += stride;
  for (let k = 0; k < node.from.length; k++) {
    if (read(k, 0) === 0) continue;
    // At the start of the step, as a history counts.
    kept.push(time - dt);
    for (let f = 1; f < stride; f++) {
      const value = read(k, f);
      kept.push(Number.isFinite(value) ? value : 0);
    }
  }
  gone = Math.max(gone, kept.length - node.size * stride);
  if (gone > 0) kept.splice(0, gone);
  return kept.length / stride;
}
