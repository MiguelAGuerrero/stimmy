// Radial designs: a turn by where a slot is round the middle, and a sine over the slots (docs/slots-plan.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { copiesOf } from "../web/ui/reach.ts";
import { curveAt, expandRepeats, readings, type ArrangementRoot, type EntityDefinition, type Gives, type Made } from "../src/scene/index.ts";
import { alongFor, alongOther, curvedPoint, isRound, shifted, startFor, turning, VALUES } from "../web/ui/slots.ts";

const made = (root: object) => expandRepeats({ components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { g: root } } as unknown as EntityDefinition, LIBRARY);
const ring = (count: number, gives: Gives = {}, held: object = { kind: "line", properties: { length: 40, width: 2 } }, layout: object = { use: "ring", knobs: { radius: 100 } }) => made({ count, steps: [layout], each: { d: held as Made }, gives });
const rest = (definition: EntityDefinition, i: number, key: string) => (definition.components![`g ${i} d`]!.properties![key] as { rest: number }).rest;
const spots = (use: string, count: number) => copiesOf({ count, steps: [{ use }], each: {} } as unknown as ArrangementRoot, LIBRARY).map(({ x, y, u }) => ({ x: x!, y: y!, u: u! }));
/** How far `a` is from `b`, as turns are. */
const off = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

test("around goes once round from the top, clockwise, and never comes to its end", () => {
  const four = [[0, -1], [1, 0], [0, 1], [-1, 0], [-1e-17, -1], [0, 0]].map(([x, y]) => ({ x: x!, y: y!, u: 0 }));
  assert.deepEqual(readings("around", four).map((v) => +v.toFixed(9)), [0, 0.25, 0.5, 0.75, 0, 0]);
});

test("a turn around faces every ray outward, however many there are and wherever the ring starts", () => {
  for (const count of [5, 12, 47]) for (const start of [0, 0.13]) {
    const rays = ring(count, { turn: startFor("turn", "around", true) }, undefined, { use: "ring", knobs: { radius: 100, start } });
    const upright = ring(count, { turn: startFor("turn", "around") }, { kind: "polygon", properties: { sides: 3 } }, { use: "ring", knobs: { radius: 100, start } });
    for (let i = 1; i <= count; i++) {
      const out = (Math.atan2(rest(rays, i, "y"), rest(rays, i, "x")) * 180) / Math.PI;
      assert.ok(off(rest(rays, i, "angle"), out) < 1e-6, `${count}: ray ${i} at ${rest(rays, i, "angle")}, not ${out}`);
      // What points up points outward: a quarter turn on from what points right.
      assert.ok(off(rest(upright, i, "angle"), out + 90) < 1e-6);
    }
  }
});

test("a wave is a sine between two values, so many times over the slots, closing on itself round a ring", () => {
  const wave = curvedPoint([{ at: 0, value: 0.2 }, { at: 1, value: 1 }], 0, "wave", VALUES.width).map((p, k) => (k === 0 ? { ...p, waves: 4 } : p));
  assert.deepEqual([0, 0.125, 0.25, 0.0625].map((at) => +curveAt(wave, at)!.toFixed(6)), [0.2, 1, 0.2, 0.6]);
  const rays = ring(16, { width: { along: "around", points: wave } });
  // A ray's length is its width: long and short in turn, the same a quarter of the way on.
  const long = Array.from({ length: 16 }, (_, k) => +(rest(rays, k + 1, "length") / 40).toFixed(4));
  assert.deepEqual([Math.min(...long), Math.max(...long)], [0.2, 1]);
  for (let k = 0; k < 16; k++) assert.equal(long[k], long[(k + 4) % 16]);
  assert.equal(curvedPoint(wave, 0, "smooth", VALUES.width)[0]!.waves, undefined);
});

test("around is offered where the slots go round, and is what a value starts along on a ring", () => {
  for (const use of ["ring", "spiral", "seeds"]) assert.ok(alongFor("turn", spots(use, 14)).includes("around"), use);
  assert.ok(!alongFor("turn", spots("row", 6)).includes("around"));
  assert.deepEqual([isRound(spots("ring", 9)), isRound(spots("grid", 25)), isRound(spots("row", 6))], [true, false, false]);
});

test("a turn that goes round keeps its two ends one: moved together, going round as often as said", () => {
  const { points } = startFor("turn", "around");
  assert.deepEqual(shifted(points, 25, { min: -180, max: 540 }).map((p) => p.value), [25, 385]);
  assert.deepEqual(shifted(points, 400, { min: -180, max: 540 }).map((p) => p.value), [180, 540]);
  assert.deepEqual(turning(points, 2).map((p) => p.value), [0, 720]);
  assert.deepEqual(turning(turning(points, 0), -1).map((p) => p.value), [0, -360]);
  // Along another reading it starts afresh: 360° from the first to the last would be no turn at all.
  assert.deepEqual(alongOther("turn", { along: "around", points: turning(points, 2) }, "order").points.map((p) => p.value), [-45, 45]);
});

test("a sunburst: rays outward from where they begin, their length a sine round it", () => {
  const sun = made({ use: "sunburst", knobs: { rays: 32, waves: 8, length: 100, dip: 0.5, radius: 30 } });
  const rays = Object.values(sun.components!).filter((use) => use.kind === "line").map(({ properties }) => Object.fromEntries(Object.entries(properties!).map(([key, p]) => [key, (p as { rest: number }).rest])) as Record<string, number>);
  assert.equal(rays.length, 32);
  rays.forEach((ray, i) => {
    assert.ok(Math.abs(Math.hypot(ray.x!, ray.y!) - 30) < 1e-6);
    assert.ok(off(ray.angle!, (Math.atan2(ray.y!, ray.x!) * 180) / Math.PI) < 1e-6);
    assert.ok(Math.abs(ray.length! - [100, 75, 50, 75][i % 4]!) < 1e-6);
  });
});
