// Lines that draw themselves: the motion that draws one, and the part of an edge that shows (web/render/along.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step, type Patch } from "../src/core/index.ts";
import { COMPONENTS, LIBRARY } from "../src/library/index.ts";
import { buildNodes, expandRepeats, instantiate, propertiesOfComponents, type BehaviourUse, type EntityDefinition } from "../src/scene/index.ts";
import { goesAs, lineOf, shownAt, withEnd, withLine } from "../web/ui/drawing.ts";
import { drawnOf, edgeLine, isClosed, lengths, piecesOf, pointAlong } from "../web/render/along.ts";

const near = (a: number, b: number, by = 0.02) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

interface Given { readonly tap?: number; readonly hold?: number; readonly finger?: number; readonly x?: number; readonly y?: number }
/** What the motion gives over `seconds`, 60 a second, given `at` each of them. */
function played(knobs: Record<string, number>, at: (t: number) => Given, seconds = 4) {
  const ports = { tap: "tap", hold: "hold", finger: "finger", x: "x", y: "y" };
  const patch: Patch = { properties: {}, nodes: buildNodes({ it: { expression: "draws", in: ports, knobs } }, LIBRARY), links: [] };
  const state = createState(patch);
  const all = Array.from({ length: seconds * 60 }, (_, i) => {
    step(patch, state, { tap: 0, hold: 0, finger: 0, x: 0, y: 0, ...at(i / 60) }, 1 / 60);
    return { drawn: state.nodes["it.drawn"]!.output, gone: state.nodes["it.gone"]!.output, run: state.nodes["it.run"]!.output };
  });
  return (t: number) => all[Math.round(t * 60)]!;
}
const tapAt = (...times: number[]) => (t: number): Given => ({ tap: times.some((at) => Math.abs(t - at) < 1e-6) ? 0.4 : 0 });

test("tapped, a line is drawn all of it however light, stays, and goes back", () => {
  // Built either way: simply, or with all it may do besides.
  for (const more of [{}, { runs: 0.001 }] as Record<string, number>[]) {
    const at = played({ time: 0.5, stay: 0.5, ...more }, tapAt(1));
    assert.equal(at(0.5).drawn, 0, "nothing before it is tapped");
    near(at(1.25).drawn, 0.5, 0.15);
    for (const t of [1.6, 1.9]) near(at(t).drawn, 1);
    near(at(2.25).drawn, 0.5, 0.2);
    for (const t of [2.6, 3.9]) near(at(t).drawn, 0);
    assert.equal(at(2).gone, 0);
  }
});

test("held, it stays for as long as it is held", () => {
  const at = played({ time: 0.5, stay: 0 }, (t) => ({ hold: t > 1 && t < 3 ? 0.3 : 0 }));
  for (const t of [1.6, 2.9]) near(at(t).drawn, 1);
  near(at(3.6).drawn, 0);
});

test("going on, where it starts comes after where it ends, and it begins again from nothing", () => {
  const at = played({ time: 0.5, stay: 0.2, on: 1 }, tapAt(1, 2.5), 5);
  assert.ok(at(1.35).gone > 0 && at(1.35).gone < at(1.35).drawn, "a piece of it goes along");
  for (let t = 0; t < 4.9; t += 1 / 60) assert.ok(at(t).gone <= at(t).drawn + 1e-9);
  near(at(2).drawn, 0);
  near(at(2.8).drawn, 0.68, 0.2);
  near(at(3.5).drawn, 0);
  // Tapped on its way, it is drawn anew.
  const again = played({ time: 0.5, stay: 0.2, on: 1 }, tapAt(1, 1.4));
  near(again(1.42).drawn, 0);
  near(again(1.95).drawn, 1, 0.05);
});

test("running, it goes on along its line, faster while it is drawn", () => {
  const at = played({ time: 0.5, stay: 0.5, runs: 0.5 }, tapAt(1));
  near(at(1).run, 0.5);
  assert.ok(at(2).run - at(1).run > 1);
  assert.ok(at(3.9).run > at(3).run);
});

test("by a finger: round it from the top, out from its middle, or across it", () => {
  const round = (turn: number): Given => ({ finger: 1, x: 0.2 * Math.sin(2 * Math.PI * turn), y: 0.2 * Math.cos(2 * Math.PI * turn) });
  // Once round in two seconds from the top, and then a little on: it is whole.
  const whole = played({ time: 0.3, drag: 1 }, (t) => (t < 0.5 ? {} : round(Math.min((t - 0.5) / 2, 1.05))));
  near(whole(1.5).drawn, 0.5);
  near(whole(2).drawn, 0.75);
  near(whole(3).drawn, 1);
  // Let go, it goes back; or, going on, where it got to is caught up with.
  const let_ = (on: number) => played({ time: 0.5, stay: 0.2, drag: 1, on }, (t) => (t < 0.5 || t > 2 ? {} : round(Math.min((t - 0.5) / 2, 0.5))), 4);
  near(let_(0)(1.9).drawn, 0.5);
  near(let_(0)(3).drawn, 0);
  assert.ok(let_(1)(2.3).gone > 0.1 && Math.abs(let_(1)(2.3).drawn - 0.5) < 0.02);
  near(let_(1)(3).drawn, 0);
  // 400 px is 1 of a finger's place.
  near(played({ time: 0.2, drag: 2, long: 200 }, () => ({ finger: 1, x: 0.15, y: 0.2 }))(2).drawn, 0.5);
  near(played({ time: 0.2, drag: 3, long: 200 }, () => ({ finger: 1, x: 0.125, y: 0.9 }))(2).drawn, 0.75);
});

