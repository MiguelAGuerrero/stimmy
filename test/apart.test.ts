// A shape that holds others, taken apart into a real group (step 296): drawn as it was, and then the shape's place its own.
import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY } from "../src/library/index.ts";
import { instantiate, layersOf, layout, type EntityDefinition } from "../src/scene/index.ts";
import { CIRCLE } from "../web/entities/circle.ts";
import { apart, groupName, groupedRound, separable } from "../web/ui/layer-edits.ts";

const circle = CIRCLE as unknown as EntityDefinition;

test("a shape taken apart from what it holds is laid out as it was", () => {
  const moved: EntityDefinition = { ...circle, components: { ...circle.components, disc: { ...circle.components!.disc!, properties: { ...circle.components!.disc!.properties, x: { rest: 30 }, y: { rest: -12 }, scale: { rest: 1.5 }, angle: { rest: 40 }, opacity: { rest: 0.5 } }, blend: "multiply" } } };
  assert.ok(separable(moved, "disc"));
  const made = apart(moved, "disc");
  const [was, now] = [layout(moved, {}, LIBRARY), layout(made, {}, LIBRARY)];
  for (const name of Object.keys(was)) for (const key of ["x", "y", "scale", "angle", "reach"] as const) assert.ok(Math.abs(was[name]![key] - now[name]![key]) < 1e-9, `${name}.${key}`);
  // The group has the place, the opacity and the blend; the shape is at rest in it, beside what it held.
  const group = made.components![groupName("disc")]!;
  assert.equal(group.kind, "pivot");
  assert.equal(group.properties?.x?.rest, 30);
  assert.equal(group.properties?.opacity?.rest, 0.5);
  assert.equal(group.blend, "multiply");
  assert.equal(made.components!.disc!.parent, groupName("disc"));
  assert.equal(made.components!.disc!.properties?.x, undefined);
  assert.equal(made.components!.disc!.properties?.radius?.rest, 80);
  assert.equal(made.components!.halo!.parent, groupName("disc"));
  assert.equal(made.components!.halo!.around, "disc");
  assert.equal(groupedRound(made, groupName("disc")), "disc");
  // It runs, and is not taken apart twice.
  instantiate(made, Object.keys(made.racks ?? {}), LIBRARY);
  assert.equal(apart(made, "disc"), made);
  assert.equal(allApart(made), made);
});

test("the shape moved by itself leaves what was round it where it was, still at its edge", () => {
  const made = apart(circle, "disc");
  const now = layout(made, { "disc.x": 50, "disc.radius": 100 }, LIBRARY);
  assert.equal(now.disc!.x, 50);
  assert.equal(now.halo!.x, 0);
  assert.equal(now.halo!.reach, 124);
});

test("the shape is behind what it held, as it was", () => {
  const made = apart(circle, "disc");
  const [group] = layersOf(made, LIBRARY);
  assert.equal(group!.component, groupName("disc"));
  assert.equal((group!.holds.find((it) => it !== null) as { component: string }).component, "disc");
});

test("a shape whose place something moves is left as it is", () => {
  const linked: EntityDefinition = { ...circle, links: [...(circle.links ?? []), { from: "beatGate", to: "disc.x", scale: 10 }] } as EntityDefinition;
  assert.equal(separable(linked, "disc"), false);
  assert.equal(apart(linked, "disc"), linked);
  // One that holds nothing is no group.
  assert.equal(separable(circle, "halo"), false);
});

// Every built-in scene: each entity taken apart where it can be is laid out and stacked as it was.
import { SCENES } from "../web/scenes/index.ts";
import { allApart } from "../web/ui/layer-edits.ts";
import { expandRepeats, type Layer } from "../src/scene/index.ts";

const drawn = (layers: readonly (Layer | null)[], out: string[] = []): string[] => {
  for (const layer of layers) {
    if (layer === null) continue;
    if (layer.seen) out.push(layer.component);
    drawn(layer.holds, out);
  }
  return out;
};

test("every built-in scene is laid out and stacked as it was once its shapes are groups", () => {
  let groups = 0;
  for (const [scene, { scene: written }] of Object.entries(SCENES)) {
    for (const [name, placement] of Object.entries(written.entities)) {
      const made = allApart(placement.definition);
      if (made === placement.definition) continue;
      groups++;
      const [before, after] = [expandRepeats(placement.definition, LIBRARY), expandRepeats(made, LIBRARY)];
      const [was, now] = [layout(before, {}, LIBRARY), layout(after, {}, LIBRARY)];
      for (const part of Object.keys(was)) for (const key of ["x", "y", "scale", "angle", "reach"] as const) assert.ok(Math.abs(was[part]![key] - now[part]![key]) < 1e-9, `${scene} ${name} ${part}.${key}`);
      assert.deepEqual(drawn(layersOf(after, LIBRARY)), drawn(layersOf(before, LIBRARY)), `${scene} ${name}`);
      instantiate(made, [...placement.racks], LIBRARY);
    }
  }
  assert.ok(groups > 0);
});
