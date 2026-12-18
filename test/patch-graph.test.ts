import { test } from "node:test";
import assert from "node:assert/strict";
import { compile } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { createScene } from "../src/scene/index.ts";
import { SCENE } from "../web/scene.ts";
import { patchGraph } from "../web/ui/patch-graph.ts";

const world = createScene(SCENE, LIBRARY);
const circle = world.entities.circle!;
const graph = patchGraph("circle", circle, LIBRARY, [{ name: "metronome", input: "tap" }]);
const box = (key: string) => graph.boxes.find((b) => b.key === key);
const wire = (from: string, to: string) => graph.wires.find((w) => w.from === from && w.to === to);

test("every compiled node of the patch is a part of exactly one box", () => {
  const parts = graph.boxes.flatMap((b) => b.parts);
  assert.deepEqual([...parts].sort(), compile(circle.entity.patch).order.map((n) => n.id).sort());
});

test("the groups are the entity, then its assigned racks, and each named node is in its own", () => {
  assert.deepEqual(graph.groups, ["circle", "breathing", "excitement"]);
  assert.equal(box("node:pulse")?.group, "circle");
  assert.equal(box("node:pulse")?.what, "adsr");
  assert.equal(box("node:breath")?.group, "breathing");
  assert.equal(box("node:mood")?.group, "excitement");
  assert.equal(box("node:mood")?.what, "states");
  // A named node inside another's name is its own box.
  assert.ok(box("node:flurry.extra"));
  // With nothing assigned, there is only the entity.
  const bare = createScene({ entities: { circle: { ...SCENE.entities.circle, racks: [] } } }, LIBRARY);
  assert.deepEqual(patchGraph("circle", bare.entities.circle!, LIBRARY).groups, ["circle"]);
});

test("wires follow what each node reads, in the colour of the group that reads it", () => {
  assert.equal(wire("input:tap", "node:tapGate")?.group, "circle");
  assert.equal(wire("node:breath", "property:radius")?.group, "breathing");
  assert.equal(wire("node:breath", "property:glow")?.group, "breathing");
  assert.equal(wire("node:mood", "property:fill.h")?.group, "excitement");
  assert.equal(wire("node:taps", "node:mood.rhythm")?.group, "excitement");
  // Reading a property is a loop.
  assert.equal(wire("property:radius", "node:big")?.back, true);
  assert.equal(wire("input:tap", "node:tapGate")?.back, false);
});

test("a wired source drives its input; columns run from sources to properties", () => {
  assert.ok(wire("source:metronome", "input:tap"));
  assert.equal(box("source:metronome")?.column, 0);
  assert.equal(box("input:tap")?.column, 1);
  const last = graph.columns - 1;
  for (const b of graph.boxes) {
    if (b.kind === "property") assert.equal(b.column, last);
    if (b.kind === "node") assert.ok(b.column > 1 && b.column < last);
  }
  // Every forward wire between nodes runs left to right.
  for (const w of graph.wires.filter((w) => !w.back)) assert.ok(box(w.from)!.column < box(w.to)!.column, `${w.from} > ${w.to}`);
});

test("the small circle's patch is its own nodes and breathing", () => {
  const small = patchGraph("small", world.entities.small!, LIBRARY);
  assert.deepEqual(small.groups, ["small", "breathing"]);
  assert.equal(small.boxes.filter((b) => b.kind === "source").length, 0);
});

test("a node box sits just before the nearest box that reads it", () => {
  const last = graph.columns - 1;
  for (const b of graph.boxes.filter((b) => b.kind === "node")) {
    const readers = graph.wires.filter((w) => w.from === b.key && !w.back).map((w) => box(w.to)!);
    const nearest = Math.min(last, ...readers.filter((r) => r.kind === "node" || r.kind === "property").map((r) => r.column));
    if (readers.length > 0) assert.equal(b.column, nearest - 1, b.key);
  }
  // Breath drives properties only, so it is beside them.
  assert.equal(box("node:breath")?.column, last - 1);
});
