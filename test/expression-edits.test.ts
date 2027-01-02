// A value's one formula, kept as what is written and its links (web/ui/expression-edits.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { expandRepeats, instantiate, isBehaviour, registryOf, type ArrangementRoot, type BehaviourUse, type EntityDefinition } from "../src/scene/index.ts";
import type { Knob } from "../web/ui/entity-graph.ts";
import { calledPart, expressionOf, sumOf, sumText, valueAt, withExpression, withPart, withTerm, written, type Value } from "../web/ui/expression-edits.ts";
import { renamed, unlink } from "../web/ui/links.ts";
import { componentProperties, createScene, exposedInto, parseFormula, stepScene } from "../src/scene/index.ts";
import { isDeepStrictEqual } from "node:util";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { SCENES } from "../web/scenes/index.ts";
import { part, PARTS, sweep } from "./long.ts";

const base = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } as const;
const LENGTH = "ring › bar (each).length";
const ring = (racks: Record<string, unknown> = {}, length: number | string = 30): EntityDefinition =>
  expandRepeats({ ...base, racks, arrangements: { ring: { count: 4, steps: [{ use: "ring", knobs: { radius: 80 } }], each: { bar: { kind: "line", properties: { length, width: 6 } } } } as unknown as ArrangementRoot } } as unknown as EntityDefinition, LIBRARY);
const knob = (property = LENGTH): Knob => ({ property, component: property.slice(0, property.lastIndexOf(".")), label: "length", type: "length", rest: 30, min: 0, max: 200 });
const value = (definition: EntityDefinition, racks: readonly string[] = Object.keys(definition.racks ?? {})): Value => valueAt(definition, racks, LENGTH, LIBRARY, knob())!;
const again = ({ definition, racks }: { definition: EntityDefinition; racks: readonly string[] }): Value => value(expandRepeats(definition, LIBRARY), racks);
/** The value written as `text`, and that it runs. */
function put(at: Value, text: string): Value {
  const next = withExpression(at, text);
  if (typeof next === "string") throw new Error(next);
  const made = again(next);
  instantiate(made.definition, [...made.racks], LIBRARY);
  return made;
}
const swell = (more: Partial<BehaviourUse> = {}): BehaviourUse => ({ behaviour: "swell", on: "ring › bar (each)", in: { hold: "note" }, moves: [{ to: LENGTH, scale: 45 }], ...more });

test("a formula is a number and what is added to it, and reads as it was written", () => {
  assert.deepEqual(sumOf("40 + 24 * wave(position * 6) - swell(hold)"), { base: 40, terms: [{ amount: 24, factors: ["wave(position * 6)"] }, { amount: -1, factors: ["swell(hold)"] }] });
  for (const text of ["40 + 24 * wave(position * 6) - swell(hold)", "12 * (index % 2)", "2 * swell(hold, build: 2) * wave(position)", "max(10, 40 * wave(position))", "-3 * index", "5 + sin(index)^2", "(1 + index) * (2 - position)"]) assert.equal(sumText(sumOf(text)), text);
  assert.deepEqual(sumOf("2 * (3 + 4 * index) / 4"), { base: 1.5, terms: [{ amount: 2, factors: ["index"] }] });
  for (const text of ["2^3^2", "(2^3)^2", "1 - (2 - 3)", "1 / (2 * 3)", "not (1 and 0) or 1", "-(2 + 1)", "drives(hold, drag: 1).speed"]) assert.equal(written(parseFormula(text)), text);
});

test("a link and what is written beside it are one formula, and a link as somebody made it is read where it is", () => {
  const at = value(ring({ "swell by hold": swell() }, "40 + 24 * wave(position)"));
  assert.equal(expressionOf(at).text, "40 + 24 * wave(position) + 45 * swell(hold)");
  assert.deepEqual(expressionOf(at).parts.map(({ rack }) => rack), [undefined, "swell by hold"]);
  assert.equal(expressionOf(value(ring({ squeeze: swell() }))).text, "30 + 45 * squeeze");
  assert.equal(expressionOf(value(ring({ "hold swell": swell({ knobs: { build: 2 } }) }))).text, "30 + 45 * swell(hold, build: 2)");
});

