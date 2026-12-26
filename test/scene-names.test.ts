// What a scene names for itself, and the library (web/named.ts, docs/scene-local-plan.md).

import { test } from "node:test";
import assert from "node:assert/strict";

const kept = new Map<string, string>();
const PETAL = { count: 1, each: { p: { kind: "disc", properties: { radius: 10 } } } };
// Kept by an app from before scenes had their own: a scene that uses a component and a Singer, and a component that holds one.
const old = (use: string) => ({ inputs: {}, entities: { canvas: { definition: { components: {}, arrangements: { g: { use } }, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } }, racks: [], position: { x: 0, y: 0 } } } });
kept.set("stimmy.components", JSON.stringify({ "part-1": { label: "Petal", makes: PETAL, racks: {}, listed: true }, "part-2": { label: "Duo", makes: { count: 1, each: { s: { use: "singer" } } }, racks: {}, listed: true } }));
kept.set("stimmy.mine", JSON.stringify({ "mine-1": { label: "A", changed: 7, listed: true, scene: old("part-1") }, "mine-2": { label: "B", changed: 8, listed: true, scene: old("singer") }, "mine-3": { label: "C", changed: 9, listed: true, scene: old("part-2") } }));
Object.assign(globalThis, { localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });

const { createScene, SELF, stepScene, withOwn } = await import("../src/scene/index.ts");
type SceneDefinition = import("../src/scene/index.ts").SceneDefinition;
const { LIBRARY } = await import("../web/library.ts");
const { DEFAULT_INPUTS } = await import("../web/vocabulary.ts");
const { deletePart, editedNames, keepParts, ownParts, partAt, partName, partScene, partsFor, savePart } = await import("../web/parts.ts");
const { SCENES } = await import("../web/scenes/index.ts");
const { deleteMine, mineScenes, saveMine } = await import("../web/scenes/mine.ts");
const named = await import("../web/named.ts");
const { libraryFormulas } = await import("../web/kept-formulas.ts");

const radius = (scene: SceneDefinition) => {
  const { definition } = createScene(structuredClone(scene), LIBRARY).entities.canvas!;
  return Object.entries(definition.components!).filter(([name]) => /(^| )p$/.test(name)).map(([, use]) => use.properties!.radius!.rest);
};
const petal = (size: number | string) => ({ count: 1, each: { p: { kind: "disc", properties: { radius: size } } } });

test("a scene kept before is given its copies as the app opens, and is not said to have changed", () => {
  const all = mineScenes();
  assert.deepEqual(Object.values(all).map(({ scene }) => Object.keys(scene.components ?? {})), [["part-1"], ["singer"], ["part-2", "singer"]]);
  assert.deepEqual(Object.values(all).map(({ changed }) => changed), [7, 8, 9]);
  for (const { scene } of Object.values(all)) stepScene(createScene(structuredClone(scene), LIBRARY), [], 1 / 60);
  assert.deepEqual(partsFor(undefined, LIBRARY).map(([key]) => key), ["part-1", "part-2"], "the Singer is not offered, though one in the library holds it");
  assert.ok(Object.hasOwn(SCENES, "mine-1~part-1") && !Object.hasOwn(SCENES, "mine-2~singer"), "one made in code is not edited by itself");
});

test("the library changed, a scene stays as it was, is offered the update, and takes it whole", () => {
  const scene = mineScenes()["mine-1"]!.scene;
  assert.deepEqual(named.componentStanding("part-1", scene, "mine-1"), { main: false, library: true, update: false });
  assert.equal(keepParts({ ...ownParts(), "part-1": { ...ownParts()["part-1"]!, makes: petal(30) as never } }), undefined);
  assert.deepEqual(radius(scene), [10]);
  assert.deepEqual(named.componentStanding("part-1", scene, "mine-1"), { main: false, library: true, update: true });
  assert.equal(named.withCopies(scene), scene, "nothing takes it by itself");
  const next = named.updateComponent("part-1", scene, "mine-1");
  assert.deepEqual(radius(next), [30]);
  assert.deepEqual(named.componentStanding("part-1", next, "mine-1"), { main: false, library: true, update: false });
  // Called something else, it is the same.
  assert.equal(keepParts({ ...ownParts(), "part-1": { ...ownParts()["part-1"]!, label: "Leaf" } }), undefined);
  assert.equal(named.componentStanding("part-1", next, "mine-1").update, false);
});

