// Rhythm, built only from the core's primitives: a proof that event history
// can derive a state from a pattern of past events. Page-specific, so it lives
// here rather than in the core's presets.

import { gate, hold, ramp, wobble, type Node, type Ref } from "../src/graph.ts";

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

/**
 * `id`: a group with phases calm, excited and settle; its value is a hue
 * offset in degrees, 0 while calm.
 *
 * A detection is a tap (`tapOn`) that completes a steady bar in `taps`. It
 * moves calm (or settle) to excited, where the hue swings `depth` degrees
 * either way, one full swing every two beats of the detected tempo. Excited
 * ends `lasts` seconds after the last detection, and settle eases the hue back
 * to 0.
 *
 * Also: `id.detected` (1 on a detecting tap), `id.beat` (seconds, latched at
 * the last detection), `id.since` (seconds since it, up to `lasts`).
 */
export function excitedState(
  id: string,
  { taps, tapOn, depth = 60, lasts = 3 }: { taps: string; tapOn: Ref; depth?: number; lasts?: number },
): Record<string, Node> {
  return {
    ...steadyBeat(`${id}.rhythm`, taps),
    [`${id}.detected`]: { op: "multiply", a: tapOn, b: `${id}.rhythm` },
    [`${id}.beat`]: { op: "latch", value: `${id}.rhythm.interval`, when: `${id}.detected`, initial: 0.5 },
    [`${id}.swing`]: { op: "multiply", a: `${id}.beat`, b: 2 },
    [`${id}.since`]: { op: "age", reset: `${id}.detected`, limit: lasts },
    ...gate(`${id}.lapsed`, `${id}.since`, lasts - 1e-9),
    [id]: {
      op: "group",
      start: "calm",
      phases: {
        calm: hold(0),
        excited: wobble(0, depth, `${id}.swing`),
        settle: ramp(0, { duration: 0.4, curve: "easeOut" }),
      },
      switches: [
        { from: ["calm", "settle"], when: `${id}.detected`, to: "excited" },
        { from: "excited", when: `${id}.lapsed.on`, to: "settle" },
        { from: "settle", when: "done", to: "calm" },
      ],
    },
  };
}
