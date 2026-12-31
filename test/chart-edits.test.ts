// States drawn on (web/ui/chart-edits.ts): what an edit leaves can always be run, and nothing in the diagram lies on anything else.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { chartRef, controlName, expandRepeats, instantiate, shareRef, written, type BehaviourUse, type Chart, type ChartArrow, type EntityDefinition } from "../src/scene/index.ts";
import * as edits from "../web/ui/chart-edits.ts";
import { amountOf, chartOf, countedOf, distinct, fromCounted, sideShown, toCounted, withCalled, withCopied, recipeFits, RECIPES, freshCalled, freshId, laid, movedByState, movedInto, moveBy, pointsOf, rectOf, runOf, withMoved, withoutArrow, withoutChartState, type Rect } from "../web/ui/chart-edits.ts";
import { withoutComponent } from "../web/ui/compose.ts";
import type { Knob } from "../web/ui/entity-graph.ts";
import { chartWord, subjectOf } from "../web/ui/state-chart.ts";

const PATH = controlName.path("row", []);
const EACH = controlName.each("row", [], "petal");
const base = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } as const;
const first: Chart = {
  states: { s1: { name: "calm", x: 0, y: 0 }, s2: { name: "excited", x: 230, y: 0 } },
  arrows: { s3: { from: "s1", to: "s2", when: [{ read: "hit", test: ">", at: 0.1, rises: true }] }, s4: { from: "s2", to: "s1", when: [{ read: "tapRecent(hit)", test: "<", at: 0.5 }] } },
};
const inner: Chart = { ...first, states: { s0: { name: "awake", x: 0, y: 0 }, s1: { ...first.states.s1!, in: "s0" }, s2: { ...first.states.s2!, in: "s0" } } };
const ROW = { ...base, arrangements: { row: { count: 5, steps: [{ set: { x: "i * 50" } }], each: { petal: { kind: "disc" } } } }, charts: { [PATH]: inner } } as unknown as EntityDefinition;
const says = (arrow: ChartArrow) => arrow.when.map((one) => one.read).join();
const apart = (a: Rect, b: Rect) => Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2;

test("states of a thing alone and of a group both run, and one state alone does", () => {
  instantiate({ ...base, components: { disc: { kind: "disc" } }, charts: { disc: first } } as unknown as EntityDefinition, [], LIBRARY);
  instantiate(expandRepeats(ROW, LIBRARY), [], LIBRARY);
  for (const on of ["disc"]) instantiate({ ...base, components: { disc: { kind: "disc" } }, charts: { [on]: { states: { s1: { name: "state", x: 0, y: 0 } }, arrows: {} } } } as unknown as EntityDefinition, [], LIBRARY);
  instantiate(expandRepeats({ ...ROW, charts: { [PATH]: { states: { s1: { name: "state", x: 0, y: 0 } }, arrows: {} } } } as unknown as EntityDefinition, LIBRARY), [], LIBRARY);
});

test("anywhere in a group, the states are the group's; alone, the thing's", () => {
  const row = expandRepeats(ROW, LIBRARY);
  for (const scope of [undefined, PATH, EACH]) assert.deepEqual([subjectOf(row, scope, LIBRARY).on, subjectOf(row, scope, LIBRARY).copies.length], [PATH, 5], String(scope));
  const two = { ...base, components: { a: { kind: "disc" }, b: { kind: "disc" } } } as unknown as EntityDefinition;
  assert.deepEqual([subjectOf(two, "b", LIBRARY).on, subjectOf(two, undefined, LIBRARY).on], ["b", ""]);
  assert.deepEqual([chartWord(row, EACH, "chart:s1", LIBRARY), chartWord(row, EACH, "chart:s3", LIBRARY), chartWord(row, EACH, "chart:s9", LIBRARY)], ["calm", "calm → excited", undefined]);
});

