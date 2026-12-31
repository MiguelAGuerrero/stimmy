// The three choreographed scenes (docs/choreography.md): each comes to its drop
// by its own rule, played or left alone, and then begins again.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { chartRef, createScene, stepScene, type SceneDefinition, type Signal } from "../src/scene/index.ts";
import { BREACH, CARRY_SCENE, CORPS } from "../web/scenes/choreographed.ts";

const DT = 1 / 120;
function run(name: string, scene: SceneDefinition, seconds: number, seen: (t: number, read: (node: string) => number) => void, taps: readonly number[] = [], at: readonly [number, number] = [0, 0]) {
  const world = createScene(scene, LIBRARY);
  const read = (node: string) => Number(world.entities[name]!.state.nodes[node]!.output);
  const drops: number[] = [];
  for (let k = 0; k * DT < seconds; k++) {
    const t = k * DT;
    const signals: Signal[] = taps.some((tap) => t >= tap && t < tap + 0.05) ? [["hit", 1], ["tapAcross", at[0]], ["tapUp", at[1]]].map(([input, value]) => ({ input: input as string, value: value as number, to: [name], by: "one" })) : [];
    if (stepScene(world, signals, DT).events.some((event) => event.name === "drop")) drops.push(t);
    seen(t, read);
  }
  return drops;
}
const evenly = (n: number, apart: number) => Array.from({ length: n }, (_, k) => 0.3 + k * apart);

test("carry: 48 are counted, each once, and then it drops; taps bring it sooner, and are remembered as yours", () => {
  let most = 0;
  let last = 0;
  const alone = run("carry", CARRY_SCENE, 34, (_, read) => {
    most = Math.max(most, read("count"));
    last = Number(most === 48 && read("count") < 12);
    assert.equal(read("mine"), 0);
    assert.ok(read("run3") <= read("run2") / 4 + 1e-9 && read("run2") <= read("run1") / 3 + 1e-2, "none is carried before it is full");
  });
  assert.equal(most, 48);
  assert.equal(alone.length, 1);
  assert.equal(last, 1, "and is begun again");
  let mine = 0;
  const played = run("carry", CARRY_SCENE, 22, (_, read) => (mine = Math.max(mine, read("mine"))), evenly(20, 0.37));
  assert.ok(played[0]! < alone[0]! - 5, `${played[0]} before ${alone[0]}`);
  assert.equal(mine.toString(2).replaceAll("0", "").length, 20, "a bit for each tap");
});

test("breach: it drops as a shot gets out, and not before; a door is opened once", () => {
  let out: number | undefined;
  let was = [0, 0, 0, 0, 0];
  const drops = run("breach", BREACH, 24, (t, read) => {
    const now = was.map((_, k) => read(`mask${k}`));
    if (out === undefined) now.forEach((mask, k) => assert.ok(mask < 4096 && BigInt(mask) % 4096n === (BigInt(mask) | BigInt(was[k]!)), `ring ${k} at ${t}`));
    was = now;
    if (out === undefined && read("outs") > 0) out = t;
  });
  assert.ok(out !== undefined && drops[0]! > out && drops[0]! - out < 2, `out at ${out}, dropped at ${drops[0]}`);
});

test("corps: a move given is in the phrase from then on, where it was given, and they are one by the drop", () => {
  const digits = (phrase: number) => [...Array(8).keys()].map((k) => Math.floor(phrase / 8 ** k) % 8);
  let before: number[] = [];
  let after: number[] = [];
  let behind = 1;
  const drops = run("corps", CORPS, 20, (t, read) => {
    if (t < 1) before = digits(read("phrase"));
    if (t > 1.2 && t < 3) after = digits(read("phrase"));
    if (read(chartRef("", "breath")) > 0.9) behind = read("canon");
  }, [1.1], [0, 1]);
  const changed = before.map((move, k) => (move === after[k] ? -1 : k)).filter((k) => k >= 0);
  assert.equal(changed.length, 1);
  assert.equal(after[changed[0]!], 1, "up, as it was high");
  assert.ok(behind < 0.05, `${behind}`);
  assert.equal(drops.length, 1);
});
