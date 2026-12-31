// An entity's rules (src/scene/rules.ts): lines of formulas its arrows, links and groups read, and the editor's changes to them.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, linesWritten, readByLine, stepScene, type Chart, type EntityDefinition, type SceneDefinition, type Signal } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { freshRule, readerOf, refusedLine, stateCalled, withoutRule, withRule, withRuleCalled } from "../web/ui/rule-edits.ts";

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
