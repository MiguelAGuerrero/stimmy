// The drawing (web/render/draw.ts): every component one row of one instanced
// mesh, in draw order, hidden ones left out. Runs in Node: three's objects
// are made, nothing is sent to a GPU.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, stepScene, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { drawScene } from "../web/render/draw.ts";
import { KINDS, packFrame, ROW, SHAPES } from "../web/render/shapes.ts";
import { TESSELLATION } from "../web/scenes/tessellation.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";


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
    top: { kind: "ring", properties: { x: { rest: 4 } } },
  },
  properties: {},
  nodes: {},
  links: [],
  exposes: { properties: [], events: {} },
};

const scene = (entities: SceneDefinition["entities"]): SceneDefinition => ({ inputs: DEFAULT_INPUTS, entities });

test("draws every component as a row, back to front in the entity's order, else as they are written", () => {
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  drawing.sync(createScene(scene({ a: { definition: LAYERED, racks: [], position: { x: 0, y: 0 } } }), LIBRARY));
  assert.equal(drawing.count, 4);
  assert.deepEqual(rows(stage, 4).map((r) => [r.kind, r.x]), [["glow", 1], ["disc", 2], ["ring", 3], ["ring", 4]]);
  drawing.sync(createScene(scene({ a: { definition: { ...LAYERED, order: ["top", "disc"] }, racks: [], position: { x: 0, y: 0 } } }), LIBRARY));
  assert.deepEqual(rows(stage, 4).map((r) => r.x), [4, 2, 1, 3], "what the order does not name is in front");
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

// The audit of steps 102 and 105 (step 111).

test("an entity and a template's instance never share a key: \"spark 0\" is drawn beside the template \"spark\"", () => {
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  const running = createScene({
    ...scene({ "spark 0": { definition: LAYERED, racks: [], position: { x: 0, y: 0 } } }),
    templates: { spark: { definition: LAYERED, racks: [], position: { x: 0, y: 0 }, size: 2, life: 1 } },
  }, LIBRARY);
  drawing.sync(running);
  drawing.sync(running);
  assert.equal(drawing.count, 4, "the entity's four components; the instances are not live");
});

test("across entities, rows follow the scene's order, and follow it again when it changes", () => {
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  const one: EntityDefinition = { ...LAYERED, components: { disc: { kind: "disc" } } };
  const running = createScene(scene({
    a: { definition: one, racks: [], position: { x: 10, y: 0 } },
    b: { definition: one, racks: [], position: { x: 20, y: 0 } },
  }), LIBRARY);
  drawing.sync(running);
  assert.deepEqual(rows(stage, 2).map((r) => r.x), [10, 20]);
  drawing.sync({ ...running, entities: { b: running.entities.b!, a: running.entities.a! } });
  assert.deepEqual(rows(stage, 2).map((r) => r.x), [20, 10]);
});

test("hue and turn reach the GPU wrapped into one turn", () => {
  const out = new Float32Array(ROW);
  SHAPES.polygon!.pack({ "fill.l": 0.5, "fill.c": 0.1, "fill.h": 725, radius: 10, sides: 6, star: 0, alpha: 1, angle: 765 }, 0, 0, out, 0);
  assert.ok(Math.abs(out[6]! - 5) < 1e-4, `hue ${out[6]}`);
  packFrame({ angle: 765 }, out, 0);
  assert.ok(Math.abs(Math.atan2(out[14]!, out[13]!) - Math.PI / 4) < 1e-5, `turn ${out[13]} ${out[14]}`);
  SHAPES.disc!.pack({ "fill.l": 0.5, "fill.c": 0.1, "fill.h": -30, radius: 10 }, 0, 0, out, 0);
  assert.ok(Math.abs(out[6]! - 330) < 1e-4, `hue ${out[6]}`);
});

test("a group's copies draw the same rows read from their columns as read one by one", () => {
  const field = { ...TESSELLATION, entities: { tile: { ...TESSELLATION.entities.tile, repeat: { layout: "hex" as const, rings: 3, gap: 30 } } } };
  const all = (lanes: boolean) => {
    const world = createScene(field, LIBRARY, { lanes });
    for (let i = 0; i < 90; i++) stepScene(world, [{ input: "note", value: 1 }, ...(i === 10 ? [{ input: "hit", value: 1, to: ["tile 5"] }] : [])], 1 / 120);
    const stage = new THREE.Scene();
    const drawing = drawScene(stage);
    drawing.sync(world);
    drawing.sync(world);
    const mesh = stage.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh;
    const data = (mesh.geometry.getAttribute("shapePlace") as THREE.InterleavedBufferAttribute).data.array as Float32Array;
    return Array.from(data.subarray(0, drawing.count * ROW));
  };
  const laned = all(true);
  assert.ok(laned.length > 0);
  assert.deepStrictEqual(laned, all(false));
});

test("says the box its shapes are lit in, y up; none lit, an empty one", () => {
  const disc = (x: number, y: number): EntityDefinition => ({ ...LAYERED, components: { disc: { kind: "disc", properties: { x: { rest: x }, y: { rest: y }, radius: { rest: 10 } } } } });
  const world = createScene(scene({ a: { definition: disc(-100, 30), racks: [], position: { x: 0, y: 0 } }, b: { definition: disc(5, 0), racks: [], position: { x: 200, y: -50 } } }), LIBRARY);
  const drawing = drawScene(new THREE.Scene());
  drawing.sync(world);
  // A disc's square is 2 wider than it each way.
  assert.deepEqual({ ...drawing.lit }, { left: -112, right: 217, bottom: -42, top: 62 });
  drawing.sync(world, () => false);
  assert.ok(drawing.lit.left > drawing.lit.right);
});
