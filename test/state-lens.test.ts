// A state as a view of the component (web/ui/state-lens.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { chartRef, controlName, createScene, replaceEntity, stepScene, type ArrangementRoot, type Chart, type EntityDefinition } from "../src/scene/index.ts";
import { knobPages, type Knob } from "../web/ui/entity-graph.ts";
import { formulaAt } from "../web/ui/formula-edits.ts";
import { heldAt, heldIn, holds, lensed, ownKnobs, saidBy, unlensed, type Held } from "../web/ui/state-lens.ts";
import { movedByState } from "../web/ui/chart-edits.ts";
import { withProperty } from "../src/scene/index.ts";

const at = { x: 0, y: 0 };
const base = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } as const;
const CHART: Chart = {
  states: { s1: { name: "calm", ...at }, s2: { name: "excited", ...at } },
  arrows: { s3: { from: "s1", to: "s2", when: [{ read: "hit", test: ">", at: 0.1, rises: true }] }, s4: { from: "s2", to: "s1", when: [{ read: "tapRecent(hit)", test: "<", at: 0.5 }] } },
};
const sceneOf = (definition: EntityDefinition) => createScene({ inputs: { hit: { shape: "moment" }, note: { shape: "span" } }, entities: { e: { definition, racks: Object.keys(definition.racks ?? {}), position: at } }, routes: [] }, LIBRARY);
const knobsIn = (world: ReturnType<typeof sceneOf>) => (definition: EntityDefinition): readonly Knob[] => knobPages({ ...world.entities.e!, definition }, LIBRARY, true).flatMap((page) => page.knobs);
const knob = (knobs: readonly Knob[], property: string) => knobs.find((one) => one.property === property)!;

test("alone: a value changed in a state's view is that state's, and the thing's own is as it was", () => {
  const truth = { ...base, components: { disc: { kind: "disc", properties: { radius: { rest: 40 } } } }, charts: { disc: CHART } } as unknown as EntityDefinition;
  const world = sceneOf(truth);
  const knobsOf = knobsIn(world);
  const held: Held = heldAt("disc", CHART, "s2");
  assert.deepEqual(held, { on: "disc", outer: "s2" });
  assert.equal(lensed(truth, held, knobsOf(truth), LIBRARY), truth, "a state that says nothing shows the thing as it is");

  // The radius set to 70 in excited's view.
  const edit = withProperty(lensed(truth, held, knobsOf(truth), LIBRARY), "disc.radius", { rest: 70 }, LIBRARY);
  const made = unlensed(truth, [], edit, held, knobsOf, LIBRARY);
  assert.equal(knob(knobsOf(made.definition), "disc.radius").rest, 40);
  const moved = movedByState(made.definition, "disc", "s2");
  assert.deepEqual(moved.map(([, use]) => use.moves.map((move) => [move.to, move.scale])), [[["disc.radius", 30]]]);
  assert.deepEqual(made.racks, moved.map(([rack]) => rack));
  assert.deepEqual([...saidBy(made.definition, held, knobsOf(made.definition))], [["disc.radius", [70]]]);
  assert.equal(knob(knobsOf(lensed(made.definition, held, knobsOf(made.definition), LIBRARY)), "disc.radius").rest, 70);
  assert.equal(lensed(made.definition, { on: "disc", outer: "s1" }, knobsOf(made.definition), LIBRARY), made.definition, "calm says nothing of it");

  // It runs: held in excited the radius is 70, and as kept it is 40 until tapped.
  replaceEntity(world, "e", { definition: heldIn(made.definition, held), racks: [...made.racks] });
  for (let i = 0; i < 240; i++) stepScene(world, [], 1 / 120);
  assert.ok(Math.abs(world.entities.e!.state.values["disc.radius"]! - 70) < 0.5, String(world.entities.e!.state.values["disc.radius"]));
  replaceEntity(world, "e", { definition: made.definition, racks: [...made.racks] });
  for (let i = 0; i < 240; i++) stepScene(world, [], 1 / 120);
  assert.ok(Math.abs(world.entities.e!.state.values["disc.radius"]! - 40) < 0.5);

  // Changed again it is the same motion; set back to the thing's own, the state says nothing and the motion is gone.
  const again = unlensed(made.definition, made.racks, withProperty(lensed(made.definition, held, knobsOf(made.definition), LIBRARY), "disc.radius", { rest: 55 }, LIBRARY), held, knobsOf, LIBRARY);
  assert.deepEqual(movedByState(again.definition, "disc", "s2").map(([, use]) => use.moves.map((move) => move.scale)), [[15]]);
  const back = unlensed(again.definition, again.racks, withProperty(lensed(again.definition, held, knobsOf(again.definition), LIBRARY), "disc.radius", { rest: 40 }, LIBRARY), held, knobsOf, LIBRARY);
  assert.deepEqual(movedByState(back.definition, "disc", "s2"), []);
  assert.deepEqual(back.racks, []);

  // What is not a value of the state's passes through: an edit of something else, in the view, is the thing's own.
  const other = unlensed(made.definition, made.racks, withProperty(lensed(made.definition, held, knobsOf(made.definition), LIBRARY), "disc.opacity", { rest: 0.5, range: { min: 0, max: 1 } }, LIBRARY), held, knobsOf, LIBRARY);
  assert.equal(knob(knobsOf(other.definition), "disc.radius").rest, 40);
  assert.equal(movedByState(other.definition, "disc", "s2").length, 2, "opacity is the state's too, as any value changed in its view");
});