test("a state removed takes what is inside it and its arrows; ids and names are not used twice", () => {
  assert.deepEqual(withoutChartState(inner, "s0"), { ...inner, states: {}, arrows: {} });
  assert.deepEqual(Object.keys(withoutChartState(inner, "s2").arrows), []);
  assert.deepEqual(Object.keys(withoutArrow(inner, "s3").arrows), ["s4"]);
  assert.equal(freshId(inner), "s5");
  assert.equal(freshCalled("new", ["new", "new 2"]), "new 3");
});

test("a state dragged out loses the arrows between levels, and what it can no longer read", () => {
  const away = movedInto(PATH, inner, "s2", undefined);
  assert.deepEqual([away.states.s2!.in, Object.keys(away.arrows)], [undefined, []]);
  instantiate(expandRepeats({ ...ROW, charts: { [PATH]: away } }, LIBRARY), [], LIBRARY);
  const back = movedInto(PATH, away, "s2", "s0");
  assert.equal(back.states.s2!.in, "s0");
});

test("states dropped on one another make way, the one put down staying; arrows pass beside the others", () => {
  const heap: Chart = { states: { a: { name: "a", x: 0, y: 0 }, b: { name: "b", x: 10, y: 0 }, c: { name: "c", x: 0, y: 8 } }, arrows: { d: { from: "a", to: "b", when: [] } } };
  const put = laid(heap, false, says, "b");
  assert.deepEqual([put.states.b!.x, put.states.b!.y], [10, 0]);
  const rects = Object.keys(put.states).map((id) => rectOf(put, pointsOf(put), id, false));
  for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) assert.ok(apart(rects[i]!, rects[j]!), `${i} on ${j}`);
  const run = runOf(rects[0]!, rects[1]!, false);
  assert.ok(Math.hypot(run.x2 - run.x1, run.y2 - run.y1) > 40);
  // A box is round what it holds.
  const boxed = laid(inner, true, says);
  const [box, one] = [rectOf(boxed, pointsOf(boxed), "s0", true), rectOf(boxed, pointsOf(boxed), "s1", true)];
  assert.ok(box.x - box.w / 2 < one.x - one.w / 2 && box.y - box.h / 2 < one.y - one.h / 2);
});

test("a state moves a property by an amount, or by what a selector reads, and both can be read back", () => {
  const knob: Knob = { property: `${EACH}.radius`, component: EACH, label: "size", type: "length", rest: 20, min: 1, max: 200 };
  const plain = withMoved(ROW, [], PATH, "s2", knob, [{ to: knob.property, scale: 10 }]);
  assert.deepEqual([plain.rack, movedByState(plain.definition, PATH, "s2").map(([rack]) => rack)], ["excited size", ["excited size"]]);
  const source = written({ of: "nearest", read: knob.property, fold: "most" }, "row");
  const by = moveBy({ to: knob.property, scale: 10 }, 10, { from: source, rest: 20, range: 40 });
  assert.deepEqual(by, { to: knob.property, scale: -5, by: [{ from: source, amount: 0.25 }] });
  assert.deepEqual(amountOf(by, () => 40), { amount: 10, from: source });
  assert.deepEqual(moveBy(by, 6), { to: knob.property, scale: 6 });
  const made = withMoved(ROW, [], PATH, "s2", knob, [by]);
  instantiate(expandRepeats(made.definition, LIBRARY), made.racks, LIBRARY);
});