test("writing what is there changes nothing", () => {
  const definition = ring({ squeeze: swell(), "swell by hold": swell({ knobs: { build: 2 }, moves: [{ to: LENGTH, scale: 7, ago: 1 }] }) }, "40 + 24 * wave(position)");
  const at = value(definition);
  const next = withExpression(at, String(expressionOf(at).text));
  assert.ok(typeof next !== "string");
  assert.deepEqual(next.definition, definition);
  assert.deepEqual(next.racks, at.racks);
});

test("a motion typed is linked as a chip links it, changed where it is, and taken off with its words", () => {
  let at = put(value(ring()), "30 + 45 * swell(hold)");
  const [name] = Object.keys(at.definition.racks!);
  const use = () => at.definition.racks![name!] as BehaviourUse;
  assert.deepEqual([use().behaviour, use().in, use().moves], ["swell", { hold: "note" }, [{ to: LENGTH, scale: 45 }]]);
  assert.equal(at.at!.written, 30);
  at = put(at, "30 + 20 * swell(tap, build: 2)");
  assert.deepEqual([Object.keys(at.definition.racks!), use().in, use().knobs, use().moves[0]!.scale], [[name], { hold: "hit" }, { build: 2 }, 20]);
  at = put(at, "12 + 5 * index");
  assert.deepEqual([at.definition.racks, at.racks, at.at!.written], [{}, [], "12 + 5 * index"]);
});

test("what a link cannot say stays in the formula, and plays there", () => {
  const at = put(value(ring()), "30 + 45 * swell(hold) * wave(position) + 9 * swell(hold, build: 1 + index)");
  assert.deepEqual(at.definition.racks, {});
  assert.equal(at.at!.written, "30 + 45 * swell(hold) * wave(position) + 9 * swell(hold, build: 1 + index)");
  assert.deepEqual(expressionOf(at).parts.map((part) => calledPart(part, LIBRARY).name), ["swell × wave", "swell"]);
});

test("a motion with a name is shared by it, read by it, renamed everywhere, and kept while it is read", () => {
  let at = put(value(ring({ squeeze: swell() })), "30 + 45 * squeeze * wave(position)");
  assert.deepEqual((at.definition.racks!.squeeze as BehaviourUse).moves, []);
  assert.deepEqual(at.racks, ["squeeze"]);
  const next = renamed(at.definition, at.racks, "squeeze", "big one");
  assert.ok(typeof next !== "string");
  at = again(next);
  assert.equal(at.at!.written, "30 + 45 * bigOne * wave(position)");
  instantiate(at.definition, ["big one"], LIBRARY);
  // Read no more, it goes.
  assert.deepEqual(put(at, "30").definition.racks, {});
  assert.equal(expressionOf(put(at, "30 + 10 * bigOne")).parts[0]!.rack, "big one");
});

test("a link taken off where a formula still reads its motion leaves the motion", () => {
  const at = value(ring({ squeeze: swell() }, "30 + 8 * squeeze * index"));
  const left = unlink(at.definition, at.racks, "squeeze", knob());
  assert.ok(isBehaviour(left.definition.racks!.squeeze!) && left.definition.racks!.squeeze!.moves.length === 0);
});

test("a place takes a formula and its motions, and nothing of a copy where it is not one", () => {
  const property = "ring (path).angle";
  const definition = ring();
  const at = valueAt(definition, [], property, LIBRARY, { ...knob(property), component: "ring (path)", type: "angle", rest: 0, min: -180, max: 180 })!;
  const next = withExpression(at, "10 + 90 * swell(hold)");
  assert.ok(typeof next !== "string");
  assert.equal(Object.keys(next.definition.racks ?? {}).length, 1);
  instantiate(expandRepeats(next.definition, LIBRARY), [...next.racks], LIBRARY);
  const both = withExpression(at, "90 * swell(hold) * swell(tap)");
  assert.ok(typeof both !== "string");
  instantiate(expandRepeats(both.definition, LIBRARY), [...both.racks], LIBRARY);
  assert.match(withExpression(at, "90 * index") as string, /index.* is not known here/);
});

