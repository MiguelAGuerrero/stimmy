// An entity's rules (src/scene/rules.ts): lines of formulas its arrows, links and groups read, and the editor's changes to them.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, linesWritten, ofEach, readByLine, stepScene, type Chart, type EntityDefinition, type SceneDefinition, type Signal } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { freshRule, readBy, readerOf, refusedLine, stateCalled, withBegun, withoutRule, withRule, withRuleCalled } from "../web/ui/rule-edits.ts";

const DT = 1 / 120;
const PARTS: Chart = {
  states: { s1: { name: "waits", x: 0, y: 0 }, s2: { name: "full up", x: 200, y: 0 } },
  arrows: { s3: { from: "s1", to: "s2", when: [{ read: "full", test: ">", at: 0.5 }] }, s4: { from: "s2", to: "s1", when: [{ read: "times(onBeat)", test: ">", at: 1.5 }] } },
};
const DEFINITION = {
  properties: {}, nodes: {}, links: [{ from: "came", to: "disc.x", scale: 1 }],
  components: { disc: { kind: "disc" } },
  arrangements: { "my ring": { count: 3, steps: [{ set: { x: "20 * came + 50 * i" } }], each: { petal: { count: 2, steps: [], each: { leaf: { kind: "disc" } } } } } },
  charts: { "": PARTS },
  rules: { came: "count(tap.lands, starts(state.waits))", full: "came >= myRing.count" },
  exposes: { properties: [], events: { full: { when: "full" } } },
} as unknown as EntityDefinition;
const scene = (definition: EntityDefinition): SceneDefinition => ({ inputs: DEFAULT_INPUTS, beat: { bpm: 120 }, entities: { it: { definition, racks: [], position: { x: 0, y: 0 } } } });
function run(definition: EntityDefinition, seconds: number, taps: readonly number[], seen: (t: number, read: (node: string) => number) => void) {
  const world = createScene(scene(definition), LIBRARY);
  for (let k = 0; k * DT < seconds; k++) {
    const t = k * DT;
    const signals: Signal[] = taps.some((tap) => t >= tap && t < tap + 0.05) ? [{ input: "hit", value: 1, to: ["it"], by: "one" }] : [];
    stepScene(world, signals, DT);
    seen(t, (node) => Number(world.entities.it!.state.nodes[node]?.output));
  }
}

test("a rule counts what comes, up to as many as a group has, is read by an arrow, and is begun again by a state", () => {
  let [most, left, filled] = [0, 0, 0];
  run(DEFINITION, 3, [0.2, 0.4, 0.6], (t, read) => {
    if (t > 0.45 && t < 0.55) assert.equal(read("came"), 2);
    if (t > 0.9 && filled === 0) filled = read("full");
    most = Math.max(most, read("came"));
    left = read("came");
  });
  assert.deepEqual([most, filled, left], [3, 1, 0]);
  // One more in the group, and it is one more that is wanted: the number is in one place.
  const more = { ...DEFINITION, arrangements: { "my ring": { ...DEFINITION.arrangements!["my ring"]!, count: 4 } } } as unknown as EntityDefinition;
  run(more, 1, [0.2, 0.4, 0.6], (_, read) => assert.equal(read("full"), 0));
});

test("each, starts, toward, ease and the beats in a state", () => {
  let [beats, begun, last] = [0, 0, 0];
  run({ ...DEFINITION, rules: { came: "0", full: "beat >= 2", beats: "count(each(beat))", begun: "count(state.fullUp)", near: "toward(3, 0.1)", eased: "ease(0.5) + ease(2) + ease(0 - 1)", since: "state.beats" } } as unknown as EntityDefinition, 1.9, [], (t, read) => {
    [beats, begun, last] = [read("beats"), read("begun"), read("since")];
    if (t > 1) assert.ok(Math.abs(read("near") - 3) < 0.01);
    assert.equal(read("eased"), 1.5);
  });
  assert.equal(beats, 4);
  assert.equal(begun, 1);
  assert.ok(last > 1 && last < 1.9, `${last} beats since it was full`);
});

