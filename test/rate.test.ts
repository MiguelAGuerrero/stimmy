import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, type Patch } from "../src/link.ts";
import { limitRate } from "../src/presets/index.ts";
import { createState, isSettled, step } from "../src/step.ts";

const near = (actual: number | undefined, expected: number) =>
  assert.ok(actual !== undefined && Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

/** `glow` follows `loudness` through a limitRate node, with no rate limit on the property. */
const limited: Patch = {
  properties: { glow: { rest: 0 } },
  nodes: limitRate("slow", "loudness", 2),
  links: [{ from: "slow", to: "glow", scale: 1 }],
};

test("limitRate slides toward a jump at its rate, then holds and settles", () => {
  const state = createState(limited);
  const values: number[] = [];
  for (let i = 0; i < 7; i++) values.push(step(limited, state, { loudness: 1 }, 0.1).glow!);
  [0.2, 0.4, 0.6, 0.8, 1, 1, 1].forEach((expected, i) => near(values[i], expected));
  assert.ok(isSettled(state));
  step(limited, state, { loudness: 0 }, 0.1);
  assert.ok(!isSettled(state), "sliding back down");
});

test("limitRate gives the same values as a property's maximum rate", () => {
  const property: Patch = {
    properties: { glow: { rest: 0, maxRate: 2 } },
    links: [{ from: "loudness", to: "glow", scale: 1 }],
  };
  const a = createState(property);
  const b = createState(limited);
  const script: [number, number][] = [[1, 0.1], [1, 0.03], [0.2, 0.25], [0.9, 0.016], [0.9, 0.5], [0, 0.07], [0, 1]];
  for (const [loudness, dt] of script) {
    near(step(limited, b, { loudness }, dt).glow, step(property, a, { loudness }, dt).glow!);
    // Never settled before the property; at most one step after, because the
    // loop's `previous` changes on the step it arrives.
    if (isSettled(b)) assert.ok(isSettled(a), `settled early at loudness ${loudness}, dt ${dt}`);
    if (isSettled(a) && !isSettled(b)) {
      step(limited, b, { loudness }, dt);
      step(property, a, { loudness }, dt);
      assert.ok(isSettled(b), `settled one step later at loudness ${loudness}, dt ${dt}`);
    }
  }
});

test("limitRate does not depend on the step length", () => {
  const once = createState(limited);
  step(limited, once, { loudness: 1 }, 0.25);
  const many = createState(limited);
  for (let i = 0; i < 10; i++) step(limited, many, { loudness: 1 }, 0.025);
  near(once.values.glow, 0.5);
  near(many.values.glow, 0.5);
});

test("resolve reads where limitRate is heading", () => {
  near(resolve(limited, { loudness: 0.7 }).glow, 0.7);
});

test("limitRate can hold back one link and not another", () => {
  const patch: Patch = {
    properties: { radius: { rest: 1 } },
    nodes: limitRate("pulse.slow", "pulse", 1),
    links: [{ from: "pulse.slow", to: "radius", scale: 1 }, { from: "loudness", to: "radius", scale: 1 }],
  };
  const state = createState(patch);
  near(step(patch, state, { pulse: 1, loudness: 1 }, 0.1).radius, 1 + 0.1 + 1);
});

test("limitRate starts at its initial value", () => {
  const patch: Patch = { properties: { out: { rest: 0 } }, nodes: limitRate("r", "x", 1, 5), links: [{ from: "r", to: "out", scale: 1 }] };
  near(step(patch, createState(patch), { x: 5 }, 0.1).out, 5);
});

test("limitRate needs a rate above 0", () => {
  assert.throws(() => limitRate("r", "x", 0), /rate above 0/);
  assert.throws(() => limitRate("r", "x", -1), /rate above 0/);
});
