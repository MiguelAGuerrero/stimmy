import { test } from "node:test";
import assert from "node:assert/strict";
import { compile } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, type EntityDefinition } from "../src/scene/index.ts";
import { SCENE } from "../web/scene.ts";
import { PAIR } from "./small.ts";
import { patchGraph } from "../web/ui/patch-graph.ts";

const world = createScene(PAIR, LIBRARY);
const circle = world.entities.circle!;
const graph = patchGraph("circle", circle, LIBRARY, [{ name: "metronome", input: "hit" }]);
const box = (key: string) => graph.boxes.find((b) => b.key === key);
const wire = (from: string, to: string) => graph.wires.find((w) => w.from === from && w.to === to);

test("every compiled node of the patch is a part of exactly one box", () => {
  const parts = graph.boxes.flatMap((b) => b.parts);
  assert.deepEqual([...parts].sort(), compile(circle.entity.patch).order.map((n) => n.id).sort());
});

test("the groups are the entity, then its assigned racks, and each named node is in its own", () => {
  assert.deepEqual(graph.groups, ["circle", "pulse", "squeeze", "rise", "breathing", "redness", "shake", "count", "hug", "excitement"]);
  // A behaviour's nodes are in its group, their type its expression.
  assert.equal(box("node:redness.amount")?.group, "redness");
  assert.equal(box("node:redness.amount")?.type, "tint");
  assert.equal(box("node:breathing.amount")?.group, "breathing");
  assert.equal(box("node:excitement.amount")?.group, "excitement");
  assert.equal(box("node:excitement.amount")?.type, "swing");
  assert.ok(box("node:shake.calm"));
  // With nothing assigned, there is only the entity.
  const bare = createScene({ entities: { circle: { ...SCENE.entities.circle, racks: [] } } }, LIBRARY);
  assert.deepEqual(patchGraph("circle", bare.entities.circle!, LIBRARY).groups, ["circle"]);
});

test("wires follow what each node reads, in the colour of the group that reads it", () => {
  assert.equal(wire("input:hit", "node:beatGate")?.group, "circle");
  assert.equal(wire("node:breathing.amount", "property:disc.radius")?.group, "breathing");
  assert.equal(wire("node:breathing.amount", "property:glow.strength")?.group, "breathing");
  assert.equal(wire("node:excitement.amount", "property:disc.fill.h")?.group, "excitement");
  assert.equal(wire("node:excitement.hits", "node:excitement.rhythm")?.group, "excitement");
  // Reading a property is a loop.
  assert.equal(wire("property:disc.radius", "node:redness.over")?.back, true);
  assert.equal(wire("input:hit", "node:beatGate")?.back, false);
});

test("a wired source drives its input; columns run from sources to properties", () => {
  assert.ok(wire("source:metronome", "input:hit"));
  assert.equal(box("source:metronome")?.column, 0);
  assert.equal(box("input:hit")?.column, 1);
  const last = graph.columns - 1;
  for (const b of graph.boxes) {
    if (b.kind === "property") assert.equal(b.column, last);
    if (b.kind === "node") assert.ok(b.column > 1 && b.column < last);
  }
  // Every forward wire between nodes runs left to right.
  for (const w of graph.wires.filter((w) => !w.back)) assert.ok(box(w.from)!.column < box(w.to)!.column, `${w.from} > ${w.to}`);
});

test("the small circle's patch is its own nodes and its motions", () => {
  const small = patchGraph("small", world.entities.small!, LIBRARY);
  assert.deepEqual(small.groups, ["small", "pulse", "squeeze", "breathing"]);
  assert.equal(small.boxes.filter((b) => b.kind === "source").length, 0);
});

test("a node box sits just before the nearest box that reads it", () => {
  const last = graph.columns - 1;
  for (const b of graph.boxes.filter((b) => b.kind === "node")) {
    const readers = graph.wires.filter((w) => w.from === b.key && !w.back).map((w) => box(w.to)!);
    const nearest = Math.min(last, ...readers.filter((r) => r.kind === "node" || r.kind === "property").map((r) => r.column));
    if (readers.length > 0) assert.equal(b.column, nearest - 1, b.key);
  }
  // Breathing drives properties only, so it is beside them.
  assert.equal(box("node:breathing.amount")?.column, last - 1);
});

test("a box read before it is evaluated is still read forward, not as a loop (review finding 34.M1)", () => {
  // `t` is a transition whose first part, `t.previousInput`, is evaluated
  // before `late2`, which it reads; `late2` is named after `t`. Evaluation
  // order differs from the wires' order, and the wire is still forward.
  const definition = {
    properties: { radius: { rest: 10, range: { min: 0, max: 100 } } },
    nodes: {
      gate: { preset: "gate", input: "hit" },
      t: { preset: "transition", input: "late2", duration: 0.3 },
      late2: { op: "multiply", a: "gate", b: 2 },
      // A real loop: it reads its own output through `previous`.
      echo: { op: "add", a: "late2", b: "echo.last" },
      "echo.last": { op: "previous", x: "echo" },
    },
    links: [{ from: "t", to: "radius", scale: 10 }, { from: "echo", to: "radius", scale: 1 }],
    exposes: { properties: ["radius"], events: {}, parameters: { hit: { min: 0, max: 1 } } },
  } as const satisfies EntityDefinition;
  const scene = createScene({ entities: { x: { definition, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
  const g = patchGraph("x", scene.entities.x!, LIBRARY);
  const find = (from: string, to: string) => g.wires.find((w) => w.from === from && w.to === to);
  const at = (key: string) => g.boxes.find((b) => b.key === key)!.column;
  assert.equal(find("node:late2", "node:t")?.back, false);
  assert.ok(at("node:late2") < at("node:t"));
  assert.ok(at("node:gate") < at("node:late2"));
  // `echo.last` is its own box (a named node), and reading it is through `previous`.
  assert.equal(find("node:echo", "node:echo.last")?.back, true);
  assert.equal(find("node:echo.last", "node:echo")?.back, false);
  for (const w of g.wires.filter((w) => !w.back)) assert.ok(at(w.from) < at(w.to), `${w.from} > ${w.to}`);
});