const VALUES: Readonly<Record<string, Record<string, number>>> = {
  disc: { radius: 50, stretch: 1.5 },
  polygon: { radius: 50, sides: 5, star: 0, rounding: 6, stretch: 1 },
  form: { radius: 50, points: 5, pinch: 1, round: 2, stretch: 1 },
};
test("an edge starts at the top, goes clockwise, and comes back to where it was", () => {
  for (const [kind, values] of Object.entries(VALUES)) {
    const line = edgeLine(kind, values, 2)!;
    assert.ok(isClosed(line), kind);
    near(line[0]!.x, 0, 1);
    assert.ok(line[0]!.y < -40 && line[0]!.y > -50.01, `${kind} starts ${line[0]!.y}`);
    assert.ok(pointAlong(line, 0.25).x > 10 && pointAlong(line, 0.75).x < -10, kind);
    for (const { x, y } of line) assert.ok(Math.hypot(x / values.stretch!, y) < 50.01, `${kind} is inside its edge`);
  }
  const free = Object.fromEntries(Object.entries(COMPONENTS.free!.properties).map(([key, { rest }]) => [key, rest]));
  assert.ok(isClosed(edgeLine("free", free, 2)!));
  const ribbon = Object.fromEntries(Object.entries(COMPONENTS.ribbon!.properties).map(([key, { rest }]) => [key, rest]));
  assert.ok(isClosed(edgeLine("ribbon", ribbon, 1)!));
  assert.equal(edgeLine("glow", {}, 0), undefined);
});

test("what shows of a line is as long as it is asked to be", () => {
  const line = edgeLine("disc", VALUES.disc!, 0)!;
  const long = lengths(line).at(-1)!;
  const shown = (start: number, end: number, shift = 0) => piecesOf(line, { start, end, shift, taper: 0 }).reduce((sum, piece) => sum + lengths(piece.line).at(-1)!, 0) / long;
  near(shown(0.2, 0.7), 0.5, 0.001);
  near(shown(0.2, 0.7, 0.6), 0.5, 0.001);
  near(shown(0, 1), 1, 0.001);
  assert.equal(shown(0.5, 0.5), 0);
  assert.equal(shown(0.6, 0.5), 0);
  // Over its seam it is one piece where it is closed, and two where it is open.
  assert.equal(piecesOf(line, { start: 0.7, end: 1, shift: 0.2, taper: 0 }).length, 1);
  assert.equal(piecesOf([{ x: 0, y: 0 }, { x: 10, y: 0 }], { start: 0.7, end: 1, shift: 0.2, taper: 0 }).length, 2);
  // Tapered, it is thinnest where it starts.
  for (const shift of [0, 0.7]) {
    const [piece] = piecesOf(line, { start: 0, end: 0.5, shift, taper: 1 });
    near(piece!.thick[0]!, 0);
    near(piece!.thick.at(-1)!, 1);
    piece!.thick.forEach((thick, i, all) => assert.ok(i === 0 || thick >= all[i - 1]! - 1e-9));
  }
});

test("a whole stroke is drawn as it always was, and keeps nothing for it", () => {
  assert.equal(drawnOf({}), undefined);
  assert.equal(drawnOf({ strokeStart: 0, strokeEnd: 1, strokeShift: 0.4, strokeTaper: 0 }), undefined);
  assert.deepEqual(drawnOf({ strokeEnd: 0.5 }), { start: 0, end: 0.5, shift: 0, taper: 0 });
  const entity = (properties: object): EntityDefinition => ({ name: "it", properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {}, parameters: {} }, components: { one: { kind: "disc", properties } } } as never);
  const has = (definition: EntityDefinition) => Object.keys(propertiesOfComponents(definition, LIBRARY)).filter((key) => /stroke(Start|End|Shift|Taper)/.test(key));
  assert.deepEqual(has(entity({})), []);
  assert.deepEqual(has(entity({ strokeEnd: { rest: 0.5 } })), ["one.strokeEnd"]);
  const moved = { ...entity({}), racks: { draws: { behaviour: "draws", on: "one", in: { tap: "hit" }, moves: [{ to: "one.strokeEnd", from: "drawn" }] } } } as EntityDefinition;
  assert.deepEqual(has(moved), ["one.strokeEnd"]);
});

