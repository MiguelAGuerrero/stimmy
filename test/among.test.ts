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
