// Formulas, arrangements and library entries (docs/components-plan.md).

import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTRIES, LIBRARY } from "../src/library/index.ts";
import { arrange as arrangeWithPath, ARRANGEMENT_BUDGET, createScene, evaluate, expandRepeats, exposedInto, stepScene, hash, instantiate, layout, namesIn, parseFormula, guideOf, copyCentres, copiesActedOn, copiesAfter, groupsPicking, groupWeights, slotsOf, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";
import { isSettled } from "../src/core/index.ts";
import { GARDEN } from "./wheel.ts";

/** What an arrangement makes but its path (the unseen component its copies nest in, tested on its own below). */
const arrange = (...given: Parameters<typeof arrangeWithPath>) =>
  Object.fromEntries(Object.entries(arrangeWithPath(...given)).filter(([, use]) => use.kind !== "path"));

const near = (a: number, b: number, why = "") => assert.ok(Math.abs(a - b) < 1e-9, `${why} ${a} ≠ ${b}`);
const rest = (use: { properties?: Readonly<Record<string, { rest?: number }>> }, key: string) => use.properties?.[key]?.rest;

test("a formula: precedence, the power to the right, a leading minus below it, and calls", () => {
  near(evaluate("1 + 2 * 3", {}), 7);
  near(evaluate("2 ^ 3 ^ 2", {}), 512);
  near(evaluate("-2 ^ 2", {}), -4);
  near(evaluate("(1 + 2) * 3", {}), 9);
  near(evaluate("cos(tau) + max(2, 3)", {}), 4);
  near(evaluate("parent.t * 4 + i", { "parent.t": 0.5, i: 1 }), 3);
  near(evaluate("-7 % 3", {}), 2, "a remainder is never below 0");
  near(evaluate(3, {}), 3);
});

test("a formula that cannot be read, or reads an unknown name, is refused, naming it", () => {
  assert.throws(() => parseFormula("1 +"), /"1 \+" cannot be read/);
  assert.throws(() => parseFormula("cos(1, 2)"), /takes 1 argument/);
  // Whether the library has an expression of the name is known where it is called.
  for (const name of ["nope", "constructor"]) assert.throws(() => arrange("dots", { count: 2, each: { dot: { kind: "disc", properties: { radius: `${name}(1)` } } } }, LIBRARY), new RegExp(`no function "${name}"`));
  assert.throws(() => evaluate("radius * 2", { i: 0 }), /reads "radius"/);
  assert.throws(() => evaluate("1 / 0", {}), /not a number/);
  assert.deepEqual(namesIn("radius * cos(t * tau) + parent.i"), ["radius", "t", "parent.i"]);
});

test("hash is a pure scatter: the same argument, the same number, between 0 and 1", () => {
  const values = Array.from({ length: 1000 }, (_, i) => hash(i));
  assert.deepEqual(values, Array.from({ length: 1000 }, (_, i) => hash(i)));
  assert.ok(values.every((v) => v >= 0 && v < 1));
  const mean = values.reduce((a, b) => a + b) / values.length;
  assert.ok(Math.abs(mean - 0.5) < 0.05, `mean ${mean}`);
});

test("an arrangement's copies read their numbers; a ring entry places them round", () => {
  const out = arrange("dots", { count: 4, steps: [{ use: "ring", knobs: { radius: 10 } }], each: { dot: { kind: "disc", properties: { radius: "1 + i" } } } }, LIBRARY);
  assert.deepEqual(Object.keys(out), ["dots 1 dot", "dots 2 dot", "dots 3 dot", "dots 4 dot"]);
  near(rest(out["dots 1 dot"]!, "x")!, 10);
  near(rest(out["dots 2 dot"]!, "y")!, 10, "a quarter turn, clockwise on the screen");
  assert.equal(rest(out["dots 3 dot"]!, "radius"), 3);
  assert.equal(out["dots 1 dot"]!.made, "dots");
});

test("an entry's knob wins over a copy's value of the same name: spiral's angle is its knob, not the copy's turn", () => {
  const out = Object.values(arrange("s", { use: "sunflower", knobs: { seeds: 20 } }, LIBRARY));
  const ys = out.map((use) => rest(use, "y")!);
  assert.ok(ys.some((y) => Math.abs(y) > 1), "seeds spread round, not along one line");
  near(rest(out[1]!, "y")!, 7.4 * Math.sqrt(1.5) * Math.sin((137.508 * Math.PI) / 180));
});

test("nested copies are placed in their parent copy's frame, turned and scaled with it, and read parent.*", () => {
  const out = arrange("a", {
    count: 2,
    steps: [{ set: { x: 100, angle: "i * 90", scale: 2 } }],
    each: { b: { count: 1, steps: [{ set: { x: 10, "fill.h": "parent.i * 100" } }], each: { c: { kind: "disc" } } } },
  }, LIBRARY);
  const second = out["a 2 b 1 c"]!;
  near(rest(second, "x")!, 100, "turned a quarter: its 10 across, twice as large, is 20 down");
  near(rest(second, "y")!, 20);
  near(rest(second, "angle")!, 90);
  near(rest(second, "scale")!, 2);
  near(rest(second, "fill.h")!, 100, "values are handed down to a shape that has the property");
});

test("an entry's knobs: defaults, the use's formulas, whole numbers rounded, kept in range; an unknown knob is refused", () => {
  const out = arrange("s", { use: "sunflower", knobs: { seeds: "20.4", grow: 99 } }, LIBRARY);
  assert.equal(Object.keys(out).length, 20);
  assert.equal(Object.keys(arrange("s", { use: "sunflower", knobs: { seeds: 3 } }, LIBRARY)).length, 12, "kept to its least, 12");
  near(rest(out["s 20 seed"]!, "scale")!, 0.5 + 2 * 1, "grow kept to its most, 2");
  assert.throws(() => arrange("s", { use: "sunflower", knobs: { petals: 3 } }, LIBRARY), /no knob "petals"/);
  assert.throws(() => arrange("s", { use: "nothing" }, LIBRARY), /no library entry is called "nothing"/);
  assert.throws(() => arrange("s", { count: 2, steps: [{ use: "flower" }], each: {} }, LIBRARY), /makes a shape, not a step/);
  assert.throws(() => arrange("s", { count: 2, each: { a: { use: "ring" } } }, LIBRARY), /makes a step/);
  assert.throws(() => arrange("s", { count: 2, steps: [{ set: { i: 3 } }], each: {} }, LIBRARY), /one of a copy's own numbers/);
  assert.throws(() => arrange("s", { count: "0.2", each: {} }, LIBRARY), /1 or more/);
});

test("an entry that uses itself is refused rather than run for ever", () => {
  const library = { ...LIBRARY, entries: { ...ENTRIES, loop: { group: "place" as const, about: "", makes: { use: "loop" } } } };
  assert.throws(() => arrange("s", { count: 1, steps: [{ use: "loop" }], each: {} }, library), /may use itself/);
});

test("no arrangement makes more than the budget", () => {
  assert.throws(() => arrange("s", { count: ARRANGEMENT_BUDGET + 1, each: { d: { kind: "disc" } } }, LIBRARY), /more than 2000/);
});

test("every composition and shape in the library expands, every place, turn and vary entry runs, and each knob default is in its range", () => {
  for (const [name, entry] of Object.entries(ENTRIES)) {
    for (const [knob, spec] of Object.entries(entry.knobs ?? {})) assert.ok(spec.default >= spec.min && spec.default <= spec.max, `${name}.${knob}`);
    const reaches = entry.group === "who" || entry.group === "order";
    const root = entry.group === "shape" || entry.group === "composition" ? { use: name } : reaches ? { count: 7, steps: [{ use: "ring" }], reach: { hit: { [entry.group]: { use: name } } }, each: { d: { kind: "disc" } } } : { count: 7, steps: [entry.group === "select" ? { set: { x: 5 }, where: { use: name } } : { use: name }], each: { d: { kind: "disc" } } };
    const out = arrange("x", root, LIBRARY);
    assert.ok(Object.keys(out).length > 0, name);
    for (const use of Object.values(out)) for (const [key, value] of Object.entries(use.properties ?? {})) assert.ok(Number.isFinite(value.rest), `${name}: ${key}`);
  }
});

test("a hex entry gives a honeycomb: no two copies in one place, each ring its count of cells out", () => {
  const out = Object.values(arrange("h", { count: 37, steps: [{ use: "hex", knobs: { gap: 10 } }], each: { d: { kind: "disc" } } }, LIBRARY));
  const at = out.map((u) => `${rest(u, "x")!.toFixed(3)} ${rest(u, "y")!.toFixed(3)}`);
  assert.equal(new Set(at).size, 37);
  const rings = out.map((u) => Math.round(Math.hypot(rest(u, "x")!, rest(u, "y")!) / 10 * 100) / 100);
  assert.equal(rings.filter((r) => r === 0).length, 1);
  assert.equal(rings.filter((r) => r === 1).length, 6);
});

test("an entity's arrangements are made after its own components, nested in one if asked; expanding twice, or again after a change, is the same", () => {
  const definition: EntityDefinition = {
    components: { wheel: { kind: "disc", properties: { radius: { rest: 0 } } } },
    arrangements: { petals: { count: 3, steps: [{ use: "ring", knobs: { radius: 20 } }], each: { p: { use: "petal" } }, parent: "wheel" } },
    properties: {},
    nodes: {},
    links: [],
    exposes: { properties: [], events: {} },
  };
  const made = expandRepeats(definition, LIBRARY);
  assert.deepEqual(Object.keys(made.components!), ["wheel", "petals (path)", "petals 1 p", "petals 2 p", "petals 3 p", "petals › p (each)"]);
  assert.equal(made.components!["petals (path)"]!.parent, "wheel", "its path nests in the wheel");
  assert.equal(made.components!["petals 1 p"]!.parent, "petals (path)", "its copies in its path");
  assert.equal(expandRepeats(made, LIBRARY), made);
  const changed = expandRepeats({ ...made, arrangements: { petals: { ...definition.arrangements!.petals!, count: 5 } } }, LIBRARY);
  assert.equal(Object.keys(changed.components!).length, 8, "made afresh, not added to");
  assert.throws(() => expandRepeats({ ...definition }), /without a registry/);
  assert.throws(() => expandRepeats({ ...definition, arrangements: { a: { count: 1, each: {}, parent: "nope" } } }, LIBRARY), /not one of the entity's own components/);
  // The wheel turns them all.
  const entity = instantiate(definition, [], LIBRARY);
  const places = layout(expandRepeats(definition, LIBRARY), { "wheel.angle": 90 }, LIBRARY);
  near(places["petals 1 p"]!.y, 20);
  assert.ok(entity.exposes.properties.length >= 0);
});

test("the Garden scene runs: its mandala and sky made from the library", () => {
  const scene = createScene(GARDEN, LIBRARY);
  const garden = scene.entities.garden!;
  const parts = Object.keys(expandRepeats(GARDEN.entities.garden.definition, LIBRARY).components!);
  assert.ok(parts.length > 150, `${parts.length}`);
  assert.ok(garden !== undefined);
});

// The stack (docs/stack-plan.md): selectors, steps switched off, and moves.

test("a formula compares, giving 1 or 0, and joins with and, or and not, below arithmetic", () => {
  assert.equal(evaluate("1 + 1 == 2", {}), 1);
  assert.equal(evaluate("i % 2 == 0 and i > 2", { i: 4 }), 1);
  assert.equal(evaluate("i % 2 == 0 and i > 2", { i: 2 }), 0);
  assert.equal(evaluate("not i < 3 or i == 0", { i: 0 }), 1);
  assert.equal(evaluate("not (i < 3 or i == 0)", { i: 0 }), 0);
  assert.equal(evaluate("0.1 * 3 == 0.3", {}), 1, "equal within rounding");
  assert.equal(evaluate("max(1 < 2, 5 != 5)", {}), 1);
  assert.deepEqual(namesIn("not andy and orb"), ["andy", "orb"], "a name may start with a word");
});

test("a step acts only where its selector holds, and not at all when switched off", () => {
  const dots = (steps: object[]) => Object.values(arrange("d", { count: 6, steps, each: { "": { kind: "disc" } } } as never, LIBRARY)).map((use) => rest(use, "x"));
  assert.deepEqual(dots([{ set: { x: 1 }, where: "i % 2 == 0" }]), [1, 0, 1, 0, 1, 0]);
  assert.deepEqual(dots([{ set: { x: 1 }, where: { use: "every other", knobs: { every: 3, start: 2 } } }]), [0, 1, 0, 0, 1, 0]);
  assert.deepEqual(dots([{ set: { x: 1 }, where: { use: "range", knobs: { from: 2, to: 3 } } }]), [0, 1, 1, 0, 0, 0]);
  assert.deepEqual(dots([{ set: { x: 1 }, off: true }]), [0, 0, 0, 0, 0, 0]);
  assert.throws(() => dots([{ set: { x: 1 }, where: { use: "ring" } }]), /not a selector/);
  assert.throws(() => dots([{ use: "every other" }]), /a selector/);
});

test("a move of a copy's place makes it a pivot, what it holds nested in it, and nodes shared by copies that move alike", () => {
  const definition: EntityDefinition = {
    components: {},
    arrangements: { r: { count: 4, steps: [{ use: "ring", knobs: { radius: 50 } }, { use: "sway", knobs: { ripple: 0 } }], each: { p: { kind: "disc", properties: { x: 10 } } } } },
    properties: {},
    nodes: {},
    links: [],
    exposes: { properties: [], events: {} },
  };
  const out = expandRepeats(definition, LIBRARY);
  const pivot = out.components!["r 2 (pivot)"]!;
  assert.equal(pivot.kind, "pivot");
  near(rest(pivot, "y")!, 50, "the pivot is where the copy is");
  const petal = out.components!["r 2 p"]!;
  assert.equal(petal.parent, "r 2 (pivot)");
  near(rest(petal, "x")!, 10, "what it holds is placed in the pivot's frame");
  const swaying = out.links.filter((link) => link.to.endsWith(".angle"));
  assert.equal(swaying.length, 4);
  assert.equal(new Set(swaying.map((link) => link.from)).size, 1, "no ripple: one wave shared");
  // Made again, the nodes are made afresh, not doubled.
  const again = expandRepeats({ ...out, arrangements: { ...out.arrangements } }, LIBRARY);
  assert.equal(Object.keys(again.nodes).length, Object.keys(out.nodes).length);
  assert.equal(again.links.length, out.links.length);
});

test("a move runs: a copy sways and turns as the scene steps, and a hue handed down moves its shapes", () => {
  const definition: EntityDefinition = {
    components: {},
    arrangements: { r: { count: 3, steps: [{ use: "ring" }, { use: "sway", knobs: { degrees: 20, period: 4 } }, { use: "colour cycle", knobs: { speed: 90 } }], each: { f: { use: "flower" } } } },
    properties: {},
    nodes: {},
    links: [],
    exposes: { properties: [], events: {} },
  };
  assert.ok(!Object.keys(expandRepeats(definition, LIBRARY).components!).includes("r 1 (pivot)"), "a copy holding one shape at its middle needs no pivot: the shape takes the moves");
  const scene = createScene({ inputs: {}, entities: { e: { definition, racks: [], position: { x: 0, y: 0 } } } } as never, LIBRARY);
  for (let k = 0; k < 60; k++) stepScene(scene, [], 1 / 120);
  const hue = exposedInto(scene, "e", {})["r 1 f.fill.h"]!;
  for (let k = 0; k < 60; k++) stepScene(scene, [], 1 / 120);
  const values = exposedInto(scene, "e", {});
  near(values["r 1 f.angle"]!, 20 * Math.sin(Math.PI / 2), "a quarter of a cycle on, the first copy is at its crest");
  assert.ok(Math.abs(values["r 1 f.fill.h"]! - hue - 45) < 0.5, "the hue turned 45 in half a second");
});

test("a lone shape takes its copy's moves of place along the copy's frame: a bob in a turned group moves across", () => {
  const definition: EntityDefinition = {
    components: {},
    arrangements: { g: { count: 1, steps: [{ set: { angle: 90, scale: 2 } }], each: { inner: { count: 1, steps: [{ move: { y: { amount: 5 } } }], each: { d: { kind: "disc" } } } } } },
    properties: {},
    nodes: {},
    links: [],
    exposes: { properties: [], events: {} },
  };
  const out = expandRepeats(definition, LIBRARY);
  assert.equal(Object.values(out.components!).filter((use) => use.kind === "pivot").length, 0);
  const to = Object.fromEntries(out.links.map((link) => [link.to, link.scale]));
  near(to["g 1 inner 1 d.x"]!, -10, "turned a quarter: down the copy is left on the screen, twice as far");
  near(to["g 1 inner 1 d.y"]!, 0);
});

/** Twelve discs laid out by a place entry, as Apply makes them. */
const placed = (use: string) => ({ count: 12, steps: [{ use }], each: { dot: { kind: "disc" } } }) as unknown as ArrangementRoot;

test("guideOf: a ring's guide is one closed circle through its copies", () => {
  const lines = guideOf(placed("ring"), LIBRARY);
  assert.equal(lines.length, 1);
  const line = lines[0]!;
  const first = line[0]!;
  const last = line[line.length - 1]!;
  assert.ok(Math.hypot(first.x - last.x, first.y - last.y) < 1, "closed");
  const radius = Math.hypot(first.x, first.y);
  for (const p of line) assert.ok(Math.abs(Math.hypot(p.x, p.y) - radius) < 0.5, "on the circle");
});

test("guideOf: a spiral's guide is continuous, a grid breaks at each row, scatter has none", () => {
  assert.equal(guideOf(placed("spiral"), LIBRARY).length, 1);
  assert.ok(guideOf(placed("grid"), LIBRARY).length > 1);
  assert.equal(guideOf(placed("scatter"), LIBRARY).length, 0);
});

test("guideOf: a step switched off is left out of the guide", () => {
  const on: ArrangementRoot = { count: 6, steps: [{ set: { x: "i * 10" } }], each: { kind: "disc" } } as unknown as ArrangementRoot;
  const off: ArrangementRoot = { count: 6, steps: [{ set: { x: "i * 10" }, off: true }], each: { kind: "disc" } } as unknown as ArrangementRoot;
  const line = guideOf(on, LIBRARY)[0]!;
  assert.equal(line[line.length - 1]!.x, 50);
  assert.equal(guideOf(off, LIBRARY).length, 0);
});

test("copyCentres: a mark on each copy, where the copy is made, on its guide", () => {
  for (const use of ["ring", "spiral", "jitter"]) {
    const root = placed(use);
    const marks = copyCentres(root, LIBRARY);
    const made = Object.values(arrange("g", root, LIBRARY));
    assert.equal(marks.length, 12, use);
    marks.forEach((mark, i) => {
      near(rest(made[i]!, "x") ?? 0, mark.x, `${use} ${i} x`);
      near(rest(made[i]!, "y") ?? 0, mark.y, `${use} ${i} y`);
    });
  }
  // On the guide: a spiral's copies lie on its path.
  const line = guideOf(placed("spiral"), LIBRARY)[0]!;
  for (const mark of copyCentres(placed("spiral"), LIBRARY)) {
    assert.ok(line.some((p) => Math.hypot(p.x - mark.x, p.y - mark.y) < 1e-6), "on the line");
  }
});

test("spiral winds out along one curve; seeds, on arms that wind both ways, draw no guide", () => {
  const marks = copyCentres(placed("spiral"), LIBRARY);
  for (let i = 1; i < marks.length; i++) {
    assert.ok(Math.hypot(marks[i]!.x, marks[i]!.y) > Math.hypot(marks[i - 1]!.x, marks[i - 1]!.y), "each farther out");
    const step = Math.hypot(marks[i]!.x - marks[i - 1]!.x, marks[i]!.y - marks[i - 1]!.y);
    assert.ok(step < 80, `a neighbour, not a jump across: ${step}`);
  }
  assert.equal(guideOf(placed("seeds"), LIBRARY).length, 0);
  assert.equal(copyCentres(placed("seeds"), LIBRARY).length, 12);
});

test("a group's path: an unseen component its copies nest in, moving, turning and scaling them all; along moves each copy on, its count kept", () => {
  const root = { count: 4, steps: [{ use: "ring", knobs: { radius: 10 } }], each: { d: { kind: "disc" } } } as unknown as ArrangementRoot;
  const plain = arrangeWithPath("r", root, LIBRARY);
  assert.equal(plain["r (path)"]!.kind, "path");
  assert.equal(plain["r 1 d"]!.parent, "r (path)");
  // The path turned a quarter and doubled, moved 100 across: the first copy, 10 across, is 20 down from there.
  const definition: EntityDefinition = {
    components: {},
    arrangements: { r: { ...root, path: { x: 100, angle: 90, scale: 2 } } as ArrangementRoot },
    properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} },
  };
  const places = layout(expandRepeats(definition, LIBRARY), {}, LIBRARY);
  near(places["r 1 d"]!.x, 100);
  near(places["r 1 d"]!.y, 20);
  // Along a quarter: four copies, each where the next was; still four.
  const along = arrange("r", { ...root, path: { along: 0.25 } } as ArrangementRoot, LIBRARY);
  assert.equal(Object.keys(along).length, 4);
  near(rest(along["r 1 d"]!, "y")!, 10, "the first copy where the second was");
  const marks = copyCentres({ ...root, path: { along: 0.25 } } as ArrangementRoot, LIBRARY);
  near(marks[0]!.y, 10, "its mark with it");
  // One shape alone has no path.
  assert.equal(Object.values(arrangeWithPath("s", { use: "star" } as ArrangementRoot, LIBRARY)).some((use) => use.kind === "path"), false);
});

test("a link on a path's turn turns every copy, and is kept when the group is made afresh", () => {
  const definition: EntityDefinition = {
    components: {},
    arrangements: { r: { count: 4, steps: [{ use: "ring", knobs: { radius: 10 } }], each: { d: { kind: "disc" } } } as ArrangementRoot },
    properties: {},
    nodes: { quarter: { op: "constant", value: 90 } },
    links: [{ from: "quarter", to: "r (path).angle", scale: 1 }],
    exposes: { properties: [], events: {} },
  };
  const once = expandRepeats(definition, LIBRARY);
  const again = expandRepeats({ ...once, arrangements: { r: { ...definition.arrangements!.r!, count: 6 } as ArrangementRoot } }, LIBRARY);
  for (const made of [once, again]) {
    assert.ok(made.links.some((link) => link.to === "r (path).angle"));
    const scene = createScene({ inputs: {}, entities: { e: { definition: made, racks: [], position: { x: 0, y: 0 } } } } as never, LIBRARY);
    stepScene(scene, [], 1 / 120);
    const places = layout(scene.entities.e!.definition, exposedInto(scene, "e", {}), LIBRARY);
    near(places["r 1 d"]!.x, 0, "turned a quarter");
    near(places["r 1 d"]!.y, 10);
  }
});

test("copiesActedOn: the copies a step's selector holds for; none when it is off", () => {
  const root = { count: 6, steps: [{ use: "ring" }, { use: "hues", where: { use: "every other" } }], each: { d: { kind: "disc" } } } as unknown as ArrangementRoot;
  assert.deepEqual(copiesActedOn(root, 0, LIBRARY), [true, true, true, true, true, true]);
  assert.deepEqual(copiesActedOn(root, 1, LIBRARY), [true, false, true, false, true, false]);
  const off = { ...root, steps: [{ use: "ring", off: true }] } as unknown as ArrangementRoot;
  assert.deepEqual(copiesActedOn(off, 0, LIBRARY), [false, false, false, false, false, false]);
  assert.equal(copiesActedOn(root, 5, LIBRARY), undefined);
});

test("copiesAfter: each copy as it is after the first steps, for a stack's thumbnails", () => {
  const root = { count: 4, steps: [{ use: "ring", knobs: { radius: 10 } }, { use: "face out", knobs: { offset: 0 } }, { use: "spin", off: true }], each: {} } as unknown as ArrangementRoot;
  const before = copiesAfter(root, 0, LIBRARY);
  assert.equal(before.length, 4);
  assert.ok(before.every((c) => c.x === 0 && c.y === 0 && c.angle === 0));
  const placed = copiesAfter(root, 1, LIBRARY);
  assert.ok(Math.abs(placed[0]!.x - 10) < 1e-9 && Math.abs(placed[0]!.y) < 1e-9);
  assert.ok(Math.abs(placed[1]!.y - 10) < 1e-9);
  assert.equal(placed[1]!.angle, 0);
  // Facing out: the second copy, at the bottom, turned 90°; a step switched off changes nothing.
  assert.ok(Math.abs(copiesAfter(root, 2, LIBRARY)[1]!.angle - 90) < 1e-9);
  assert.deepEqual(copiesAfter(root, 3, LIBRARY), copiesAfter(root, 2, LIBRARY));
  assert.deepEqual(copiesAfter({ use: "circle" } as unknown as ArrangementRoot, 1, LIBRARY), []);
});

test("a held shape's groups: the copies a group picks take what it sets, later groups over earlier", () => {
  const root = {
    count: 4,
    steps: [{ use: "ring", knobs: { radius: 50 } }],
    each: {
      dot: {
        kind: "disc",
        properties: { radius: 5 },
        over: [
          { name: "every 2nd", where: { use: "every other", knobs: { every: 2, start: 1 } }, set: { radius: 9, "fill.h": 20 } },
          { name: "the first", where: "i == 0", set: { radius: 12 } },
          { name: "off", where: "1", set: { radius: 99 }, off: true },
        ],
      },
    },
  } as unknown as ArrangementRoot;
  const made = arrangeWithPath("g", root, LIBRARY);
  assert.equal(made["g 1 dot"]!.properties!.radius!.rest, 12);
  assert.equal(made["g 1 dot"]!.properties!["fill.h"]!.rest, 20);
  assert.equal(made["g 2 dot"]!.properties!.radius!.rest, 5);
  assert.equal(made["g 3 dot"]!.properties!.radius!.rest, 9);
  // A library shape takes its groups too, over what its knobs give.
  const petal = arrangeWithPath("p", { count: 2, each: { petal: { use: "circle", knobs: { size: 10 }, over: [{ name: "second", where: "i == 1", set: { radius: 30 } }] } } } as unknown as ArrangementRoot, LIBRARY);
  assert.equal(petal["p 1 petal"]!.properties!.radius!.rest, 10);
  assert.equal(petal["p 2 petal"]!.properties!.radius!.rest, 30);
  // A property the shape does not have is refused.
  assert.throws(() => arrangeWithPath("q", { count: 1, each: { d: { kind: "disc", over: [{ name: "x", where: "1", set: { petals: 3 } }] } } } as unknown as ArrangementRoot, LIBRARY), /petals/);
  // Its copies, with their numbers: which groups pick each.
  const copies = slotsOf(root, LIBRARY, []).copies!;
  assert.deepEqual(copies.map((c) => c.chain), [[1], [2], [3], [4]]);
  const groups = (root as unknown as { each: { dot: { over: never[] } } }).each.dot.over;
  assert.deepEqual(copies.map((c) => groupsPicking(groups, c.scope, LIBRARY)), [[true, true, false], [false, false, false], [true, false, false], [false, false, false]]);
});

test("a weighted group mixes what it sets in by each copy's weight; a group can swap what its copies hold", () => {
  const root = {
    count: 3,
    each: {
      dot: {
        kind: "disc",
        properties: { radius: 10 },
        over: [
          { name: "fading", where: "1 - u", weighted: true, set: { radius: 20 } },
          { name: "star", where: "i == 2", set: { "fill.h": 40 }, holds: { kind: "ring", properties: { radius: 7 } } },
        ],
      },
    },
  } as unknown as ArrangementRoot;
  const made = arrangeWithPath("g", root, LIBRARY);
  assert.equal(made["g 1 dot"]!.properties!.radius!.rest, 20);
  assert.equal(made["g 2 dot"]!.properties!.radius!.rest, 15);
  // The third holds a ring instead, at its own radius (weight 0 there), with the hue its group sets.
  assert.equal(made["g 3 dot"]!.kind, "ring");
  assert.equal(made["g 3 dot"]!.properties!.radius!.rest, 7);
  assert.equal(made["g 3 dot"]!.properties!["fill.h"]!.rest, 40);
  const groups = (root as unknown as { each: { dot: { over: never[] } } }).each.dot.over;
  assert.deepEqual(slotsOf(root, LIBRARY, []).copies!.map((c) => groupWeights(groups, c.scope, LIBRARY)), [[1, 0], [0.5, 0], [0, 1]]);
});

test("a weighted group mixes a hue the short way round", () => {
  const root = { count: 3, each: { dot: { kind: "disc", properties: { "fill.h": 260 }, over: [{ name: "fade", where: "1 - u", weighted: true, set: { "fill.h": 20 } }] } } } as unknown as ArrangementRoot;
  const made = arrangeWithPath("g", root, LIBRARY);
  assert.equal(made["g 1 dot"]!.properties!["fill.h"]!.rest, 20);
  assert.equal(made["g 2 dot"]!.properties!["fill.h"]!.rest, 320);
  assert.equal(made["g 3 dot"]!.properties!["fill.h"]!.rest, 260);
});

/** Three forms in a line 100 apart, with `steps`, stepped at 100 a second; `run` for seconds, a tap first if asked. */
function tapped(steps: readonly object[]) {
  const definition = {
    components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} },
    arrangements: { r: { count: 3, steps: [{ use: "line", knobs: { length: 200 } }, ...steps], each: { d: { kind: "form" } } } },
  } as unknown as EntityDefinition;
  const scene = createScene({ inputs: { hit: { shape: "moment", meaning: "a beat" } }, entities: { e: { definition, racks: [], position: { x: 0, y: 0 } } } } as never, LIBRARY);
  const run = (seconds: number, tap = false) => {
    for (let k = 0; k < Math.round(seconds * 100); k++) stepScene(scene, tap && k === 0 ? [{ input: "hit", value: 1 }] : [], 0.01);
    return exposedInto(scene, "e", {});
  };
  return { scene, run };
}

