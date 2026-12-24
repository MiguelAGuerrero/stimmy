// The radial scenes (web/scenes/radial.ts): each design is what its formulas say, at rest and as it is played.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { controlName, controlWritten, createScene, exposedInto, stepScene, type ArrangementRoot, type Signal } from "../src/scene/index.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { playedVoicesOf, strayVoices } from "../web/ui/voices.ts";

const DT = 1 / 120;
const NAMES = ["sunburst", "tapered", "iris", "rose", "shell", "saw"];
const start = (name: string) => {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const run = (seconds: number, signals: readonly Omit<Signal, "to">[] = []) => {
    for (let k = 0; k < Math.round(seconds / DT); k++) stepScene(world, signals.map((signal) => ({ ...signal, to: [name] })), DT);
  };
  run(DT);
  const read = () => ({ ...exposedInto(world, name, {}) }) as Record<string, number>;
  return { definition: world.entities[name]!.definition, run, read };
};
/** Each copy's `property`, in order. */
const all = (v: Record<string, number>, group: string, shape: string, property: string, count: number) => Array.from({ length: count }, (_, k) => v[`${group} ${k + 1} ${shape}.${property}`]!);
/** How far `a` is from `b`, as turns are. */
const off = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
const HOLD = [{ input: "note", value: 1 }];
const spread = (values: readonly number[]) => Math.max(...values) - Math.min(...values);

test("every radial scene has a voice, and its shapes' values open as formulas", () => {
  for (const name of NAMES) {
    const { definition } = start(name);
    assert.ok(playedVoicesOf(definition).length > 0, name);
    assert.deepEqual(strayVoices(definition), [], name);
    const roots = Object.entries(definition.arrangements ?? {}) as [string, ArrangementRoot][];
    const [group, root] = roots[0]!;
    const [shape] = Object.keys((root as { each: object }).each) as [string];
    assert.equal(typeof controlWritten(group, root, controlName.each(group, [], shape), "angle", LIBRARY), "string", name);
  }
});

test("sunburst: its wave goes round, and its rays stay where they are", () => {
  const { run, read } = start("sunburst");
  const [turns, lengths] = [(v: Record<string, number>) => all(v, "rays", "ray", "angle", 64).map((a) => a + v["rays (path).angle"]!), (v: Record<string, number>) => all(v, "rays", "ray", "length", 64)];
  const [before, long] = [read(), lengths(read())];
  assert.ok(spread(long) > 60);
  run(3);
  const now = read();
  turns(now).forEach((a, k) => assert.ok(off(a, turns(before)[k]!) < 1e-6, `ray ${k + 1}`));
  assert.ok(Math.max(...lengths(now).map((l, k) => Math.abs(l - long[k]!))) > 30, "each is another length");
});

test("tapered: a tap moves every blade one place on, however long it lasts, so long and short trade", () => {
  const { run, read } = start("tapered");
  const hues = () => all(read(), "blades", "blade", "fill.h", 20);
  const before = hues();
  assert.ok(Math.abs(before[0]! - 200) < 1 && Math.abs(before[1]! - 295) < 1, `${before.slice(0, 2)}`);
  for (const lasts of [0.05, 0.2]) {
    const was = hues();
    run(lasts, [{ input: "hit", value: 1 }]);
    run(2.5);
    hues().forEach((h, k) => assert.ok(Math.abs(h - was[(k + 1) % 20]!) < 1, `blade ${k + 1}`));
  }
});

test("iris: held, every blade leans to the middle, and let go they open", () => {
  const { run, read } = start("iris");
  const lean = () => all(read(), "blades", "blade", "angle", 18)[0]!;
  const rest = lean();
  run(2, HOLD);
  assert.ok(lean() < rest - 15, `${rest} to ${lean()}`);
  run(5);
  assert.ok(lean() > rest - 1);
});

test("rose: each bead is on the end of its line, and on the curve, wherever it has gone round to", () => {
  const { run, read } = start("rose");
  run(4, HOLD);
  const v = read();
  for (const [group, count, k, size] of [["outer", 75, 5, 140], ["inner", 56, 8, 62]] as const) {
    for (let i = 1; i <= count; i++) {
      const [stem, bead] = [`${group} ${i} stem`, `${group} ${i} bead`];
      const turn = (v[`${stem}.angle`]! * Math.PI) / 180;
      const long = v[`${stem}.length`]!;
      assert.ok(Math.hypot(v[`${bead}.x`]! - v[`${stem}.x`]! - long * Math.cos(turn), v[`${bead}.y`]! - v[`${stem}.y`]! - long * Math.sin(turn)) < 1e-6, bead);
      // Both are placed from their copy's place, 14 out on the ring.
      const round = turn + Math.PI / 2;
      assert.ok(Math.abs(Math.hypot(v[`${bead}.x`]!, v[`${bead}.y`]!) + 14 - 16 - size * Math.abs(Math.cos((k * round) / 2))) < 1e-4, bead);
    }
  }
});

test("shell: left alone each seed goes out and grows, held they come back, and none is seen to begin again", () => {
  const { run, read } = start("shell");
  const seed = (property: string, i = 50) => read()[`seeds ${i} seed.${property}`]!;
  const out = () => Math.hypot(seed("x"), seed("y"));
  const [far, size] = [out(), seed("radius")];
  run(2);
  assert.ok(out() > far * 1.1 && seed("radius") > size * 1.1);
  const was = out();
  run(2, HOLD);
  assert.ok(out() < was);
  // The last goes back to the middle: wherever that jump comes, it is not seen.
  run(3);
  let before = read();
  for (let k = 0; k < 600; k++) {
    run(DT);
    const now = read();
    for (let i = 1; i <= 96; i++) if (Math.abs(now[`seeds ${i} seed.radius`]! - before[`seeds ${i} seed.radius`]!) > 5) assert.ok(now[`seeds ${i} seed.opacity`]! < 0.05 && before[`seeds ${i} seed.opacity`]! < 0.05, `seed ${i}`);
    before = now;
  }
});

test("saw: pushed, it turns and is heard, and let go it coasts and falls quiet", () => {
  const { run, read } = start("saw");
  assert.ok(read()["voice.level"]! < 0.01);
  run(2.5, HOLD);
  assert.ok(read()["voice.level"]! > 0.2);
  const angle = read()["wheel.angle"]!;
  run(0.5);
  assert.ok(read()["wheel.angle"]! > angle + 20);
  run(25);
  assert.ok(read()["voice.level"]! < 0.01);
});