test("amounts are in the measure of the row", () => {
  const measured: Value = { ...value(ring({ squeeze: swell() })), measure: { per: 2, base: 4 } };
  assert.equal(expressionOf(measured).text, "64 + 90 * squeeze");
  const next = withExpression(measured, "64 + 10 * squeeze");
  assert.ok(typeof next !== "string");
  assert.equal((next.definition.racks!.squeeze as BehaviourUse).moves[0]!.scale, 5);
  assert.equal(value(next.definition).at!.written, 30);
});

test("what is mistyped is said, and changes nothing", () => {
  const at = value(ring());
  for (const [text, why] of [["30 + swel(hold)", /no function "swel"/], ["30 + 4 * swell(hold", /not closed/], ["30 + swell(hold, bild: 2)", /no "bild"/], ["30 + swell()", /needs what plays it/], ["", /nothing/], ["30 + foo", /foo.* is not known/]] as const) assert.match(withExpression(at, text) as string, why, text);
});

test("a row changes its own part and no other", () => {
  const at = value(ring({ squeeze: swell() }, "40 + 24 * wave(position)"));
  const now = expressionOf(at);
  assert.equal(withPart(now, 0, { amount: 12, factors: ["wave(position * 2)"] }), "40 + 12 * wave(position * 2) + 45 * squeeze");
  assert.equal(withPart(now, 1, undefined), "40 + 24 * wave(position)");
  assert.equal(withTerm(now, { amount: 5, factors: ["(index % 2)"] }), "40 + 24 * wave(position) + 45 * squeeze + 5 * (index % 2)");
});

sweep("every value of every scene reads as one formula, and written back changes nothing", () => {
  let linked = 0;
  for (const [scene, { scene: made }] of part(Object.entries(SCENES))) for (const [name, { definition: kept, racks }] of Object.entries(made.entities as Record<string, { definition: EntityDefinition; racks: readonly string[] }>)) {
    const registry = registryOf(made, LIBRARY);
    const definition = expandRepeats(kept, registry);
    for (const [component, use] of Object.entries(definition.components ?? {})) {
      if (use.made !== undefined && !component.endsWith(")") && component !== use.made) continue;
      for (const [key, spec] of Object.entries(componentProperties(use, registry))) {
        const property = `${component}.${key}`;
        const at = valueAt(definition, racks, property, registry, { property, component, label: key, type: spec.type, rest: spec.rest, ...(spec.range ?? {}) });
        if (at === undefined) continue;
        const { text, parts } = expressionOf(at);
        linked += parts.filter(({ rack }) => rack !== undefined).length;
        const next = withExpression(at, String(text));
        assert.ok(typeof next !== "string", `${scene} ${name} ${property} = ${text}: ${next as string}`);
        assert.ok(next.racks.join() === racks.join() && isDeepStrictEqual(next.definition, definition), `${scene} ${name} ${property} = ${text}`);
      }
    }
  }
  assert.ok(linked > 100 / PARTS / 4);
});

test("a formula and a link on the same value add up as they play", () => {
  const definition = ring({ squeeze: swell({ knobs: { build: 0.1 } }) }, "40 + 10 * index");
  const world = createScene({ inputs: DEFAULT_INPUTS, entities: { it: { definition, racks: ["squeeze"], position: { x: 0, y: 0 } } } }, LIBRARY);
  const run = (note: number) => {
    for (let k = 0; k < 240; k++) stepScene(world, [{ input: "note", value: note, to: ["it"] }], 1 / 120);
    const now = exposedInto(world, "it", {}) as Record<string, number>;
    return [1, 2, 3, 4].map((i) => Math.round(now[`ring ${i} bar.length`]!));
  };
  assert.deepEqual(run(0), [40, 50, 60, 70]);
  assert.deepEqual(run(1), [85, 95, 105, 115]);
});
