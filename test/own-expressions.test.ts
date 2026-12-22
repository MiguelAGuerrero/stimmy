// The person's own expressions (web/library.ts): a motion kept as one gives
// exactly what the motion gave, the motions that play it folded in, and is
// linked like any other.

import assert from "node:assert/strict";
import { test } from "node:test";
import { createState, step } from "../src/core/index.ts";
import { instantiate, type BehaviourUse, type EntityDefinition } from "../src/scene/index.ts";
import { CIRCLE } from "../web/entities/circle.ts";
import { deleteExpression, keepExpression, LIBRARY, ownExpression, ownExpressions, renameExpression, usesExpression, type Heard } from "../web/library.ts";
import { kindOf, usualProperties, useOf } from "../web/ui/links.ts";
import { wordOf } from "../web/vocabulary.ts";

const heard: Heard = (input) => {
  const word = wordOf(input);
  return word === undefined ? undefined : { shape: word.shape, label: word.label };
};
const entity = (racks: Record<string, BehaviourUse>): EntityDefinition => ({
  components: { disc: { kind: "disc" } }, properties: {}, nodes: {}, links: [], racks, exposes: { properties: [], events: {} },
});

/** The disc's radius over 4 s of a tap, a hold and a second tap. */
function run(definition: EntityDefinition, registry = LIBRARY): number[] {
  const live = instantiate(definition, Object.keys(definition.racks ?? {}), registry);
  const state = createState(live.patch);
  const out: number[] = [];
  for (let i = 0; i < 480; i++) {
    step(live.patch, state, { hit: i === 24 ? 1 : i === 300 ? 0.4 : 0, note: i > 60 && i < 260 ? 0.8 : 0, expression: i / 480 }, 1 / 120);
    out.push(state.values["disc.radius"]!);
  }
  return out;
}

/** `rack` of `racks` kept, and used alone in its place. */
function kept(racks: Record<string, BehaviourUse>, rack: string) {
  const own = ownExpression(entity(racks), rack, "mine", LIBRARY, heard);
  const registry = { ...LIBRARY, expressions: { ...LIBRARY.expressions, "it#1": own.definition } };
  return { own, registry };
}

test("a motion kept gives what the motion gave, with the controls and settings it had", () => {
  const racks: Record<string, BehaviourUse> = { thump: { behaviour: "pulse", on: "disc", in: { beat: "hit", height: "hit" }, knobs: { fall: 1.2 }, moves: [{ to: "disc.radius", scale: 30 }] } };
  const { own, registry } = kept(racks, "thump");
  assert.deepEqual(own.takes, { beat: "moment" });
  assert.equal(own.definition.knobs!.fall!.default, 1.2);
  const again = entity({ a: { behaviour: "it#1", on: "disc", in: { beat: "hit" }, moves: [{ to: "disc.radius", scale: 30 }] } });
  assert.deepEqual(run(again, registry), run(entity(racks)));
});

test("the motions that play it are folded in, by an amount or whole, and one thing outside is one input", () => {
  const racks: Record<string, BehaviourUse> = {
    squeeze: { behaviour: "swell", on: "disc", in: { hold: "note" }, knobs: { build: 0.7 }, moves: [] },
    shake: { behaviour: "tremble", on: "disc", in: { by: 0.1 }, adds: { by: [{ from: "squeeze.amount", amount: 0.6 }, { from: "note", amount: 0.2 }] }, moves: [{ to: "disc.radius", scale: 9 }] },
  };
  const { own, registry } = kept(racks, "shake");
  assert.deepEqual(Object.values(own.takes), ["span"]);
  const port = Object.keys(own.takes)[0]!;
  const again = entity({ a: { behaviour: "it#1", on: "disc", in: { [port]: "note" }, moves: [{ to: "disc.radius", scale: 9 }] } });
  const was = run(entity(racks));
  assert.ok(Math.max(...was) - Math.min(...was) > 1);
  assert.deepEqual(run(again, registry), was);
});

