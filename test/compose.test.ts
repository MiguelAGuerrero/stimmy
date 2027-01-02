// Edits to an entity's arrangements, for the Inspector's Components (web/ui/compose.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { arrange, componentProperties, copyCentres, createScene, expandRepeats, instantiate, isEntryUse, registryOf, replaceEntity, slotsOf, spacing, stepScene, withProperty, type Arrangement, type EntityDefinition } from "../src/scene/index.ts";
import { addedAt, applyEntry, byItself, imagesOffered, emptied, emptyPath, entriesIn, filled, fitted, heldLabel, inRoom, pathAt, pathSaid, placesSaid, takenOffAt, withPathAt, holdings, holdsNothing, movedInto, formulaOf, freshName, madeCount, movedStep, nestedCount, openAsComponents, repeatGroup, rolled, rollRoot, rootFor, shapesIn, selected, switched, unmade, withArrangement, withoutComponent, roomIn } from "../web/ui/compose.ts";
import { sidesOf } from "../web/ui/shape-box.ts";
import { hasLanes } from "../web/ui/lanes.ts";
import { GARDEN_ENTITY } from "./wheel.ts";
import { SCENES } from "../web/scenes/index.ts";
import { CIRCLE } from "./circle.ts";
import { part, sweep } from "./long.ts";

const empty: EntityDefinition = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } };
const made = (definition: EntityDefinition) => expandRepeats(definition, LIBRARY);

test("adding from the library: a composition or a shape as a use, a place as twelve copies of nothing yet, a line one as its line, any other as slots", () => {
  const sun = rootFor("sunflower", LIBRARY.entries!.sunflower!);
  assert.deepEqual(sun, { use: "sunflower" });
  const ring = rootFor("ring", LIBRARY.entries!.ring!);
  assert.ok(!isEntryUse(ring) && ring.count === 12);
  assert.ok(holdsNothing(ring));
  const def = made(withArrangement(empty, "ring", ring));
  // Nothing along it: a line has no slots (step 416), a grid twelve where something can go.
  assert.equal(madeCount(def, "ring"), 0);
  assert.ok(def.components?.["ring (path)"] !== undefined);
  assert.equal(slotsOf(ring, LIBRARY).slots.length, 0);
  assert.equal(slotsOf(rootFor("grid", LIBRARY.entries!.grid!), LIBRARY).slots.length, 12);
  assert.equal(freshName(def, "ring"), "ring 2");
  assert.equal(freshName(def, "dot"), "dot");
});

test("changing an arrangement makes it afresh; taking it away takes what it made", () => {
  const one = made(withArrangement(empty, "s", { use: "sunflower", knobs: { seeds: 20 } }));
  const two = made(withArrangement(one, "s", { use: "sunflower", knobs: { seeds: 30 } }));
  assert.equal(madeCount(two, "s"), 30);
  const gone = made(withArrangement(two, "s", undefined));
  assert.equal(Object.keys(gone.components ?? {}).length, 0);
  assert.equal(gone.arrangements, undefined);
});

test("open as components: what it made kept as plain components, nothing makes them again", () => {
  const def = made(withArrangement(empty, "s", { use: "sunflower", knobs: { seeds: 20 } }));
  const open = made(openAsComponents(def, "s"));
  assert.equal(Object.keys(open.components!).length, 21, "twenty seeds and the path they sit in");
  assert.ok(Object.values(open.components!).every((use) => use.made === undefined));
  assert.equal(open.arrangements, undefined);
});

test("dice rolls every knob within its range, whole ones whole; mutate stays near", () => {
  const entry = LIBRARY.entries!.sunflower!;
  let seed = 1;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 50; n++) {
    const knobs = rolled(entry, undefined, 1, random);
    for (const [knob, spec] of Object.entries(entry.knobs!)) {
      const v = knobs[knob] as number;
      assert.ok(v >= spec.min && v <= spec.max, `${knob} ${v}`);
      if (spec.whole) assert.equal(v, Math.round(v));
    }
    const near = rolled(entry, { seeds: 300 }, 0.1, random);
    assert.ok(Math.abs((near.seeds as number) - 300) <= 0.1 * (1200 - 12) + 1);
  }
  assert.deepEqual(rolled(entry, { seeds: "100 + 1" }, 1, random).seeds, "100 + 1", "a formula is kept");
  assert.deepEqual(rollRoot({ count: 3, each: {} }, LIBRARY, 1, random), { count: 3, each: {} });
});

test("a typed formula: a plain number as a number, else its text", () => {
  assert.equal(formulaOf(" 12 "), 12);
  assert.equal(formulaOf("−3"), -3);
  assert.equal(formulaOf("radius * 2"), "radius * 2");
});

