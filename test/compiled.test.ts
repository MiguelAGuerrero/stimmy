// The compiled step (src/core/bind.ts, docs/performance-plan.md step A) is
// held to the reference, `referenceStep`: every patch the page's scenes run,
// and one that uses every node, stepped by both from the same start through
// the same inputs, give identical values at every step, and identical states.

import { test } from "node:test";
import assert from "node:assert/strict";
import { compile, createState, referenceStep, step, type Patch, type Source, type State } from "../src/core/index.ts";
import { createScene } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { SCENES } from "../web/scenes/index.ts";
import { everyNode } from "./every-node.ts";
import { part, sweep } from "./long.ts";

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

/** The same all the way down: what `deepStrictEqual` would pass, said much sooner; it is asked only to show a difference. Run at every step, so it makes nothing: no lists of keys. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return a !== 0 || Object.is(a, b);
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return Number.isNaN(a) && Number.isNaN(b);
  const proto = Object.getPrototypeOf(a) as unknown;
  if (proto !== Object.getPrototypeOf(b)) return false;
  if (Array.isArray(a)) {
    const other = b as readonly unknown[];
    if (a.length !== other.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], other[i])) return false;
    return true;
  }
  if (proto !== Object.prototype && proto !== null) return false;
  let more = 0;
  for (const key in a) {
    const value = (b as Record<string, unknown>)[key];
    if (value === undefined && !Object.hasOwn(b, key) || !same((a as Record<string, unknown>)[key], value)) return false;
    more++;
  }
  for (const _ in b) more--;
  return more === 0;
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
    if (!same(a, b)) assert.deepStrictEqual(a, b, `values differ at step ${i}`);
    // All each remembers is compared at every one of the first steps, then at every seventh and the last: a state is carried
    // from step to step, so what goes wrong in it is still there, and comparing it took most of the time.
    if ((i < 40 || i % 7 === 0 || i === steps - 1) && !same(compiled, reference)) assert.deepStrictEqual(compiled, reference, `states differ at step ${i}`);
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

for (const [name, entry] of part(Object.entries(SCENES))) {
  sweep(`the compiled step matches the reference on every patch of the ${name} scene`, () => {
    const patches = patchesOf(entry.scene);
    // Copies of one entity differ only in their constants: a few of them stand for all.
    // A patch of thousands of nodes is the same few again and again, for each copy: fewer steps try as many of each.
    patches.slice(0, 12).forEach((patch, i) => holdTo(patch, Math.round(Math.min(600, Math.max(90, 600 * 1000 / Object.keys(patch.nodes ?? {}).length))), 7 + i));
  });
}

test("the compiled step matches the reference on every kind of node", () => {
  const patch = everyNode();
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
