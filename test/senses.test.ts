// What a formula reads of the running scene (src/scene/senses.ts): time, a hold, a tap and a finger.

import { test } from "node:test";
import assert from "node:assert/strict";
import { FINGER_FAR, LIBRARY } from "../src/library/index.ts";
import { createScene, expandRepeats, exposedInto, SENSE_WORDS, stepScene, type EntityDefinition, type Signal } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { across, formulaAt, namesAt, refusal } from "../web/ui/formula-edits.ts";

const DT = 1 / 120;
const near = (a: number, b: number, by = 1e-6, said = "") => assert.ok(Math.abs(a - b) <= by, `${said} ${a} is not ${b}`);
const grid = (properties: Record<string, number | string>, more: object = {}, knobs: object = { columns: 3, gap: 40 }) =>
  ({ components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { dots: { count: 9, steps: [{ use: "grid", knobs }], each: { dot: { kind: "disc", properties } }, ...more } } }) as unknown as EntityDefinition;
const start = (definition: EntityDefinition) => {
  const world = createScene({ inputs: DEFAULT_INPUTS, entities: { it: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } } }, LIBRARY);
  const run = (seconds: number, signals: readonly Omit<Signal, "to">[] = []) => {
    for (let k = 0; k < Math.round(seconds / DT); k++) stepScene(world, signals.map((signal) => ({ ...signal, to: ["it"] })), DT);
    return { ...exposedInto(world, "it", {}) } as Record<string, number>;
  };
  return { world, run };
};
/** A tap at (`x`, `y`), in pixels, down the screen as places are. */
const tap = (x: number, y: number) => [{ input: "hit", value: 0.7 }, { input: "tapAcross", value: x / FINGER_FAR }, { input: "tapUp", value: -y / FINGER_FAR }];
const finger = (x: number, y: number) => [{ input: "finger", value: 1 }, { input: "fingerAcross", value: x / FINGER_FAR }, { input: "fingerUp", value: -y / FINGER_FAR }];

test("time goes on, in seconds, and a formula that does not read it costs no node", () => {
  const { run } = start(grid({ radius: "10 + time" }));
  const [was, now] = [run(1)["dots 2 dot.radius"]!, run(2)["dots 2 dot.radius"]!];
  near(now - was, 2, 1e-6);
  const still = start(grid({ radius: "10 + index" }));
  still.run(0.5);
  assert.ok(!Object.keys(still.world.entities.it!.state.nodes).some((id) => id.includes("/sense ")), "no node");
});

test("hold comes up while held and goes once let go, from 0 to 1", () => {
  const { run } = start(grid({ radius: "10 + 10 * hold" }));
  near(run(0.5)["dots 1 dot.radius"]!, 10);
  const early = run(0.2, [{ input: "note", value: 1 }])["dots 1 dot.radius"]!;
  assert.ok(early > 12 && early < 18, `${early}`);
  near(run(4, [{ input: "note", value: 1 }])["dots 1 dot.radius"]!, 20, 0.05);
  near(run(4)["dots 1 dot.radius"]!, 10, 0.05);
});

test("a tap: how long ago, where, and how far each copy is from it", () => {
  const { run } = start(grid({ radius: "min(tap.ago, 9)", "fill.h": "tap.far", strokeWidth: "tap.x / 100", shadowBlur: "tap.y / 10" }));
  near(run(0.5)["dots 1 dot.radius"]!, 9, 1e-6, "none yet");
  run(0.1, tap(40, -40));
  const v = run(1);
  near(v["dots 1 dot.radius"]!, 1.1, 0.02);
  // The third of the first row is where it landed; the seventh starts the last.
  near(v["dots 3 dot.fill.h"]!, 0, 1e-3);
  near(v["dots 7 dot.fill.h"]!, Math.hypot(80, 80), 1e-3);
  near(v["dots 5 dot.strokeWidth"]!, 0.4, 1e-6);
  // Told as it lands: one held on does not follow, a second does.
  const again = run(0.1, tap(-40, 40));
  near(again["dots 7 dot.fill.h"]!, 0, 1e-3);
});

