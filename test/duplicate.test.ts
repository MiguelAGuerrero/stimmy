// A shape or a group made again beside itself (web/ui/duplicate.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, expandRepeats, isArrangement, registryOf, stepScene, type Arrangement, type EntityDefinition } from "../src/scene/index.ts";
import { madeAt, withArrangement, withRule } from "../web/ui/compose.ts";
import { canDuplicate, duplicated } from "../web/ui/duplicate.ts";
import { CIRCLE } from "./circle.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { part, sweep } from "./long.ts";

const empty: EntityDefinition = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } };
const made = (definition: EntityDefinition, registry = LIBRARY) => expandRepeats(definition, registry);
/** Each property, after a tap and a hold, at `a` steps a second. */
const played = (definition: EntityDefinition, racks: readonly string[], registry = LIBRARY, a = 120) => {
  const world = createScene({ inputs: { hit: { shape: "moment" }, note: { shape: "span" }, expression: { shape: "level" }, wind: { shape: "level" } }, entities: { it: { definition, position: { x: 0, y: 0 }, racks: [...racks] } } } as never, registry);
  for (let k = 0; k < 0.75 * a; k++) stepScene(world, [{ input: "hit", value: k === 5 ? 1 : 0 }, { input: "note", value: k > a / 3 ? 1 : 0 }], 1 / a);
  const live = world.entities.it!;
  return Object.fromEntries(live.entity.exposes.properties.map((property) => [property, live.state.nodes[property]?.output]));
};

test("a shape made again: what is in it, its motions its own, and it moves as the first does, to the side", () => {
  const racks = Object.keys(CIRCLE.racks);
  const { definition, racks: on, at } = duplicated(CIRCLE, racks, { key: "disc" }, LIBRARY)!;
  assert.deepEqual(at, { key: "disc 2" });
  assert.deepEqual(Object.keys(definition.components!), ["disc", "glow", "halo", "disc 2", "glow 2", "halo 2"]);
  assert.equal(definition.components!["glow 2"]!.parent, "disc 2");
  assert.ok(on.length > racks.length, "with motions of its own");
  const values = played(made(definition), on);
  const [x, y] = [values["disc 2.x"]! as number, values["disc 2.y"]! as number];
  assert.ok(Math.abs(x - (values["disc.x"] as number) - 24) < 1e-9 && Math.abs(y - (values["disc.y"] as number) - 24) < 1e-9);
  for (const key of ["disc.radius", "disc.fill.l", "glow.strength", "halo.alpha"]) {
    assert.equal(values[key.replace(".", " 2.")], values[key], key);
  }
  assert.notEqual(values["disc.radius"], 80, "it moved");
  assert.deepEqual(played(made(CIRCLE), racks)["disc.radius"], values["disc.radius"], "and the first as it did");
  // Again, from the copy: numbered on.
  assert.deepEqual(duplicated(definition, on, at, LIBRARY)!.at, { key: "disc 3" });
});

test("a motion switched off stays off, and one on something else too moves both", () => {
  const racks = Object.keys(CIRCLE.racks).filter((rack) => rack !== "pulse");
  assert.equal(duplicated(CIRCLE, racks, { key: "disc" }, LIBRARY)!.definition.racks!["pulse 2"], undefined);
  const glow = duplicated(CIRCLE, Object.keys(CIRCLE.racks), { key: "glow" }, LIBRARY)!;
  const { moves } = glow.definition.racks!.pulse as unknown as { moves: { to: string }[] };
  assert.deepEqual(moves.map((move) => move.to), ["disc.radius", "glow.strength", "halo.alpha", "glow 2.strength"]);
});

test("a group made again, with what moves it, just in front of itself", () => {
  const two = made(withArrangement(made(withArrangement(empty, "ring", { count: 5, steps: [{ use: "ring" }], each: { disc: { kind: "disc" } }, path: { x: 10 } })), "star", { count: 1, each: { disc: { kind: "disc" } } }));
  const definition: EntityDefinition = { ...two, racks: { pulse: { behaviour: "pulse", on: "ring (path)", in: { beat: "hit" }, moves: [{ to: "ring (path).scale" }] } } };
  const { definition: next, racks, at } = duplicated(definition, ["pulse"], { key: "ring" }, LIBRARY)!;
  assert.deepEqual(at, { key: "ring 2" });
  assert.deepEqual(next.arrangements!["ring 2"]!.path, { x: 34, y: 24 });
  assert.deepEqual(next.order, ["ring", "ring 2", "star"]);
  assert.deepEqual(racks, ["pulse", "pulse 2"]);
  const values = played(made(next), racks);
  assert.equal(values["ring 2 (path).scale"], values["ring (path).scale"]);
});

test("what a group's copies hold: beside it, or in the next slot where they take turns", () => {
  const path: Arrangement = { count: 3, steps: [{ use: "ring" }], each: { disc: { kind: "disc" } } };
  const one = made(withArrangement(empty, "ring", path));
  const beside = duplicated(one, [], { in: { group: "ring", inner: [] }, key: "disc" }, LIBRARY)!;
  const held = beside.definition.arrangements!.ring as Arrangement;
  assert.deepEqual(Object.keys(held.each), ["disc", "disc 2"]);
  assert.equal(beside.at.key, "disc 2");

  const turns = made(withArrangement(empty, "ring", withRule(path, "one each")));
  const next = duplicated(turns, [], { in: { group: "ring", inner: [] }, key: "disc" }, LIBRARY)!;
  const filled = next.definition.arrangements!.ring as Arrangement;
  assert.equal(filled.each["disc 2"]!.where, "i == 1");
  let full = made(next.definition);
  full = made(duplicated(full, [], { in: { group: "ring", inner: [] }, key: "disc" }, LIBRARY)!.definition);
  const more = duplicated(full, [], { in: { group: "ring", inner: [] }, key: "disc" }, LIBRARY)!.definition.arrangements!.ring as Arrangement;
  assert.equal(more.count, 4);
  assert.equal(more.each["disc 4"]!.where, "i == 3");
});

for (const [name, { scene }] of part(Object.entries(BUILT_IN))) {
  sweep(`every shape, group and thing held in ${name} can be made again, and runs`, () => {
    const registry = registryOf(scene, LIBRARY);
    for (const { definition: written, racks } of Object.values(scene.entities)) {
      const definition = made(written, registry);
      const own = Object.entries(definition.components ?? {}).filter(([, use]) => use.made === undefined).map(([key]) => ({ key }));
      const groups = Object.keys(definition.arrangements ?? {}).map((key) => ({ key }));
      const held = groups.flatMap(({ key: group }) => {
        const root = madeAt(definition.arrangements![group]!, []);
        return root !== undefined && isArrangement(root) ? Object.keys(root.each).map((key) => ({ in: { group, inner: [] }, key })) : [];
      });
      for (const at of [...own.slice(0, 4), ...groups.slice(0, 3), ...held.slice(0, 3)]) {
        if (!canDuplicate(definition, at, registry)) continue;
        const { definition: next, racks: on, at: now } = duplicated(definition, racks, at, registry)!;
        assert.notEqual(now.key, at.key);
        for (const [property, value] of Object.entries(played(made(next, registry), on, registry, 40))) assert.ok(value === undefined || Number.isFinite(value), `${property} is ${value}`);
      }
    }
  });
}