test("a line says what it reads, and what it cannot is refused by name", () => {
  assert.deepEqual(readByLine("keep(tap.x, taps) + was(it) * state.on"), ["tap.x", "taps", "it", "state.on"]);
  assert.throws(() => linesWritten({ a: "nothing(1)" }, () => undefined), /"a" calls "nothing"/);
  const why = (line: string) => refusedLine(DEFINITION, "full", line, LIBRARY, (name) => name in DEFAULT_INPUTS);
  assert.equal(why("came > 2 and hit > 0 and state.waits and state.beats > 1 and myRing.petal.count > 1"), undefined);
  assert.equal(why("cme > 2"), "there is no cme");
  assert.equal(why("state.gone"), "there is no state.gone");
  assert.notEqual(why("came >"), undefined);
});

test("a rule called something else is so wherever it is read, and one that is read is not taken away", () => {
  const next = withRuleCalled(DEFINITION, "came", "taken") as EntityDefinition;
  assert.deepEqual(next.rules, { taken: "count(tap.lands, starts(state.waits))", full: "taken >= myRing.count" });
  assert.equal(next.links[0]!.from, "taken");
  assert.match(JSON.stringify(next.arrangements), /20 \* taken \+/);
  assert.equal(withRuleCalled(DEFINITION, "came", "full"), "there is a full already");
  assert.equal(typeof withRuleCalled(DEFINITION, "came", "it came"), "string", "one others read is a word");
  const full = withRuleCalled(DEFINITION, "full", "it is full") as EntityDefinition;
  assert.equal(full.charts![""]!.arrows.s3!.when[0]!.read, "it is full");
  assert.equal(full.exposes.events.full!.when, "it is full");
  assert.equal(withoutRule(DEFINITION, "came"), "full reads came");
  assert.equal(readerOf(DEFINITION, "full"), "waits → full up");
  const spare = freshRule(withRule(DEFINITION, "rule", "1"));
  assert.equal(spare, "rule2");
  assert.deepEqual(withoutRule(withRule(DEFINITION, "rule", "1"), "rule"), DEFINITION);
  assert.equal(stateCalled(DEFINITION, "waits", "at rest").rules!.came, "count(tap.lands, starts(state.atRest))");
});

test("where only one thing has states, a line means those", () => {
  let last = 0;
  run({ ...DEFINITION, charts: { disc: PARTS } } as unknown as EntityDefinition, 3, [0.2, 0.4, 0.6], (_, read) => (last = read("came")));
  assert.equal(last, 0, "begun again as it waits again");
});

// Three petals, and four of what is no group: each with its own.
const EACH = {
  ...DEFINITION,
  arrangements: { ...DEFINITION.arrangements, seen: { count: 3, steps: [{ set: { x: "100 * one(myRing.lit, i)", y: "one(myRing.age, 2)" } }], each: { dot: { kind: "disc" } } } },
  rules: {
    came: "count(tap.lands)", full: "sum(myRing.lit) >= myRing.count", here: "2",
    "myRing.lit": "was(lit) or came == i + 1", "myRing.age": "(was(age) + 1) * lit + here",
    "seeds.count": "4", "seeds.next": "one(myRing.lit, i)", "seeds.far": "sum((myRing.i == i) * 10) + most(myRing.age) - least(myRing.age)",
    older: "sum(myRing.lit and was(myRing.age) > here)", third: "one(seeds.far, came)",
  },
} as unknown as EntityDefinition;