test("the library's groups, and the lanes leave out what an arrangement made", () => {
  assert.ok(entriesIn(LIBRARY, "place").some(([name]) => name === "spiral"));
  assert.ok(entriesIn(LIBRARY, "composition").some(([name]) => name === "mandala"));
  const def = made(GARDEN_ENTITY);
  const listed = Object.entries(def.components!).filter(([name, use]) => hasLanes(name, use));
  // Its copies are left out; each arrangement's path is listed.
  assert.ok(listed.some(([name]) => name === "wheel"));
  assert.ok(listed.every(([name, use]) => name === "wheel" || use.kind === "path"), listed.map(([name]) => name).join());
  assert.equal(listed.length - 1, Object.keys(GARDEN_ENTITY.arrangements ?? {}).length);
});

test("a path's place edited in its lane is kept on its arrangement, and made again from there", () => {
  const def = made(withArrangement(empty, "r", { count: 4, steps: [{ use: "ring" }], each: { d: { kind: "disc" } } } as never));
  const moved = withProperty(def, "r (path).angle", { rest: 45 }, LIBRARY);
  assert.equal(moved.arrangements!.r!.path!.angle, 45);
  assert.equal(made(moved).components!["r (path)"]!.properties!.angle!.rest, 45);
});

// The stack (docs/stack-plan.md).

test("applying to a group: a lone shape wrapped (twelve for a layout, one otherwise), an arrangement given one more step; where it nests kept", () => {
  const ring = applyEntry({ use: "flower", parent: "wheel" }, "ring", LIBRARY);
  assert.deepEqual(ring, { count: 12, steps: [{ use: "ring" }], each: { flower: { use: "flower" } }, parent: "wheel" });
  const swaying = applyEntry(ring, "sway", LIBRARY);
  assert.ok(!isEntryUse(swaying) && swaying.steps!.length === 2 && swaying.parent === "wheel");
  const one = applyEntry({ use: "sunflower" }, "pulse", LIBRARY);
  assert.ok(!isEntryUse(one) && one.count === 1);
  assert.throws(() => applyEntry(ring, "every other", LIBRARY), /not a step/);
  const repeated = repeatGroup(ring, LIBRARY);
  assert.ok(!isEntryUse(repeated) && repeated.count === 6 && repeated.parent === "wheel");
  assert.ok("group" in repeated.each && !("parent" in repeated.each.group!));
  const { parent: _parent, ...free } = repeated;
  assert.equal(madeCount(made(withArrangement(empty, "r", free)), "r"), 72);
});

test("a step moved, switched off and on, and given a selector or every copy again", () => {
  const steps = [{ use: "ring" }, { use: "grow" }, { use: "sway" }];
  assert.deepEqual(movedStep(steps, 2, -1).map((s) => (s as { use: string }).use), ["ring", "sway", "grow"]);
  assert.deepEqual(movedStep(steps, 0, -1).map((s) => (s as { use: string }).use), ["ring", "grow", "sway"], "kept within the chain");
  assert.deepEqual(switched(steps[1]!, false), { use: "grow", off: true });
  assert.deepEqual(switched({ use: "grow", off: true }, true), { use: "grow" });
  assert.deepEqual(selected(steps[1]!, { use: "every other" }), { use: "grow", where: { use: "every other" } });
  assert.deepEqual(selected({ use: "grow", where: "i > 2" }, undefined), { use: "grow" });
});

test("moves made afresh, taken away with their arrangement, kept when opened as components, and left out of what is kept", () => {
  const swaying = made(withArrangement(empty, "s", { count: 4, steps: [{ use: "ring" }, { use: "sway" }], each: { d: { kind: "disc", properties: { x: 5 } } } }));
  assert.ok(Object.keys(swaying.nodes).some((id) => id.startsWith("~s/")));
  assert.equal(madeCount(swaying, "s"), 4, "its pivots are not counted as shapes");
  const gone = made(withArrangement(swaying, "s", undefined));
  assert.equal(Object.keys(gone.nodes).length, 0);
  assert.equal(gone.links.length, 0);
  const opened = made(openAsComponents(swaying, "s"));
  assert.ok(Object.keys(opened.nodes).every((id) => id.startsWith("s/")) && opened.links.length === swaying.links.length);
  assert.ok(opened.links.every((link) => Object.hasOwn(opened.nodes, link.from)));
  const kept = unmade(swaying);
  assert.equal(Object.keys(kept.components ?? {}).length, 0);
  assert.equal(Object.keys(kept.nodes).length, 0);
  assert.deepEqual(made({ ...kept }).links, swaying.links, "made again from what is kept, the same");
});

