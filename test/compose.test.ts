// Edits to an entity's arrangements, for the Inspector's Components (web/ui/compose.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, expandRepeats, instantiate, isEntryUse, replaceEntity, stepScene, withProperty, type EntityDefinition } from "../src/scene/index.ts";
import { applyEntry, entriesIn, formulaOf, freshName, madeCount, movedStep, nestedCount, openAsComponents, repeatGroup, rolled, rollRoot, rootFor, selected, switched, unmade, withArrangement, withoutComponent } from "../web/ui/compose.ts";
import { planLanes } from "../web/ui/lanes.ts";
import { GARDEN_ENTITY } from "../web/scenes/garden.ts";
import { SCENES } from "../web/scenes/index.ts";
import { CIRCLE } from "../web/entities/circle.ts";

const empty: EntityDefinition = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } };
const made = (definition: EntityDefinition) => expandRepeats(definition, LIBRARY);

test("adding from the library: a composition or a shape as a use, a place as twelve dots placed by it", () => {
  const sun = rootFor("sunflower", LIBRARY.entries!.sunflower!);
  assert.deepEqual(sun, { use: "sunflower" });
  const ring = rootFor("ring", LIBRARY.entries!.ring!);
  assert.ok(!isEntryUse(ring) && ring.count === 12);
  const def = made(withArrangement(empty, "ring", ring));
  assert.equal(madeCount(def, "ring"), 12);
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
  const folders = planLanes(def.components!, [], LIBRARY);
  // Its copies are left out; each arrangement's path is a folder, nested where the arrangement is.
  assert.equal(folders[0]!.component, "wheel");
  assert.ok(folders.slice(1).every((f) => f.kind === "path"), folders.map((f) => f.component).join());
  assert.equal(folders.length - 1, Object.keys(GARDEN_ENTITY.arrangements ?? {}).length);
});

test("a path's place edited in its lane is kept on its arrangement, and made again from there", () => {
  const def = made(withArrangement(empty, "r", { count: 4, steps: [{ use: "ring" }], each: { d: { kind: "disc" } } } as never));
  const moved = withProperty(def, "r (path).angle", { rest: 45 });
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
  const repeated = repeatGroup(ring);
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

test("any component of any built-in scene can be taken away, with all its racks running, and the scene still runs", () => {
  for (const [scene, { scene: written }] of Object.entries(SCENES)) {
    const first = createScene(written, LIBRARY);
    for (const entity of Object.keys(first.entities)) {
      const copy = first.copies[entity];
      if (copy !== undefined && copy.lane > 0) continue;
      const names = Object.entries(first.entities[entity]!.definition.components ?? {}).filter(([, use]) => use.made === undefined).map(([name]) => name).slice(0, 4);
      for (const name of [...names, ...Object.keys(first.entities[entity]!.definition.arrangements ?? {})]) {
        const world = createScene(written, LIBRARY);
        const live = world.entities[entity]!;
        const running = Object.keys(live.definition.racks ?? {});
        const cut = withoutComponent(live.definition, running, name, LIBRARY);
        const after = replaceEntity(world, entity, cut);
        assert.ok(!Object.keys(after.definition.components ?? {}).includes(name), `${scene} ${entity} ${name}`);
        assert.ok(!Object.keys(after.definition.arrangements ?? {}).includes(name));
        stepScene(world, [], 1 / 60);
      }
    }
  }
});

test("taking a component away: what is nested goes, a shared motion stays on what is left, events carry its rest", () => {
  const halo = withoutComponent(CIRCLE, Object.keys(CIRCLE.racks), "halo", LIBRARY);
  assert.deepEqual(Object.keys(halo.definition.components!), ["disc", "glow"]);
  assert.equal(halo.racks.length, Object.keys(CIRCLE.racks).length);
  assert.ok(!JSON.stringify(halo.definition).includes("halo."));
  const disc = withoutComponent(CIRCLE, Object.keys(CIRCLE.racks), "disc", LIBRARY);
  assert.deepEqual(disc.definition.components, {});
  assert.deepEqual(disc.racks, ["excitement"], "kept for its events; the rest had nothing left to move");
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
  const held = made(withArrangement({ ...empty, components: { hub: { kind: "disc" } } }, "r", { ...rootFor("ring", LIBRARY.entries!.ring!), parent: "hub" }));
  assert.equal(nestedCount(held, "hub"), 12);
  const none = withoutComponent(held, [], "hub", LIBRARY).definition;
  assert.deepEqual([none.components, none.arrangements], [{}, undefined]);
});
