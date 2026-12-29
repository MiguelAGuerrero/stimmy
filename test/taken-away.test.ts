import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY } from "../src/library/index.ts";
import { expandRepeats, withProperty, type EntityDefinition } from "../src/scene/index.ts";
import { amountOn, withoutLook } from "../web/ui/taken-away.ts";

const DISC = LIBRARY.components!.disc!;
const definitionOf = (more: Partial<EntityDefinition>): EntityDefinition => expandRepeats({ components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, ...more }, LIBRARY);
const set = (definition: EntityDefinition, values: Record<string, number>) => expandRepeats(Object.entries(values).reduce((next, [key, rest]) => withProperty(next, key, { rest }, LIBRARY), definition), LIBRARY);
const off = (definition: EntityDefinition, component: string, by: string) => expandRepeats(withoutLook(definition, [], component, by, DISC, LIBRARY).definition, LIBRARY);
const written = (made: unknown) => (made as { properties: Record<string, number> }).properties;

test("a fill added to a ring by its colour is taken away, colour and all, and the ring is as it was", () => {
  const ring = set(definitionOf({ arrangements: { ring: { use: "solid ring", knobs: { size: 60 } } as never } }), { "ring.fill.h": 20, "ring.fillAmount": 0.7 });
  const now = off(ring, "ring", "fillAmount");
  assert.equal(written(now.arrangements!.ring).fillAmount, 0);
  assert.equal(Object.hasOwn(written(now.arrangements!.ring), "fill.h"), false);
  assert.equal(written(now.arrangements!.ring).strokeWidth, written(ring.arrangements!.ring).strokeWidth);
});

test("a stroke and a shadow taken away leave nothing written, in a group too", () => {
  const plain = { kind: "disc", properties: { radius: 40 } };
  for (const [arrangements, name, at] of [
    [{ dot: plain }, "dot", (d: EntityDefinition) => d.arrangements!.dot],
    [{ group: { count: 1, steps: [], each: { dot: plain } } }, undefined, (d: EntityDefinition) => (d.arrangements!.group as never as { each: { dot: unknown } }).each.dot],
  ] as const) {
    const definition = definitionOf({ arrangements: arrangements as never });
    const component = name ?? Object.keys(definition.components!).find((key) => definition.components![key]!.kind === "each")!;
    const on = set(definition, { [`${component}.strokeWidth`]: 4, [`${component}.stroke.h`]: 30, [`${component}.shadowAmount`]: 0.7, [`${component}.shadowX`]: 9 });
    assert.equal(written(at(on)).strokeWidth, 4);
    const now = off(off(on, component, "strokeWidth"), component, "shadowAmount");
    assert.deepEqual(written(at(now)), { radius: 40 });
  }
});

test("a motion that gives a stroke some goes with it, and stays on what else it moves", () => {
  const definition = definitionOf({
    components: { it: { kind: "disc", properties: { strokeWidth: { rest: 2 } } } },
    racks: { swell: { behaviour: "swell", in: { gate: "note" }, on: "it", moves: [{ to: "it.strokeWidth", scale: 5 }, { to: "it.radius", scale: 9 }] }, pulse: { behaviour: "pulse", in: { beat: "hit" }, on: "it", moves: [{ to: "it.strokeWidth", scale: 5 }] } } as never,
  });
  const now = withoutLook(definition, ["swell", "pulse"], "it", "strokeWidth", DISC, LIBRARY);
  assert.deepEqual(now.racks, ["swell"]);
  assert.deepEqual((now.definition.racks!.swell as never as { moves: { to: string }[] }).moves.map(({ to }) => to), ["it.radius"]);
  assert.equal(now.definition.components!.it!.properties!.strokeWidth!.rest, 0);
  // In a state, the shape's own motions are left alone.
  assert.deepEqual(withoutLook(definition, ["swell", "pulse"], "it", "strokeWidth", DISC, LIBRARY, true).racks, ["swell", "pulse"]);
});

test("a part added is seen: all of a fill, some of a stroke and of a shadow", () => {
  assert.deepEqual(["fillAmount", "strokeWidth", "shadowAmount"].map((by) => amountOn(DISC, by)), [1, 4, 0.7]);
});

test("a stroke its group gives it is taken off one shape by a 0 of its own", () => {
  const definition = definitionOf({ arrangements: { group: { count: 1, steps: [], hands: { strokeWidth: 6, "stroke.h": 20 }, each: { dot: { kind: "disc", properties: { radius: 40 } } } } as never } });
  const component = Object.keys(definition.components!).find((key) => definition.components![key]!.kind === "each")!;
  const now = off(definition, component, "strokeWidth");
  assert.deepEqual(written((now.arrangements!.group as never as { each: { dot: unknown } }).each.dot), { radius: 40, strokeWidth: 0 });
  assert.deepEqual((now.arrangements!.group as never as { hands: unknown }).hands, { strokeWidth: 6, "stroke.h": 20 });
});