test("filling a path: a shape on each copy, another path nested, a group of the scene moved in", () => {
  const ring = rootFor("ring", LIBRARY.entries!.ring!);
  // A shape: each of the twelve slots holds a circle, and none are left.
  const circles = filled(ring, { use: "circle" });
  assert.equal(madeCount(made(withArrangement(empty, "r", circles)), "r"), 12);
  assert.equal(slotsOf(circles, LIBRARY).slots.length, 0);
  assert.deepEqual(holdings(circles).map((level) => level.label), ["ring ×12", "circle"]);
  // A path: a ring of empty spirals, no slots on them, each spiral's guide drawn where its copy is.
  const spirals = filled(ring, emptyPath("spiral"));
  assert.deepEqual(holdings(spirals).map((level) => level.label), ["ring ×12", "spiral ×6"]);
  assert.ok(holdsNothing(spirals));
  const { slots, lines } = slotsOf(spirals, LIBRARY);
  assert.equal(slots.length, 0);
  assert.equal(lines.length >= 12, true);
  // Filling again goes to the innermost path: 72 circles, a ring of spirals of circles.
  const full = filled(spirals, { use: "circle" });
  assert.deepEqual(holdings(full).map((level) => level.label), ["ring ×12", "spiral ×6", "circle"]);
  assert.equal(madeCount(made(withArrangement(empty, "r", full)), "r"), 72);
  // A group already in the scene moved in: one thing now, held by every copy; the group of its own gone.
  const two = withArrangement(withArrangement(empty, "r", ring), "flowers", { use: "circle", path: { x: 80 } });
  const moved = movedInto(two, "r", "flowers");
  assert.deepEqual(Object.keys(moved.arrangements ?? {}), ["r"]);
  assert.deepEqual(moved.arrangements!.r, { ...ring, each: { flowers: { use: "circle" } } });
  assert.equal(madeCount(made(moved), "r"), 12);
});

test("what fills a path is fitted to its slots: a shape's size, a nested path's places drawn in", () => {
  const ring = rootFor("ring", LIBRARY.entries!.ring!);
  // As far apart as they will be, though the ring is only its line yet.
  const room = roomIn(ring, LIBRARY, []);
  assert.equal(room, spacing(copyCentres(ring, LIBRARY)));
  assert.ok(room > 10);
  const star = fitted({ use: "star" }, room, LIBRARY);
  assert.deepEqual(star, { use: "star", knobs: { size: Math.round(room * 0.35) } });
  // A spiral on each copy: its copies' places scaled in by a last step, under half way to the next slot.
  const spiral = fitted(emptyPath("spiral"), room, LIBRARY);
  const full = filled(ring, spiral);
  const inner = slotsOf(filled(full, { use: "circle" }), LIBRARY, Object.keys((full as Arrangement).each)).slots;
  assert.equal(inner.length, 72);
  const centres = copyCentres(ring, LIBRARY);
  // Each spiral's six slots lie within under half the room of its copy's centre.
  for (let c = 0; c < 12; c++) for (let k = 0; k < 6; k++) {
    const p = inner[c * 6 + k]!;
    assert.ok(Math.hypot(p.x - centres[c]!.x, p.y - centres[c]!.y) <= room * 0.45 + 1e-6);
  }
  // Whatever is on it taken off, it is a line again.
  assert.ok(holdsNothing(emptied(filled(full, { use: "circle" }))));
});

sweep("any component of any built-in scene can be taken away, with all its racks running, and the scene still runs", () => {
  for (const [scene, { scene: written }] of part(Object.entries(SCENES))) {
    const first = createScene(written, LIBRARY);
    const world = createScene(written, LIBRARY);
    const registry = registryOf(written, LIBRARY);
    for (const entity of Object.keys(first.entities)) {
      const copy = first.copies[entity];
      if (copy !== undefined && copy.lane > 0) continue;
      const names = Object.entries(first.entities[entity]!.definition.components ?? {}).filter(([, use]) => use.made === undefined).map(([name]) => name).slice(0, 4);
      const whole = first.entities[entity]!.definition;
      const running = Object.keys(whole.racks ?? {});
      for (const name of [...names, ...Object.keys(first.entities[entity]!.definition.arrangements ?? {})]) {
        // Each from the entity as it was written, put where the last one is: making the whole scene again for each took most of the time.
        const cut = withoutComponent(whole, running, name, registry);
        const after = replaceEntity(world, entity, cut);
        assert.ok(!Object.keys(after.definition.components ?? {}).includes(name), `${scene} ${entity} ${name}`);
        assert.ok(!Object.keys(after.definition.arrangements ?? {}).includes(name));
        stepScene(world, [], 1 / 60);
      }
      replaceEntity(world, entity, { definition: whole, racks: first.entities[entity]!.racks });
    }
  }
});