test("tap ripple: still until a tap, then a swell from the middle that reaches the ends later, and still again", () => {
  const { scene, run } = tapped([{ use: "tap ripple", knobs: { amount: 1, seconds: 0.4, speed: 200 } }]);
  const sizes = (values: Readonly<Record<string, number>>) => [1, 2, 3].map((i) => Math.round(values[`r ${i} d.scale`]! * 100) / 100);
  assert.deepEqual(scene.entities.e!.hears, ["hit"], "the page can tell that a tap does something here");
  assert.deepEqual(sizes(run(1)), [1, 1, 1]);
  assert.deepEqual(sizes(run(0.2, true)), [1, 2, 1], "the middle at its biggest");
  assert.deepEqual(sizes(run(0.5)), [2, 1, 2], "the ends half a second after");
  assert.deepEqual(sizes(run(0.5)), [1, 1, 1]);
  assert.ok(isSettled(scene.entities.e!.state), "nothing left to work out");
  run(0.5, true);
  assert.deepEqual(sizes(run(0.2, true)), [2, 2, 2], "a second tap sets off its own while the first is still going out");
});

test("burst: a tap throws the copies out from the middle, fading, and they come back where they were", () => {
  const { scene, run } = tapped([{ use: "burst", knobs: { distance: 100, seconds: 0.5 } }]);
  const start = { ...run(0.5) };
  const flying = { ...run(0.4, true) };
  assert.ok(flying["r 1 d.x"]! < start["r 1 d.x"]! - 50 && flying["r 3 d.x"]! > start["r 3 d.x"]! + 50, "away from the middle");
  assert.ok(Math.hypot(flying["r 2 d.x"]! - start["r 2 d.x"]!, flying["r 2 d.y"]!) > 50, "the middle one too, some way");
  const alpha = (values: Readonly<Record<string, number>>) => values["r 1 d.alpha"]!;
  assert.ok(alpha(flying) < 0.5 * alpha(start));
  const back = { ...run(0.12) };
  near(back["r 1 d.x"]!, start["r 1 d.x"]!, "home");
  assert.ok(alpha(back) < 0.2 * alpha(start), "unseen as it comes home");
  assert.deepEqual({ ...run(0.5) }, start);
  assert.ok(isSettled(scene.entities.e!.state));
});

test("a move that plays once needs to be told by what, and takes some time", () => {
  const made = (move: object) => () => arrange("r", { count: 1, steps: [{ move }], each: { d: { kind: "disc" } } } as never, LIBRARY);
  assert.throws(made({ x: { by: "once", amount: 1 } }), /plays once, but nothing plays it/);
  assert.throws(made({ x: { by: "once", on: "hit", amount: 1, period: 0 } }), /period/);
});