// ---------------------------------------------------------------- how the pictures write it

const PLAYED = { moment: "hit", span: "note", finger: { on: "finger", across: "fingerAcross", up: "fingerUp" } };
const ROUND = { way: 1, long: 160 } as const;
const READY = Object.entries(LIBRARY.expressions!.draws!.draws!.ready);
const shape = { name: "it", properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, components: { one: { kind: "disc", properties: { strokeWidth: { rest: 4 } } } } } as unknown as EntityDefinition;

test("each way ready made is written, and read back as it was, whatever plays it", () => {
  for (const by of ["tap", "hold", "drag"] as const) {
    let [definition, racks] = [shape, [] as readonly string[]];
    // One after another, over the last.
    for (const [name, way] of READY) {
      ({ definition, racks } = withLine(definition, racks, "one", { ...way, by }, PLAYED, ROUND, LIBRARY));
      const line = lineOf(definition, "one", LIBRARY);
      assert.ok(goesAs(line, way), `${name} by a ${by}: ${JSON.stringify(line)}`);
      assert.equal(line.by, by);
      assert.deepEqual(racks, Object.keys(definition.racks!));
      assert.equal(racks.length, 1);
      instantiate(definition, racks, LIBRARY);
    }
  }
});

test("a line that is the same at rest and touched has no motion, and one of its own stays as it is", () => {
  const drawn = withLine(shape, [], "one", { ...lineOf(shape, "one", LIBRARY), rest: [0, 0] }, PLAYED, ROUND, LIBRARY);
  assert.equal(drawn.racks.length, 1);
  const still = withLine(drawn.definition, drawn.racks, "one", { ...lineOf(drawn.definition, "one", LIBRARY), rest: [0, 1] }, PLAYED, ROUND, LIBRARY);
  assert.deepEqual([still.racks, Object.keys(still.definition.racks ?? {})], [[], []]);
  // What plays it, where it is a sound's, and what else it moves are kept.
  const use = drawn.definition.racks![drawn.racks[0]!] as BehaviourUse;
  const own = { ...drawn.definition, racks: { draws: { ...use, in: { tap: "clap" }, moves: [...use.moves, { to: "one.scale", scale: 0.2 }] } } } as EntityDefinition;
  const after = withLine(own, ["draws"], "one", { ...lineOf(own, "one", LIBRARY), time: 1.2 }, PLAYED, ROUND, LIBRARY).definition.racks!.draws as BehaviourUse;
  assert.equal(after.in!.tap, "clap");
  assert.ok(after.moves.some(({ to }) => to === "one.scale"));
});

test("an end taken past the other takes it along, and what shows at rest cannot go on", () => {
  const line = { ...READY.find(([name]) => name === "Through")![1], by: "tap" } as const;
  assert.deepEqual(withEnd(line, "touched", 0, 0.4).touched, [0.4, 1]);
  assert.deepEqual(withEnd({ ...line, touched: [0.2, 0.5] }, "touched", 0, 0.7).touched, [0.7, 0.7]);
  assert.equal(withEnd(line, "touched", 1, 0.5).on, true);
  assert.equal(withEnd(line, "rest", 1, 0.5).on, false);
  // At the end of a pass nothing shows, and half way some does.
  const [a, b] = shownAt(line, line.time + line.stay);
  near(a, b, 0.001);
  assert.ok(shownAt(line, line.time / 2)[1] > 0.3);
});

test("a group's copies draw one after another, each later by the trail", () => {
  const group = { ...shape, components: {}, arrangements: { petals: { count: 5, steps: [{ use: "ring", knobs: { radius: 40 } }], each: { petal: { kind: "disc", properties: { radius: 10, strokeWidth: 3, fillAmount: 0 } } } } } } as unknown as EntityDefinition;
  const made = expandRepeats(group, LIBRARY);
  const petal = "petals › petal (each)";
  const line = lineOf(made, petal, LIBRARY);
  assert.equal(line.trail, 0);
  const next = withLine(made, [], petal, { ...READY[0]![1], by: "tap", trail: 0.1 }, PLAYED, ROUND, LIBRARY);
  const after = expandRepeats(next.definition, LIBRARY);
  near(lineOf(after, petal, LIBRARY).trail!, 0.1, 1e-6);
  assert.ok(goesAs(lineOf(after, petal, LIBRARY), READY[0]![1]));
  near(after.arrangements!.petals!.reach!.hit!.over!, 0.4, 1e-6);
  const none = withLine(after, next.racks, petal, { ...lineOf(after, petal, LIBRARY), trail: 0 }, PLAYED, ROUND, LIBRARY);
  assert.equal(none.definition.arrangements!.petals!.reach, undefined);
});
