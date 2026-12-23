// States: on from what was played lately, off by what comes after (docs/mockups/event-history.html).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, isSettled, step, type Patch } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { buildNodes, instantiate, type BehaviourUse, type EntityDefinition, type NodeDefinition } from "../src/scene/index.ts";
import type { Knob } from "../web/ui/entity-graph.ts";
import { CIRCLE } from "../web/entities/circle.ts";
import { ownExpression } from "../web/library.ts";
import { withoutComponent } from "../web/ui/compose.ts";
import { link, renamed, unlink } from "../web/ui/links.ts";
import { statesIn, statesOf, turnedOnBy, TURNS_OFF, TURNS_ON, turnedBy, turnOf, withoutState } from "../web/ui/states.ts";

const DT = 1 / 120;
/** A state with `knobs`, played by taps at `taps` (each lasting 0.1 s, or a step) and holds `from`, `to`; whether it is on at each of `when`. */
function on(knobs: Record<string, number>, when: readonly number[], taps: readonly number[], holds: readonly (readonly [number, number])[] = [], lasts = DT): boolean[] {
  const nodes = { x: { expression: "state", in: { tap: "given tap", hold: "given hold" }, knobs } as NodeDefinition };
  const patch: Patch = { properties: {}, nodes: buildNodes(nodes, LIBRARY), links: [] };
  const state = createState(patch);
  const out: boolean[] = [];
  let t = 0;
  for (const end of when) {
    for (; t < end - DT / 2; t += DT) {
      step(patch, state, { "given tap": taps.some((at) => t > at - DT / 2 && t < at + lasts - DT / 2) ? 1 : 0, "given hold": holds.some(([from, to]) => t > from - DT / 2 && t < to) ? 1 : 0 }, DT);
    }
    out.push(state.nodes["x.amount"]!.group!.phase === "on");
  }
  return out;
}
const NONE = { steady: 0, quiet: 0 };

test("as it comes, four steady taps turn it on, and three quiet seconds off", () => {
  const even = [0.5, 1, 1.5, 2];
  assert.deepEqual(on({}, [1.9, 2.1, 4.9, 5.1, 9], even), [false, true, true, false, false]);
  assert.deepEqual(on({}, [2.5], [0.5, 0.7, 1.6, 2]), [false]);
  // Played on, it stays on, and is on again after.
  assert.deepEqual(on({}, [6.9, 7.1, 9.6], [...even, 4, 8, 8.5, 9, 9.5]), [true, false, true]);
});

test("a count, a pace or a hold turns it on; all that are asked must be so, and none asked never does", () => {
  assert.deepEqual(on({ ...NONE, taps: 3 }, [0.9, 1.3], [0.2, 0.7, 1.2]), [false, true]);
  assert.deepEqual(on({ ...NONE, pace: 4 }, [1.4, 2.6], [0.5, 1, 2.25, 2.5], [], DT), [false, false]);
  assert.deepEqual(on({ ...NONE, pace: 4 }, [0.7, 0.8], [0.5, 0.75]), [false, true]);
  assert.deepEqual(on({ ...NONE, held: 1 }, [1.4, 1.6], [], [[0.5, 3]]), [false, true]);
  assert.deepEqual(on({ ...NONE, taps: 2, held: 1 }, [2, 3.6], [0.2, 2.2], [[0.5, 1.8], [2.4, 4]]), [false, true]);
  assert.deepEqual(on(NONE, [3], [0.5, 1, 1.5, 2], [[2.2, 3]]), [false]);
});

test("the next tap turns it off, and does not count toward turning it on again", () => {
  // One tap on, one tap off: a switch.
  assert.deepEqual(on({ ...NONE, taps: 1, again: 1 }, [0.6, 1.1, 1.6, 2.1], [0.5, 1, 1.5, 2], [], 0.1), [true, false, true, false]);
  // Two on, one off: the one that turned it off is spent.
  assert.deepEqual(on({ ...NONE, taps: 2, again: 1 }, [0.6, 1.1, 1.6, 2.1, 2.6], [0.5, 1, 1.5, 2, 2.5]), [false, true, false, false, true]);
});

