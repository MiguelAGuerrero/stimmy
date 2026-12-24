// A path with a stroke (docs/path-plan.md, "One path for shapes and layouts"):
// the line its layout lays copies along, drawn. Its width and colour are the
// path's own properties, kept in the group's settings.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { COMPONENTS, LIBRARY } from "../src/library/index.ts";
import { arrange, controlsOf, createScene, expandRepeats, isSeen, layersOf, pathName, withControl, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";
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
  assert.deepEqual(kind.seenBy, ["strokeWidth", "fillAmount"]);
  assert.equal(kind.properties.fillAmount!.rest, 0);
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

test("a closed path is filled as slices from its middle, under its line; an open one has no inside", () => {
  const line = drawn(entity(root("ring", { strokeWidth: 4 }))).drawing.count;
  assert.equal(drawn(entity(root("ring", { fillAmount: 1 }))).drawing.count, line, "a slice for each piece of the line");
  assert.equal(drawn(entity(root("ring", { strokeWidth: 4, fillAmount: 1 }))).drawing.count, line * 2);
  assert.equal(drawn(entity(root("spiral", { fillAmount: 1 }))).drawing.count, 0);
  const slot = (of: string) => controlsOf("it", root(of), LIBRARY).find((control) => control.component === pathName("it"))!.slots.some((slot) => slot.property === "fillAmount");
  assert.ok(slot("ring"));
});

test("a path nested in another, with a stroke, is a path on each copy, drawn there", () => {
  const nest = (path: Record<string, number>): ArrangementRoot => ({ count: 3, steps: [{ use: "ring" }], each: { inner: { count: 4, steps: [{ use: "ring", radius: 10 }], each: {}, path } } }) as unknown as ArrangementRoot;
  const paths = (of: ArrangementRoot) => Object.values(arrange("it", of, LIBRARY)).filter((use) => use.kind === "path" && use.traces !== undefined);
  assert.equal(paths(nest({})).length, 0);
  const made = paths(nest({ strokeWidth: 2 }));
  assert.equal(made.length, 3);
  assert.ok(made.every((use) => use.properties!.strokeWidth!.rest === 2 && isSeen(use, LIBRARY)));
  const one = drawn(entity({ count: 4, steps: [{ use: "ring", radius: 10 }], each: {}, path: { strokeWidth: 2 } } as unknown as ArrangementRoot)).drawing.count;
  assert.equal(drawn(entity(nest({ strokeWidth: 2 }))).drawing.count, one * 3);
});