test("what is made in a scene is its own, until it is published with all it needs", () => {
  const { key: inner, components: one } = named.addedComponent({}, { makes: petal("gap(1)") as never, racks: {} }, "Dot");
  const { key: outer, components } = named.addedComponent({ components: one }, { makes: { count: 2, each: { d: { use: inner } } }, racks: {} }, "Pair");
  let scene = { ...old(outer), components, formulas: { gap: { params: ["x"], body: "wide() * x" }, wide: { params: [], body: "7" }, spare: { params: [], body: "1" } } } as unknown as SceneDefinition;
  assert.deepEqual(radius(scene), [7, 7]);
  assert.equal(named.withCopies(scene), scene, "a formula made in it stays, unused");
  assert.ok(!Object.hasOwn(ownParts(), outer));
  const done = named.publishComponent(outer, scene, "mine-1");
  assert.ok("scene" in done);
  scene = done.scene;
  assert.deepEqual(ownParts()[inner]!.functions, { gap: { params: ["x"], body: "wide() * x" }, wide: { params: [], body: "7" } });
  assert.equal(ownParts()[inner]!.carried, true);
  assert.ok(partsFor(undefined, LIBRARY).some(([key]) => key === outer) && !partsFor(undefined, LIBRARY).some(([key]) => key === inner));
  assert.deepEqual([outer, inner].map((key) => named.componentStanding(key, scene, "mine-1")), Array(2).fill({ main: true, library: true, update: false }));
  // In another scene, whose own formula of that name is another.
  const other = named.withCopies({ ...old(outer), formulas: { wide: { params: [], body: "100" } } } as unknown as SceneDefinition);
  assert.deepEqual(radius(other), [7, 7]);
  assert.deepEqual(named.componentStanding(outer, other, "mine-2"), { main: false, library: true, update: false });
  // Its formula changed here, where its main is, the library follows, and there it is an update.
  scene = { ...scene, formulas: { ...scene.formulas, wide: { params: [], body: "9" } } };
  assert.equal(named.shareMains("mine-2", scene), undefined);
  assert.equal(named.componentStanding(outer, other, "mine-2").update, false, "only its main's scene changes it");
  assert.equal(named.shareMains("mine-1", scene), undefined);
  assert.deepEqual(radius(other), [7, 7]);
  assert.equal(named.componentStanding(outer, other, "mine-2").update, true);
  assert.deepEqual(radius(named.updateComponent(outer, other, "mine-2")), [9, 9]);
  // Taken out of the library, what it alone used goes too, and scenes have theirs.
  assert.equal(deletePart(outer), undefined);
  assert.ok(!Object.hasOwn(ownParts(), inner));
  assert.deepEqual(radius(other), [7, 7]);
});

test("a component of the library's that only has the same key is not written over", () => {
  const scene = { ...old("part-1"), components: { "part-1": { group: "component", label: "Mine", about: "", makes: petal(3), racks: {} } } } as unknown as SceneDefinition;
  const was = ownParts()["part-1"];
  const done = named.publishComponent("part-1", scene, "mine-1");
  assert.ok("scene" in done && done.key !== "part-1");
  assert.equal(ownParts()["part-1"], was);
  assert.equal(ownParts()[done.key!]!.label, "Mine");
  assert.deepEqual(radius(done.scene), [3]);
  assert.equal(deletePart(done.key!), undefined);
});

