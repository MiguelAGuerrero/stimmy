// The example scenes of step 319: what each is there to show, shown.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, exposedInto, stepScene, type Signal } from "../src/scene/index.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { playedVoicesOf, strayVoices, voiceInput, voiceOf } from "../web/ui/voices.ts";

const DT = 1 / 120;
const start = (name: string) => {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const [entity] = Object.keys(world.entities) as [string];
  const run = (seconds: number, signals: readonly Omit<Signal, "to">[] = []) => {
    for (let k = 0; k < Math.round(seconds / DT); k++) stepScene(world, signals.map((signal) => ({ ...signal, to: [entity] })), DT);
  };
  const read = () => ({ ...exposedInto(world, entity, {}) }) as Record<string, number>;
  const tap = (x: number, y: number) => run(DT, [{ input: "hit", value: 1, by: "one", place: { x, y } }]);
  run(DT);
  return { world, entity, definition: world.entities[entity]!.definition, run, read, tap };
};

test("every voice is on something that is there, and every motion a voice plays has its voice", () => {
  for (const name of ["choir", "bars", "lotus", "quilt", "flywheel", "ribbon"]) {
    const { definition } = start(name);
    const voices = playedVoicesOf(definition).map((it) => it.name);
    assert.ok(voices.length > 0, name);
    assert.deepEqual(strayVoices(definition), [], name);
    for (const said of JSON.stringify(definition.racks).match(/(?:level|pitch|direction) of voice [^"]+/g) ?? []) {
      const its = voiceOf(said);
      assert.ok(its !== undefined && voices.includes(its.voice), `${name}: ${said}`);
    }
  }
});

test("the circle's beads: each tap lights the next, and squeezed, they draw in with the disc", () => {
  const { run, read, tap } = start("circle");
  const lit = () => { const v = read(); return [1, 2, 3, 4].map((i) => v[`beads ${i} bead.opacity`]!); };
  for (let i = 0; i < 4; i++) {
    tap(0, 0);
    run(0.12);
    const now = lit();
    assert.equal(now.indexOf(Math.max(...now)), i);
    run(0.38);
  }
  assert.ok(lit().every((v) => v > 0.3), `all four are still lit: ${lit()}`);
  const wide = read()["beads (path).scale"]!;
  run(2, [{ input: "note", value: 1 }]);
  assert.ok(read()["beads (path).scale"]! < wide - 0.1);
});

test("choir: a shape moves by its own voice alone", () => {
  const { run, read } = start("choir");
  const before = read();
  run(0.1, [{ input: voiceInput("star voice", "level"), value: 1 }]);
  const now = read();
  assert.ok(now["star.scale"]! > before["star.scale"]! + 0.2);
  assert.equal(now["blob.scale"], before["blob.scale"]);
});

test("bars and quilt: the slot touched stands out, wherever that is", () => {
  const bars = start("bars");
  bars.tap(-160, 0);
  bars.run(3);
  let v = bars.read();
  assert.ok(v["row 1 bar.tall"]! > 3 * v["row 13 bar.tall"]!);
  bars.tap(160, 0);
  bars.run(3);
  v = bars.read();
  assert.ok(v["row 13 bar.tall"]! > 3 * v["row 1 bar.tall"]!);
  const quilt = start("quilt");
  quilt.tap(-150, -120);
  quilt.run(3);
  v = quilt.read();
  assert.ok(v["quilt 1 tile.scale"]! > 2 * v["quilt 29 tile.scale"]!, `${v["quilt 1 tile.scale"]} ${v["quilt 29 tile.scale"]}`);
});

test("lotus: held for three seconds it turns gold, and goes back once left alone", () => {
  const { run, read } = start("lotus");
  const hue = () => read()["outer 1 petal.fill.h"]!;
  const rest = hue();
  run(1.5, [{ input: "note", value: 1 }]);
  assert.ok(Math.abs(hue() - rest) < 1, "a short hold only closes it");
  run(4, [{ input: "note", value: 1 }]);
  run(2);
  assert.ok(hue() > rest + 100);
  run(12);
  assert.ok(Math.abs(hue() - rest) < 1);
});

test("flywheel: its speed plays its light and its clicks, and all are still once it is", () => {
  const { run, read } = start("flywheel");
  const rest = read();
  run(3, [{ input: "note", value: 1 }]);
  const fast = read();
  for (const property of ["light.strength", "ratchet.level", "ratchet.tempo", "trails.opacity"]) assert.ok(fast[property]! > rest[property]! + 0.3, property);
  run(30);
  const angle = read()["wheel.angle"]!;
  run(1);
  assert.ok(read()["ratchet.level"]! < 0.01);
  assert.ok(Math.abs(read()["wheel.angle"]! - angle) < 0.1);
});

test("ribbon: its head is at the finger first, its tail after", () => {
  const { run, read } = start("ribbon");
  const led = [{ input: "drag", value: 1, by: "one" }, { input: "dragAcross", value: 1, by: "one" }];
  const moved = (i: number) => read()[`string ${i} bead.x`]!;
  run(0.3, led);
  assert.ok(moved(1) > 130, `${moved(1)}`);
  assert.ok(moved(30) < 60, `${moved(30)}`);
  run(1.5, led);
  assert.ok(moved(30) > 130);
});
