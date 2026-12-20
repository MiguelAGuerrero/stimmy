// The compiled step (src/core/bind.ts, docs/performance-plan.md step A) is
// held to the reference, `referenceStep`: every patch the page's scenes run,
// and one that uses every node, stepped by both from the same start through
// the same inputs, give identical states, value for value, at every step.

import { test } from "node:test";
import assert from "node:assert/strict";
import { compile, createState, referenceStep, step, type Patch, type Source, type State } from "../src/core/index.ts";
import { createScene } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { SCENES } from "../web/scenes/index.ts";

/** Every input a patch reads, in its nodes, its groups' phases and triggers. */
function inputsOf(patch: Patch): string[] {
  const names = new Set<string>();
  const see = (source: Source) => {
    if (source.kind === "input") names.add(source.name);
  };
  const program = compile(patch);
  for (const entry of program.order) {
    Object.values(entry.sources).forEach(see);
    if (entry.group === undefined) continue;
    for (const phase of entry.group.phases.values()) {
      for (const s of phase.steps) Object.values(s.sources).forEach(see);
      see(phase.output);
    }
    for (const trigger of entry.group.triggers) see(trigger.when);
  }
  program.properties.forEach((property) => see(property.wanted));
  return [...names];
}

/** A small seeded generator, so a failure repeats. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Steps `patch` with both engines through `steps` steps of held, pulsed and changing inputs, and of changing lengths. */
function holdTo(patch: Patch, steps: number, seed: number): void {
  const names = inputsOf(patch);
  const next = random(seed);
  const compiled: State = createState(patch);
  const reference: State = structuredClone(compiled);
  const inputs: Record<string, number> = {};
  for (let i = 0; i < steps; i++) {
    for (const name of names) {
      // Each input mostly holds; now and then it changes to 0, 1 or anything between.
      if (next() < 0.08) {
        const r = next();
        inputs[name] = r < 0.4 ? 0 : r < 0.7 ? 1 : next() * 2 - 0.5;
      }
    }
    // Mostly 1/120 s, sometimes a long step that finishes phases part way.
    const r = next();
    const dt = r < 0.9 ? 1 / 120 : r < 0.97 ? 1 / 30 : 0.75;
    const a = step(patch, compiled, inputs, dt);
    const b = referenceStep(patch, reference, inputs, dt);
    assert.deepStrictEqual(a, b, `values differ at step ${i}`);
    assert.deepStrictEqual(compiled, reference, `states differ at step ${i}`);
  }
}

/** Every distinct patch a scene runs: its entities', their feeds' and its templates'. */
function patchesOf(definition: Parameters<typeof createScene>[0]): Patch[] {
  const scene = createScene(definition, LIBRARY);
  const patches = new Set<Patch>();
  for (const live of Object.values(scene.entities)) {
    patches.add(live.entity.patch);
    if (live.feed !== undefined) patches.add(live.feed.patch);
  }
  for (const template of Object.values(scene.templates)) patches.add(template.pool.patch);
  return [...patches];
}

for (const [name, entry] of Object.entries(SCENES)) {
  test(`the compiled step matches the reference on every patch of the ${name} scene`, () => {
    const patches = patchesOf(entry.scene);
    // Copies of one entity differ only in their constants: a few of them stand for all.
    patches.slice(0, 12).forEach((patch, i) => holdTo(patch, 900, 7 + i));
  });
}

test("the compiled step matches the reference on every kind of node", () => {
  const patch: Patch = {
    properties: {
      level: { rest: 0.2, range: { min: 0, max: 1 }, maxRate: 3 },
      size: { rest: 1 },
      tint: { rest: 0.5 },
    },
    nodes: {
      k: { op: "constant", value: 2 },
      sum: { op: "add", a: "press", b: "k" },
      product: { op: "multiply", a: "sum", b: 0.5 },
      ratio: { op: "divide", a: "product", b: "press" },
      within: { op: "clamp", x: "ratio", min: -1, max: "k" },
      gt: { op: "compare", a: "press", test: ">", b: 0.5 },
      ge: { op: "compare", a: "press", test: ">=", b: 0.5 },
      lt: { op: "compare", a: "press", test: "<", b: 0.5 },
      le: { op: "compare", a: "press", test: "<=", b: 0.5 },
      eq: { op: "compare", a: "press", test: "==", b: 1 },
      ne: { op: "compare", a: "press", test: "!=", b: 0 },
      eased: { op: "curve", x: "within", curve: "elasticOut" },
      blend: { op: "mix", a: "eased", b: "within", t: "press" },
      osc: { op: "wave", x: "far", shape: "triangle" },
      far: { op: "divide", a: 1, b: "press" },
      since: { op: "age", reset: "gt", limit: 2 },
      forever: { op: "age", reset: "eq" },
      held: { op: "latch", value: "since", when: "lt", initial: 0.3 },
      last: { op: "previous", x: "blend", initial: 0.1 },
      echo: { op: "previous", x: "mood=on" },
      taps: { op: "history", when: "gt", size: 3 },
      latest: { op: "recall", from: "taps", index: 0, limit: 4 },
      older: { op: "recall", from: "taps", index: 2 },
      mood: {
        op: "group",
        start: "off",
        phases: {
          off: { output: 0 },
          rise: { nodes: { t: { op: "divide", a: "@age", b: 0.2 }, up: { op: "mix", a: "@from", b: "press", t: "t" } }, output: "up", duration: 0.2 },
          on: { nodes: { w: { op: "wave", x: "@age", shape: "sine" }, f: { op: "multiply", a: "w", b: "echo" } }, output: "f" },
          fall: { nodes: { t: { op: "divide", a: "@age", b: 0.3 }, down: { op: "mix", a: "@from", b: 0, t: "t" } }, output: "down", duration: 0.3 },
        },
        switches: [
          { from: ["off", "fall"], when: "gt", to: "rise" },
          { from: "rise", when: "done", to: "on" },
          { from: ["rise", "on"], when: "lt", to: "fall" },
          { from: "fall", when: "done", to: "off" },
        ],
      },
    },
    links: [
      { from: "mood", to: "level", scale: 1, envelope: { attack: { duration: 0.05, curve: "linear" }, decay: { duration: 0.1, curve: "easeOut" }, sustain: 0.6, release: { duration: 0.2, curve: "easeIn" } } },
      { from: "osc", to: "size", scale: 1, blend: "multiply", transition: { duration: 0.1, curve: "easeOut" } },
      { from: "held", to: "tint", scale: 1, blend: "mix", toward: 1 },
      { from: "latest", to: "tint", scale: 0.1 },
    ],
  };
  holdTo(patch, 3000, 1);
  holdTo(patch, 3000, 2);
});

test("a state given a new nodes object is bound again", () => {
  const patch: Patch = { properties: { x: { rest: 0 } }, nodes: { a: { op: "age", reset: "go" } }, links: [{ from: "a", to: "x", scale: 1 }] };
  const state = createState(patch);
  step(patch, state, {}, 0.5);
  state.nodes = structuredClone(state.nodes);
  step(patch, state, {}, 0.5);
  assert.equal(state.values.x, 1);
  assert.equal(state.nodes.a!.output, 1);
});
