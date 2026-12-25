// The scenes whose images are places and surfaces: what comes of a rule about one's neighbours.

import assert from "node:assert/strict";
import { test } from "node:test";
import { IMAGES, imageOf, LIBRARY, sheetOf, SURFACES } from "../src/library/index.ts";
import { createScene, exposedInto, stepScene, type Signal } from "../src/scene/index.ts";
import { packSurface, ROW } from "../web/render/shapes.ts";
import { BUILT_IN } from "../web/scenes/index.ts";

const DT = 1 / 120;
const start = (name: string) => {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const [entity] = Object.keys(world.entities) as [string];
  const run = (seconds: number, signals: readonly Omit<Signal, "to">[] = []) => {
    for (let k = 0; k < Math.round(seconds / DT); k++) stepScene(world, signals.map((signal) => ({ ...signal, to: [entity] })), DT);
  };
  const read = () => ({ ...exposedInto(world, entity, {}) }) as Record<string, number>;
  const tap = (x: number, y: number) => run(DT, [{ input: "hit", value: 1, by: "one", place: { x, y } }]);
  const all = (group: string, count: number, property: string) => { const v = read(); return Array.from({ length: count }, (_, i) => v[`${group} ${i + 1} ${property}`]!); };
  run(DT);
  return { run, read, tap, all };
};

test("gilt: a petal touched sends light round both ways to the one across, and it dies there", () => {
  const { run, tap, all } = start("gilt");
  const rest = all("gold", 12, "petal.scale");
  tap(0, -76);
  const lit = rest.map(() => -1);
  for (let t = 0; t < 3; t += 0.02) {
    run(0.02);
    all("gold", 12, "petal.scale").forEach((v, i) => { if (lit[i]! < 0 && v > rest[i]! + 0.15) lit[i] = t; });
  }
  assert.ok(lit.every((t) => t >= 0), `all lit: ${lit}`);
  const first = lit.indexOf(Math.min(...lit));
  const last = lit.indexOf(Math.max(...lit));
  assert.equal(Math.abs(first - last), 6);
  assert.ok(Math.abs(lit[(first + 2) % 12]! - lit[(first + 10) % 12]!) < 0.03);
  run(2);
  all("gold", 12, "petal.scale").forEach((v, i) => assert.ok(Math.abs(v - rest[i]!) < 0.05, `${i} at rest`));
});

test("one touch is not enough to turn gilt, moonrise or tide, a few are, and each comes back", () => {
  for (const [name, seen, x, y] of [["gilt", "crown.alpha", 0, -76], ["moonrise", "halo.strength", 0, -62], ["tide", "above.strength", 0, 20]] as const) {
    const { run, read, tap } = start(name);
    run(0.5);
    const rest = read()[seen]!;
    tap(x, y);
    run(4);
    assert.ok(Math.abs(read()[seen]! - rest) < 0.02, `${name}: one`);
    for (let i = 0; i < 4; i++) { tap(x, y); run(3); }
    assert.ok(Math.abs(read()[seen]! - rest) > 0.15, `${name}: a few, ${read()[seen]}`);
    run(30);
    assert.ok(Math.abs(read()[seen]! - rest) < 0.05, `${name}: back`);
  }
});

test("ink: a drop on dry paper stains what is beside it and goes no further, creeps while it is wet, flowers and is washed away", () => {
  const { run, tap, all } = start("ink");
  const inked = () => all("blots", 37, "blot.alpha").filter((v) => v > 0.75).length;
  const marked = () => all("blots", 37, "blot.alpha").filter((v) => v > 0.4).length;
  tap(0, 0);
  run(6);
  assert.equal(inked(), 1);
  assert.equal(marked(), 7);
  run(5, [{ input: "note", value: 1 }]);
  assert.ok(inked() > 12, `${inked()}`);
  run(5, [{ input: "note", value: 1 }]);
  assert.equal(inked(), 37);
  run(25);
  assert.equal(marked(), 0);
});

test("a surface repeats as far as it goes, one picture a sheet; anything else is laid once", () => {
  for (const name of Object.keys(SURFACES) as (typeof IMAGES)[number][]) assert.deepEqual(sheetOf(name), { across: 1, down: 1 });
  const row = (values: Record<string, number>) => { const out = new Float32Array(ROW); packSurface(values, out, 0); return out; };
  assert.ok(row({ picture: imageOf("marble"), repeat: 300, slideX: 0, slideY: 0, shine: 0 })[16]! < 0);
  assert.ok(row({ picture: imageOf("smoke"), repeat: 300, slideX: 0, slideY: 0, shine: 0 })[16]! >= 0);
});
