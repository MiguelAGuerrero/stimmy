// What a linked motion does over time (web/ui/over-time.ts): the motion run alone on an example of what plays it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import type { BehaviourUse } from "../src/scene/index.ts";
import { MOTIONS, useOf } from "../web/ui/links.ts";
import { runOver, said, valuesOver, type Heard } from "../web/ui/over-time.ts";

const HEARD: Readonly<Record<string, Heard>> = { hit: "moment", note: "span", drag: "span", mod: "level", bend: "direction", "breathes.amount": "motion", finger: "span", touched: "span", flick: "moment", touchedThing: "level" };
const heard = (from: string): Heard => HEARD[from] ?? "direction";
const use = (motion: string, more: Partial<BehaviourUse> = {}): BehaviourUse => ({ ...useOf({ kind: "motion", motion }, { moment: "hit", span: "note" })!, on: "disc", moves: [], ...more });

test("a pulse: one tap, up and back to where it rests, and no longer than that takes", () => {
  const run = runOver(use("pulse"), "amount", LIBRARY, heard);
  assert.deepEqual(run.lanes.map(({ from }) => from), ["hit"]);
  assert.equal(run.lanes[0]!.values.filter((value) => value > 0).length, 1);
  const values = valuesOver(run, { rest: 1, unit: "" }, 0.3);
  assert.ok(Math.abs(Math.max(...values) - 1.3) < 0.02, "0.3 more at its fullest");
  assert.equal(values[0], 1);
  assert.ok(Math.abs(values.at(-1)! - 1) < 0.01);
  assert.ok(run.seconds < 2);
  assert.ok(runOver(use("pulse", { knobs: { fall: 3 } }), "amount", LIBRARY, heard).seconds > 3, "slower to fall, it is longer");
});

test("a drive: a hold, then a tap, each a lane; with the tap gone, the hold alone", () => {
  const both = runOver(use("drives"), "speed", LIBRARY, heard);
  assert.deepEqual(both.lanes.map(({ from }) => from), ["note", "hit"]);
  const one = runOver(use("drives", { in: { by: "note" } }), "speed", LIBRARY, heard);
  assert.deepEqual(one.lanes.map(({ from }) => from), ["note"]);
  assert.ok(Math.max(...one.output) > 0.5);
});

test("what goes by itself has no lanes, and shows two of its rounds; one that listens for a pace is tapped evenly", () => {
  const breath = runOver(use("breathes"), "amount", LIBRARY, heard);
  assert.deepEqual([breath.lanes.length, breath.seconds], [0, 9]);
  assert.ok(Math.max(...runOver(use("swing"), "amount", LIBRARY, heard).output) > 1, "it swings");
});

test("an amount from another motion, over the input's own value, is in the run", () => {
  const plain = runOver(use("drives", { in: { by: "note" } }), "speed", LIBRARY, heard);
  const more = runOver(use("drives", { in: { by: "note" }, adds: { push: [{ from: "breathes.amount", amount: 2 }] } }), "speed", LIBRARY, heard);
  assert.ok(Math.max(...more.output) > Math.max(...plain.output) * 1.2);
});

test("every motion runs, and does something", () => {
  for (const motion of MOTIONS) {
    if (motion === "state") continue;
    const run = runOver(use(motion), Object.keys(LIBRARY.expressions![motion]!.outputs)[0]!, LIBRARY, heard);
    assert.ok(run.output.every(Number.isFinite), motion);
    assert.ok(run.seconds >= 1 && run.seconds <= 10, motion);
    assert.ok(Math.max(...run.output) - Math.min(...run.output) > 1e-3, `${motion} does nothing`);
  }
});

test("its values keep to what the property can be, and its numbers are as fine as they need be", () => {
  const run = runOver(use("pulse"), "amount", LIBRARY, heard);
  assert.equal(Math.max(...valuesOver(run, { rest: 0.9, min: 0, max: 1, unit: "" }, 0.5)), 1);
  assert.deepEqual([said(1.2996, 0.3, ""), said(143.6, 143.6, "°"), said(12.34, 4, "px")], ["1.3", "144°", "12.3px"]);
});
