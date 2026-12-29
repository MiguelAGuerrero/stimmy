// What a group says for all in it (`Arrangement.hands`): taken by default, never over what was chosen.
import assert from "node:assert/strict";
import { test } from "node:test";
import { componentProperties, expandRepeats, HANDED, pathName, withProperty, type Arrangement, type ArrangementRoot, type EntityDefinition, type EntryUse, type Made, type ShapeMade } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { hued, withArrangement } from "../web/ui/compose.ts";
import { grouped, movedLayer } from "../web/ui/layer-edits.ts";

const BARE: EntityDefinition = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: {} };
const RED = { "fill.l": 0.63, "fill.c": 0.25, "fill.h": 29 };
const group = (each: Record<string, Made>, more: Partial<Arrangement> = {}): ArrangementRoot => ({ count: 1, steps: [], each, ...more }) as ArrangementRoot;
const of = (root: ArrangementRoot): EntityDefinition => ({ ...BARE, arrangements: { group: root } });
/** What each shape drawn has for `key`, by the end of its name. */
const drawn = (definition: EntityDefinition, key: string) => Object.fromEntries(Object.entries(expandRepeats(definition, LIBRARY).components!)
  .filter(([, use]) => use.made !== undefined && !["path", "each", "pivot"].includes(use.kind)).map(([name, use]) => [name, componentProperties(use, LIBRARY)[key]?.rest]));
const circle: EntryUse = { use: "circle", knobs: { size: 20 } };
const own: ShapeMade = { kind: "disc", properties: { radius: 20, "fill.l": 0.5, "fill.c": 0.1, "fill.h": 120 } };

test("a group says nothing until it is told to", () => {
  const plain = of(group({ circle, own }));
  assert.deepEqual(drawn(plain, "fill.h"), { "group 1 circle": 258.2, "group 1 own": 120 });
  assert.equal(plain.arrangements!.group!.hasOwnProperty("hands"), false);
});

test("what it says is taken by all in it, but not over what a shape was given", () => {
  const red = of(group({ circle, own }, { hands: RED }));
  assert.deepEqual(drawn(red, "fill.h"), { "group 1 circle": 29, "group 1 own": 120 });
  assert.deepEqual(drawn(red, "fill.l"), { "group 1 circle": 0.63, "group 1 own": 0.5 });
});

test("a group in a group: the nearest says, and what it leaves is the outer's", () => {
  const inner = group({ circle }, { hands: { "fill.h": 200 } }) as Made;
  const both = of(group({ inner, circle }, { hands: { ...RED, strokeWidth: 4 } }));
  assert.deepEqual(drawn(both, "fill.h"), { "group 1 inner 1 circle": 200, "group 1 circle": 29 });
  assert.deepEqual(drawn(both, "fill.l"), { "group 1 inner 1 circle": 0.63, "group 1 circle": 0.63 });
  assert.deepEqual(drawn(both, "strokeWidth"), { "group 1 inner 1 circle": 4, "group 1 circle": 4 });
});

test("the hue a shape was added in gives way, one chosen since does not", () => {
  let scene = BARE;
  scene = hued(withArrangement(scene, "a", circle as ArrangementRoot), "a", 1, LIBRARY);
  const added = drawn(scene, "fill.h").a!;
  assert.notEqual(added, 258.2);
  const made = grouped(scene, { key: "a" }, LIBRARY);
  const key = `${pathName(made.at.key)}.${HANDED}fill.h`;
  assert.deepEqual(Object.values(drawn(made.definition, "fill.h")), [added]);
  const red = withProperty(expandRepeats(made.definition, LIBRARY), key, { rest: 29 }, LIBRARY);
  assert.deepEqual(Object.values(drawn(red, "fill.h")), [29]);
  const all = expandRepeats(red, LIBRARY);
  const each = Object.keys(all.components!).find((name) => name.endsWith("(each)"))!;
  assert.equal(all.components![each]!.properties!["fill.h"]!.rest, 29, "its slider says what is seen");
  assert.deepEqual(Object.values(drawn(withProperty(all, `${each}.fill.h`, { rest: 100 }, LIBRARY), "fill.h")), [100]);
});

test("a hue it was added in before that was kept beside it is known when the group is given one", () => {
  const old: ShapeMade = { kind: "disc", properties: { radius: 20, "fill.h": 35.7 } };
  const scene = of(group({ old, own }));
  assert.equal(drawn(scene, "fill.h")["group 1 old"], 35.7);
  assert.deepEqual(drawn(withProperty(expandRepeats(scene, LIBRARY), `${pathName("group")}.${HANDED}fill.h`, { rest: 29 }, LIBRARY), "fill.h"), { "group 1 old": 29, "group 1 own": 120 });
});

test("a solid ring takes a stroke's colour and width, and stays hollow", () => {
  const ring = of(group({ ring: { use: "solid ring", knobs: { size: 40 } } }, { hands: { ...RED, "stroke.h": 29, strokeWidth: 3, fillAmount: 1 } }));
  assert.deepEqual(["stroke.h", "strokeWidth", "fillAmount"].map((key) => drawn(ring, key)["group 1 ring"]), [29, 3, 0]);
});

test("off is a shape's own: nothing, whatever the group says", () => {
  const off: ShapeMade = { kind: "disc", properties: { radius: 20, strokeWidth: 0 } };
  assert.equal(drawn(of(group({ off }, { hands: { strokeWidth: 5 } })), "strokeWidth")["group 1 off"], 0);
});

test("a layout's steps say over the group, and a scene with steps alone is as it was", () => {
  const step = { set: { "fill.h": "10 * i" } };
  const start: ShapeMade = { kind: "disc", properties: { radius: 20, "fill.h": 50 }, starts: { "fill.h": 50 } };
  assert.deepEqual(Object.values(drawn(of(group({ circle }, { count: 3, steps: [step], hands: RED })), "fill.h")), [0, 10, 20]);
  assert.deepEqual(Object.values(drawn(of(group({ start }, { count: 2, steps: [step] })), "fill.h")), [50, 50]);
});

test("a motion on what a group says moves all that take it", () => {
  const to = `${pathName("group")}.${HANDED}fill.h`;
  const moved = expandRepeats({ ...of(group({ circle, own }, { hands: RED })), nodes: { turn: { op: "age", reset: 0 } }, links: [{ from: "turn", to, scale: 10 }] } as EntityDefinition, LIBRARY);
  assert.ok(moved.links.some((link) => link.to === "group 1 circle.fill.h"));
  assert.ok(!moved.links.some((link) => link.to === "group 1 own.fill.h"));
});

test("moved out of the group, a shape is as it was before it", () => {
  const scene = of(group({ circle, other: circle }, { hands: RED }));
  const out = movedLayer(scene, { in: { group: "group", inner: [] }, key: "circle" }, undefined, 0, LIBRARY).definition;
  assert.deepEqual(Object.values(drawn(out, "fill.h")).sort(), [258.2, 29]);
});

test("a component of one's own in the group takes it too, where its main chose nothing", () => {
  const registry = { ...LIBRARY, entries: { ...LIBRARY.entries, mine: { group: "component" as const, about: "", makes: { count: 1, steps: [], each: { circle, own } } as Arrangement } } };
  const red = of(group({ mine: { use: "mine" } }, { hands: RED }));
  const hues = Object.entries(expandRepeats(red, registry).components!).filter(([, use]) => use.kind === "disc" || use.kind === "form").map(([, use]) => componentProperties(use, registry)["fill.h"]!.rest);
  assert.deepEqual(hues.sort((a, b) => a - b), [29, 120]);
});