test("taking a component away: what is nested goes, a shared motion stays on what is left, events carry its rest", () => {
  const halo = withoutComponent(CIRCLE, Object.keys(CIRCLE.racks), "halo", LIBRARY);
  assert.deepEqual(Object.keys(halo.definition.components!), ["disc", "glow"]);
  assert.equal(halo.racks.length, Object.keys(CIRCLE.racks).length);
  assert.ok(!JSON.stringify(halo.definition).includes("halo."));
  const disc = withoutComponent(CIRCLE, Object.keys(CIRCLE.racks), "disc", LIBRARY);
  assert.ok(Object.values(disc.definition.components!).every((use) => use.made === "beads"), "the beads stay");
  assert.deepEqual(disc.racks, ["count", "excitement"], "the beads are still counted; the rest had nothing left to move, or to follow");
  assert.equal(disc.definition.exposes.events.hit!.carry!.from, "was disc.radius");
  assert.deepEqual(disc.definition.nodes["was disc.radius"], { op: "add", a: 80, b: 0 });

  const two: EntityDefinition = { ...empty, components: { a: { kind: "disc" }, b: { kind: "disc" } }, racks: { breath: { behaviour: "breathes", on: "a", moves: [{ to: "a.radius", scale: 3 }, { to: "b.radius", scale: 3 }] } } };
  const left = withoutComponent(two, ["breath"], "a", LIBRARY);
  assert.deepEqual(left.definition.racks!.breath, { behaviour: "breathes", on: "b", moves: [{ to: "b.radius", scale: 3 }] });
  instantiate(left.definition, left.racks, LIBRARY);
});

test("a group with a link on what it made can be taken away, and a group nested in a component goes with it", () => {
  const def = made(withArrangement(empty, "s", { use: "circle" }));
  const linked: EntityDefinition = { ...def, racks: { breath: { behaviour: "breathes", on: "s", moves: [{ to: "s.radius", scale: 3 }] } } };
  const cut = withoutComponent(linked, ["breath"], "s", LIBRARY);
  assert.deepEqual([cut.definition.components, cut.definition.racks, cut.racks, cut.definition.arrangements], [{}, {}, [], undefined]);
  instantiate(cut.definition, cut.racks, LIBRARY);
  const held = made(withArrangement({ ...empty, components: { hub: { kind: "disc" } } }, "r", { ...filled(rootFor("ring", LIBRARY.entries!.ring!), { use: "circle" }), parent: "hub" }));
  assert.equal(nestedCount(held, "hub"), 12);
  const none = withoutComponent(held, [], "hub", LIBRARY).definition;
  assert.deepEqual([none.components, none.arrangements], [{}, undefined]);
});

test("a path nested in a group is a level of its own: its copies filled beside what they hold, its steps changed, a thing taken off", () => {
  const ring = filled(rootFor("ring", LIBRARY.entries!.ring!), emptyPath("spiral"), "spiral");
  // The ring's own copies get a star too, beside each spiral.
  const both = addedAt(ring, [], { use: "star" });
  assert.deepEqual(Object.keys(pathAt(both, [])!.each), ["spiral", "star"]);
  assert.equal(madeCount(made(withArrangement(empty, "r", both)), "r"), 12);
  // The spiral inside, filled: 72 circles and 12 stars.
  const full = addedAt(both, ["spiral"], { use: "circle" });
  assert.equal(madeCount(made(withArrangement(empty, "r", full)), "r"), 84);
  assert.equal(heldLabel("spiral", pathAt(full, ["spiral"])!, LIBRARY), "spiral ×6");
  // Its count changed where it is; the group around it kept.
  const fewer = withPathAt(full, ["spiral"], { ...pathAt(full, ["spiral"])!, count: 3 });
  assert.equal(madeCount(made(withArrangement(empty, "r", fewer)), "r"), 48);
  // The same thing again gets a name of its own; replacing keeps the name; taking off leaves the rest.
  assert.deepEqual(Object.keys(pathAt(addedAt(full, [], { use: "star" }), [])!.each), ["spiral", "star", "star 2"]);
  assert.deepEqual(pathAt(addedAt(full, [], { use: "gear" }, "gear", "star"), [])!.each.star, { use: "gear" });
  assert.deepEqual(Object.keys(pathAt(takenOffAt(full, [], "star"), [])!.each), ["spiral"]);
  // A level's copies, whatever they hold: where a fill there goes.
  assert.equal(slotsOf(full, LIBRARY, ["spiral"]).slots.length, 72);
  assert.equal(slotsOf(full, LIBRARY, []).slots.length, 12);
  assert.equal(pathAt(full, ["star"]), undefined);
});

