// A value of a shape in a group, written as a formula from the drawer (web/ui/formula-edits.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { expandRepeats, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";
import { across, formulaAt, inserted, namesAt, refusal, said, tidied, withFormula, withFunction } from "../web/ui/formula-edits.ts";

const base = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } as const;
const ring = (count: number): EntityDefinition =>
  ({ ...base, arrangements: { ring: { count, steps: [{ use: "ring", knobs: { radius: 80 } }], each: { bar: { kind: "line", properties: { length: 30, width: 6 } } } } as unknown as ArrangementRoot } }) as unknown as EntityDefinition;
const open = (definition: EntityDefinition) => expandRepeats(definition, LIBRARY);
const LENGTH = "ring › bar (each).length";

test("what is typed is tidied: spaces a keyboard adds are gone, a plain number is a number", () => {
  assert.equal(tidied("  40 + 30 * sin( index / 2 ) "), "40 + 30 * sin(index / 2)");
  assert.equal(tidied("mix(0 , 1 ,  position)\u00a0"), "mix(0, 1, position)");
  assert.equal(tidied("2 \u00d7 3 \u2212 1"), "2 * 3 - 1");
  assert.equal(tidied(" 42 "), 42);
  assert.equal(tidied("-0.5"), -0.5);
});

test("a formula is offered where copies give it something to read, and nowhere else", () => {
  const at = formulaAt(open(ring(8)), LENGTH, LIBRARY);
  assert.ok(at);
  assert.equal(at.copies.length, 8);
  assert.equal(at.written, 30);
  assert.deepEqual(namesAt(at).filter((one) => one.of === "copy").map((one) => one.name), ["index", "count", "position"]);
  assert.ok(namesAt(at).some((one) => one.of === "value" && one.name === "width"));
  assert.equal(formulaAt(open(ring(1)), LENGTH, LIBRARY), undefined);
  assert.equal(formulaAt(open(ring(8)), "ring (path).x", LIBRARY), undefined);
});

test("a formula written is each copy's own value, and one that cannot be read says why and changes nothing", () => {
  const definition = open(ring(4));
  const at = formulaAt(definition, LENGTH, LIBRARY)!;
  assert.deepEqual(across(at, "10 * index + width", LIBRARY), [6, 16, 26, 36]);
  assert.equal(refusal(at, "10 * index", LIBRARY), undefined);
  assert.match(said(refusal(at, "10 * indx", LIBRARY)!), /indx.*not known here/);
  assert.ok(refusal(at, "10 * sin(", LIBRARY));
  const next = open(withFormula(definition, at, "10 * index", LIBRARY));
  assert.equal(formulaAt(next, LENGTH, LIBRARY)!.written, "10 * index");
  assert.deepEqual([1, 2, 3, 4].map((i) => (next.components![`ring ${i} bar`]!.properties!.length as { rest: number }).rest), [0, 10, 20, 30]);
});

test("a function of one's own is the group's, and known by name in its formulas", () => {
  const definition = open(ring(4));
  const kept = open(withFunction(definition, "ring", "twice", { params: ["x"], body: "2 * x" }));
  const at = formulaAt(kept, LENGTH, LIBRARY)!;
  assert.deepEqual(namesAt(at).filter((one) => one.of === "own"), [{ name: "twice", of: "own", takes: 1 }]);
  assert.deepEqual(across(at, "twice(index)", LIBRARY), [0, 2, 4, 6]);
  assert.equal(withFunction(kept, "ring", "twice", undefined).arrangements!.ring!.functions, undefined);
});

test("a key leaves the formula whole: it multiplies what is before it, and a function comes filled", () => {
  assert.deepEqual(inserted("0.9", 3, 3, "sin", 1), { text: "0.9 * sin(position)", from: 10, to: 18 });
  assert.equal(inserted("", 0, 0, "index").text, "index");
  assert.equal(inserted("2 * ", 4, 4, "count").text, "2 * count");
  assert.equal(inserted("index", 0, 5, "sin", 1).text, "sin(index)");
  assert.equal(inserted("", 0, 0, "mix", 3).text, "mix(0, 1, position)");
});

test("one shape reads its own values and nothing of copies; a layout's knob is each copy's, a radius by index a spiral", () => {
  const scene = (root: unknown) => open({ ...base, arrangements: { g: root as ArrangementRoot } } as unknown as EntityDefinition);
  // A library shape: its knob, arithmetic only.
  const dot = scene({ use: "circle", knobs: { size: 30 } });
  const size = formulaAt(dot, "g.radius", LIBRARY)!;
  assert.equal(size.context, "one");
  assert.deepEqual(size.words, []);
  assert.deepEqual(across(size, "15 * sqrt(4)", LIBRARY), [30]);
  assert.match(refusal(size, "10 * index", LIBRARY)!, /index.*not known here/);
  assert.equal((open(withFormula(dot, size, "15 * 2", LIBRARY)).components!.g!.properties!.radius as { rest: number }).rest, 30);
  // Its place is the group's, which no copy reads.
  assert.equal(formulaAt(dot, "g.x", LIBRARY), undefined);
  // A layout's knob.
  const ring = open(ring4());
  const radius = formulaAt(ring, "ring (path).ring.radius", LIBRARY)!;
  assert.equal(radius.context, "layout");
  assert.deepEqual(radius.words, ["index", "count", "position"]);
  assert.deepEqual(radius.others.map((one) => one.key), ["start"]);
  assert.deepEqual(across(radius, "20 + 10 * index + start", LIBRARY), [20, 30, 40, 50]);
  const spiral = open(withFormula(ring, radius, "20 + 10 * index", LIBRARY));
  assert.deepEqual([1, 3].map((i) => Math.round((spiral.components![`ring ${i} bar`]!.properties!.x as { rest: number }).rest)), [20, -40]);
  // Written as a formula it is still found, and goes back to a number.
  const again = formulaAt(spiral, "ring (path).ring.radius", LIBRARY)!;
  assert.equal(again.written, "20 + 10 * index");
  assert.equal(formulaAt(open(withFormula(spiral, again, 50, LIBRARY)), "ring (path).ring.radius", LIBRARY)!.written, 50);
  assert.equal(formulaAt(ring, "ring (path).x", LIBRARY), undefined);
});
const ring4 = () => ring(4);

test("a neighbour's values are offered to a copy among several, never to one shape or a layout's knob", () => {
  const ringed = open(ring(8));
  const names = (property: string, definition = ringed) => namesAt(formulaAt(definition, property, LIBRARY)!).filter((one) => one.of === "selector").map((one) => one.name);
  assert.ok(names(LENGTH).includes("previous.width") && names(LENGTH).includes("next.width"));
  assert.ok(!names(LENGTH).includes("previous.length") && !names(LENGTH).includes("previous.x"));
  assert.deepEqual(names("ring (path).ring.radius"), []);
  assert.deepEqual(names("g.radius", open({ ...base, arrangements: { g: { use: "circle", knobs: { size: 30 } } } } as unknown as EntityDefinition)), []);
  assert.deepEqual(across(formulaAt(open(ring(4)), LENGTH, LIBRARY)!, "previous.width + index", LIBRARY), [6, 7, 8, 9]);
});
