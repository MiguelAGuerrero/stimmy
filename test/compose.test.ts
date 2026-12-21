// Edits to an entity's arrangements, for the Inspector's Components (web/ui/compose.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { expandRepeats, isEntryUse, type EntityDefinition } from "../src/scene/index.ts";
import { entriesIn, formulaOf, freshName, madeCount, openAsComponents, rolled, rollRoot, rootFor, withArrangement } from "../web/ui/compose.ts";
import { planLanes } from "../web/ui/lanes.ts";
import { GARDEN_ENTITY } from "../web/scenes/garden.ts";

const empty: EntityDefinition = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } };
const made = (definition: EntityDefinition) => expandRepeats(definition, LIBRARY);

test("adding from the library: a composition or a shape as a use, a place as twelve dots placed by it", () => {
  const sun = rootFor("sunflower", LIBRARY.entries!.sunflower!);
  assert.deepEqual(sun, { use: "sunflower" });
  const ring = rootFor("ring", LIBRARY.entries!.ring!);
  assert.ok(!isEntryUse(ring) && ring.count === 12);
  const def = made(withArrangement(empty, "ring", ring));
  assert.equal(madeCount(def, "ring"), 12);
  assert.equal(freshName(def, "ring"), "ring 2");
  assert.equal(freshName(def, "dot"), "dot");
});

test("changing an arrangement makes it afresh; taking it away takes what it made", () => {
  const one = made(withArrangement(empty, "s", { use: "sunflower", knobs: { seeds: 20 } }));
  const two = made(withArrangement(one, "s", { use: "sunflower", knobs: { seeds: 30 } }));
  assert.equal(madeCount(two, "s"), 30);
  const gone = made(withArrangement(two, "s", undefined));
  assert.equal(Object.keys(gone.components ?? {}).length, 0);
  assert.equal(gone.arrangements, undefined);
});

test("open as components: what it made kept as plain components, nothing makes them again", () => {
  const def = made(withArrangement(empty, "s", { use: "sunflower", knobs: { seeds: 20 } }));
  const open = made(openAsComponents(def, "s"));
  assert.equal(Object.keys(open.components!).length, 20);
  assert.ok(Object.values(open.components!).every((use) => use.made === undefined));
  assert.equal(open.arrangements, undefined);
});

test("dice rolls every knob within its range, whole ones whole; mutate stays near", () => {
  const entry = LIBRARY.entries!.sunflower!;
  let seed = 1;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 50; n++) {
    const knobs = rolled(entry, undefined, 1, random);
    for (const [knob, spec] of Object.entries(entry.knobs!)) {
      const v = knobs[knob] as number;
      assert.ok(v >= spec.min && v <= spec.max, `${knob} ${v}`);
      if (spec.whole) assert.equal(v, Math.round(v));
    }
    const near = rolled(entry, { seeds: 300 }, 0.1, random);
    assert.ok(Math.abs((near.seeds as number) - 300) <= 0.1 * (1200 - 12) + 1);
  }
  assert.deepEqual(rolled(entry, { seeds: "100 + 1" }, 1, random).seeds, "100 + 1", "a formula is kept");
  assert.deepEqual(rollRoot({ count: 3, each: {} }, LIBRARY, 1, random), { count: 3, each: {} });
});

test("a typed formula: a plain number as a number, else its text", () => {
  assert.equal(formulaOf(" 12 "), 12);
  assert.equal(formulaOf("−3"), -3);
  assert.equal(formulaOf("radius * 2"), "radius * 2");
});

test("the library's groups, and the lanes leave out what an arrangement made", () => {
  assert.ok(entriesIn(LIBRARY, "place").some(([name]) => name === "spiral"));
  assert.ok(entriesIn(LIBRARY, "composition").some(([name]) => name === "mandala"));
  const def = made(GARDEN_ENTITY);
  const folders = planLanes(def.components!, [], LIBRARY);
  assert.deepEqual(folders.map((f) => f.component), ["wheel"]);
});