test("every shape added by itself is as large as any other: the longer side of its box, whatever its size is measured from", () => {
  for (const [name] of [...shapesIn(LIBRARY), ...imagesOffered(LIBRARY)]) {
    const { components } = expandRepeats(withArrangement(empty, "it", byItself({ use: name }, LIBRARY)), LIBRARY);
    const [use] = Object.values(components!);
    const { left, right, top, bottom } = sidesOf(LIBRARY.components![use!.kind]!, Object.fromEntries(Object.entries(componentProperties(use!, LIBRARY)).map(([key, { rest }]) => [key, rest])))!;
    assert.ok(Math.abs(Math.max(right - left, bottom - top) - 120) < 0.05, `${name}: ${right - left} × ${bottom - top}`);
  }
});

test("a shape added by itself is large enough to see; laid out, its copies stay apart; anything else is as it was", () => {
  const circle = byItself({ use: "circle" }, LIBRARY);
  assert.deepEqual(circle, { use: "circle", knobs: { size: 60 } });
  assert.deepEqual(byItself({ use: "circle", knobs: { size: 5 } }, LIBRARY), { use: "circle", knobs: { size: 5 } });
  assert.deepEqual(byItself({ use: "sunflower" }, LIBRARY), { use: "sunflower" });
  const sizeIn = (root: unknown) => (root as { each: { circle: { knobs: { size: number } } } }).each.circle.knobs.size;
  assert.equal(sizeIn(repeatGroup(circle, LIBRARY)), 42);
  const ringed = applyEntry(circle, "ring", LIBRARY);
  assert.ok(sizeIn(ringed) < 30, `${sizeIn(ringed)}`);
  // One copy, as a turn is given: nothing to run into.
  assert.equal(sizeIn(applyEntry(circle, "face out", LIBRARY)), 60);
});

test("one box is offered, not a square and a rectangle, which still open where they are used", () => {
  const offered = shapesIn(LIBRARY).map(([name]) => name);
  assert.ok(offered.includes("box") && !offered.includes("square") && !offered.includes("rectangle"));
  for (const use of ["square", "rectangle"]) assert.equal(Object.keys(arrange("g", { use }, LIBRARY)).length, 1, use);
  // Square as it is added, and as large as the square was.
  const shape = (use: string) => arrange("g", { use, knobs: { size: 40 } }, LIBRARY);
  assert.deepEqual(shape("box"), shape("square"));
  // In a room it takes the shape of the room.
  const root = { count: 3, steps: [{ use: "row", knobs: { width: 240, height: 200, gap: 0 } }], each: { it: inRoom({ use: "box" }, { count: 3, steps: [{ use: "row" }], each: {} }, LIBRARY) } };
  const properties = Object.values(arrange("g", root, LIBRARY)).find((use) => use.kind === "free")!.properties!;
  assert.ok(Math.abs((properties.tall?.rest ?? 1) / (properties.stretch?.rest ?? 1) - 200 / 80) < 0.01);
});

test("a path's row says what is on it, and what is on a layout's places is said to be", () => {
  const disc = { kind: "disc" };
  const ring = (count: number | string, each: object, more: object = {}) => ({ count, steps: [{ use: "ring" }], each, ...more }) as unknown as Arrangement;
  assert.equal(pathSaid(ring(3, { disc }), LIBRARY), "Path · 3 discs on it");
  assert.equal(pathSaid(ring(1, { disc }), LIBRARY), "Path · 1 disc on it");
  assert.equal(pathSaid(ring("2 + 1", { disc }), LIBRARY), "Path · discs on it");
  assert.equal(pathSaid(ring(3, { disc, glow: { kind: "glow" } }), LIBRARY), "Path · 2 on each of 3");
  assert.equal(pathSaid(ring(12, {}), LIBRARY), "Path");
  const group = { count: 1, steps: [], each: { disc } } as unknown as Arrangement;
  assert.equal(pathSaid(group, LIBRARY), undefined);
  assert.equal(placesSaid(group, LIBRARY), undefined);
  assert.equal(placesSaid(ring(3, { disc }), LIBRARY), "On each of its 3 places");
  assert.equal(placesSaid(ring(3, { disc }, { emits: { life: 1 } }), LIBRARY), undefined);
});