test("a hold turns it off, and one that turned it does not turn it back", () => {
  assert.deepEqual(on({ ...NONE, held: 1, holding: 1 }, [1.6, 4, 5.4, 5.6, 8], [], [[0.5, 4.2], [4.5, 8]]), [true, true, true, false, false]);
});

test("off, it rests", () => {
  const patch: Patch = { properties: {}, nodes: buildNodes({ x: { expression: "state", in: { tap: "given tap" } } as NodeDefinition }, LIBRARY), links: [] };
  const state = createState(patch);
  for (let i = 0; i < 1500; i++) step(patch, state, { "given tap": 0 }, DT);
  assert.ok(isSettled(state));
});

const plain = { components: { disc: { kind: "disc" } }, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } as EntityDefinition;
const defaults = { moment: "hit", span: "note" };
/** `definition` with a state more, as those kept from before the diagram are. */
const withState = (definition: EntityDefinition, racks: readonly string[], within: number, rack = "excited") => ({
  definition: { ...definition, racks: { ...definition.racks, [rack]: { behaviour: "state", in: { tap: "hit", hold: "note" }, on: Object.keys(definition.components!)[0]!, knobs: { within }, moves: [] } as BehaviourUse } }, racks: [...racks, rack],
});
const size: Knob = { property: "disc.radius", component: "disc", label: "size", type: "length", rest: 80, min: 20, max: 160 };

test("a state is turned by one thing at a time, and stays when it moves nothing", () => {
  const one = withState(plain, [], 2);
  const two = withState(one.definition, one.racks, 2, "bright");
  assert.deepEqual(statesOf(two.definition).map(([name]) => name), ["excited", "bright"]);
  const use = two.definition.racks!.excited as BehaviourUse;
  assert.deepEqual([turnOf(use, TURNS_ON).turn.label, turnOf(use, TURNS_OFF).turn.label, turnOf(use, TURNS_OFF).at], ["steady", "quiet for", 3]);
  const counted = turnedBy(turnedBy(use, TURNS_ON, TURNS_ON[1]!, 3), TURNS_OFF, TURNS_OFF[1]!);
  assert.deepEqual([turnOf(counted, TURNS_ON).turn.label, turnOf(counted, TURNS_ON).at, turnOf(counted, TURNS_OFF).turn.label], ["tap count", 3, "next tap"]);
  assert.equal((counted.knobs as { within: number }).within, 2);
  const linked = link(two.definition, two.racks, { kind: "shared", rack: "excited" }, "disc", [size], "", defaults)!;
  instantiate(linked.definition, linked.racks, LIBRARY);
  const off = unlink(linked.definition, linked.racks, "excited", size);
  assert.deepEqual(statesOf(off.definition).map(([name]) => name), ["excited", "bright"]);
});

test("a state renamed is read by its new name, and one removed is read no more", () => {
  const made = withState(plain, [], 4);
  const breath = { behaviour: "tremble", on: "disc", in: { by: 1 }, adds: { by: [{ from: "excited.amount", amount: 0.5 }] }, moves: [{ to: "disc.radius", scale: 4 }] } as unknown as BehaviourUse;
  const definition = { ...made.definition, racks: { ...made.definition.racks, shaking: breath } };
  const racks = [...made.racks, "shaking"];
  instantiate(definition, racks, LIBRARY);
  const called = renamed(definition, racks, "excited", "all lit");
  assert.ok(typeof called !== "string");
  assert.match(JSON.stringify(called.definition.racks!.shaking), /"all lit\.amount"/);
  assert.deepEqual(called.racks, ["all lit", "shaking"]);
  instantiate(called.definition, called.racks, LIBRARY);
  for (const name of ["", "a.b", "shaking", "disc"]) assert.equal(typeof renamed(definition, racks, "excited", name), "string", name);
  const without = withoutState(definition, racks, "excited");
  assert.doesNotMatch(JSON.stringify(without.definition), /excited/);
  instantiate(without.definition, without.racks, LIBRARY);
});

