// What a formula's words are measured in, and how fast its result changes (web/ui/formula-units.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { CONSTANTS, expandRepeats, FAR_WORDS, NEAR, SENSE_WORDS, type EntityDefinition } from "../src/scene/index.ts";
import { formulaAt, namesAt } from "../web/ui/formula-edits.ts";
import { inUnit, meantBy, Pace, paceSaid, rangeOf, unitOf } from "../web/ui/formula-units.ts";

const definition = expandRepeats({ properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { ring: { count: 8, steps: [{ use: "ring", knobs: { radius: 80 } }], each: { bar: { kind: "line", properties: { length: 30, width: 6 } } } } } } as unknown as EntityDefinition, LIBRARY);

test("a property is measured in what it is: pixels, degrees, or a number alone", () => {
  const { line } = LIBRARY.components!;
  assert.equal(unitOf(line!.properties.length!), "px");
  assert.equal(unitOf({ type: "angle" }), "°");
  assert.equal(unitOf({ type: "amount" }), "");
  // A library entry's knob has its type guessed from its range: what it says goes first.
  assert.equal(unitOf({ type: "length", about: "pixels a second" }), "px/s");
  assert.equal(unitOf({ type: "length", about: "the turn from one to the next, in degrees" }), "°");
  assert.equal(unitOf({ type: "length", about: "how many there are" }), "");
  assert.equal(formulaAt(definition, "ring › bar (each).length", LIBRARY)!.unit, "px");
});

test("every input and copy's word a formula is offered says what it gives", () => {
  for (const word of [...SENSE_WORDS, ...FAR_WORDS, NEAR]) assert.ok(meantBy(word), word);
  const at = formulaAt(definition, "ring › bar (each).length", LIBRARY)!;
  for (const { name, of } of namesAt(at)) if (of === "copy" || of === "scene") assert.ok(meantBy(name, at.copies.length), name);
  assert.equal(meantBy("time"), "seconds");
  assert.equal(meantBy("index", 8), "0 to 7");
  assert.equal(meantBy("count", 8), "8");
  assert.ok(Object.keys(CONSTANTS).length > 0);
});

test("a result is said in its unit, copies from the least to the most", () => {
  assert.equal(inUnit(12.44, "°"), "12.4°");
  assert.equal(inUnit(60, "px"), "60 px");
  assert.equal(inUnit(-0.001, ""), "0");
  assert.equal(rangeOf([30, 30], "px"), "30 px");
  assert.equal(rangeOf([12, 4, 30], "px"), "4 to 30 px");
});

test("`time` alone turns one degree each second, told by the scene's own clock", () => {
  const pace = new Pace();
  assert.equal(pace.now, undefined);
  for (let i = 0; i <= 120; i++) pace.hear(i / 120, [i / 120]);
  assert.equal(paceSaid(pace.now!, "°"), "+1° each second");
  // Paused, the clock stands, and what it was stays said.
  for (let i = 0; i < 90; i++) pace.hear(1, [1]);
  assert.equal(paceSaid(pace.now!, "°"), "+1° each second");
  pace.clear();
  assert.equal(pace.now, undefined);
});

test("no speed is told where nothing changes, or copies change differently", () => {
  const [still, apart, down] = [new Pace(), new Pace(), new Pace()];
  for (let i = 0; i <= 120; i++) {
    const t = i / 120;
    still.hear(t, [4, 8]);
    apart.hear(t, [t, 3 * t]);
    down.hear(t, [5 - 2 * t, 9 - 2 * t]);
  }
  assert.equal(still.now, undefined);
  assert.equal(apart.now, undefined);
  assert.equal(paceSaid(down.now!, "px"), "-2 px each second");
});
