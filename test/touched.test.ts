// Looks that follow the touch (src/scene/touched.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, expandRepeats, exposedInto, isSceneSettled, replaceEntity, stepScene, type Across, type ArrangementRoot, type EntityDefinition, type Gives, type Signal } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const LAYOUTS: Readonly<Record<string, object>> = {
  row: { use: "row", knobs: { width: 240, height: 200 } },
  column: { use: "column", knobs: { width: 240, height: 200 } },
  cells: { use: "cells", knobs: { width: 240, height: 200, columns: 3 } },
  ring: { use: "ring", knobs: { radius: 100 } },
  spiral: { use: "spiral" },
  scatter: { use: "scatter" },
};
const near = (from: number, to: number): Across => ({ along: "touch", points: [{ at: 0, value: from }, { at: 1, value: to }] });
const entity = (root: object): EntityDefinition => expandRepeats({ components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { g: root as ArrangementRoot } } as unknown as EntityDefinition, LIBRARY);
const group = (layout: string, gives: Gives, more: object = {}) => entity({ count: 6, steps: [LAYOUTS[layout]!], each: { d: { use: "rectangle", fit: "fill" } }, gives, ...more });
const start = (definition: EntityDefinition) => createScene({ inputs: DEFAULT_INPUTS, entities: { e: { definition, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
type Running = ReturnType<typeof start>;
const run = (scene: Running, seconds: number, signals: readonly Signal[] = []) => {
  stepScene(scene, signals, 0.01);
  for (let k = 1; k < Math.round(seconds * 100); k++) stepScene(scene, [], 0.01);
};
const values = (scene: Running) => exposedInto(scene, "e", {}) as Record<string, number>;
const tap = (x: number, y: number): Signal => ({ input: "hit", value: 1, to: ["e"], by: "one", place: { x, y } });
const close = (a: number, b: number, said = "") => assert.ok(Math.abs(a - b) < 1e-3, `${said} ${a} is not ${b}`);

test("in any layout, the slot touched takes the curve's start and the farthest its end, and they stay so", () => {
  for (const layout of Object.keys(LAYOUTS)) {
    const scene = start(group(layout, { opacity: near(1, 0.2), scale: near(2, 1), turn: near(0, 90), hue: near(100, 300) }));
    stepScene(scene, [], 0.01);
    const at = (i: number) => ({ x: values(scene)[`g ${i} d.x`]!, y: values(scene)[`g ${i} d.y`]! });
    const [plain, target] = [at(1), at(5)];
    assert.ok(plain && isSceneSettled(scene), layout);
    run(scene, 2, [tap(target.x, target.y)]);
    const now = values(scene);
    close(now["g 5 d.opacity"]!, 1, layout);
    close(now["g 5 d.scale"]! / now["g 5 d.opacity"]!, 2 * (start(group(layout, {})).entities.e!.definition.components!["g 5 d"]!.properties!.scale as { rest: number }).rest, layout);
    assert.ok([1, 2, 3, 4, 6].some((i) => Math.abs(now[`g ${i} d.opacity`]! - 0.2) < 1e-3), layout);
    assert.ok([1, 2, 3, 4, 6].some((i) => Math.abs(now[`g ${i} d.fill.h`]! - 300) < 0.1), layout);
    assert.ok(isSceneSettled(scene), layout);
  }
});

test("until it is touched, a layout is as if touched at its middle, and a touch glides, never jumps", () => {
  const scene = start(group("row", { opacity: near(1, 0) }));
  stepScene(scene, [], 0.01);
  const still = [1, 2, 3, 4, 5, 6].map((i) => values(scene)[`g ${i} d.opacity`]!);
  still.forEach((v, i) => close(v, [0, 0.5, 1, 1, 0.5, 0][i]!, `slot ${i + 1}`));
  run(scene, 0.03, [tap(-120, 0)]);
  const soon = values(scene)["g 1 d.opacity"]!;
  assert.ok(soon > 0.05 && soon < 0.95, String(soon));
  run(scene, 2);
  [1, 2, 3, 4, 5, 6].forEach((i) => close(values(scene)[`g ${i} d.opacity`]!, 1 - (i - 1) / 5, `after, slot ${i}`));
});

test("a bar stays on its foot as its height follows the touch", () => {
  const scene = start(entity({ count: 6, steps: [LAYOUTS.row], each: { d: { use: "rectangle", fit: "fill", align: [0, 1] } }, gives: { height: near(1, 0.2) } }));
  const middle = (i: number) => values(scene)[`g ${i} d.y`]!;
  stepScene(scene, [], 0.01);
  const [tall, y] = [values(scene)["g 6 d.tall"]!, middle(6)];
  run(scene, 2, [tap(120, 0)]);
  const [higher, up] = [values(scene)["g 6 d.tall"]!, middle(6)];
  close(higher / tall, 5);
  // Its middle has gone up by half of what it grew: 100 is half of a whole room.
  close(y - up, 80);
});

test("each slot changes when it hears the touch, by the group's delay and strength", () => {
  const scene = start(group("row", { opacity: near(0, 1) }, { reach: { hit: { delay: { along: "order", points: [{ at: 0, value: 0 }, { at: 1, value: 1 }] }, strength: { along: "every other", points: [{ at: 0, value: 1 }, { at: 1, value: 0 }] } } } }));
  stepScene(scene, [], 0.01);
  const still = [1, 5, 6].map((i) => values(scene)[`g ${i} d.opacity`]!);
  run(scene, 0.4, [tap(120, 0)]);
  close(values(scene)["g 1 d.opacity"]!, 1, "the first has heard");
  close(values(scene)["g 5 d.opacity"]!, still[1]!, "the fifth has not yet");
  run(scene, 1.5);
  close(values(scene)["g 5 d.opacity"]!, 0.2, "the fifth has");
  close(values(scene)["g 6 d.opacity"]!, still[2]!, "the sixth never does");
});

test("a finger held is one touch, two are two, and what has no place is none", () => {
  const scene = start(group("row", { opacity: near(1, 0) }));
  const hold = (by: string, x: number): Signal => ({ input: "note", value: 1, to: ["e"], by, place: { x, y: 0 } });
  for (let k = 0; k < 100; k++) stepScene(scene, [hold("one", -120)], 0.01);
  close(values(scene)["g 1 d.opacity"]!, 1);
  for (let k = 0; k < 100; k++) stepScene(scene, [hold("one", -120), hold("two", 120)], 0.01);
  close(values(scene)["g 6 d.opacity"]!, 1);
  run(scene, 1, [{ input: "hit", value: 1 }]);
  close(values(scene)["g 6 d.opacity"]!, 1);
});

test("a layout inside each slot takes the touch where it is, and one scaled by the touch goes as one", () => {
  const inside = { count: 3, steps: [{ use: "column" }], gives: { opacity: near(1, 0) }, each: { b: { use: "circle", fit: "fit" } }, fit: "fill" };
  const scene = start(entity({ count: 2, steps: [LAYOUTS.row], each: { d: inside }, gives: { scale: near(1, 0.5), opacity: near(1, 0.5) } }));
  run(scene, 2, [tap(-60, -100)]);
  const now = values(scene);
  assert.ok(Object.values(now).every(Number.isFinite));
  close(now["g 1 d 1 b.opacity"]!, 1);
  close(now["g 1 d 3 b.opacity"]!, 0);
  // Both columns are touched at their tops, the second from outside it.
  close(now["g 2 d 1 b.opacity"]!, 1);
  close(now["g 2 d (turned).scale"]!, 0.5);
  close(now["g 1 d (turned).scale"]!, 1);
});

test("its curve changed as it runs, it goes on from the last touch", () => {
  const scene = start(group("row", { opacity: near(1, 0) }));
  run(scene, 1, [tap(-120, 0)]);
  replaceEntity(scene, "e", { definition: group("row", { opacity: near(0.5, 1) }) });
  run(scene, 1);
  close(values(scene)["g 1 d.opacity"]!, 0.5);
  close(values(scene)["g 6 d.opacity"]!, 1);
});