test("a state outlives the shape it was made on", () => {
  const two = { ...plain, components: { disc: { kind: "disc" }, glow: { kind: "glow" } } } as EntityDefinition;
  const made = withState(two, [], 4);
  const left = withoutComponent(made.definition, made.racks, "disc", LIBRARY);
  assert.deepEqual([statesOf(left.definition).map(([name, use]) => [name, use.on]), left.racks], [[["excited", "glow"]], ["excited"]]);
  instantiate(left.definition, left.racks, LIBRARY);
});

test("a state says what it turns on: what it moves, the motions it plays and those it changes", () => {
  const made = withState(plain, [], 4);
  const racks = {
    excited: { ...(made.definition.racks!.excited as BehaviourUse), moves: [{ to: "disc.radius", scale: 40 }] },
    shaking: { behaviour: "tremble", on: "disc", in: { by: "excited.amount" }, moves: [{ to: "disc.radius", scale: 4 }] },
    breathing: { behaviour: "breathes", on: "disc", moves: [{ to: "disc.radius", scale: 6, by: [{ from: "excited.amount", amount: -6 }] }] },
    pulse: { behaviour: "pulse", on: "disc", in: { beat: "hit" }, moves: [{ to: "disc.radius", scale: 4 }] },
  } as unknown as Record<string, BehaviourUse>;
  const definition = { ...made.definition, racks } as EntityDefinition;
  const [state] = statesIn(definition, LIBRARY);
  const effects = turnedOnBy(definition, state!, LIBRARY, (property) => (property === "disc.radius" ? "disc size" : property));
  assert.deepEqual(effects.map(({ rack, title, amount }) => [rack, title, amount]), [["excited", "disc size", 40], ["shaking", "shaking", undefined], ["breathing", "breathing", -6]]);
  assert.deepEqual(effects.map(({ says }) => says), ["moves", "played by", "how far it moves disc size"]);
});

test("the circle's excited is found inside its swing, lit by its own machine", () => {
  const states = statesIn(CIRCLE, LIBRARY);
  assert.deepEqual(states.map(({ rack, name, inside }) => [rack, name, inside]), [["excitement", "excited", { from: "calm", on: "steady", off: "uneven 3 s" }]]);
  const entity = instantiate(CIRCLE, ["excitement"], LIBRARY);
  const live = createState(entity.patch);
  const phases = new Set<string>();
  for (let i = 0; i < 6 / DT; i++) {
    step(entity.patch, live, { hit: i > 0 && i <= 240 && i % 60 < 6 ? 1 : 0 }, DT);
    phases.add(live.nodes[states[0]!.node]!.group!.phase);
  }
  assert.ok(phases.has(states[0]!.phase) && phases.has("calm"));
  // A colour's channels are one thing it moves.
  assert.deepEqual(turnedOnBy(CIRCLE, states[0]!, LIBRARY, (property) => property.split(".")[0]! + " colour").map(({ title, says }) => [title, says]), [["disc colour, glow colour, halo colour, beads › bead (each) colour, beads (path) colour", "excitement › swing"]]);
});

test("a state kept as an expression of one's own is still found by its machine", () => {
  const { definition } = ownExpression(CIRCLE, "excitement", "mine", LIBRARY, () => undefined);
  const registry = { ...LIBRARY, expressions: { ...LIBRARY.expressions, "swing#1": definition } };
  const entity = { ...CIRCLE, racks: { mood: { ...CIRCLE.racks.excitement, behaviour: "swing#1", events: {} } } } as unknown as EntityDefinition;
  const [state] = statesIn(entity, registry);
  assert.ok(createState(instantiate(entity, ["mood"], registry).patch).nodes[state!.node]?.group !== undefined);
});
