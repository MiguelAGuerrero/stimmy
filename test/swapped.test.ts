// Any expression in place of another, what plays it and what it moves kept (step 224).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { instantiate, type EntityDefinition } from "../src/scene/index.ts";
import { CIRCLE } from "./circle.ts";
import type { Knob } from "../web/ui/entity-graph.ts";
import { heardShape, link, MOTIONS, suits, swapped, useOf, type Driver, type Linked } from "../web/ui/links.ts";

const defaults = { moment: "hit", span: "note" };
const size: Knob = { property: "disc.radius", component: "disc", label: "size", type: "length", rest: 80, min: 20, max: 160 };
const plain = { components: { disc: { kind: "disc" } }, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } as EntityDefinition;
const linked = (driver: Driver, name: string) => link(plain, [], driver, "disc", [size], name, defaults)!;
const tapped = linked({ kind: "input", input: "hit", shape: "moment" }, "tap pulse");
const to = (from: { definition: EntityDefinition; racks: readonly string[]; rack: string }, motion: string, knobs = [size]) =>
  swapped(from.definition, from.racks, from.rack, { kind: "motion", motion }, knobs, heardShape, defaults, LIBRARY);
const made = (result: Linked | string): Linked => (assert.notEqual(typeof result, "string", String(result)), result as Linked);

test("every expression of the library is offered, and each can be linked and run", () => {
  assert.deepEqual([...MOTIONS].sort(), Object.keys(LIBRARY.expressions!).sort());
  for (const motion of MOTIONS) {
    const it = linked({ kind: "motion", motion }, motion);
    instantiate(it.definition, it.racks, LIBRARY);
  }
});

test("what an expression is played by at first comes from what it says it takes", () => {
  assert.deepEqual(useOf({ kind: "motion", motion: "ramp", by: "kick", shape: "moment" }, defaults), { behaviour: "ramp", in: { start: "kick", from: 0 } });
  assert.deepEqual(useOf({ kind: "motion", motion: "accumulates" }, defaults), { behaviour: "accumulates", in: { by: "note" } });
  assert.deepEqual(useOf({ kind: "motion", motion: "accumulates", by: "hit", shape: "moment" }, defaults), { behaviour: "accumulates", in: { by: "hit" } });
  assert.deepEqual(useOf({ kind: "motion", motion: "tremble" }, defaults), { behaviour: "tremble", in: { by: 1 } });
});

test("a link swapped for any other expression that suits it still runs, played by the same tap, moving the same property as far", () => {
  const { scale } = (tapped.definition.racks!["tap pulse"] as unknown as { moves: { scale: number }[] }).moves[0]!;
  for (const motion of MOTIONS.filter((one) => suits(one, size))) {
    const it = made(to(tapped, motion));
    instantiate(it.definition, it.racks, LIBRARY);
    const use = it.definition.racks![it.rack] as unknown as { in?: Record<string, unknown>; moves: { to: string; scale: number }[] };
    const { inputs, takes = {} } = LIBRARY.expressions![motion]!;
    // What goes to a finger, or to what is touched, is played by where it is, and by nothing else.
    if (Object.values(takes).some((from) => typeof from === "object")) assert.deepEqual(use.in, Object.fromEntries(Object.entries(takes).map(([name, from]) => [name, (from as { input: string }).input])));
    else if (Object.keys(inputs).length > 0) assert.ok(Object.values(use.in!).includes("hit"), motion);
    assert.deepEqual([use.moves[0]!.to, use.moves[0]!.scale], ["disc.radius", scale], motion);
  }
});

test("it is named after what it now is, unless it had a name of its own", () => {
  assert.equal(made(to(tapped, "swell")).rack, "tap swell");
  const own = made(to({ definition: CIRCLE, racks: ["squeeze", "shake"], rack: "squeeze" }, "pulse"));
  assert.equal(own.rack, "squeeze");
});

test("what hears it hears what took its place; what the other never gives refuses the swap", () => {
  const swells = made(to({ definition: CIRCLE, racks: Object.keys(CIRCLE.racks), rack: "squeeze" }, "drives"));
  assert.equal((swells.definition.racks!.shake as unknown as { in: { by: string } }).in.by, "squeeze.speed");
  instantiate(swells.definition, swells.racks, LIBRARY);
  assert.match(to({ definition: CIRCLE, racks: Object.keys(CIRCLE.racks), rack: "excitement" }, "pulse", []) as string, /hears its "detected"/);
});

test("on its own clock, one swapped for one that must be played is played by the scene's own", () => {
  const breathing = linked({ kind: "motion", motion: "breathes" }, "breathes");
  const it = made(to(breathing, "pulse"));
  assert.deepEqual([it.rack, (it.definition.racks![it.rack] as unknown as { in: unknown }).in], ["pulse", { beat: "hit" }]);
});

test("swapped by way of others, a tap ends where a tap linked to it would", () => {
  const there = made(to(made(to(tapped, "accumulates")), "drives"));
  assert.deepEqual((there.definition.racks![there.rack] as { in: unknown }).in, { tap: "hit" });
});

test("a memory in place of another looks as far back, and hears where a tap lands if it needs it", () => {
  const counted = linked({ kind: "motion", motion: "tapCount", within: 2 }, "tap count");
  const paced = made(to(counted, "tapPace"));
  assert.deepEqual((paced.definition.racks![paced.rack] as { knobs?: unknown }).knobs, { within: 2 });
  const across = made(to(counted, "tapAcross"));
  assert.deepEqual((across.definition.racks![across.rack] as { in?: unknown }).in, { tap: "hit", x: "hitAcross" });
  instantiate(across.definition, across.racks, LIBRARY);
});
