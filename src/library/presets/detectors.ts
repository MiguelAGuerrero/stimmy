// Detectors: take in values, inputs or history, give out a flag: 1 while (or
// on the step) something is true, else 0.

import type { Node, Ref } from "../../core/index.ts";

/**
 * `id`: 1 while `input` is above `threshold`, else 0. Also `id.on` and `id.off`:
 * 1 on the step the gate turns on or off.
 */
export function gate(id: string, input: Ref, threshold = 0): Record<string, Node> {
  return {
    [id]: { op: "compare", a: input, test: ">", b: threshold },
    [`${id}.previous`]: { op: "previous", x: id },
    [`${id}.on`]: { op: "compare", a: id, test: ">", b: `${id}.previous` },
    [`${id}.off`]: { op: "compare", a: id, test: "<", b: `${id}.previous` },
  };
}

/**
 * `id`: how many of the latest `size` events in the history node `from`
 * happened less than `seconds` ago. `size` should be the history's own size.
 */
export function countWithin(id: string, from: string, size: number, seconds: number): Record<string, Node> {
  const nodes: Record<string, Node> = {};
  let sum: Ref = 0;
  for (let k = 0; k < size; k++) {
    nodes[`${id}.age ${k}`] = { op: "recall", from, index: k, limit: seconds };
    nodes[`${id}.within ${k}`] = { op: "compare", a: `${id}.age ${k}`, test: "<", b: seconds };
    const next = k === size - 1 ? id : `${id}.sum ${k}`;
    nodes[next] = { op: "add", a: sum, b: `${id}.within ${k}` };
    sum = next;
  }
  return nodes;
}

/** How many taps make one bar of 4/4. */
export const BAR = 4;

/**
 * `id`: 1 while the last four events in the history `from` (which must keep at
 * least four) are evenly spaced: each of the three gaps is within `tolerance`
 * of their average, and that average beat is between `fastest` and `slowest`
 * seconds. Also `id.interval`: the average beat, in seconds.
 */
export function steadyBeat(
  id: string,
  from: string,
  { tolerance = 0.2, fastest = 0.2, slowest = 1.5 } = {},
): Record<string, Node> {
  const nodes: Record<string, Node> = {};
  const all: Ref[] = [];
  // Seconds since each of the last four events; a missing one reads as the
  // limit, which makes its gap 0 and fails the fastest check.
  for (let k = 0; k < BAR; k++) nodes[`${id}.age ${k}`] = { op: "recall", from, index: k, limit: 10 };
  let sum: Ref = 0;
  for (let k = 0; k < BAR - 1; k++) {
    nodes[`${id}.back ${k}`] = { op: "multiply", a: `${id}.age ${k}`, b: -1 };
    nodes[`${id}.gap ${k}`] = { op: "add", a: `${id}.age ${k + 1}`, b: `${id}.back ${k}` };
    nodes[`${id}.sum ${k}`] = { op: "add", a: sum, b: `${id}.gap ${k}` };
    sum = `${id}.sum ${k}`;
  }
  nodes[`${id}.interval`] = { op: "divide", a: sum, b: BAR - 1 };
  nodes[`${id}.minus`] = { op: "multiply", a: `${id}.interval`, b: -1 };
  for (let k = 0; k < BAR - 1; k++) {
    // How far this gap is from the average, as a share of it.
    nodes[`${id}.off ${k}`] = { op: "add", a: `${id}.gap ${k}`, b: `${id}.minus` };
    nodes[`${id}.share ${k}`] = { op: "divide", a: `${id}.off ${k}`, b: `${id}.interval` };
    nodes[`${id}.above ${k}`] = { op: "compare", a: `${id}.share ${k}`, test: ">", b: -tolerance };
    nodes[`${id}.below ${k}`] = { op: "compare", a: `${id}.share ${k}`, test: "<", b: tolerance };
    all.push(`${id}.above ${k}`, `${id}.below ${k}`);
  }
  nodes[`${id}.fast enough`] = { op: "compare", a: `${id}.interval`, test: "<=", b: slowest };
  nodes[`${id}.slow enough`] = { op: "compare", a: `${id}.interval`, test: ">=", b: fastest };
  nodes[`${id}.full`] = { op: "compare", a: from, test: ">=", b: BAR };
  all.push(`${id}.fast enough`, `${id}.slow enough`, `${id}.full`);
  // Every check must hold: multiply the flags together.
  let product: Ref = 1;
  all.forEach((flag, i) => {
    const next = i === all.length - 1 ? id : `${id}.all ${i}`;
    nodes[next] = { op: "multiply", a: product, b: flag };
    product = next;
  });
  return nodes;
}