test("a component removed takes its states with it, and what others read of it", () => {
  const when = [{ read: "a.radius", test: ">" as const, at: 90 }];
  const chart: Chart = { ...first, arrows: { ...first.arrows, s3: { ...first.arrows.s3!, when: [...first.arrows.s3!.when, ...when] } } };
  const follows: BehaviourUse = { behaviour: "follows", on: "b", in: { value: shareRef("a", "s2") }, moves: [{ to: "b.radius", scale: 5 }] };
  const definition = { ...base, components: { a: { kind: "disc" }, b: { kind: "disc" } }, charts: { a: first, b: chart }, racks: { follows } } as unknown as EntityDefinition;
  instantiate(definition, ["follows"], LIBRARY);
  const left = withoutComponent(definition, ["follows"], "a", LIBRARY);
  assert.deepEqual(Object.keys(left.definition.charts ?? {}), ["b"]);
  assert.deepEqual(left.definition.charts!.b!.arrows.s3!.when.map((one) => one.read), ["hit"]);
  assert.deepEqual([left.definition.racks, left.racks], [{}, []]);
  instantiate(left.definition, left.racks, LIBRARY);
  assert.equal(chartRef("a", "s2"), "a states.s2");
});

test("each ready-made machine runs, alone and in a group, with the scene's own inputs, and none is offered without what it reads", () => {
  const inputs = { tap: "hit", hold: "note", beat: "onBeat" };
  for (const [name, recipe] of Object.entries(RECIPES)) {
    const alone = chartOf(recipe, inputs);
    assert.equal(Object.keys(alone.states).length, recipe.states.length, name);
    for (const arrow of Object.values(alone.arrows)) for (const { read } of arrow.when) assert.match(read, /^(hit|note|time|times\(onBeat\)|\* states\.s\d|tapRecent\(hit\)|holdRecent\(note\))$/, name);
    if (edits.forGroup(recipe)) {
      const whole = edits.joined({ states: {}, arrows: {} }, alone, PATH, "");
      instantiate(expandRepeats({ ...ROW, charts: { [PATH]: whole } } as unknown as EntityDefinition, LIBRARY), [], LIBRARY);
      continue;
    }
    instantiate({ ...base, components: { disc: { kind: "disc" } }, charts: { disc: alone } } as unknown as EntityDefinition, [], LIBRARY);
    const inside = chartOf(recipe, inputs, name);
    assert.deepEqual(Object.values(inside.states).map((state) => state.in), [undefined, ...recipe.states.map(() => "s0")], name);
    instantiate(expandRepeats({ ...ROW, charts: { [PATH]: inside } } as unknown as EntityDefinition, LIBRARY), [], LIBRARY);
  }
  assert.deepEqual(Object.keys(RECIPES).filter((name) => recipeFits(RECIPES[name]!, { tap: "hit" })), ["excite", "toggle", "cycle", "spread", "sleep"]);
  assert.deepEqual(Object.keys(RECIPES).filter((name) => recipeFits(RECIPES[name]!, {})), []);
});

test("a machine put beside another keeps what it reads of itself, with ids and names of its own; kept from elsewhere, it reads only what every thing has", () => {
  const { joined, portable, calledOf } = edits;
  const piece: Chart = {
    states: { s1: { name: "low", x: 0, y: 0 }, s2: { name: "high", x: 230, y: 0, does: { s4: 0.2 } } },
    arrows: { s3: { from: "s1", to: "s2", when: [{ read: "hit", test: ">", at: 0.1, rises: true }, { read: "disc states.s4", test: ">", at: 0.5 }, { read: "disc.radius", test: ">", at: 30 }] } },
    values: { s4: { name: "energy", start: 0 } },
  };
  const twice = joined(joined({ states: {}, arrows: {} }, piece, "disc"), piece, "disc");
  assert.deepEqual(Object.keys(twice.states).length + Object.keys(twice.arrows).length + Object.keys(twice.values!).length, 8);
  assert.deepEqual(Object.values(twice.states).map((state) => state.name), ["low", "high", "low 2", "high 2"]);
  const [, second] = Object.values(twice.arrows);
  const value = Object.keys(twice.values!)[1]!;
  assert.equal(second!.when[1]!.read, `disc states.${value}`);
  assert.deepEqual(twice.states[second!.to]!.does, { [value]: 0.2 });
  assert.ok(twice.states[second!.from]!.x > twice.states.s2!.x, "to the right of the first");
  instantiate({ ...base, components: { disc: { kind: "disc" } }, charts: { disc: twice } } as unknown as EntityDefinition, [], LIBRARY);

  const elsewhere = joined({ states: {}, arrows: {} }, portable({ label: "m", on: "disc", chart: piece }).chart, "ring", "disc");
  assert.deepEqual(Object.values(elsewhere.arrows)[0]!.when.map((one) => one.read), ["hit", `ring states.${Object.keys(elsewhere.values!)[0]}`]);
  assert.equal(calledOf(piece, ["low +1"]), "low +1 2");
  assert.equal(calledOf(chartOf(RECIPES.sleep!, { tap: "hit" }, "sleep"), []), "sleep");
});

