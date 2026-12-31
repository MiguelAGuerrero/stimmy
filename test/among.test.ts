// Among (src/core/graph.ts): what one thing has to do with several others,
// added up. The engines are held to one another by every-node.ts; here, that
// it is what the same formula written out pair by pair comes to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compile, createState, renameRefs, step, type Node, type Patch } from "../src/core/index.ts";

const patch = (nodes: Record<string, Node>): Patch => ({ properties: {}, nodes, links: [] });
const once = (nodes: Record<string, Node>, inputs = {}) => {
  const it = patch(nodes);
  const state = createState(it);
  step(it, state, inputs, 1 / 120);
  return state;
};
const places = [{ x: "ax", r: 1 }, { x: 4, r: 2 }, { x: 9, r: 3 }];
const pull = (self: number | undefined, me: number | string): Node => ({
  op: "among", others: places, ...(self === undefined ? {} : { self }),
  nodes: { back: { op: "multiply", a: me, b: -1 }, off: { op: "add", a: "@x", b: "back" }, by: { op: "multiply", a: "off", b: "@r" } },
  output: "by",
});

test("it adds up a formula of each other, and passes over the one asking", () => {
  const state = once({ all: pull(undefined, 1), rest: pull(1, 4) }, { ax: 2 });
  assert.equal(state.nodes.all!.output, (2 - 1) * 1 + (4 - 1) * 2 + (9 - 1) * 3);
  assert.equal(state.nodes.rest!.output, (2 - 4) * 1 + (9 - 4) * 3);
});

test("with no others it is 0", () => {
  assert.equal(once({ none: { op: "among", others: [], nodes: {}, output: "@x" } }).nodes.none!.output, 0);
});

test("what it reads runs before it, and its own nodes keep their names when it is renamed", () => {
  const order = compile(patch({ felt: pull(0, "me"), me: { op: "add", a: "ax", b: 1 } })).order.map(({ id }) => id);
  assert.ok(order.indexOf("me") < order.indexOf("felt"));
  const renamed = renameRefs(pull(0, "me"), (ref) => `mine.${ref}`);
  assert.ok(renamed.op === "among");
  assert.deepEqual(renamed.others[0], { x: "mine.ax", r: 1 });
  assert.deepEqual(renamed.nodes.back, { op: "multiply", a: "mine.me", b: -1 });
  assert.deepEqual(renamed.nodes.off, { op: "add", a: "@x", b: "back" });
});

test("others that differ, a name none gives, a memory inside and a loop are refused", () => {
  const refused = (node: Partial<Extract<Node, { op: "among" }>>, why: RegExp) => assert.throws(() => compile(patch({ felt: { op: "among", others: [{ x: 1 }, { x: 2 }], nodes: {}, output: "@x", ...node } })), why);
  refused({ others: [{ x: 1 }, { y: 2 }] }, /does not give/);
  refused({ output: "@y" }, /do not give/);
  refused({ nodes: { was: { op: "previous", x: "@x" } } }, /memoryless/);
  refused({ nodes: { a: { op: "add", a: "b", b: 0 }, b: { op: "add", a: "a", b: 0 } } }, /loop/);
});

test("the most, the least, and only some: those passed over are none, and with none left it is 0", () => {
  const over = (at: number, fold?: "most" | "least"): Node => ({
    op: "among", others: [{ x: 5 }, { x: -3 }, { x: 8 }, { x: 1 }], self: 2,
    nodes: { less: { op: "multiply", a: "@x", b: -1 }, is: { op: "compare", a: "@x", test: ">", b: at } },
    output: "less", only: "is", ...(fold === undefined ? {} : { fold }),
  });
  const state = once({ all: over(-9), most: over(-9, "most"), least: over(-9, "least"), some: over(0), someMost: over(0, "most"), none: over(6), noneLeast: over(6, "least") });
  assert.deepEqual(Object.values(state.nodes).map(({ output }) => output), [-3, 3, -5, -6, -1, 0, 0]);
});

test("the one at a place, and no other: none where there is no such", () => {
  const kth = (at: number | string): Node => ({ op: "among", others: [{ x: 5 }, { x: -3 }, { x: 8 }], nodes: { more: { op: "add", a: "@x", b: 1 } }, output: "more", at });
  const state = once({ first: kth(0), last: kth("which"), before: kth(-1), past: kth(3) }, { which: 2.0000001 });
  assert.deepEqual(Object.values(state.nodes).map(({ output }) => output), [6, 9, 0, 0]);
  assert.throws(() => compile(patch({ felt: kth("@x") })), /at a place/);
});