test("a formula is published with those it calls, copied where it is used, and updated only when asked", () => {
  const scene = { ...old("part-1"), formulas: { late: { params: [], body: "early() + 1" }, early: { params: [], body: "tap.ago" } } } as unknown as SceneDefinition;
  const done = named.publishFormula("late", scene);
  assert.ok("scene" in done);
  assert.deepEqual(Object.keys(libraryFormulas()).sort(), ["early", "late"]);
  const using = (body: string) => ({ ...old("x"), entities: { canvas: { ...old("x").entities.canvas, definition: { ...old("x").entities.canvas.definition, arrangements: { g: { count: 2, steps: [{ set: { x: body } }], each: { p: { kind: "disc" } } } } } } } }) as unknown as SceneDefinition;
  const other = named.withCopies(using("late() * i"));
  assert.deepEqual(Object.keys(other.formulas!).sort(), ["early", "late"]);
  createScene(structuredClone(other), LIBRARY);
  const again = named.publishFormula("early", { ...done.scene, formulas: { ...done.scene.formulas, early: { ...done.scene.formulas!.early!, body: "tap.ago * 2" } } });
  assert.ok("scene" in again);
  assert.equal(named.formulaStanding("late", other).update, true);
  assert.equal(withOwn("late()", other.formulas), withOwn("late()", scene.formulas));
  assert.match(withOwn("late()", named.updateFormula("late", other).formulas), /\* 2/);
  assert.match(JSON.stringify(named.publishFormula("early", { ...scene, formulas: { early: { params: [], body: "3" } } })), /another early/);
  assert.equal(named.unpublishFormula("early"), "used in late");
  assert.deepEqual([named.unpublishFormula("late"), named.unpublishFormula("early")], [undefined, undefined]);
  assert.deepEqual(Object.keys(named.withCopies(using("i")).formulas ?? {}), []);
});

test("a component edited on its own page is kept in its scene, with the scene's formulas", () => {
  const name = partName("mine-1", "part-1");
  assert.deepEqual(partAt(name), { host: "mine-1", key: "part-1" });
  const host = mineScenes()["mine-1"]!.scene;
  saveMine("mine-1", { ...host, formulas: { gap: { params: [], body: "4" } }, components: { "part-1": { ...host.components!["part-1"]!, functions: { own: { params: [], body: "2" } } } } });
  const { components, formulas } = mineScenes()["mine-1"]!.scene;
  const page = partScene({ label: "", racks: {}, makes: petal("gap() + own()") as never, functions: components!["part-1"]!.functions! }, { components: components!, formulas: formulas! });
  editedNames(page);
  assert.deepEqual(radius(page), [6]);
  assert.equal(savePart(name, { ...page, formulas: { ...page.formulas, more: { params: [], body: "1" } } }, LIBRARY), undefined);
  const now = mineScenes()["mine-1"]!.scene;
  assert.deepEqual([Object.keys(now.formulas!), now.components!["part-1"]!.functions], [["gap", "more"], { own: { params: [], body: "2" } }]);
  editedNames(now);
  assert.deepEqual(radius(now), [6]);
  assert.deepEqual(named.formulaUsers("gap", now, "A"), ["Petal"]);
});

test("a component's main is in one scene: gone, it is the library's", () => {
  const { key, components } = named.addedComponent({}, { makes: petal(5) as never, racks: {} }, "Lamp");
  const home = { ...old(key), components } as unknown as SceneDefinition;
  saveMine("mine-8", home);
  assert.deepEqual(named.componentStanding(key, home, "mine-8"), { main: true, library: false, update: false });
  const done = named.publishComponent(key, home, "mine-8");
  assert.ok("scene" in done && done.key === key);
  const other = named.withCopies(old(key) as unknown as SceneDefinition);
  assert.deepEqual([named.mainAt(key, home, "mine-8"), named.mainAt(key, other, "mine-2")], [{ scene: "mine-8" }, { scene: "mine-8" }]);
  // Its scene made again is one with a main of its own.
  assert.deepEqual(named.componentStanding(key, home, "mine-9"), { main: true, library: false, update: false });
  deleteMine("mine-8");
  assert.deepEqual(named.mainAt(key, other, "mine-2"), {});
  assert.equal(deletePart(key), undefined);
  assert.deepEqual(named.mainAt(key, other, "mine-2"), { scene: "mine-2" }, "in no library either, a copy is all there is of it");
});