test("what changes an amount is folded in too, and what goes on for ever still does", () => {
  const racks: Record<string, BehaviourUse> = {
    squeeze: { behaviour: "swell", on: "disc", in: { hold: "note" }, moves: [] },
    spin: { behaviour: "spins", on: "disc", in: { speed: 0.2 }, adds: { speed: [{ from: "expression", amount: 0.4, by: [{ from: "squeeze.amount", amount: 2 }] }] }, moves: [{ to: "disc.radius", scale: 5 }] },
  };
  const { own, registry } = kept(racks, "spin");
  assert.deepEqual(own.definition.grows, ["place"]);
  const [level, hold] = ["level", "span"].map((shape) => Object.entries(own.takes).find(([, s]) => s === shape)![0]);
  const again = entity({ a: { behaviour: "it#1", on: "disc", in: { [level!]: "expression", [hold!]: "note" }, moves: [{ to: "disc.radius", scale: 5 }] } });
  assert.deepEqual(run(again, registry), run(entity(racks)));
});

test("an input is never called what an output is", () => {
  const racks: Record<string, BehaviourUse> = {
    pulse: { behaviour: "pulse", on: "disc", in: { beat: "hit" }, adds: { base: [{ from: "expression", amount: 0.5 }] }, moves: [{ to: "disc.radius", scale: 10 }] },
  };
  const { own, registry } = kept(racks, "pulse");
  const port = Object.entries(own.takes).find(([, shape]) => shape === "level")![0];
  assert.notEqual(port, "amount");
  const again = entity({ a: { behaviour: "it#1", on: "disc", in: { beat: "hit", [port]: "expression" }, moves: [{ to: "disc.radius", scale: 10 }] } });
  assert.deepEqual(run(again, registry), run(entity(racks)));
});

test("motions that play each other round are kept as they are", () => {
  const racks: Record<string, BehaviourUse> = {
    a: { behaviour: "tremble", on: "disc", in: { by: 0.5 }, adds: { by: [{ from: "b.amount", amount: 0.3 }] }, moves: [{ to: "disc.radius", scale: 9 }] },
    b: { behaviour: "tremble", on: "disc", in: { by: 0.4 }, adds: { by: [{ from: "a.amount", amount: 0.3 }] }, moves: [] },
  };
  const { registry } = kept(racks, "a");
  const again = entity({ a: { behaviour: "it#1", on: "disc", moves: [{ to: "disc.radius", scale: 9 }] } });
  assert.deepEqual(run(again, registry), run(entity(racks)));
});

test("every motion of the circle can be kept", () => {
  for (const [rack, use] of Object.entries(CIRCLE.racks)) if ("behaviour" in use) assert.ok(ownExpression(CIRCLE, rack, rack, LIBRARY, heard).definition.nodes, rack);
});

test("it is played by what is picked first, or the scene's own, and acts as what it was made from", () => {
  const driver = { kind: "motion", motion: "pulse#1", takes: { beat: "moment" } } as const;
  assert.deepEqual(useOf(driver, { moment: "hit", span: "note" }), { behaviour: "pulse#1", in: { beat: "hit" } });
  assert.deepEqual(useOf({ ...driver, by: "kick", shape: "moment" }, { moment: "hit" }), { behaviour: "pulse#1", in: { beat: "kick" } });
  assert.equal(useOf(driver, {}), undefined);
  assert.equal(kindOf("pulse#1"), "pulse");
  assert.deepEqual(usualProperties("drives#2", "p", "polygon", [], []), []);
});

test("kept on the device, renamed, and not deleted while something uses it", () => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  try {
    assert.equal(keepExpression(CIRCLE, "pulse", "thump", heard), undefined);
    assert.deepEqual(Object.keys(ownExpressions()), ["pulse#1"]);
    assert.equal(LIBRARY.expressions!["pulse#1"]!.label, "thump");
    assert.equal(renameExpression("pulse#1", "boom"), undefined);
    const scene = entity({ x: { behaviour: "pulse#1", on: "disc", in: { beat: "hit" }, moves: [] } });
    // Kept again from a use of it: the second is made of the first.
    assert.equal(keepExpression(scene, "x", "boom 2", heard), undefined);
    assert.ok(usesExpression(scene, "pulse#1"));
    assert.equal(deleteExpression("pulse#1", [{ label: "Scene 1", scene }]), "used in Scene 1, boom 2");
    assert.equal(deleteExpression("pulse#2", []), undefined);
    assert.equal(deleteExpression("pulse#1", []), undefined);
    assert.equal(LIBRARY.expressions!["pulse#1"], undefined);
    assert.ok(LIBRARY.expressions!.pulse);
  } finally {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});