test("each of many has its own of a rule: read by itself, added up, asked of one, and by a copy", () => {
  run(EACH, 1, [0.2, 0.4], (t, read) => {
    const lit = [0, 1, 2].map((k) => read(ofEach("myRing.lit", k)));
    if (t < 0.1) assert.deepEqual(lit, [0, 0, 0]);
    if (t > 0.3 && t < 0.35) {
      assert.deepEqual(lit, [1, 0, 0]);
      assert.deepEqual([0, 1, 2, 3].map((k) => read(ofEach("seeds.next", k))), [1, 0, 0, 0]);
    }
    if (t > 0.9) {
      assert.deepEqual([...lit, read("full"), read("older")], [1, 1, 0, 0, 2]);
      const ages = [0, 1, 2].map((k) => read(ofEach("myRing.age", k)));
      assert.ok(ages[0]! > ages[1]! && ages[1]! > 2 && ages[2] === 2);
      assert.equal(read("third"), 10 + ages[0]! - 2);
      assert.equal(read(ofEach("seeds.far", 3)), ages[0]! - 2);
    }
  });
  const world = createScene(scene(EACH), LIBRARY);
  for (let k = 0; k < 120; k++) stepScene(world, k > 20 && k < 26 ? [{ input: "hit", value: 1, to: ["it"], by: "one" }] : [], DT);
  const at = (name: string) => world.entities.it!.state.values[name];
  assert.deepEqual([at("seen 1 dot.x"), at("seen 2 dot.x"), at("seen 1 dot.y")], [100, 0, 2]);
});

test("what each of many cannot be is refused by name", () => {
  const isInput = (name: string) => name === "tap.lands" || name === "beat";
  const refused = (name: string, line: string) => refusedLine(EACH, name, line, LIBRARY, isInput);
  assert.equal(refused("full", "sum(myRing.lit) + one(seeds.far, 1)"), undefined);
  assert.equal(refused("myRing.age", "was(lit) + i"), undefined);
  assert.match(refused("full", "myRing.lit")!, /each has its own/);
  assert.match(refused("full", "sum(came)")!, /each of many/);
  assert.match(refused("full", "sum(myRing.lit * seeds.far)")!, /two sets/);
  assert.match(refused("full", "sum(count(myRing.lit))")!, /only was/);
  assert.match(refused("seeds.count", "came")!, /whole number/);
  assert.match(refused("full", "sum(myRing.lot)")!, /no myRing.lot/);
});

test("in the editor: what each reads by its whole name, one begun as it is read, and called anew", () => {
  assert.deepEqual(readBy(EACH, "myRing.age", EACH.rules!["myRing.age"]!), ["myRing.age", "myRing.lit", "here"]);
  assert.equal(readerOf(EACH, "myRing.lit"), "full");
  assert.equal(readerOf(EACH, "here"), "myRing.age");
  assert.equal(withBegun(DEFINITION, "full", "sum(myRing.lit) > 1 and state.nope").rules!["myRing.lit"], "0");
  assert.equal(withBegun(DEFINITION, "full", "sum(other.lit) > 1"), DEFINITION);
  const called = withRuleCalled(EACH, "myRing.lit", "myRing.on") as EntityDefinition;
  assert.equal(called.rules!["myRing.on"], "was(on) or came == i + 1");
  assert.equal(called.rules!["myRing.age"], "(was(age) + 1) * on + here");
  assert.equal(called.rules!.full, "sum(myRing.on) >= myRing.count");
  assert.ok(JSON.stringify(called.arrangements).includes("one(myRing.on, i)"));
  assert.match(withRuleCalled(EACH, "myRing.lit", "lit") as string, /each myRing has its own/);
  assert.match(withRuleCalled(EACH, "myRing.lit", "myRing.here") as string, /reads another here/);
  assert.match(withRuleCalled(EACH, "here", "lit") as string, /reads another lit/);
  assert.match(withRuleCalled(EACH, "seeds.count", "many") as string, /rules of its own/);
});

test("a group taken away leaves the rules each of it had with none, and the scene runs", () => {
  const { "my ring": _gone, ...arrangements } = EACH.arrangements!;
  run({ ...EACH, arrangements, rules: { ...EACH.rules, full: "sum(myRing.lit) >= 1" } } as unknown as EntityDefinition, 0.5, [0.2], (_, read) => assert.equal(read("full"), 0));
  assert.match(refusedLine({ ...EACH, arrangements }, "myRing.lit", "1", LIBRARY, () => true)!, /how many myRing/);
});
