import { test } from "node:test";
import assert from "node:assert/strict";
import { alongField, fieldChroma } from "../web/ui/colour-pad.ts";
import { oklchToHex } from "../web/render/colour.ts";

test("a colour's field reads from end to end with its dot kept inside it", () => {
  assert.equal(alongField(0, 224), 0);
  assert.equal(alongField(12, 224), 0);
  assert.equal(alongField(112, 224), 0.5);
  assert.equal(alongField(212, 224), 1);
  assert.equal(alongField(224, 224), 1);
});

test("a grey is offered colours to go to, and a colour keeps how vivid it is", () => {
  assert.equal(fieldChroma(0), 0.12);
  assert.equal(fieldChroma(0.086), 0.086);
});

test("the field's ends are white and black, however vivid the colour", () => {
  for (const h of [0, 90, 180, 270]) for (const c of [0.12, 0.3]) assert.deepEqual([1, 0].map((l) => oklchToHex({ l, c, h })), ["#ffffff", "#000000"]);
});