const early = { shape: "direction", meaning: "how far from its step", label: "off its step", beat: { tells: "off", of: "clap" } } as const;
const clap = { shape: "moment", label: "clap" } as const;
/** A petal moved by `input`, as a component. */
const moved = (input: string) => ({ makes: petal(5) as never, racks: { beats: { behaviour: "pulse", on: `${SELF} › p (each)`, in: { beat: input }, moves: [{ to: `${SELF} › p (each).radius`, scale: 20 }] } } }) as never;
const inputsOf = (scene: SceneDefinition) => Object.keys(scene.inputs ?? {}).filter((input) => !Object.hasOwn(DEFAULT_INPUTS, input)).sort();

test("a component brings the inputs it reads, and what those are told of, into a scene that lacks them", () => {
  const { key, components } = named.addedComponent({}, moved("offStep"), "Early");
  const home = { ...old(key), inputs: { ...DEFAULT_INPUTS, offStep: early, clap, spare: clap }, components } as unknown as SceneDefinition;
  assert.ok("scene" in named.publishComponent(key, home, "mine-8"));
  assert.deepEqual(Object.keys(ownParts()[key]!.inputs!).sort(), ["clap", "offStep"], "not one it does not read, nor those every scene has");
  const other = named.withCopies({ ...old(key), inputs: DEFAULT_INPUTS } as unknown as SceneDefinition);
  assert.deepEqual(inputsOf(other), ["clap", "offStep"]);
  assert.equal(named.componentStanding(key, other, "mine-9").update, false);
  assert.equal(named.withCopies(other), other);
  // An input the scene has by that name is the scene's.
  const its = { ...early, label: "mine" };
  assert.equal(named.withCopies({ ...old(key), inputs: { ...DEFAULT_INPUTS, offStep: its } } as unknown as SceneDefinition).inputs!.offStep, its);
  // By itself, and held by another.
  assert.deepEqual(inputsOf(partScene(ownParts()[key]!)), ["clap", "offStep"]);
  assert.deepEqual(inputsOf(partScene({ label: "", racks: {}, makes: { count: 1, each: { h: { use: key } } } as never })), ["clap", "offStep"]);
  // One read since its main was put in the library comes with the update.
  const next = { ...home, components: { [key]: { ...home.components![key]!, ...(moved("spare") as object) } } } as unknown as SceneDefinition;
  assert.equal(named.shareMains("mine-8", next), undefined);
  assert.deepEqual(Object.keys(ownParts()[key]!.inputs!), ["spare"]);
  assert.deepEqual(inputsOf(other), ["clap", "offStep"], "never by itself");
  assert.deepEqual(inputsOf(named.updateComponent(key, other, "mine-9")), ["clap", "offStep", "spare"]);
  // Changed on a page of its own in the library, it keeps them.
  assert.equal(savePart(key, partScene(ownParts()[key]!), LIBRARY), undefined);
  assert.deepEqual(Object.keys(ownParts()[key]!.inputs!), ["spare"]);
  assert.equal(deletePart(key), undefined);
});

test("a component kept when every scene was given a tap in time answers one still, in a new scene", () => {
  const all = ownParts();
  assert.equal(keepParts({ ...all, "part-77": { label: "Kept", listed: true, ...(moved("inTime") as object) } as never }), undefined);
  const scene = named.withCopies({ ...old("part-77"), inputs: DEFAULT_INPUTS } as unknown as SceneDefinition);
  assert.deepEqual(inputsOf(scene), ["inTime"]);
  const world = createScene(structuredClone(scene), LIBRARY);
  const { state } = world.entities.canvas!;
  const at = () => Object.entries(state.values).find(([name]) => /p\.radius$/.test(name))![1];
  let most = 0;
  for (let i = 0; i < 180; i++) {
    stepScene(world, i === 119 ? [{ input: "hit", value: 1, to: ["canvas"] }] : [], 1 / 120);
    if (i < 119) assert.equal(at(), 5);
    most = Math.max(most, at());
  }
  assert.ok(most > 10, `it went to ${most}`);
  assert.equal(deletePart("part-77"), undefined);
});
