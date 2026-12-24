// Ceremonies (web/ceremony.ts): how a scene closes, and opens again.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three/webgpu";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, stepScene } from "../src/scene/index.ts";
import { CEREMONIES, GATHERS, lightAt, perform } from "../web/ceremony.ts";
import { drawScene } from "../web/render/draw.ts";
import { CORNER_ROW, ROW } from "../web/render/shapes.ts";
import { SCENES } from "../web/scenes/index.ts";
import { JOURNEY } from "../web/session.ts";

const MIDDLE = { x: 0, y: 0 };
const isMesh = (it: THREE.Object3D): it is THREE.Mesh<THREE.InstancedBufferGeometry> => (it as THREE.Mesh).isMesh && (it as THREE.Mesh<THREE.InstancedBufferGeometry>).geometry.instanceCount > 0;
function opened(name: string) {
  const world = createScene(SCENES[name]!.scene, LIBRARY);
  for (let k = 0; k < 60; k++) stepScene(world, [], 1 / 120);
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  drawing.sync(world);
  const floats = (attribute: string, size: number) => stage.children.filter(isMesh).flatMap((mesh) => {
    const buffer = (mesh.geometry.getAttribute(attribute) as THREE.InterleavedBufferAttribute | undefined)?.data;
    return buffer === undefined ? [] : [...(buffer.array as Float32Array).slice(0, mesh.geometry.instanceCount * size)];
  });
  return { world, stage, drawing, rows: () => floats("shapePlace", ROW), corners: () => floats("shapeCorners0", CORNER_ROW) };
}
/** How much of a row shows: what is left of its last float once how it covers is taken off. */
const shows = (rows: readonly number[], o: number) => rows[o + 15]! - 2 * Math.floor(rows[o + 15]! / 2 + 0.1);

test("every ceremony is a scene's of the journey", () => {
  for (const name of Object.keys(CEREMONIES)) assert.ok(JOURNEY.includes(name), name);
});

test("a scene not closing is drawn as it is", () => {
  const { stage, drawing, rows } = opened("lotus");
  const before = rows();
  assert.equal(perform(stage, drawing, GATHERS, 0, MIDDLE), drawing);
  assert.deepEqual(rows(), before);
});

for (const name of JOURNEY) test(`${name} begins to close from where it is, and nothing of it is left at the end`, () => {
  const { world, stage, drawing, rows, corners } = opened(name);
  const before = rows();
  perform(stage, drawing, CEREMONIES[name] ?? GATHERS, 1e-3, MIDDLE);
  rows().forEach((float, k) => assert.ok(Math.abs(float - before[k]!) < 0.5, `float ${k % ROW} jumps from ${before[k]} to ${float}`));
  for (const gone of [0.3, 0.6, 1]) {
    drawing.sync(world);
    const { lit } = perform(stage, drawing, CEREMONIES[name] ?? GATHERS, gone, MIDDLE);
    const now = [...rows(), ...corners(), ...Object.values(lit)];
    assert.ok(now.every(Number.isFinite), `all finite at ${gone}`);
  }
  const last = rows();
  for (let o = 0; o < last.length; o += ROW) assert.ok(shows(last, o) < 1e-3, `row ${o / ROW} still shows`);
  // Written again, it is whole again.
  drawing.sync(world);
  rows().forEach((float, k) => assert.ok(Math.abs(float - before[k]!) < 1e-6));
});

test("the outer parts go first where a ceremony says so", () => {
  const { stage, drawing, rows } = opened("lotus");
  const before = rows();
  perform(stage, drawing, GATHERS, 0.35, MIDDLE);
  const after = rows();
  const left = (o: number) => Math.hypot(after[o]!, after[o + 1]!) / Math.hypot(before[o]!, before[o + 1]!);
  const parts = Array.from({ length: before.length / ROW }, (_, k) => k * ROW).filter((o) => Math.hypot(before[o]!, before[o + 1]!) > 10);
  parts.sort((a, b) => Math.hypot(before[a]!, before[a + 1]!) - Math.hypot(before[b]!, before[b + 1]!));
  assert.ok(left(parts.at(-1)!) < left(parts[0]!));
});

test("the light comes up as the last of a scene goes", () => {
  assert.equal(lightAt(0), 0);
  assert.equal(lightAt(0.5), 0);
  assert.equal(lightAt(1), 1);
});
