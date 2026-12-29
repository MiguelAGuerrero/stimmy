// One Layout view (docs/mockups/one-layout-view.html): one thing laid out in copies, and taken back to one.

import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY } from "../src/library/index.ts";
import { expandRepeats, isCurve, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";
import { curveOf, heldAlone, laidOut, notLaidOut, pruned, takenOffAt, unplaced } from "../web/ui/compose.ts";

const made = (arrangements: Record<string, unknown>, racks?: unknown): EntityDefinition =>
  ({ components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements, ...(racks === undefined ? {} : { racks }) }) as unknown as EntityDefinition;
const pulse = (to: string) => ({ pulse: { behaviour: "pulse", on: to.split(".")[0], moves: [{ from: "amount", to, amount: 20 }], in: { trigger: "hit" } } });
const movesOf = (definition: EntityDefinition) => (definition.racks!.pulse as unknown as { moves: { to: string }[] }).moves.map(({ to }) => to);

test("a shape laid out keeps the motion that moves it, on every copy, and has it back by itself", () => {
  const one = made({ circle: { use: "circle", knobs: { size: 60 }, path: { x: 30 } } }, pulse("circle.radius"));
  const ring = laidOut(one, "circle", [], "ring", LIBRARY);
  assert.deepEqual(movesOf(ring), ["circle › circle (each).radius"]);
  assert.equal(ring.arrangements!.circle!.path!.x, 30);
  const { definition: kept } = pruned(ring, ["pulse"], LIBRARY);
  assert.deepEqual(movesOf(kept), ["circle › circle (each).radius"]);
  expandRepeats(kept, LIBRARY);

  const back = notLaidOut(ring, "circle", [], LIBRARY);
  assert.deepEqual(back.arrangements, one.arrangements);
  assert.deepEqual(movesOf(pruned(back, ["pulse"], LIBRARY).definition), ["circle.radius"]);
});

test("a motion on the layout's own numbers goes with the layout, one on its place stays", () => {
  const ring = (to: string) => made({ circle: { count: 6, steps: [{ use: "ring" }], each: { circle: { use: "circle" } }, path: { strokeWidth: 4, x: 10 } } }, pulse(to));
  const after = (to: string) => pruned(notLaidOut(ring(to), "circle", [], LIBRARY), ["pulse"], LIBRARY).definition;
  assert.equal(after("circle (path).ring.radius").racks?.pulse, undefined);
  assert.deepEqual(movesOf(after("circle (path).x")), ["circle.x"]);
  assert.deepEqual(after("circle (path).x").arrangements!.circle!.path, { x: 10 });
});

test("a shape in a group is laid out where it is, and back", () => {
  const group = made({ group: { count: 1, steps: [], each: { circle: { use: "circle", knobs: { size: 60 } }, star: { use: "star" } } } }, pulse("group › circle (each).radius"));
  const ring = laidOut(group, "group", ["circle"], "ring", LIBRARY);
  assert.deepEqual(movesOf(ring), ["group › circle › circle (each).radius"]);
  const back = notLaidOut(ring, "group", ["circle"], LIBRARY);
  assert.deepEqual(back.arrangements, group.arrangements);
  assert.deepEqual(movesOf(back), ["group › circle (each).radius"]);
});

test("a slot laid out is still held by the copies that held it", () => {
  const row = made({ row: { count: 2, steps: [{ use: "row" }], each: { petal: { use: "petal", fit: "fit", where: "i == 0" } } } });
  const held = (laidOut(row, "row", ["petal"], "ring", LIBRARY).arrangements!.row as unknown as { each: { petal: { where: string; fit: string; each: { petal: object } } } }).each.petal;
  assert.equal(held.where, "i == 0");
  assert.equal(held.fit, "fit");
  assert.deepEqual(Object.keys(held.each.petal).includes("where"), false);
});

test("only one thing the same on every copy can be by itself; several are a group", () => {
  const ring = { count: 6, steps: [{ use: "ring" }, { use: "face out" }, { use: "colour" }], each: { a: { use: "circle" }, b: { use: "star" } }, path: { x: 5, along: 0.2 } } as unknown as ArrangementRoot;
  assert.equal(heldAlone(ring), undefined);
  assert.equal(heldAlone({ ...ring, each: { a: { use: "circle", where: "i == 0" } } } as unknown as ArrangementRoot), undefined);
  assert.equal(heldAlone(curveOf("ring")), undefined);
  assert.deepEqual(unplaced(ring as never, LIBRARY), { count: 1, steps: [{ use: "colour" }], each: { a: { use: "circle" }, b: { use: "star" } }, path: { x: 5 } });
});

test("the last thing taken off a line leaves it drawn", () => {
  const ring = { count: 6, steps: [{ use: "ring" }], each: { a: { use: "circle" } } } as unknown as ArrangementRoot;
  const off = takenOffAt(ring, [], "a", LIBRARY);
  assert.equal(isCurve(off, LIBRARY), true);
  assert.ok(off.path!.strokeWidth! > 0);
});
