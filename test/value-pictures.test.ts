// A view's values as pictures (web/ui/value-pictures.ts): which value has which, and the line a shape is drawn with.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { controlName, withControl, type ArrangementRoot, type ShapeMade } from "../src/scene/index.ts";
import { writing } from "../web/ui/components.ts";
import { pathOf, pictureName } from "../web/ui/value-pictures.ts";

test("a value has the picture of what it does; values that are one thing have the same", () => {
  assert.equal(pictureName("angle", "turn"), "turn");
  assert.deepEqual([pictureName("x", "across"), pictureName("y", "down")], ["place", "place"]);
  // A shape's size shown as its sides, whichever property that is.
  assert.deepEqual([pictureName("radius", "width"), pictureName("tall", "height"), pictureName("stretch", "width")], ["size", "size", "size"]);
  // A line's thickness is no side of it.
  assert.equal(pictureName("width", "thickness"), "shape");
  assert.equal(pictureName("corner radius", "x"), undefined);
  assert.equal(pictureName("toString", "toString"), undefined);
});

test("round corners are cut in from each corner, no further than half a side", () => {
  const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  assert.equal(pathOf(square, true), "M0.0 0.0L10.0 0.0L10.0 10.0L0.0 10.0Z");
  assert.ok(pathOf(square, true, 2).startsWith("M0.0 2.0Q0.0 0.0 2.0 0.0L8.0 0.0Q10.0 0.0 10.0 2.0"));
  assert.equal(pathOf(square, true, 99), pathOf(square, true, 5));
});

test("a library shape written out for a colour of its own keeps its place once", () => {
  const root = { use: "circle", knobs: { size: 60 }, path: { x: 50, angle: 20 } } as unknown as ArrangementRoot;
  const component = "it";
  const made = withControl("it", root, component, "fill.h", 40, LIBRARY) as unknown as { readonly path?: unknown; readonly properties: Readonly<Record<string, unknown>> } | undefined;
  assert.ok(made !== undefined, controlName.each("it", [], ""));
  assert.equal(made.properties.x, 50);
  assert.equal(made.properties.angle, 20);
  assert.equal(made.path, undefined);
});

test("two numbers moved by one finger are both kept, each written onto the last", () => {
  const kept: unknown[] = [];
  const its = writing<ShapeMade>({ shape: "disc", properties: { x: 1, y: 2 } } as unknown as ShapeMade, (next) => void kept.push(next));
  for (const key of ["x", "y"]) its.set({ ...its.made, properties: { ...its.made.properties, [key]: 9 } } as ShapeMade);
  assert.deepEqual((kept.at(-1) as ShapeMade).properties, { x: 9, y: 9 });
  // One refused is not written on.
  const refusing = writing<ShapeMade>(its.made, () => "no");
  refusing.set({ ...its.made, properties: {} } as ShapeMade);
  assert.equal(refusing.made, its.made);
});
