// Light show: the spots in the room are the ball's own, and what comes of lighting its mirrors.

import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY } from "../src/library/index.ts";
import { copyCentres, createScene, exposedInto, instantiate, stepScene, type Signal } from "../src/scene/index.ts";
import { withoutComponent } from "../web/ui/compose.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { LIGHT_SHOW, RIG } from "../web/scenes/light-show.ts";
import { long } from "./long.ts";

const DT = 1 / 120;
const MIRRORS = RIG.arrangements.mirrors.count as number;
const start = () => {
  const world = createScene(BUILT_IN.lights!.scene, LIBRARY);
  const run = (seconds: number, signals: readonly Omit<Signal, "to">[] = []) => {
    for (let k = 0; k < Math.round(seconds / DT); k++) stepScene(world, signals.map((signal) => ({ ...signal, to: ["rig"] })), DT);
  };
  const read = () => ({ ...exposedInto(world, "rig", {}) }) as Record<string, number>;
  const all = (property: string) => { const v = read(); return Array.from({ length: MIRRORS }, (_, i) => v[`mirrors ${i + 1} ${property}`]!); };
  const tap = () => run(DT, [{ input: "hit", value: 1, by: "one", place: { x: 20, y: -84 } }]);
  run(DT);
  return { run, read, all, tap };
};

test("the ball's spots go round with it, and stand still if it does", () => {
  const { run, all } = start();
  const shown = () => all("spot.fillAmount").filter((v) => v > 0.1).length;
  assert.ok(shown() > 8, `${shown()} spots`);
  const before = all("spot.x");
  run(1);
  const moved = all("spot.x").filter((x, i) => Math.abs(x - before[i]!) > 0.5).length;
  assert.ok(moved > MIRRORS / 2, `${moved} moved`);
});

test("a tap runs light round the ball, a few at a time, until all have been lit once", () => {
  const { run, all, tap } = start();
  const lit = new Set<number>();
  const rest = all("spot.shadowBlur");
  tap();
  let most = 0;
  for (let t = 0; t < 3; t += 0.05) {
    run(0.05);
    const now = all("spot.shadowBlur").flatMap((v, i) => (v > rest[i]! + 7 ? [i] : []));
    now.forEach((i) => lit.add(i));
    most = Math.max(most, now.length);
  }
  assert.equal(lit.size, MIRRORS);
  assert.ok(most < MIRRORS / 2, `${most} at once`);
  assert.ok(all("spot.shadowBlur").every((v, i) => Math.abs(v - rest[i]!) < 0.5), "at rest again");
});

long("one tap does not open the curtain, a few do, and it closes again", () => {
  const { run, read, tap } = start();
  const shut = read()["right.x"]!;
  tap();
  run(5);
  assert.ok(read()["right.x"]! - shut < 1);
  for (let k = 0; k < 5; k++) { tap(); run(2); }
  run(2);
  assert.ok(read()["right.x"]! - shut > 100);
  run(40);
  assert.ok(read()["right.x"]! - shut < 1);
});

test("a hold brings the haze, and the rays are seen in it", () => {
  const { run, read } = start();
  const rest = read()["rays (path).opacity"]!;
  run(3, [{ input: "note", value: 1 }]);
  assert.ok(read()["rays (path).opacity"]! > rest + 0.3);
  run(4);
  assert.ok(Math.abs(read()["rays (path).opacity"]! - rest) < 0.02);
});

test("copies laid out by a motion's name have a place while nothing plays", () => {
  const root = LIGHT_SHOW.entities.rig!.definition.arrangements!.mirrors!;
  const centres = copyCentres(root, LIBRARY);
  assert.equal(centres.length, MIRRORS);
  assert.ok(centres.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y) && Math.hypot(x, y) < 67));
});

test("the stars taken away, the ball still turns: a motion a formula reads stays", () => {
  const definition = LIGHT_SHOW.entities.rig!.definition;
  const cut = withoutComponent(definition, Object.keys(definition.racks!), "stars", LIBRARY);
  assert.ok(cut.racks.includes("turn"));
  assert.ok(!JSON.stringify(cut.definition.racks).includes("stars."));
  instantiate(cut.definition, cut.racks, LIBRARY);
});
