// Copies as lanes (src/core/lanes.ts, docs/performance-plan.md step B) are
// held to the reference: n copies stepped as lanes leave each copy exactly as
// `referenceStep` leaves it stepped alone, through the same inputs, at every
// step: the scenes' repeated placements, and a patch with every kind of node.

import { test } from "node:test";
import assert from "node:assert/strict";
import { carryLanes, createLanes, createState, laneSnapshot, laneView, lanesSettled, isSettled, LanesDiffer, referenceStep, stepLanes, type Patch, type State } from "../src/core/index.ts";
import { createPool, createScene, isLive, isSceneSettled, moveEntity, replaceEntity, stepPool, stepScene, wake } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { SCENES } from "../web/scenes/index.ts";
import { TESSELLATION } from "../web/scenes/tessellation.ts";
import { everyNode } from "./every-node.ts";

function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Steps `patches` as lanes and each alone with the reference, comparing every copy at every step. */
function holdTo(patches: readonly Patch[], steps: number, seed: number): void {
  const lanes = createLanes(patches);
  const alone: State[] = patches.map((patch) => createState(patch));
  const names = Object.keys(lanes.inputs);
  const given = patches.map(() => ({}) as Record<string, number>);
  const next = random(seed);
  for (let i = 0; i < steps; i++) {
    for (const name of names) {
      // Sometimes every copy at once (a broadcast), sometimes one copy (a finger on it).
      const r = next();
      const value = next() < 0.5 ? (next() < 0.5 ? 0 : 1) : next();
      if (r < 0.03) for (const g of given) g[name] = value;
      else if (r < 0.1) given[Math.floor(next() * patches.length)]![name] = value;
    }
    patches.forEach((_, lane) => {
      for (const name of names) lanes.inputs[name]![lane] = given[lane]![name] ?? 0;
    });
    const r = next();
    const dt = r < 0.9 ? 1 / 120 : r < 0.97 ? 1 / 30 : 0.75;
    stepLanes(lanes, dt);
    patches.forEach((patch, lane) => referenceStep(patch, alone[lane]!, given[lane]!, dt));
    for (let lane = 0; lane < patches.length; lane++) {
      assert.deepStrictEqual(laneSnapshot(lanes, lane), alone[lane], `copy ${lane} differs at step ${i}`);
    }
    if (i % 50 === 0) assert.equal(lanesSettled(lanes), alone.every(isSettled), `settled differs at step ${i}`);
  }
}

/** Each repeated placement's copies' patches in a scene: the entities' and their feeds'. */
function copiesOf(definition: Parameters<typeof createScene>[0]): Patch[][] {
  const scene = createScene(definition, LIBRARY);
  const out: Patch[][] = [];
  for (const [name, placement] of Object.entries(definition.entities)) {
    if (placement.repeat === undefined) continue;
    const copies = Object.keys(scene.entities).filter((n) => n.startsWith(`${name} `)).map((n) => scene.entities[n]!);
    out.push(copies.map((c) => c.entity.patch));
    if (copies[0]!.feed !== undefined) out.push(copies.map((c) => c.feed!.patch));
  }
  return out;
}

for (const [name, entry] of Object.entries(SCENES)) {
  const groups = copiesOf(entry.scene);
  if (groups.length === 0) continue;
  test(`lanes match the reference for the copies in the ${name} scene`, () => {
    groups.forEach((patches, g) => holdTo(patches.slice(0, 24), 400, 3 + g));
  });
}

test("lanes match the reference on every kind of node, copies differing in a constant or not", () => {
  holdTo([2, 2, 3, 0.5, 2].map(everyNode), 2000, 1);
  holdTo([2, 2, 2].map(everyNode), 2000, 2);
});

test("what no copy can change is worked out once", () => {
  const [tiles] = copiesOf(TESSELLATION);
  const lanes = createLanes(tiles!);
  assert.ok(lanes.shared.size > 0, "nothing shared");
  // A constant all copies agree on is shared; inputs never are.
  const one = createLanes([everyNode(2), everyNode(2)]);
  assert.ok(one.shared.has("k"));
  assert.ok(!one.shared.has("sum"));
  assert.ok(!createLanes([everyNode(2), everyNode(3)]).shared.has("k"));
});

test("copies that differ in more than constants cannot be lanes", () => {
  const other: Patch = { ...everyNode(), properties: { ...everyNode().properties, extra: { rest: 0 } } };
  assert.throws(() => createLanes([everyNode(), other]), LanesDiffer);
});

test("a copy's view reads the lanes live, and carrying keeps memory", () => {
  const patches = [everyNode(2), everyNode(3)];
  const lanes = createLanes(patches);
  const view = laneView(lanes, 1);
  lanes.inputs.press![1] = 1;
  for (let i = 0; i < 30; i++) stepLanes(lanes, 1 / 120);
  assert.deepStrictEqual({ ...view.values }, laneSnapshot(lanes, 1).values);
  assert.equal(view.nodes.since!.output, laneSnapshot(lanes, 1).nodes.since!.output);
  assert.ok("mood" in view.nodes && Object.keys(view.nodes).length === Object.keys(laneSnapshot(lanes, 1).nodes).length);
  assert.throws(() => {
    (view.values as Record<string, number>).level = 3;
  });
  const carried = carryLanes(lanes, [everyNode(2), everyNode(3)]);
  assert.deepStrictEqual(laneSnapshot(carried, 1).nodes.mood, laneSnapshot(lanes, 1).nodes.mood);
});