test("a colour changed in a state's view goes toward it, and a state that is gone holds nothing", () => {
  const truth = { ...base, components: { disc: { kind: "disc" } }, charts: { disc: CHART } } as unknown as EntityDefinition;
  const world = sceneOf(truth);
  const knobsOf = knobsIn(world);
  const held: Held = { on: "disc", outer: "s2" };
  const fill = knobsOf(truth).find((one) => one.channels !== undefined)!;
  let edit = lensed(truth, held, knobsOf(truth), LIBRARY);
  const to = [0.7, 0.2, 30];
  fill.channels!.forEach((channel, k) => (edit = withProperty(edit, channel, { rest: to[k]! }, LIBRARY)));
  const made = unlensed(truth, [], edit, held, knobsOf, LIBRARY);
  assert.deepEqual(knobsOf(made.definition).find((one) => one.property === fill.property)!.rests, fill.rests);
  assert.deepEqual(saidBy(made.definition, held, knobsOf(made.definition)).get(fill.property), to);
  assert.equal(holds(truth, { on: "disc", outer: "gone" }), false);
  assert.equal(heldIn(truth, { on: "disc", outer: "gone" }), truth);
});

test("in a group: the copies' values for the group's state, and for a state of their own inside it, the deepest saying the difference", () => {
  const ROW: ArrangementRoot = { count: 5, steps: [{ set: { x: "(i - 2) * 60" } }], each: { petal: { kind: "disc", properties: { radius: 20 } } } } as never;
  const PATH = controlName.path("row", []);
  const EACH = controlName.each("row", [], "petal");
  const chart: Chart = { states: { s1: { name: "asleep", ...at }, s2: { name: "awake", ...at }, s3: { name: "closed", in: "s2", ...at }, s4: { name: "open", in: "s2", ...at } }, arrows: {} };
  const truth = { ...base, arrangements: { row: ROW }, charts: { [PATH]: chart } } as unknown as EntityDefinition;
  const world = sceneOf(truth);
  const knobsOf = knobsIn(world);
  const size = `${EACH}.radius`;
  assert.equal(knob(knobsOf(world.entities.e!.definition), size)?.rest, 20, knobsOf(world.entities.e!.definition).map((one) => one.property).join());
  const now = world.entities.e!.definition;
  const awake: Held = { on: PATH, outer: "s2" };
  const open: Held = heldAt(PATH, chart, "s4");
  assert.deepEqual(open, { on: PATH, outer: "s2", inner: "s4" });
  const one = unlensed(now, [], withProperty(lensed(now, awake, knobsOf(now), LIBRARY), size, { rest: 26 }, LIBRARY), awake, knobsOf, LIBRARY);
  const shown = lensed(one.definition, open, knobsOf(one.definition), LIBRARY);
  assert.equal(knob(knobsOf(shown), size).rest, 26, "open has it from awake, around it");
  const two = unlensed(one.definition, one.racks, withProperty(shown, size, { rest: 40 }, LIBRARY), open, knobsOf, LIBRARY);
  assert.deepEqual(movedByState(two.definition, PATH, "s2").map(([, use]) => use.moves[0]!.scale), [6]);
  assert.deepEqual(movedByState(two.definition, PATH, "s4").map(([, use]) => use.moves[0]!.scale), [14], "what open adds to awake");
  assert.equal(knob(knobsOf(two.definition), size).rest, 20);
  // Held in open, every copy is 40; held in awake alone, 26; in asleep, its own 20.
  const sizeIn = (held: Held) => {
    replaceEntity(world, "e", { definition: heldIn(two.definition, held), racks: [...two.racks] });
    for (let i = 0; i < 360; i++) stepScene(world, [], 1 / 120);
    const values = world.entities.e!.state.values;
    return Object.keys(values).filter((key) => key.endsWith("petal.radius") || key.endsWith(".radius")).map((key) => Math.round(values[key]!));
  };
  assert.ok(sizeIn(open).includes(40), sizeIn(open).join());
  assert.ok(sizeIn(awake).includes(26) && !sizeIn(awake).includes(40));
  assert.ok(!sizeIn({ on: PATH, outer: "s1" }).includes(26));
  void chartRef;
});

