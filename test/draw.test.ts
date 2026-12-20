// The drawing (web/render/draw.ts): every component one row of one instanced
// mesh, in draw order, hidden ones left out. Runs in Node: three's objects
// are made, nothing is sent to a GPU.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { drawScene } from "../web/render/draw.ts";
import { ROW, SHAPES } from "../web/render/shapes.ts";
import { TESSELLATION } from "../web/scenes/tessellation.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const KINDS = Object.keys(SHAPES);

/** The drawn rows: each one's kind, x, and size of its square. */
function rows(stage: THREE.Scene, count: number): { kind: string; x: number; extent: number }[] {
  const meshes = stage.children.filter((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh[];
  assert.equal(meshes.length, 1, "one mesh draws everything");
  const data = (meshes[0]!.geometry.getAttribute("shapePlace") as THREE.InterleavedBufferAttribute).data.array as Float32Array;
  return Array.from({ length: count }, (_, i) => ({ kind: KINDS[data[i * ROW + 3]!]!, x: data[i * ROW]!, extent: data[i * ROW + 2]! }));
}

const LAYERED: EntityDefinition = {
  components: {
    glow: { kind: "glow", properties: { x: { rest: 1 } } },
    disc: { kind: "disc", properties: { x: { rest: 2 } } },
    ring: { kind: "ring", properties: { x: { rest: 3 } } },
    top: { kind: "ring", layer: 9, properties: { x: { rest: 4 } } },
  },
  properties: {},
  nodes: {},
  links: [],
  exposes: { properties: [], events: {} },
};

const scene = (entities: SceneDefinition["entities"]): SceneDefinition => ({ inputs: DEFAULT_INPUTS, entities });

test("draws every component as a row, by layer, then in the entity's order; a component's own layer wins", () => {
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  drawing.sync(createScene(scene({ a: { definition: LAYERED, racks: [], position: { x: 0, y: 0 } } }), LIBRARY));
  assert.equal(drawing.count, 4);
  // Rings (1), discs (2), glows (3), then the ring put on layer 9.
  assert.deepEqual(rows(stage, 4).map((r) => [r.kind, r.x]), [["ring", 3], ["disc", 2], ["glow", 1], ["ring", 4]]);
});

test("an entity not shown is left out, and the rows stay packed", () => {
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  const running = createScene(scene({
    a: { definition: LAYERED, racks: [], position: { x: 0, y: 0 } },
    b: { definition: LAYERED, racks: [], position: { x: 100, y: 0 } },
  }), LIBRARY);
  drawing.sync(running);
  assert.equal(drawing.count, 8);
  drawing.sync(running, (name) => name === "b");
  assert.equal(drawing.count, 4);
  assert.ok(rows(stage, 4).every((r) => r.x > 100), "only b's components");
});

test("grows past its first size, and one mesh still draws them all", () => {
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  const field: SceneDefinition = { ...TESSELLATION, entities: { tile: { ...TESSELLATION.entities.tile, repeat: { layout: "hex", rings: 12, gap: 36 } } } };
  drawing.sync(createScene(field, LIBRARY));
  assert.equal(drawing.count, 469);
  assert.ok(rows(stage, 469).every((r) => r.kind === "polygon" && r.extent > 0));
});
