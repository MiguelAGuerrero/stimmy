// States that go by where a group's copies are as they move (`touching`,
// `near`, MEETING: src/scene/chart.ts), not by where the layout put them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { chartRef, createScene, metBy, readBy, stepScene, type Body, type Condition, type EntityDefinition, type RackDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { chartBy } from "../web/scenes/build.ts";

const DOTS = "dots (path)";
/** Three discs of `radius` in a row, 100 apart; the first goes `pushed` × 200 across. What each is among the rest, and whether it is `on`. */
function row(when: readonly Condition[], also: Partial<EntityDefinition> = {}, racks: Record<string, RackDefinition> = {}, radius = 20) {
  const definition: EntityDefinition = {
    components: {},
    arrangements: { dots: { count: 3, steps: [{ set: { x: "100 * i" } }], each: { dot: { kind: "disc", properties: { radius } } } } },
    properties: {}, nodes: {}, links: [],
    charts: { [DOTS]: chartBy({ all: { at: [0, 0] }, idle: { at: [0, 0], in: "all", goes: [{ to: "on", when }] }, on: { at: [200, 0], in: "all" } }) },
    racks, exposes: { properties: [], events: {} }, ...also,
  };
  const scene: SceneDefinition = { entities: { it: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } } };
  const world = createScene(scene, LIBRARY);
  // Where the first is, set as anything that moves it would.
  const run = (x: number, steps = 6) => {
    for (let k = 0; k < steps; k++) stepScene(world, [{ input: "pushed", value: x / 200 }], 1 / 120);
    return { read: (name: string) => [1, 2, 3].map((n) => world.entities.it!.state.nodes[`~dots/${n}/${DOTS} states.${name}`]!.output), world };
  };
  return { run, world };
}
const PUSH: Record<string, RackDefinition> = {
  // The first alone: the rest are held where they are by what `i` they are.
  push: { behaviour: "follows", on: "dots › dot (each)", in: { value: "pushed" }, moves: [{ to: "dots 1 dot.x", scale: 200 }] },
};
const pushed = (when: readonly Condition[]) => row(when, {}, PUSH);

test("how far the closest is, how many it touches and how many are near, as they move", () => {
  const { run } = pushed([{ read: "its gap", test: "<", at: 10 }, { read: "its touching", test: ">", at: 5 }, { read: "its near", test: ">", at: 5 }, { read: "its across", test: ">", at: 9999 }]);
  let now = run(0);
  assert.deepEqual(now.read("its gap").map(Math.round), [60, 60, 60]);
  assert.deepEqual(now.read("its touching"), [0, 0, 0]);
  assert.deepEqual(now.read("on"), [0, 0, 0]);
  now = run(65, 400);
  assert.ok(now.read("its gap")[0]! < -4 && now.read("its gap")[0]! > -6, `${now.read("its gap")}`);
  assert.deepEqual(now.read("its touching"), [1, 1, 0]);
  assert.deepEqual(now.read("its near"), [1, 1, 0]);
  assert.deepEqual(now.read("on"), [1, 1, 0], "both of the two that met, and not the third");
  assert.ok(Math.abs(now.read("its across")[0]! - 65) < 1);
});

test("one that touches another in a state catches it; with nothing touched, nothing is so, under a line or over it", () => {
  const lit = chartRef(DOTS, "on");
  const { run } = pushed([{ read: "its across", test: ">", at: 40, }, { of: "touching", read: lit, test: ">", at: 0.5 }]);
  // The second and third are past 40 from the start.
  assert.deepEqual(run(0).read("on"), [0, 1, 1]);
  const caught = pushed([{ read: "its across", test: ">", at: 150 }, { of: "touching", read: lit, test: ">", at: 0.5 }]);
  assert.deepEqual(caught.run(0).read("on"), [0, 0, 1]);
  assert.deepEqual(caught.run(65, 400).read("on"), [0, 0, 1], "it touches one, that is not lit");
  assert.deepEqual(caught.run(170, 400).read("on"), [1, 0, 1], "it touches the one that is");
  const under = pushed([{ of: "near", read: lit, test: "<", at: 0.5 }]);
  assert.deepEqual(under.run(0).read("on"), [0, 0, 0], "nobody near");
  assert.deepEqual(under.run(50, 400).read("on"), [1, 1, 0], "near, and not lit");
});

test("the most, the least and the average of those near, and none is 0", () => {
  const bodies: Body[] = [0, 30, 60, 500].map((x) => ({ x, y: 0, radius: [{ ref: 10, times: 1 }, { ref: "more", times: 0 }], scale: 1 }));
  assert.deepEqual(metBy("near", 1, bodies, () => 5), [0, 2]);
  assert.deepEqual(metBy("touching", 1, bodies, () => 5), []);
  // Of 40, the middle one is near both the others: at 20, then at 200.
  for (const [fold, is] of [["most", 200], ["average", 110], ["least", 20]] as const) {
    for (const [test, at, so] of [[">", is - 2, 1], [">", is + 2, 0], ["<", is + 2, 1], ["<", is - 2, 0]] as const) {
      const { run } = row([{ of: "near", read: "its across", fold, test, at }], {}, PUSH, 40);
      const node = Object.entries(run(20, 400).world.entities.it!.state.nodes).find(([id]) => id.startsWith("~dots/2/") && id.includes("its across") && id.endsWith(`${test} ${at} is`));
      assert.equal(node?.[1].output, so, `${fold} ${test} ${at}: ${node?.[0]}`);
    }
  }
  const { run } = row([{ of: "near", read: "its across", test: "<", at: 9999 }]);
  assert.deepEqual(run(0).read("on"), [0, 0, 0], "of 20, none is near another");
});

test("its own words are no component's, whatever is renamed", () => {
  assert.equal(readBy("its gap", (name) => `other ${name}`), "its gap");
});
