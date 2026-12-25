// Event history (docs/mockups/event-history.html): what an entity remembers
// of its taps and holds, and gives as something to link.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step, type Patch } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { remembers } from "../web/ui/history.ts";
import { useOf } from "../web/ui/links.ts";
import { OFF_NOW, buildNodes, type NodeDefinition } from "../src/scene/index.ts";

const DT = 1 / 120;
/** Every memory called `of …`, run on what is given by the time; what each gives, by its name after that. */
function playing(of: "tap" | "hold", within = 4) {
  const all = Object.entries(LIBRARY.expressions!).filter(([name]) => new RegExp(`^${of}[A-Z]`).test(name));
  const nodes = Object.fromEntries(all.map(([name, { inputs, knobs = {} }]) => [name.slice(of.length).toLowerCase(), {
    expression: name, in: Object.fromEntries(Object.keys(inputs).map((port) => [port, `given ${port}`])), ...("within" in knobs ? { knobs: { within } } : {}),
  } as NodeDefinition]));
  const patch: Patch = { properties: {}, nodes: buildNodes(nodes, LIBRARY), links: [] };
  const state = createState(patch);
  let t = 0;
  return {
    until(end: number, given: (t: number) => Record<string, number> = () => ({})) {
      for (; t < end - DT / 2; t += DT) step(patch, state, Object.fromEntries(Object.entries({ tap: 0, hold: 0, x: 0, y: 0, ...given(t) }).map(([name, value]) => [name === "off now" ? OFF_NOW : `given ${name}`, value])), DT);
    },
    out: (name: string) => state.nodes[`${name}.amount`]!.output,
  };
}
/** Taps at `times`, each lasting one step. */
const at = (times: readonly number[], value = 1) => (t: number) => ({ tap: times.some((when) => Math.abs(t - when) < DT / 2) ? value : 0 });
const near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const taps = ({ within }: { within?: number } = {}) => playing("tap", within);

test("taps are counted while they are lately, and forgotten after", () => {
  const it = taps({ within: 2 });
  it.until(2, at([0.5, 1, 1.5]));
  near(it.out("count"), 3 / 8);
  it.until(2.9);
  near(it.out("count"), 2 / 8);
  it.until(5);
  near(it.out("count"), 0);
});

test("a tap that lasts counts once, and before any tap nothing is remembered", () => {
  const it = taps();
  it.until(0.5);
  for (const output of ["count", "pace", "recent", "strength", "steady", "across", "up"]) assert.equal(it.out(output), 0, output);
  it.until(1.5, () => ({ tap: 1 }));
  near(it.out("count"), 1 / 8);
});

test("recent falls from 1 as a tap lands to 0 once it is out of the window", () => {
  const it = taps({ within: 2 });
  it.until(0.5 + DT, at([0.5]));
  near(it.out("recent"), 1, 0.02);
  it.until(1.5);
  near(it.out("recent"), 0.5, 0.02);
  it.until(4);
  assert.equal(it.out("recent"), 0);
});

test("pace is taps a second, full at six", () => {
  const it = taps();
  it.until(2, at([0.5, 1, 1.5]));
  near(it.out("pace"), 2 / 6);
});

test("four even taps are steady, uneven ones are not, and it is lost once they are forgotten", () => {
  const even = taps({ within: 2 });
  even.until(1.9, at([0.2, 0.6, 1]));
  near(even.out("steady"), 0);
  const four = taps({ within: 2 });
  four.until(2.4, at([0.2, 0.6, 1, 1.4]));
  near(four.out("steady"), 1);
  four.until(6);
  near(four.out("steady"), 0);
  const uneven = taps({ within: 2 });
  uneven.until(2.4, at([0.2, 0.4, 1.2, 1.5]));
  near(uneven.out("steady"), 0);
});

test("the last tap's strength and place are kept", () => {
  const it = taps();
  it.until(1, (t) => ({ ...at([0.2], 0.4)(t), x: 0.7, y: -0.3 }));
  it.until(3, () => ({ x: -1, y: 1 }));
  near(it.out("strength"), 0.4);
  near(it.out("across"), 0.7);
  near(it.out("up"), -0.3);
});

test("a hold's length grows while it is held, and is kept once let go", () => {
  const it = playing("hold", 2);
  it.until(0.5);
  for (const output of ["length", "count", "recent", "strength"]) assert.equal(it.out(output), 0, output);
  it.until(2.5, () => ({ hold: 0.6 }));
  near(it.out("length"), 0.5, 0.03);
  near(it.out("recent"), 1);
  near(it.out("strength"), 0.6);
  near(it.out("count"), 1 / 8);
  it.until(3.5);
  near(it.out("length"), 0.5, 0.03);
  near(it.out("recent"), 0.5, 0.02);
});

test("a memory is linked as any motion: its tap, where it lands, and how far back it looks", () => {
  const defaults = { moment: "hit", span: "note" };
  const use = (motion: string, more = {}) => useOf({ kind: "motion", motion, ...more }, defaults);
  assert.deepEqual(use("tapCount", { within: 2 }), { behaviour: "tapCount", in: { tap: "hit" }, knobs: { within: 2 } });
  assert.deepEqual(use("tapAcross", { within: 2 }), { behaviour: "tapAcross", in: { tap: "hit", x: "hitAcross" } });
  assert.deepEqual(use("tapUp"), { behaviour: "tapUp", in: { tap: "hit", y: "hitUp" } });
  assert.deepEqual(use("holdLength"), { behaviour: "holdLength", in: { hold: "note" } });
  // Another beat's: it does not say where it lands.
  assert.deepEqual(use("tapAcross", { by: "kick", shape: "moment" }), { behaviour: "tapAcross", in: { tap: "kick" } });
  assert.equal(useOf({ kind: "motion", motion: "tapCount" }, {}), undefined);
  // Only what a memory needs is asked of it.
  assert.deepEqual(Object.keys(LIBRARY.expressions!.tapPace!.inputs), ["tap"]);
});

test("every memory gives from 0 to 1, or both ways where it has two sides, and only it says which event it remembers", () => {
  const all = Object.entries(LIBRARY.expressions!).filter(([name]) => remembers(name) !== undefined);
  assert.equal(all.length, 13);
  for (const [name, { outputs }] of all) assert.equal(outputs.amount, /Across|Up|Off/.test(name) ? "direction" : "level", name);
  assert.equal(remembers("pulse"), undefined);
  assert.equal(remembers("tapCount#1"), "tap");
});

test("how far the last tap was from the scene's beat, kept until the next, with nothing to feed it", () => {
  const it = taps();
  const now = (off: number) => (t: number) => ({ ...at([0.5, 2])(t), "off now": t < 1 ? off : 0 });
  it.until(0.4, now(-0.25));
  assert.deepEqual([it.out("off"), it.out("timed")], [0, 0], "no tap yet");
  it.until(1.8, now(-0.25));
  near(it.out("off"), -0.25);
  near(it.out("timed"), 0.75);
  it.until(3, now(-0.25));
  near(it.out("off"), 0);
  near(it.out("timed"), 1);
});