test("an arrow may read anything the entity has: another's value, a colour, a state of another, any input", () => {
  const reading = (read: string): EntityDefinition => ({
    ...base, components: { a: { kind: "disc" }, b: { kind: "disc" } },
    charts: { a: { ...first, arrows: { s3: { from: "s1", to: "s2", when: [{ read, test: ">", at: 0.5 }] } } }, b: first },
  }) as unknown as EntityDefinition;
  for (const read of ["b.scale", "b.fill.h", chartRef("b", "s2"), "drag", "expression", "time", "tapPace(hit)", "holdCount(hold)"]) instantiate(reading(read), [], LIBRARY);
  // And for each copy of a group, a value of something beside it.
  const beside = { ...ROW, components: { b: { kind: "disc" } }, charts: { [PATH]: { ...inner, arrows: { s3: { from: "s1", to: "s2", when: [{ read: "b.scale", test: ">", at: 1.2 }] } } } } } as unknown as EntityDefinition;
  instantiate(expandRepeats(beside, LIBRARY), [], LIBRARY);
});

test("what is remembered is shown as people count it, and given back as it is kept", () => {
  const since = countedOf("tapRecent", 4);
  assert.deepEqual([toCounted(since, 0.6), sideShown(since, "<"), since.unit], [1.6, ">", "s"]);
  for (const name of [undefined, "tapRecent", "holdLength", "tapCount", "tapPace"]) {
    const as = countedOf(name, 4);
    for (const value of [0, 0.25, 0.9]) assert.ok(Math.abs(fromCounted(as, toCounted(as, value)) - value) < 1e-9, String(name));
  }
});

test("a state copied moves what the first moves, under its own name, and is joined to nothing", () => {
  const plain = { ...base, components: { disc: { kind: "disc" } }, charts: { disc: first } } as unknown as EntityDefinition;
  const knob = { property: "disc.scale", component: "disc", label: "scale", type: "amount", rest: 1 } as unknown as Knob;
  const moved = withMoved(plain, [], "disc", "s2", knob, [{ to: "disc.scale", scale: 0.8 }]);
  const made = withCopied(moved.definition, moved.racks, "disc", "s2");
  const chart = made.definition.charts!.disc!;
  assert.deepEqual([chart.states[made.id]!.name, Object.keys(chart.arrows)], ["excited 2", ["s3", "s4"]]);
  const its = movedByState(made.definition, "disc", made.id);
  assert.equal(its.length, 1);
  assert.deepEqual(its[0]![1].moves, movedByState(made.definition, "disc", "s2")[0]![1].moves);
  assert.ok(made.racks.includes(its[0]![0]));
  instantiate(made.definition, made.racks, LIBRARY);
});

test("a state is called what is typed, and left as it is where nothing is", () => {
  assert.equal(withCalled(first, "s1", "  resting ").states.s1!.name, "resting");
  // A name another has is numbered.
  const two = { ...first, states: { ...first.states, other: { ...first.states.s1!, name: "wide" } } };
  assert.equal(withCalled(two, "s1", "wide").states.s1!.name, "wide 2");
  assert.deepEqual({ ...withCalled(first, "s1", "resting").states.s1, name: "calm" }, first.states.s1);
  for (const [id, name] of [["s1", "  "], ["s1", "calm"], ["none", "x"]] as const) assert.equal(withCalled(first, id, name), first);
});