test("a place is in the group's own frame, wherever that is moved, turned and scaled, and as it is", () => {
  const { run } = start(grid({ radius: "tap.far" }, { path: { x: 30, y: -10, angle: 90, scale: 2 } }));
  // The first, at (-40, -40) in the group: turned a quarter and twice as large, (80, -80), from (30, -10).
  near(run(0.1, tap(110, -90))["dots 1 dot.radius"]!, 0, 1e-3);
  const moved = start({ ...grid({ radius: "tap.far" }), racks: { moves: { behaviour: "eases", on: "dots (path)", in: { to: "expression" }, knobs: { time: 0.05 }, moves: [{ to: "dots (path).x", scale: 50 }] } } } as unknown as EntityDefinition);
  moved.run(3, [{ input: "expression", value: 1 }]);
  near(moved.run(0.1, [{ input: "expression", value: 1 }, ...tap(10, -40)])["dots 1 dot.radius"]!, 0, 0.1);
});

test("a finger: where it is, how far, and there until it is let go", () => {
  const { run } = start(grid({ radius: "finger.far", stretch: "1 + finger.on" }));
  const on = run(1.5, finger(-40, -40));
  near(on["dots 1 dot.radius"]!, 0, 0.05);
  near(on["dots 1 dot.stretch"]!, 2, 0.01);
  const off = run(1.5);
  near(off["dots 1 dot.radius"]!, 0, 0.05, "it stays where it was");
  near(off["dots 1 dot.stretch"]!, 1, 0.01);
});

test("a layout's knob, a function of one's own and a lone shape read them too", () => {
  const { run } = start(grid({ radius: "up(2)" }, { functions: { up: { params: ["by"], body: "10 + by * hold" } } }, { columns: 3, gap: "40 + 20 * hold" }));
  const v = run(5, [{ input: "note", value: 1 }]);
  near(v["dots 1 dot.radius"]!, 12, 0.02);
  const alone = start({ ...grid({}), arrangements: { dot: { kind: "disc", properties: { radius: "10 + 5 * hold" } } } } as unknown as EntityDefinition);
  near(alone.run(5, [{ input: "note", value: 1 }])["dot.radius"]!, 15, 0.02);
});

test("offered only where they apply, and refused in words where they do not", () => {
  const made = (definition: EntityDefinition) => expandRepeats(definition, LIBRARY);
  const definition = made(grid({ radius: 10 }));
  const scene = (property: string, from = definition) => namesAt(formulaAt(from, property, LIBRARY)!).filter((named) => named.of === "scene").map((named) => named.name);
  assert.deepEqual(scene("dots › dot (each).radius"), [...SENSE_WORDS, "near", "tap.far", "finger.far"]);
  assert.ok(namesAt(formulaAt(definition, "dots › dot (each).radius", LIBRARY)!).some((named) => named.name === "x"));
  assert.deepEqual(scene("dots (path).grid.gap"), SENSE_WORDS);
  const row = made({ ...grid({}), arrangements: { dots: { count: 3, steps: [{ use: "row", knobs: { width: 300, gap: 12 } }], each: { dot: { kind: "disc", properties: { radius: 10 } } } } } } as unknown as EntityDefinition);
  assert.deepEqual(scene("dots (path).row.gap", row), [], "rooms are laid out once");
  assert.deepEqual(scene("dots (path).x"), SENSE_WORDS, "where the group is moves with the scene too");
  assert.equal(refusal(formulaAt(definition, "dots (path).x", LIBRARY)!, "time", LIBRARY), undefined);
  assert.match(refusal(formulaAt(definition, "dots (path).x", LIBRARY)!, "index", LIBRARY)!, /index.* is not known here/);
  assert.match(refusal(formulaAt(definition, "dots (path).grid.gap", LIBRARY)!, "tap.far", LIBRARY)!, /is not known here/);
  const at = formulaAt(definition, "dots › dot (each).radius", LIBRARY)!;
  assert.equal(refusal(at, "10 + 5 * hold + wave(tap.far / 90 - tap.ago)", LIBRARY), undefined);
  assert.deepEqual(across(at, "10 + 5 * hold", LIBRARY), Array(9).fill(10));
});

test("a formula that calls a function of the group's own is read like any other", () => {
  const { run } = start(grid({ radius: "10 + twice(finger.on)" }, { functions: { twice: { params: ["v"], body: "2 * v" } } }));
  near(run(3, finger(0, 0))["dots 1 dot.radius"]!, 12, 0.01);
});