test("a shape from the library, a group of one: its values are its own, and a state's view changes them as any other's", () => {
  const truth = { ...base, components: {}, arrangements: { circle: { use: "circle", knobs: { size: 60 } } }, charts: { circle: CHART } } as unknown as EntityDefinition;
  const world = sceneOf(truth);
  const knobsOf = (definition: EntityDefinition) => ownKnobs(definition, knobsIn(world)(definition));
  const now = world.entities.e!.definition;
  assert.equal(knob(knobsOf(now), "circle.scale")?.rest, 1);
  const held: Held = { on: "circle", outer: "s2" };
  const made = unlensed(now, [], withProperty(lensed(now, held, knobsOf(now), LIBRARY), "circle.scale", { rest: 1.8 }, LIBRARY), held, knobsOf, LIBRARY);
  assert.deepEqual(movedByState(made.definition, "circle", "s2").map(([, use]) => use.moves.map((move) => [move.to, move.scale])), [[["circle.scale", 0.8]]]);
  replaceEntity(world, "e", { definition: made.definition, racks: [...made.racks] });
  const after = world.entities.e!.definition;
  assert.equal(knob(knobsOf(after), "circle.scale").rest, 1, "its own scale is as it was");
  assert.equal(knob(knobsOf(lensed(after, held, knobsOf(after), LIBRARY)), "circle.scale").rest, 1.8);
  // In a group of several, the copies' values are the group's to say.
  const row = sceneOf({ ...base, arrangements: { row: { count: 3, steps: [{ set: { x: "i * 50" } }], each: { petal: { kind: "disc", properties: { radius: 20 } } } } } } as unknown as EntityDefinition);
  const all = knobPages(row.entities.e!, LIBRARY, true).flatMap((page) => page.knobs);
  assert.deepEqual(ownKnobs(row.entities.e!.definition, all).filter((one) => one.property.endsWith(".radius")).map((one) => one.property), [`${controlName.each("row", [], "petal")}.radius`]);
});

test("a value written as a formula stays one when a state changes it: the state adds to what each copy gets", () => {
  const [PATH, EACH] = [controlName.path("row", []), controlName.each("row", [], "petal")];
  const truth = { ...base, components: {}, arrangements: { row: { count: 5, steps: [{ set: { x: "i * 50" } }], each: { petal: { kind: "disc", properties: { radius: "10 + index" } } } } }, charts: { [PATH]: CHART } } as unknown as EntityDefinition;
  const world = sceneOf(truth);
  const knobsOf = (definition: EntityDefinition) => ownKnobs(definition, knobsIn(world)(definition));
  const now = world.entities.e!.definition;
  const size = `${EACH}.radius`;
  const held: Held = { on: PATH, outer: "s2" };
  const shown = lensed(now, held, knobsOf(now), LIBRARY);
  const made = unlensed(now, [], withProperty(shown, size, { rest: knob(knobsOf(shown), size).rest + 8 }, LIBRARY), held, knobsOf, LIBRARY);
  assert.equal(formulaAt(made.definition, size, LIBRARY)?.written, "10 + index");
  assert.deepEqual(movedByState(made.definition, PATH, "s2").map(([, use]) => use.moves[0]!.scale), [8]);
});
