import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, expandRepeats, exposedValues, heldValues, layout, withProperty, type EntityDefinition, type EntryUse, type Made, type ShapeMade } from "../src/scene/index.ts";
import { writer, writing } from "../web/ui/components.ts";
import { grouped, movedLayer } from "../web/ui/layer-edits.ts";

const RING: EntryUse = { use: "solid ring", knobs: { size: 40 }, path: { scale: 2, x: 10, y: -5, angle: 30, opacity: 0.5, blend: "add" } };
const UI = { registry: LIBRARY } as Parameters<typeof writer>[1];

const definitionOf = (arrangements: EntityDefinition["arrangements"]): EntityDefinition => ({ components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: arrangements! });

/** Where the ring is drawn, and how large. */
function drawn(definition: EntityDefinition) {
  const whole = expandRepeats(definition, LIBRARY);
  const world = createScene({ entities: { it: { definition, racks: [], position: { x: 0, y: 0 } } } } as never, LIBRARY);
  const live = (world.entities as unknown as Record<string, { entity: never; state: never }>).it!;
  const places = layout(whole, exposedValues(live.entity, live.state), LIBRARY);
  const name = Object.keys(whole.components!).find((key) => whole.components![key]!.kind === "disc")!;
  const { x, y, angle, scale } = places[name]!;
  return [x, y, angle, scale].map((n) => +n.toFixed(2));
}

test("a held library shape keeps its place, turn, scale and look when a value it has no knob for is changed", () => {
  // One with no size of its own, as a scene from before may hold, too.
  const { knobs: _size, ...bare } = RING;
  for (const ring of [RING, bare]) for (const key of ["strokeWidth", "fillAmount", "stroke.h"]) {
    let kept: Made = ring;
    const its = writing<EntryUse | ShapeMade>(ring, (next) => void (kept = next));
    writer(its, UI, key)(0.7);
    const { [key]: _was, ...before } = heldValues(ring, LIBRARY)!;
    const { [key]: now, ...after } = heldValues(kept, LIBRARY)!;
    assert.equal(now, 0.7);
    assert.deepEqual(after, before, key);
    assert.equal((kept as Made as { blend?: string }).blend, "add");
  }
});

test("a shape written out is drawn where it was, put in a group and taken out of one", () => {
  const out = { kind: "disc", properties: { radius: 40, fillAmount: 0, strokeWidth: 3 }, path: { scale: 2, x: 10, y: -5, angle: 30 } };
  const alone = definitionOf({ ring: out as never });
  assert.deepEqual(drawn(alone), [10, -5, 30, 2]);
  const put = grouped(alone, { key: "ring" }, LIBRARY);
  assert.deepEqual(drawn(put.definition), [10, -5, 30, 2]);
  const inside = definitionOf({ group: { count: 1, steps: [], path: { x: 20, scale: 1.5 }, each: { ring: { kind: "disc", properties: { radius: 40, scale: 2, x: 10 } } } } as never });
  assert.deepEqual(drawn(inside), [35, 0, 0, 3]);
  const taken = movedLayer(inside, { in: { group: "group", inner: [] }, key: "ring" }, undefined, 0, LIBRARY);
  assert.deepEqual(drawn(taken.definition), [35, 0, 0, 3]);
});

test("a solid ring made larger or smaller keeps its stroke as thick", () => {
  for (const key of ["radius", "stretch", "tall"]) {
    let kept: Made = RING;
    const its = writing<EntryUse | ShapeMade>(RING, (next) => void (kept = next));
    writer(its, UI, key)(key === "radius" ? 100 : 2);
    writer(its, UI, "radius")(130);
    const { strokeWidth, radius, scale } = heldValues(kept, LIBRARY)!;
    assert.deepEqual([strokeWidth, radius, scale], [10, 130, 2], key);
  }
  const alone = definitionOf({ ring: { use: "solid ring", knobs: { size: 60 } } as never });
  const now = withProperty(expandRepeats(alone, LIBRARY), "ring.radius", { rest: 120 }, LIBRARY);
  const [use] = Object.values(expandRepeats(now, LIBRARY).components!);
  assert.deepEqual([use!.properties!.radius!.rest, use!.properties!.strokeWidth!.rest], [120, 15]);
});
