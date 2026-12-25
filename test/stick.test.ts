import { test } from "node:test";
import assert from "node:assert/strict";
import { ASIDE, KEEPS, readStick, UP } from "../web/sources/stick.ts";

test("the stick: up is what runs while held, aside what comes after, both at once, down keeps", () => {
  assert.deepEqual(readStick(0.1, 0.1), { out: false });
  assert.equal(readStick(0, -0.3).given!.held, UP.generators[0]);
  assert.equal(readStick(0, -1.2).given!.held, UP.generators.at(-1));
  assert.equal(readStick(1, 0).given!.after, ASIDE.generators.at(-1));
  assert.equal(readStick(-1, 0).given!.after, ASIDE.generators.at(-1));
  const both = readStick(0.7, -0.7).given!;
  assert.ok(both.held !== undefined && both.after !== undefined);
  assert.deepEqual([0.3, 0.5, 0.75, 1].map((y) => readStick(0, y).keep), [...KEEPS]);
});

test("the stick: past its rim what sounds is left going; pulled down there is nothing past it", () => {
  assert.equal(readStick(0, -1.3).out, false);
  assert.equal(readStick(0, -1.5).out, true);
  assert.equal(readStick(1.5, 0).out, true);
  assert.deepEqual(readStick(0, 3), { keep: 8, out: false });
});