/** A state as plain data, whether it is a copy's view or a state of its own. */
const plain = (s: State) => ({ time: s.time, nodes: Object.fromEntries(Object.keys(s.nodes).map((k) => [k, s.nodes[k]])), links: s.links, wanted: { ...s.wanted }, values: { ...s.values } });

test("a scene runs its copies as lanes exactly as it runs them alone", () => {
  const field = { ...TESSELLATION, entities: { tile: { ...TESSELLATION.entities.tile, repeat: { layout: "hex" as const, rings: 3, gap: 30 } } } };
  const laned = createScene(field, LIBRARY);
  const alone = createScene(field, LIBRARY, { lanes: false });
  assert.deepStrictEqual(Object.keys(laned.groups), ["tile"]);
  assert.equal(laned.groups.tile!.copies.length, 37);
  assert.deepStrictEqual(alone.groups, {});
  const next = random(5);
  const names = Object.keys(laned.entities);
  for (let i = 0; i < 600; i++) {
    const signals = [
      { input: "note", value: Math.floor(i / 90) % 2 },
      // A finger on one tile, now and then.
      ...(next() < 0.2 ? [{ input: "hit", value: 1, to: [names[Math.floor(next() * names.length)]!] }] : []),
      ...(next() < 0.1 ? [{ input: "hold", value: next(), to: [names[Math.floor(next() * names.length)]!] }] : []),
    ];
    const a = stepScene(laned, signals, 1 / 120);
    const b = stepScene(alone, signals, 1 / 120);
    assert.deepStrictEqual(a, b, `the steps differ at ${i}`);
    if (i % 20 === 0) for (const name of names) assert.deepStrictEqual(plain(laned.entities[name]!.state), plain(alone.entities[name]!.state), `${name} differs at ${i}`);
    assert.equal(isSceneSettled(laned), isSceneSettled(alone));
  }
});

test("changing one copy changes them all, and they carry on as lanes", () => {
  const scene = createScene(TESSELLATION, LIBRARY);
  for (let i = 0; i < 120; i++) stepScene(scene, [{ input: "note", value: 1 }], 1 / 120);
  const before = { ...scene.entities["tile 7"]!.state.values };
  const definition = { ...scene.entities["tile 7"]!.definition };
  replaceEntity(scene, "tile 3", { definition });
  assert.ok(Object.values(scene.groups.tile!.copies).every((copy) => scene.entities[copy]!.definition === definition));
  assert.equal(scene.copies["tile 3"]!.group, "tile");
  assert.deepStrictEqual({ ...scene.entities["tile 7"]!.state.values }, before);
  assert.equal(scene.entities["tile 7"]!.state.time, scene.time);
});

test("moving one copy moves the whole group, its pattern kept", () => {
  const scene = createScene({ ...TESSELLATION, entities: { tile: { ...TESSELLATION.entities.tile, label: "Tile" } } }, LIBRARY);
  assert.equal(scene.groups.tile!.label, "Tile");
  const before = Object.fromEntries(scene.groups.tile!.copies.map((copy) => [copy, scene.placed[copy]!]));
  const three = scene.entities["tile 3"]!.position;
  moveEntity(scene, "tile 3", { x: three.x + 10, y: three.y - 5 });
  for (const copy of scene.groups.tile!.copies) {
    assert.ok(Math.abs(scene.placed[copy]!.x - before[copy]!.x - 10) < 1e-9 && Math.abs(scene.placed[copy]!.y - before[copy]!.y + 5) < 1e-9, copy);
  }
  assert.deepStrictEqual(scene.entities["tile 3"]!.position, { x: three.x + 10, y: three.y - 5 });
});

test("a pool's instances, as lanes, match each stepped alone while it lives", () => {
  for (const [name, entry] of Object.entries(SCENES)) {
    const scene = createScene(entry.scene, LIBRARY);
    for (const [template, live] of Object.entries(scene.templates)) {
      const patch = live.pool.patch;
      const pool = createPool(patch, 6, 0.4);
      const alone: State[] = pool.instances.map(() => createState(patch));
      const next = random(9);
      const inputs = Object.keys(pool.lanes.inputs).filter((input) => input !== "wake");
      for (let i = 0; i < 400; i++) {
        if (next() < 0.06) wake(pool, Object.fromEntries(inputs.map((input) => [input, next() * 2 - 0.5])));
        const r = next();
        const dt = r < 0.9 ? 1 / 120 : 1 / 30;
        // What each live instance steps on, before the pool clears its wake.
        const given = pool.instances.map((instance) => (isLive(pool, instance) ? { ...instance.inputs } : undefined));
        stepPool(pool, dt);
        given.forEach((inputs, k) => {
          if (inputs !== undefined) referenceStep(patch, alone[k]!, inputs, dt);
        });
        pool.instances.forEach((instance, k) => assert.deepStrictEqual(laneSnapshot(pool.lanes, instance.lane), alone[k], `${name} ${template} ${k} differs at step ${i}`));
      }
      assert.ok(pool.wakes > 0);
    }
  }
});
