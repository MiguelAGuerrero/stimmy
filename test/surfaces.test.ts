// What a frame asks of a scene's looks, worked out once (web/surfaces.ts), and
// clipped shapes drawn straight onto what they are inside of (web/render/draw.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, layout, reachOf, stepScene } from "../src/scene/index.ts";
import { drawScene, isLaid, isPlainInside, type Op } from "../web/render/draw.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { createSurfaces } from "../web/surfaces.ts";

const DT = 1 / 120;

test("a scene is laid out once a frame, however many ask and however many steps it takes", () => {
  const world = createScene(BUILT_IN.orbitals!.scene, LIBRARY);
  const [name] = Object.keys(world.entities) as [string];
  const surfaces = createSurfaces(world, LIBRARY);
  const { definition } = world.entities[name]!;
  const now = () => layout(definition, world.entities[name]!.state.values, LIBRARY);
  stepScene(world, [], DT);
  surfaces.fresh();
  const first = now();
  assert.deepEqual(surfaces.places(name), first);
  assert.equal(surfaces.reach(name), reachOf(definition, world.entities[name]!.state.values, LIBRARY));
  for (let k = 0; k < 30; k++) stepScene(world, [], DT);
  assert.deepEqual(surfaces.places(name), first, "the frame's, still");
  surfaces.fresh();
  assert.deepEqual(surfaces.places(name), now(), "the next frame, where it is now");
  assert.notDeepEqual(surfaces.places(name), first);
});

test("a thing edited is laid out again at once", () => {
  const world = createScene(BUILT_IN.circle!.scene, LIBRARY);
  const surfaces = createSurfaces(world, LIBRARY);
  const reach = surfaces.reach("circle");
  const live = world.entities.circle!;
  const { disc } = live.definition.components!;
  const definition = { ...live.definition, components: { ...live.definition.components, disc: { ...disc!, properties: { ...disc!.properties, x: { rest: 500 } } } } };
  (world.entities as Record<string, typeof live>).circle = { ...live, definition, state: { ...live.state, values: { ...live.state.values, "disc.x": 500 } } };
  assert.ok(surfaces.reach("circle") > reach + 400);
});

test("orbitals: day and night are drawn inside their worlds with no picture of their own", () => {
  const world = createScene(BUILT_IN.orbitals!.scene, LIBRARY);
  stepScene(world, [], DT);
  const drawing = drawScene(new THREE.Scene());
  drawing.sync(world);
  const inside: boolean[] = [];
  const visit = (ops: readonly Op[]): void => ops.forEach((op) => {
    if (!isLaid(op)) return;
    if (op.inside) inside.push(isPlainInside(op));
    visit(op.ops);
  });
  visit(drawing.ops!);
  assert.ok(inside.length >= 7 && inside.every(Boolean), String(inside));
});
