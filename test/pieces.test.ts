// The library's pieces for textures (src/library/entries.ts, step 361): what each does to the copies, played.

import { test } from "node:test";
import assert from "node:assert/strict";
import { FINGER_FAR, LIBRARY } from "../src/library/index.ts";
import { createScene, exposedInto, stepScene, type EntityDefinition, type Signal } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const start = (step: object, properties: Record<string, number | string> = {}) => {
  const definition = { components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { dots: { count: 25, steps: [{ use: "grid", knobs: { columns: 5, gap: 40 } }, step], each: { dot: { kind: "disc", properties } } } } } as unknown as EntityDefinition;
  const world = createScene({ inputs: DEFAULT_INPUTS, entities: { it: { definition, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
  return (seconds: number, signals: readonly Omit<Signal, "to">[] = []) => {
    for (let k = 0; k < Math.round(seconds * 120); k++) stepScene(world, signals.map((signal) => ({ ...signal, to: ["it"] })), 1 / 120);
    const all = exposedInto(world, "it", {}) as Record<string, number>;
    return (n: number) => ({ x: all[`dots ${n} dot.x`]!, y: all[`dots ${n} dot.y`]!, angle: all[`dots ${n} dot.angle`]!, light: all[`dots ${n} dot.fill.l`]! });
  };
};
const tap = (x: number, y: number) => [{ input: "hit", value: 1 }, { input: "tapAcross", value: x / FINGER_FAR }, { input: "tapUp", value: -y / FINGER_FAR }];
const near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test("flow turns, billow carries, and both go on: a copy is near what its neighbour is", () => {
  const flow = start({ use: "flow" });
  const [was, now] = [flow(1), flow(2)];
  assert.ok(Math.abs(now(13).angle - was(13).angle) > 3);
  assert.ok(Math.abs(now(13).angle - now(14).angle) < 60);
  const billow = start({ use: "billow", knobs: { amount: 10 } });
  const at = billow(1);
  for (let n = 1; n <= 25; n++) assert.ok(Math.hypot(at(n).x - (((n - 1) % 5) - 2) * 40, at(n).y - (Math.floor((n - 1) / 5) - 2) * 40) <= 10 * Math.SQRT2 + 1e-6);
});

test("a tap push parts the copies from where it lands, and lets them back; none before a tap", () => {
  const run = start({ use: "tap push", knobs: { amount: 30, reach: 40, seconds: 1 } });
  near(run(0.5)(14).x, 40);
  run(0.05, tap(0, 0));
  const pushed = run(0.12);
  assert.ok(pushed(14).x > 50 && pushed(12).x < -50, `${pushed(14).x}`);
  near(pushed(13).x, 0);
  near(run(1.2)(14).x, 40);
});

test("a tap turn passes the near before the far", () => {
  const run = start({ use: "tap turn", knobs: { speed: 100, width: 15 } });
  run(0.05, tap(-80, 0));
  const soon = run(0.35);
  assert.ok(soon(12).angle > 50 && soon(15).angle < 1);
  const later = run(0.8);
  assert.ok(later(14).angle > 20 && later(11).angle < 1);
});

test("a finger parts them, or draws them in, while it is there", () => {
  const finger = [{ input: "finger", value: 1 }, { input: "fingerAcross", value: 0 }, { input: "fingerUp", value: 0 }];
  const parts = start({ use: "finger push" });
  assert.ok(parts(2, finger)(14).x > 55);
  near(parts(2)(14).x, 40, 0.1);
  assert.ok(start({ use: "finger push", knobs: { amount: -20 } })(2, finger)(14).x < 38);
});

test("slip moves a slab at a time, all of a row alike; sheen lights what lies its way", () => {
  const run = start({ use: "slip", knobs: { height: 40, amount: 100, often: 2 } });
  const at = run(1);
  near(at(15).x - at(11).x, 160);
  const later = run(3);
  assert.ok([1, 6, 11, 16, 21].some((n) => Math.abs(later(n).x - at(n).x) > 5));
  const sheen = start({ use: "sheen", knobs: { light: 0, from: 0.2, to: 0.8 } });
  near(sheen(0.1)(1).light, 0.8);
  near(start({ use: "sheen", knobs: { light: 90, from: 0.2, to: 0.8 } })(0.1)(1).light, 0.2);
});
