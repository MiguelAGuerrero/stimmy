// The pad's map of a group, and a touch on it: both go by where the copies are now
// (src/scene/where.ts, web/ui/zone-map.ts), not by where they were made.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { copiesNow, createScene, layout, stepScene, type Signal } from "../src/scene/index.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { fitIn, roomFor, type Dot, type MapRoom } from "../web/ui/zone-map.ts";

const DT = 1 / 120;
/** The scene run, and each copy of `group` as its map draws it and as the scene does. */
const start = (scene: string, entity: string, group: string, part: string) => {
  const world = createScene(BUILT_IN[scene]!.scene, LIBRARY);
  const run = (seconds: number, signals: readonly Omit<Signal, "to">[] = []) => {
    for (let k = 0; k < Math.round(seconds / DT); k++) stepScene(world, signals.map((signal) => ({ ...signal, to: [entity] })), DT);
  };
  const { definition, state } = world.entities[entity]!;
  const reached = definition.reached!.inputs.find((one) => one.arrangement === group)!;
  const read = () => {
    const places = layout(definition, state.values, LIBRARY);
    const { x, y, angle, scale } = places[reached.path]!;
    const [cos, sin] = [Math.cos((angle * Math.PI) / 180) * scale, Math.sin((angle * Math.PI) / 180) * scale];
    const map: Dot[] = copiesNow({ name: group, on: reached.path, copies: reached.copies }, definition, places, LIBRARY).map((c) => ({ x: x + c.x! * cos - c.y! * sin, y: y + c.x! * sin + c.y! * cos }));
    return { map, seen: map.map((_, i) => places[`${group} ${i + 1} ${part}`]!), values: state.values };
  };
  return { run, read, reached };
};

for (const [scene, entity, group, part] of [["shell", "shell", "seeds", "seed"], ["sunburst", "sunburst", "rays", "ray"], ["lights", "rig", "mirrors", "mirror"], ["ripples", "pond", "koi", "(pivot)"], ["garden", "sky", "fireflies", "(pivot)"]] as const) {
  test(`${scene}: the map's dots are where its ${group} are, as they move`, () => {
    const { run, read } = start(scene, entity, group, part);
    for (const signals of [[], [{ input: "note", value: 1 }]]) {
      for (let k = 0; k < 4; k++) {
        run(0.37, signals);
        const { map, seen } = read();
        map.forEach((dot, i) => assert.ok(Math.hypot(dot.x - seen[i]!.x, dot.y - seen[i]!.y) < 0.01, `${group} ${i + 1}`));
      }
    }
  });
}

test("copies that have not moved are the very same", () => {
  const { reached } = start("fur", "fur", "hairs", "hair");
  const world = createScene(BUILT_IN.fur!.scene, LIBRARY);
  stepScene(world, [], DT);
  const { definition, state } = world.entities.fur!;
  assert.equal(copiesNow({ name: "hairs", on: reached.path, copies: world.entities.fur!.definition.reached!.inputs[0]!.copies }, definition, layout(definition, state.values, LIBRARY), LIBRARY), definition.reached!.inputs[0]!.copies);
});

test("shell: a tap lights first the seed it lands on, however far they have moved", () => {
  const { run, read } = start("shell", "shell", "seeds", "seed");
  run(5.3);
  const lit = () => Array.from({ length: 96 }, (_, i) => read().values[`seeds ${i + 1} seed.stretch`]!);
  const { map } = read();
  const before = lit();
  // One well out, where they are apart.
  const on = map.findIndex(({ x, y }) => Math.hypot(x, y) > 70 && Math.hypot(x, y) < 90);
  run(0.05, [{ input: "hit", value: 1, by: "a finger", place: map[on]! }]);
  const more = lit().map((v, i) => v - before[i]!);
  assert.equal(more.indexOf(Math.max(...more)), on);
});

test("shell: its map holds still while its seeds go round, at rest and held", () => {
  const { run, read } = start("shell", "shell", "seeds", "seed");
  let room: MapRoom | undefined;
  let was: ReturnType<typeof fitIn> | undefined;
  for (let k = 0; k < 160; k++) {
    run(1 / 30, k > 90 ? [{ input: "note", value: 1 }] : []);
    room = roomFor(read().map, room, 1 / 30);
    const fit = fitIn(room, 366, 166);
    // Let it see one go out first.
    if (was !== undefined && k > 45) {
      assert.ok(Math.abs(fit.scale / was.scale - 1) < 0.01, `its scale at ${k}: ${was.scale} to ${fit.scale}`);
      assert.ok(Math.hypot(fit.x - was.x, fit.y - was.y) < 1, `its middle at ${k}`);
    }
    was = fit;
  }
});

test("a map's room goes out at once, comes in slowly, and is made afresh for others", () => {
  const box = (r: number): Dot[] => [{ x: -r, y: -r }, { x: r, y: r }];
  const wide = roomFor(box(100), roomFor(box(50), undefined, 0), 0.03);
  assert.equal(wide.right, 100);
  const next = roomFor(box(50), wide, 0.03);
  assert.ok(next.right < 100 && next.right > 99.5);
  let room = next;
  for (let k = 0; k < 2000; k++) room = roomFor(box(50), room, 0.03);
  assert.ok(Math.abs(room.right - 50) < 1);
  assert.equal(roomFor([...box(10), { x: 0, y: 0 }], wide, 0.03).right, 10);
});
