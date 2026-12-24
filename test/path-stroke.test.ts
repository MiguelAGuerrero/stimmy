// A path with a stroke (docs/path-plan.md, "One path for shapes and layouts"):
// the line its layout lays copies along, drawn. Its width and colour are the
// path's own properties, kept in the group's settings.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { COMPONENTS, LIBRARY } from "../src/library/index.ts";
import { controlsOf, createScene, expandRepeats, isSeen, layersOf, pathName, withControl, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";
import { drawScene } from "../web/render/draw.ts";
import { ROW } from "../web/render/shapes.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const root = (use: string, path: Record<string, number> = {}): ArrangementRoot => ({ count: 6, steps: [{ use }], each: {}, path }) as unknown as ArrangementRoot;
const entity = (arrangement: ArrangementRoot): EntityDefinition => ({ components: {}, arrangements: { it: arrangement }, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } });
function drawn(definition: EntityDefinition) {
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  drawing.sync(createScene({ inputs: DEFAULT_INPUTS, entities: { a: { definition, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY));
  const data = ((stage.children[0] as THREE.Mesh).geometry.getAttribute("shapePlace") as THREE.InterleavedBufferAttribute).data.array;
  return { drawing, row: (k: number) => Array.from(data.slice(k * ROW, (k + 1) * ROW)) };
}

test("a path has a stroke and its colour, and is unseen until the stroke is more than nothing", () => {
  const kind = COMPONENTS.path!;
  assert.equal(kind.properties.strokeWidth!.rest, 0);
  assert.equal(kind.seenBy, "strokeWidth");
  for (const part of ["l", "c", "h"]) assert.equal(kind.properties[`stroke.${part}`]!.with, "strokeWidth");
  const made = (path: Record<string, number>) => expandRepeats(entity(root("ring", path)), LIBRARY);
  const seenIn = (definition: EntityDefinition) => isSeen(definition.components![pathName("it")]!, LIBRARY);
  assert.equal(seenIn(made({})), false);
  assert.equal(seenIn(made({ strokeWidth: 4 })), true);
  assert.equal(layersOf(made({ strokeWidth: 4 }), LIBRARY).some((layer) => layer.component === pathName("it") && layer.seen), true);
});

test("its stroke is a control of the group, written into the group's own settings", () => {
  const plain = root("ring");
  const stroke = (of: ArrangementRoot) => controlsOf("it", of, LIBRARY).find((control) => control.component === pathName("it"))?.slots.find((slot) => slot.property === "strokeWidth");
  const slot = stroke(plain);
  assert.ok(slot, "the stroke is offered where the path's place is");
  const wide = withControl("it", plain, pathName("it"), "strokeWidth", 5, LIBRARY)!;
  assert.equal((wide.path as Record<string, unknown>).strokeWidth, 5);
  assert.equal(stroke(wide)!.kind.rest, 5);
});

test("drawn, it is a run of short lines along its layout, none without a stroke", () => {
  assert.equal(drawn(entity(root("ring"))).drawing.count, 0);
  const ring = drawn(entity(root("ring", { strokeWidth: 4, "stroke.h": 40 })));
  assert.ok(ring.drawing.count > 12 && ring.drawing.count < 200, `${ring.drawing.count} rows`);
  // Every piece is as far from the middle as the rest: a circle.
  const far = Array.from({ length: ring.drawing.count }, (_, k) => Math.hypot(ring.row(k)[0]!, ring.row(k)[1]!));
  assert.ok(Math.max(...far) - Math.min(...far) < 1, "a ring's stroke is round");
  assert.ok(far[0]! > 10);
  const line = drawn(entity(root("line", { strokeWidth: 4 })));
  assert.ok(line.drawing.count >= 1 && line.drawing.count < ring.drawing.count, "a straight line takes few rows");
});
