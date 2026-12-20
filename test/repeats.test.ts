// Repeats, turns and the line and polygon kinds (docs/visuals-gaps.md,
// points 1 and 2): a block made n times in an entity, a placement made in a
// pattern, a component turned and what is nested in it turning with it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createScene, expandPlacements, expandRepeats, expandScene, instantiate, layout, stepScene, type EntityDefinition, type Placement } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";

const empty = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } as const;
const close = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a}, not ${b}`);

test("a nested component turns with its parent: its offset swung round, its own turn added", () => {
  const wheel: EntityDefinition = { ...empty, components: {
    hub: { kind: "disc", properties: { radius: { rest: 0 }, angle: { rest: 90 } } },
    spoke: { kind: "line", parent: "hub", properties: { x: { rest: 50 }, angle: { rest: 10 } } },
    tip: { kind: "polygon", parent: "spoke", properties: { x: { rest: 20 } } },
  } };
  const at = layout(wheel, {}, LIBRARY);
  // A quarter turn clockwise: right becomes down (the screen's y points down).
  close(at.spoke!.x, 0, "spoke x");
  close(at.spoke!.y, 50, "spoke y");
  assert.equal(at.spoke!.angle, 100);
  // The tip, 20 along the spoke's frame, which is turned 100°.
  close(at.tip!.x, 20 * Math.cos((100 * Math.PI) / 180), "tip x");
  close(at.tip!.y, 50 + 20 * Math.sin((100 * Math.PI) / 180), "tip y");
  assert.equal(at.tip!.angle, 100);
});

test("the line and polygon kinds give their properties, and every component a turn", () => {
  const shapes: EntityDefinition = { ...empty, components: { beam: { kind: "line" }, hex: { kind: "polygon" } } };
  const entity = instantiate(shapes, [], LIBRARY);
  for (const property of ["beam.length", "beam.width", "beam.alpha", "beam.angle", "hex.radius", "hex.sides", "hex.star", "hex.alpha", "hex.angle", "hex.fill.h"]) {
    assert.ok(entity.exposes.properties.includes(property), property);
  }
  assert.equal(entity.patch.properties["hex.sides"]!.rest, 6);
});

const PETALS: EntityDefinition = {
  ...empty,
  components: { wheel: { kind: "disc", properties: { radius: { rest: 0 } } } },
  nodes: { spin: { op: "multiply", a: "turned", b: 360 } },
  repeats: {
    petal: {
      count: 4,
      components: {
        arm: { kind: "disc", parent: "wheel", properties: { radius: { rest: 0 } } },
        petal: { kind: "polygon", parent: "arm", properties: { x: { rest: 60 }, sides: { rest: 3 } } },
      },
      nodes: { at: { op: "multiply", a: "@share", b: 360 }, big: { op: "add", a: "@index", b: 10 } },
      links: [
        { from: "at", to: "arm.angle", scale: 1 },
        { from: "big", to: "petal.radius", scale: 1 },
      ],
    },
  },
  links: [{ from: "spin", to: "wheel.angle", scale: 1 }],
  exposes: { properties: [], events: {}, parameters: { turned: { min: 0, max: 1 } } },
};

test("a repeat makes its block n times: names numbered, its own references renamed, the rest shared", () => {
  const made = expandRepeats(PETALS);
  assert.deepEqual(Object.keys(made.components!), ["wheel", "petal 1 arm", "petal 1", "petal 2 arm", "petal 2", "petal 3 arm", "petal 3", "petal 4 arm", "petal 4"]);
  assert.equal(made.components!["petal 3 arm"]!.parent, "wheel", "nested in the entity's own component, shared");
  assert.equal(made.components!["petal 3"]!.parent, "petal 3 arm", "nested in its own copy");
  assert.deepEqual(made.nodes["petal 3 at"], { op: "multiply", a: 0.5, b: 360 }, "@share written as a number");
  assert.deepEqual(made.nodes["petal 4 big"], { op: "add", a: 3, b: 10 }, "@index written as a number");
  assert.ok(made.links.some((link) => link.from === "petal 2 at" && link.to === "petal 2 arm.angle"));
  assert.equal(made.repeats, undefined);
  assert.equal(expandRepeats(made), made, "expanding twice changes nothing");
});

test("a repeat's copies are placed by their own turns, and turn together with what they nest in", () => {
  const scene = createScene({ entities: { flower: { definition: PETALS, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
  const flower = scene.entities.flower!;
  stepScene(scene, [], 1 / 120);
  const values = (name: string) => flower.state.nodes[name]!.output;
  const at = layout(flower.definition, Object.fromEntries(flower.entity.exposes.properties.map((p) => [p, values(p)])), LIBRARY);
  // A quarter turn apart: right, down, left, up.
  close(at["petal 1"]!.x, 60, "first petal x");
  close(at["petal 2"]!.y, 60, "second petal y");
  close(at["petal 3"]!.x, -60, "third petal x");
  assert.equal(values("petal 4.radius"), 40 + 13, "its rest, plus 10 + its index");
  // A quarter turn of the wheel turns them all.
  stepScene(scene, [{ input: "turned", value: 0.25 }], 1 / 120);
  const turned = layout(flower.definition, Object.fromEntries(flower.entity.exposes.properties.map((p) => [p, values(p)])), LIBRARY);
  close(turned["petal 1"]!.y, 60, "the first petal, turned down");
  assert.equal(turned["petal 1"]!.angle, 90);
});

test("a repeat refuses a count that is not a whole number, and a name the entity has", () => {
  assert.throws(() => expandRepeats({ ...empty, repeats: { r: { count: 0 } } }), /whole number/);
  assert.throws(() => expandRepeats({ ...empty, components: { "dot 1": { kind: "disc" } }, repeats: { dot: { count: 1, components: { dot: { kind: "disc" } } } } }), /already has/);
});

const TILE: EntityDefinition = {
  ...empty,
  components: { tile: { kind: "polygon" } },
  links: [{ from: "out", to: "tile.radius", scale: 10 }],
  exposes: { properties: [], events: {}, parameters: { index: { min: 0, max: 100 }, out: { min: 0, max: 1 }, around: { min: 0, max: 1 } } },
};

test("a repeated placement makes one entity a copy, in its pattern, each told where it is", () => {
  const hex = expandPlacements({ tile: { definition: TILE, racks: [], position: { x: 10, y: 0 }, repeat: { layout: "hex", rings: 2, gap: 30 } } });
  assert.equal(Object.keys(hex).length, 19, "3 × 2 × 3 + 1");
  const middle = Object.values(hex).find((p) => p.position.x === 10 && p.position.y === 0)!;
  assert.equal((middle.feeds!.nodes["copy out"] as { value: number }).value, 0);
  assert.equal(middle.feeds!.gives.out, "copy out");
  assert.equal(middle.feeds!.gives.share, undefined, "only what the definition exposes");
  const ring = expandPlacements({ dot: { definition: TILE, racks: [], position: { x: 0, y: 0 }, label: "dot", repeat: { layout: "ring", count: 4, radius: 50 } } });
  assert.deepEqual(Object.values(ring).map((p) => p.position), [{ x: 50, y: 0 }, { x: 0, y: 50 }, { x: -50, y: 0 }, { x: 0, y: -50 }]);
  assert.equal(ring["dot 2"]!.label, "dot 2");
  assert.equal((ring["dot 2"]!.feeds!.nodes["copy around"] as { value: number }).value, 0.25, "a quarter turn clockwise from the right");
  const grid = expandPlacements({ cell: { definition: TILE, racks: [], position: { x: 0, y: 0 }, repeat: { layout: "grid", columns: 3, rows: 2, gap: 20 } } });
  assert.deepEqual(grid["cell 1"]!.position, { x: -20, y: -10 });
  assert.deepEqual(grid["cell 6"]!.position, { x: 20, y: 10 });
});

test("in a scene, each copy is its own entity: told its place, hearing its own taps", () => {
  const placement: Placement = { definition: TILE, racks: [], position: { x: 0, y: 0 }, repeat: { layout: "hex", rings: 1, gap: 30 } };
  const scene = createScene({ entities: { tile: placement } }, LIBRARY);
  assert.equal(Object.keys(scene.entities).length, 7);
  stepScene(scene, [], 1 / 120);
  const radii = Object.values(scene.entities).map((live) => live.state.nodes["tile.radius"]!.output).sort();
  assert.deepEqual(radii, [40, 50, 50, 50, 50, 50, 50], "the middle 40 (out 0), the ring 50 (out 1)");
});

// The audit of steps 102 and 105 (step 111).

test("a repeat renames references only: ops, phases and curves keep their names, a state machine's triggers are renamed", () => {
  const def: EntityDefinition = {
    ...empty,
    repeats: {
      p: {
        count: 2,
        nodes: {
          // Named like an op, a phase and a curve: the names must not follow them.
          add: { op: "add", a: 1, b: 2 },
          hold: { op: "multiply", a: "add", b: 1 },
          easeOut: { op: "constant", value: 0 },
          hit: { op: "compare", a: "add", test: ">", b: 2 },
          lamp: {
            initial: "idle",
            states: {
              idle: { phase: { phase: "hold", value: 0 }, on: { hit: "lit" } },
              lit: { phase: { phase: "ramp", to: 1, duration: 1, curve: "easeOut" }, on: { done: "idle" } },
            },
          },
        },
      },
    },
  };
  const made = expandRepeats(def).nodes;
  assert.deepEqual(made["p 1 add"], { op: "add", a: 1, b: 2 });
  assert.deepEqual(made["p 2 hold"], { op: "multiply", a: "p 2 add", b: 1 });
  const lamp = made["p 2 lamp"] as { initial: string; states: Record<string, { phase: Record<string, unknown>; on: Record<string, string> }> };
  assert.equal(lamp.initial, "idle", "a state's name");
  assert.deepEqual(lamp.states.idle!.on, { "p 2 hit": "lit" }, "the trigger renamed, the state it goes to not");
  assert.deepEqual(lamp.states.idle!.phase, { phase: "hold", value: 0 }, "a phase's name");
  assert.equal(lamp.states.lit!.phase.curve, "easeOut", "a curve's name");
  assert.deepEqual(lamp.states.lit!.on, { done: "idle" });
  // And it builds: every copy's machine reads its own trigger.
  instantiate(def, [], LIBRARY);
});

test("a definition's repeats are made once: every copy and every caller shares one expanded definition", () => {
  const def: EntityDefinition = { ...empty, repeats: { dot: { count: 3, components: { dot: { kind: "disc" } } } } };
  assert.equal(expandRepeats(def), expandRepeats(def));
  const scene = { entities: { many: { definition: def, racks: [], position: { x: 0, y: 0 }, repeat: { layout: "ring", count: 5, radius: 40 } } } } as const;
  const placed = expandScene(scene).entities;
  const running = createScene(scene, LIBRARY).entities;
  assert.equal(new Set(Object.values(placed).map((p) => p.definition)).size, 1, "one definition for five copies");
  // What the editor keeps as the original is what runs (no "Reset changes" on a fresh load).
  for (const name of Object.keys(running)) assert.equal(running[name]!.definition, placed[name]!.definition, name);
});

test("a repeated placement told nothing keeps its feeds as written: none stays none, and the definition's are still followed", () => {
  const plain: EntityDefinition = { ...TILE, exposes: { properties: [], events: {} }, feeds: { nodes: { k: { op: "constant", value: 1 } }, gives: {} } };
  const none = expandPlacements({ t: { definition: plain, racks: [], position: { x: 0, y: 0 }, feeds: null, repeat: { layout: "ring", count: 2, radius: 10 } } });
  assert.equal(none["t 1"]!.feeds, null);
  const unwritten = expandPlacements({ t: { definition: plain, racks: [], position: { x: 0, y: 0 }, repeat: { layout: "ring", count: 2, radius: 10 } } });
  assert.equal(Object.hasOwn(unwritten["t 1"]!, "feeds"), false, "the definition's feeds, read where they are");
});

test("a repeated placement refuses a count of 0, and a parent or a route that names it", () => {
  const at = { x: 0, y: 0 };
  assert.throws(() => expandPlacements({ t: { definition: TILE, racks: [], position: at, repeat: { layout: "ring", count: 0, radius: 10 } } }), /count is 0/);
  assert.throws(() => expandPlacements({ t: { definition: TILE, racks: [], position: at, repeat: { layout: "grid", columns: 0, rows: 2, gap: 1 } } }), /columns is 0/);
  assert.equal(Object.keys(expandPlacements({ t: { definition: TILE, racks: [], position: at, repeat: { layout: "hex", rings: 0, gap: 1 } } })).length, 1, "rings 0: the middle alone");
  const repeated = { definition: TILE, racks: [], position: at, repeat: { layout: "ring", count: 2, radius: 10 } } as const;
  assert.throws(() => expandScene({ entities: { t: repeated, moon: { definition: TILE, racks: [], position: at, parent: "t" } } }), /"t", which is repeated: name one of its copies/);
  assert.throws(() => expandScene({ entities: { t: repeated }, routes: [{ from: "t", on: "x", give: { to: "t 1", input: "hit", value: 1 } }] }), /a route names "t"/);
  assert.doesNotThrow(() => expandScene({ entities: { t: repeated, moon: { definition: TILE, racks: [], position: at, parent: "t 1" } } }));
});
