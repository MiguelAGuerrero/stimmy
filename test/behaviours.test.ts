// Behaviours in the Inspector: what can drive one, what it may move, adding
// one, and the example its card draws.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, instantiate, type BehaviourUse } from "../src/scene/index.ts";
import { SCENE } from "./circle.ts";
import { CIRCLE } from "./circle.ts";
import { behavioursOn, chainOf, freshName, movesFor, runBehaviour, sourcesOf, targetsOf, withBehaviour } from "../web/ui/behaviours.ts";

const live = createScene(SCENE, LIBRARY).entities.circle!;

test("the circle's six behaviours are on its disc", () => {
  assert.deepEqual(behavioursOn(CIRCLE, "disc").map(([name]) => name), ["pulse", "squeeze", "breathing", "redness", "shake", "excitement"]);
  assert.deepEqual(behavioursOn(CIRCLE, "glow"), []);
});

test("a behaviour is driven by a property, and moves its component and what hangs off it", () => {
  const sources = sourcesOf(live, LIBRARY);
  assert.ok(sources.every((s) => s.group === "property"), "nothing is built in beside them");
  const size = sources.find((s) => s.ref === "disc.radius")!;
  assert.equal(size.group, "property");
  assert.equal(size.label, "disc size");
  const onDisc = targetsOf(live, LIBRARY, "disc").map((k) => k.component);
  assert.ok(onDisc.includes("glow") && onDisc.includes("halo"));
  assert.deepEqual([...new Set(targetsOf(live, LIBRARY, "glow").map((k) => k.component))], ["glow"]);
});

test("a colour is moved by a mix of each channel; a new name does not clash", () => {
  assert.ok(["glow.x", "glow.angle", "glow.opacity"].every((property) => targetsOf(live, LIBRARY, "glow").some((k) => k.property === property)), "its place too");
  const colour = targetsOf(live, LIBRARY, "glow").find((k) => k.type === "colour")!;
  const moves = movesFor(colour);
  assert.equal(moves.length, 3);
  assert.ok(moves.every((m) => m.blend === "mix" && m.toward !== undefined));
  assert.equal(freshName(CIRCLE, "tremble"), "tremble");
  assert.equal(freshName(CIRCLE, "redness"), "redness 2");
});

test("adding a behaviour to the glow builds, and taking it away leaves the circle as it was", () => {
  const strength = targetsOf(live, LIBRARY, "glow").find((k) => k.property === "glow.strength")!;
  const use: BehaviourUse = { behaviour: "tremble", on: "glow", in: { by: "energy" }, moves: movesFor(strength) };
  const added = withBehaviour(CIRCLE, "tremble", use);
  const built = instantiate(added, ["breathing", "tremble"], LIBRARY);
  assert.ok(built.patch.links.some((l) => l.from === "tremble.amount" && l.to === "glow.strength"));
  assert.deepEqual(withBehaviour(added, "tremble", undefined), { ...CIRCLE, racks: { ...CIRCLE.racks } });
  // On the glow, it may move the disc too: one motion, shared (docs/mockups/links.html).
  assert.doesNotThrow(() => instantiate(withBehaviour(CIRCLE, "t", { ...use, moves: [{ to: "disc.radius" }] }), ["t"], LIBRARY));
});

test("the card's example: redness tints while the disc's size, swept over its range, is past its line", () => {
  const example = runBehaviour(CIRCLE.racks.redness, LIBRARY, sourcesOf(live, LIBRARY));
  const at = (t: number) => example.output[example.times.findIndex((s) => s >= t)]!;
  const size = example.inputs.value!;
  assert.equal(size.shape, "level");
  assert.ok(size.max > 115, "swept past the line");
  assert.equal(at(0.2), 0, "below the line");
  assert.ok(Math.abs(at(3) - 1) < 1e-9, "past it, fully tinted");
  assert.equal(at(6.4), 0, "back below");
  // Swing: five steady beats excite it; then it settles.
  const swing = runBehaviour(CIRCLE.racks.excitement, LIBRARY, sourcesOf(live, LIBRARY));
  assert.ok(swing.output.some((v) => Math.abs(v) > 10), "it swings");
});

test("the card's example holds an input set by hand, or left at its default, and sweeps the rest", () => {
  const use: BehaviourUse = { behaviour: "drives", on: "disc", in: { by: "energy", drag: 0 }, moves: [{ to: "disc.radius", from: "speed" }] };
  const example = runBehaviour(use, LIBRARY, sourcesOf(live, LIBRARY));
  assert.deepEqual(Object.keys(example.inputs), ["by"]);
  assert.ok(example.output.at(-1)! > 1, "with no drag, still at speed");
});

test("a chain says what plays an expression: inputs there to be played, and settings only once something changes them", () => {
  const on = (behaviour: string, rest: Partial<BehaviourUse> = {}): BehaviourUse => ({ behaviour, on: "disc", moves: [], ...rest });
  const said = (use: BehaviourUse) => chainOf(use, LIBRARY).map(({ label, from }) => [label, ...from]);
  assert.deepEqual(said(on("pulse", { in: { beat: "hit" } })), [["played by", "hit"]]);
  // Nothing plays it: the place to link it stays.
  assert.deepEqual(said(on("swing", { in: { beat: 0 } })), [["played by"]]);
  assert.deepEqual(said(on("drives", { in: { by: "note" }, adds: { drag: [{ from: "breathing.amount", amount: 1 }] } })), [["pushed by", "note"], ["shoved by"], ["drag", "breathing.amount"]]);
  assert.deepEqual(said(on("breathes")), []);
  // Where a tap lands comes with the tap.
  assert.deepEqual(said(on("tapAcross", { in: { tap: "hit", x: "hitAcross" } })), [["played by", "hit"]]);
});
