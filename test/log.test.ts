// A log (src/core/graph.ts): what happened to several things, when, and what
// was so then. The engines are held to one another by every-node.ts; here,
// that it keeps what it says it does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { carryState, compile, createState, isSettled, renameRefs, step, type Node, type Patch } from "../src/core/index.ts";

const DT = 1 / 120;
const patch = (nodes: Record<string, Node>): Patch => ({ properties: {}, nodes, links: [] });
const happened = (more: object = {}): Node => ({ op: "log", keeps: ["x"], from: [{ when: "a", gives: { x: "at" } }, { when: "b", gives: { x: 7 } }], size: 3, lasts: 1, ...more });
const sum = (output: string, only?: string): Node => ({ op: "among", others: [], log: "log", nodes: { late: { op: "compare", a: "@ago", test: ">", b: 0.5 } }, output, ...(only === undefined ? {} : { only }) });
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test("it keeps what was so as each thing happened, and is read from the next step", () => {
  const it = patch({ log: happened(), all: sum("@x"), ages: sum("@ago") });
  const state = createState(it);
  step(it, state, { a: 1, at: 3 }, DT);
  assert.equal(state.nodes.all!.output, 0, "not on the step it happens");
  step(it, state, { b: 1, at: 100 }, DT);
  assert.equal(state.nodes.all!.output, 3, "as it was then, whatever it is now");
  near(state.nodes.ages!.output, 2 * DT);
  step(it, state, {}, DT);
  assert.equal(state.nodes.all!.output, 10);
  near(state.nodes.ages!.output, 5 * DT);
});

test("past its size the oldest goes, past its time each does, and then its patch may rest", () => {
  const it = patch({ log: happened(), all: sum("@x"), late: sum("@x", "late") });
  const state = createState(it);
  for (let k = 1; k <= 5; k++) step(it, state, { a: 1, at: k }, DT);
  step(it, state, {}, DT);
  assert.equal(state.nodes.log!.output, 3);
  assert.equal(state.nodes.all!.output, 3 + 4 + 5);
  assert.equal(state.nodes.late!.output, 0);
  assert.ok(!isSettled(state));
  for (let k = 0; k < 70; k++) step(it, state, {}, DT);
  assert.equal(state.nodes.late!.output, 12);
  for (let k = 0; k < 60; k++) step(it, state, {}, DT);
  assert.deepEqual([state.nodes.log!.output, state.nodes.all!.output], [0, 0]);
  assert.ok(isSettled(state));
});

test("its state saves as JSON, and is carried to a changed patch that has the same log", () => {
  const it = patch({ log: happened(), all: sum("@x") });
  const state = createState(it);
  step(it, state, { a: 1, at: 3 }, DT);
  const saved = JSON.parse(JSON.stringify(state)) as typeof state;
  const to = patch({ log: happened(), all: sum("@x"), more: { op: "constant", value: 1 } });
  const carried = carryState(it, state, to);
  step(it, state, { a: 1, at: 9 }, DT);
  step(it, saved, {}, DT);
  step(to, carried, {}, DT);
  assert.deepEqual([saved.nodes.all!.output, carried.nodes.all!.output], [3, 3]);
});

test("a log that lacks what it keeps, an among of no log or of both, and a name it does not keep are refused", () => {
  const refused = (nodes: Record<string, Node>, why: RegExp) => assert.throws(() => compile(patch(nodes)), why);
  refused({ log: happened({ keeps: ["x", "y"] }) }, /does not give/);
  refused({ log: happened({ size: 0 }) }, /size/);
  refused({ log: happened({ lasts: 0 }) }, /last/);
  refused({ all: sum("@x") }, /not a log/);
  refused({ log: happened(), all: { ...sum("@x"), others: [{ x: 1 }] } as Node }, /both/);
  refused({ log: happened(), all: sum("@y") }, /do not give/);
});

test("renamed, all it reads is", () => {
  const to = (ref: string) => `mine.${ref}`;
  assert.deepEqual(renameRefs(happened(), to), happened({ from: [{ when: "mine.a", gives: { x: "mine.at" } }, { when: "mine.b", gives: { x: 7 } }] }));
  assert.equal((renameRefs(sum("@x"), to) as { log: string }).log, "mine.log");
});