test("no two things to read from are called the same", () => {
  assert.deepEqual(distinct(["circle", "ring", "ring › petal"]), ["circle", "ring", "petal"]);
  assert.deepEqual(distinct(["circle", "ring", "ring › circle"]), ["circle", "ring", "ring › circle"]);
  assert.deepEqual(distinct(["circle", "circle"]), ["circle", "circle 2"]);
});

test("a width is read in the pixels its view shows, and set back to the property's own", () => {
  const as = { per: 160, base: 8, unit: "" };
  assert.equal(toCounted(as, 1.1), 184);
  assert.ok(Math.abs(fromCounted(as, 184) - 1.1) < 1e-9);
});

test("a ready-made machine for a group fills it a tap at a time, each state looking like one", () => {
  const { joined, forGroup, withLooks } = edits;
  const chart = joined({ states: {}, arrows: {} }, chartOf(RECIPES.fill!, { tap: "hit", beat: "onBeat" }), PATH, "");
  assert.ok(forGroup(RECIPES.fill!));
  const reads = Object.values(chart.arrows).flatMap(({ when }) => when.map(({ read }) => read));
  const lit = Object.entries(chart.states).find(([, { name }]) => name === "lit")![0];
  assert.deepEqual(reads, ["hit", chartRef(PATH, lit), chartRef(PATH, lit), "times(onBeat)"]);
  const part = "row (each)";
  const knob = { property: `${part}.fill.l`, channels: ["l", "c", "h"].map((c) => `${part}.fill.${c}`), component: part, label: "fill", type: "colour" as const, rest: 0.8, rests: [0.8, 0.1, 350] };
  const amount = { property: `${part}.fillAmount`, component: part, label: "fill", type: "amount" as const, rest: 1 };
  const scale = { property: `${part}.scale`, component: part, label: "scale", type: "number" as const, rest: 1 };
  const looked = (knobs: readonly (typeof knob | typeof amount | typeof scale)[]) => withLooks({ ...ROW, charts: { [PATH]: chart } } as unknown as EntityDefinition, [], PATH, Object.keys(chart.states), knobs as never, [part], () => ({ l: 0.7, c: 0.2, h: 40 }));
  const its = looked([knob, amount, scale]);
  assert.deepEqual(its.racks, ["full fill", "lit fill"], "not the first of a level: that is the thing as it is");
  assert.equal((its.definition.racks!["lit fill"] as unknown as { moves: { toward: number }[] }).moves[2]!.toward, 400, "the short way round");
  assert.deepEqual(looked([knob, { ...amount, rest: 0 }, scale]).racks, ["full scale", "lit scale"], "a colour that is not seen says nothing: it grows");
});

test("what an arrow may wait for at a touch reads as it is said, and counts as people do", () => {
  const { triggersFor, countOf, lineAt } = edits;
  const chart = edits.joined({ states: {}, arrows: {} }, chartOf(RECIPES.fill!, { tap: "hit", beat: "onBeat" }), PATH, "");
  const names = (inside: boolean, group = true) => triggersFor(PATH, chart, Object.values(chart.arrows)[inside ? 0 : 1]!, { tap: "hit", beat: "onBeat" }, group).map(({ name }) => name);
  assert.deepEqual(names(false), ["all lit", "3 lit", "tap", "3 taps", "2 beats", "2 seconds"]);
  assert.deepEqual(names(true), ["tap", "3 taps", "tap, in turn", "beside one lit", "2 beats", "2 seconds"]);
  for (const test of [">", "<"] as const) for (const n of [1, 2, 9]) assert.equal(countOf({ read: "times(hit)", test, at: lineAt(test, n) }), n);
});
