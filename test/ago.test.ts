// Links that read a value from a moment ago, and a property linked to another (docs/mockups/event-history.html).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { instantiate, type BehaviourUse, type EntityDefinition } from "../src/scene/index.ts";
import type { Knob } from "../web/ui/entity-graph.ts";
import { withoutComponent } from "../web/ui/compose.ts";
import { followSizes, link, linksOn, unlink, valuesFor, withAgo, type Driver, type Linked } from "../web/ui/links.ts";

const DT = 1 / 120;
const defaults = { moment: "hit", span: "note" };
const plain = { components: { disc: { kind: "disc" }, glow: { kind: "glow", parent: "disc" } }, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } as EntityDefinition;
const rest = 80;
const size: Knob = { property: "disc.radius", component: "disc", label: "size", type: "length", rest, min: 0, max: 400 };
const bright: Knob = { property: "glow.strength", component: "glow", label: "brightness", type: "amount", rest: 0, min: 0, max: 1 };
const sized = { ...plain, components: { ...plain.components, disc: { kind: "disc", properties: { radius: { rest } } } } } as unknown as EntityDefinition;
const breathing = () => link(plain, [], { kind: "motion", motion: "breathes" }, "disc", [size], "breathing", defaults)!;
/** What each step gives `property`, for `seconds`. */
function run({ definition, racks }: Pick<Linked, "definition" | "racks">, properties: readonly string[], seconds: number): number[][] {
  const { patch } = instantiate(definition, racks, LIBRARY);
  const state = createState(patch);
  const out: number[][] = [];
  for (let i = 0; i < seconds / DT; i++) {
    step(patch, state, {}, DT);
    out.push(properties.map((property) => state.values[property]!));
  }
  return out;
}

test("a link reads what drives it as it was, and at 0 as it is", () => {
  const now = breathing();
  const late = { ...now, definition: withAgo(now.definition, "breathing", size, 0.5) };
  assert.equal(linksOn(late.definition, late.racks, size)[0]!.ago, 0.5);
  const [a, b] = [run(now, ["disc.radius"], 4), run(late, ["disc.radius"], 4)];
  for (let i = 240; i < 480; i++) assert.ok(Math.abs(b[i]![0]! - a[i - 60]![0]!) < 0.05, `${i}`);
  assert.deepEqual(withAgo(late.definition, "breathing", size, 0), now.definition);
  assert.equal(((withAgo(now.definition, "breathing", size, 9).racks!.breathing as BehaviourUse).moves[0]!).ago, 2);
});

test("a late link's amount can be changed by another, as any", () => {
  const now = breathing();
  const use = withAgo(now.definition, "breathing", size, 0.4).racks!.breathing as BehaviourUse;
  const by = { ...use, moves: use.moves.map((move) => ({ ...move, by: [{ from: "breathing.amount", amount: 2 }] })) };
  run({ definition: { ...now.definition, racks: { breathing: by } }, racks: now.racks }, ["disc.radius"], 1);
});

test("a property that moves is offered to move another, from its rest and a moment late", () => {
  const now = breathing();
  const offered = valuesFor(now.definition, now.racks, [size, bright], "glow.strength");
  assert.deepEqual(offered.map(({ knob }) => knob.property), ["disc.radius"]);
  assert.deepEqual(valuesFor(now.definition, now.racks, [size, bright], "disc.radius"), []);
  const both = link(now.definition, now.racks, offered[0]!.driver, "glow", [bright], "disc size", defaults)!;
  const move = (both.definition.racks!["disc size"] as BehaviourUse).moves[0]!;
  assert.equal(move.ago, 0.3);
  const out = run(both, ["disc.radius", "glow.strength"], 6);
  const base = instantiate(both.definition, [], LIBRARY).patch.properties["glow.strength"]!.rest;
  for (let i = 360; i < 700; i++) {
    const wanted = Math.max(0, Math.min(1, base + ((out[i - 36]![0]! - rest) / rest) * move.scale!));
    assert.ok(Math.abs(out[i]![1]! - wanted) < 0.02, `${out[i]![1]} for ${wanted}`);
  }
});

test("two properties may follow each other, as each looks back", () => {
  const now = breathing();
  const one = link(now.definition, now.racks, valuesFor(now.definition, now.racks, [size, bright], "glow.strength")[0]!.driver, "glow", [bright], "disc size", defaults)!;
  const back: Driver = valuesFor(one.definition, one.racks, [size, bright], "disc.radius")[0]!.driver;
  const two = link(one.definition, one.racks, back, "disc", [size], "glow brightness", defaults)!;
  for (const [radius] of run(two, ["disc.radius"], 10)) assert.ok(Number.isFinite(radius));
  const neither = withAgo(withAgo(two.definition, "disc size", bright, 0), "glow brightness", size, 0);
  assert.throws(() => run({ definition: neither, racks: two.racks }, ["disc.radius"], 1), /part of a loop/);
});

test("a property followed goes on being followed from where it rests, once that is changed", () => {
  const driver: Driver = { kind: "value", property: "disc.radius", middle: 80, range: 80 };
  const made = link(sized, [], driver, "glow", [bright], "disc size", defaults)!;
  const grown = followSizes(made.definition, { ...made.definition, components: { ...made.definition.components, disc: { kind: "disc", properties: { radius: { rest: 160 } } } } } as unknown as EntityDefinition, LIBRARY);
  const { knobs } = grown.racks!["disc size"] as BehaviourUse;
  assert.deepEqual(knobs, { middle: 160, range: 160 });
});

test("unlinked, nothing of it is left", () => {
  const now = breathing();
  const one = link(now.definition, now.racks, valuesFor(now.definition, now.racks, [size, bright], "glow.strength")[0]!.driver, "glow", [bright], "disc size", defaults)!;
  assert.deepEqual(unlink(one.definition, one.racks, "disc size", bright), { definition: now.definition, racks: now.racks });
});

test("the shape a property belongs to taken away, what followed it goes too, and the rest runs", () => {
  const apart = { ...plain, components: { disc: { kind: "disc" }, glow: { kind: "glow" } } } as EntityDefinition;
  const made = link(apart, [], { kind: "value", property: "disc.radius", middle: 80, range: 80 }, "glow", [bright], "disc size", defaults)!;
  const left = withoutComponent(made.definition, made.racks, "disc", LIBRARY);
  instantiate(left.definition, left.racks, LIBRARY);
  assert.doesNotMatch(JSON.stringify(left.definition), /disc\.radius/);
});
