// Layers, opacity and blend modes (docs/layers-plan.md): what is in front of
// what, moved by hand; what is drawn whole and how it is laid on; and scenes
// kept before layers. What the shader makes of a blend is held to REFERENCE in
// a browser, by hand.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { BLENDS, LIBRARY, THROUGH } from "../src/library/index.ts";
import { blendOf, controlName, createScene, expandRepeats, layersOf, pathName, withBlend, withProperty, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { MODES, REFERENCE, type Rgb } from "../web/render/blends.ts";
import { drawScene, isLaid, MOST_READS, type Op } from "../web/render/draw.ts";
import { flatOf, isSimple } from "../web/render/layers.ts";
import { ROW } from "../web/render/shapes.ts";
import { asDrawn, sceneAsDrawn } from "../web/scenes/listed.ts";
import { partFrom } from "../web/parts.ts";
import { pathSplit, wrappedIn } from "../web/ui/compose.ts";
import { restacked, stacked, unlisted } from "../web/ui/stacking.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const entity = (rest: Partial<EntityDefinition>): EntityDefinition => ({ properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, ...rest });
const at = (kind: string, x: number, more: object = {}) => ({ kind, properties: { x: { rest: x }, radius: { rest: 10 } }, ...more });
const FACE = expandRepeats(entity({
  components: { back: at("disc", 0), star: at("polygon", 5, { parent: "back" }), halo: at("ring", 60) },
  arrangements: { petals: { count: 3, steps: [{ use: "ring", knobs: { radius: 40 } }], each: { petal: { use: "petal", knobs: { size: 20 } } } } },
}), LIBRARY);
const again = (definition: EntityDefinition) => expandRepeats(definition, LIBRARY);
const names = (definition: EntityDefinition) => stacked(definition, LIBRARY).map((it) => it.name);

/** What a scene of one entity is drawn as: `undefined` when it is one plain mesh. */
function drawn(definition: EntityDefinition): { ops: readonly Op[] | undefined; count: number; covers: number[] } {
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  const scene: SceneDefinition = { inputs: DEFAULT_INPUTS, entities: { a: { definition, racks: [], position: { x: 0, y: 0 } } } };
  drawing.sync(createScene(scene, LIBRARY));
  const mesh = stage.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh | undefined;
  const data = mesh === undefined ? [] : (mesh.geometry.getAttribute("shapePlace") as THREE.InterleavedBufferAttribute).data.array as Float32Array;
  return { ops: drawing.ops, count: drawing.count, covers: Array.from({ length: drawing.count }, (_, k) => data[k * ROW + 15]!) };
}
const shape = (ops: readonly Op[] | undefined): unknown => ops?.map((op) => (isLaid(op) ? [op.blend, op.opacity, shape(op.ops)] : "mesh"));
const discs = (blend: string | undefined, xs: readonly number[], more: object = {}) =>
  Object.fromEntries(xs.map((x, k) => [`d${k}`, at("disc", x, { ...(blend === undefined ? {} : { blend }), ...more })]));

test("what is listed later is in front, with what is nested in it; the front first in the editor", () => {
  assert.deepEqual(stacked(FACE, LIBRARY).map((it) => [it.name, it.depth, it.whole]), [
    ["petals", 0, ["petals"]], ["halo", 0, ["halo"]], ["star", 1, ["star"]], ["back", 0, ["star", "back"]],
  ]);
});

test("moved in the list, a shape takes what is nested in it along, and what is nested can go behind", () => {
  const forward = restacked(FACE, "back", 0, LIBRARY);
  assert.deepEqual(names(forward), ["star", "back", "petals", "halo"]);
  const behind = restacked(FACE, "star", 3, LIBRARY);
  assert.deepEqual(names(behind), ["petals", "halo", "back", "star"], "behind what it is nested in");
  const back = layersOf(again(behind), LIBRARY)[0]!;
  assert.deepEqual(back.holds.map((held) => held?.component ?? null), ["star", null]);
  assert.deepEqual(names(restacked(FACE, "star", 0, LIBRARY)), names(FACE), "and stays within it");
  assert.deepEqual(unlisted(behind, new Set(["star"])).order, ["back", "halo", "petals"]);
});

test("nothing blended is one plain mesh, an opacity of its own carried by its row", () => {
  assert.equal(drawn(FACE).ops, undefined);
  const faint = drawn(entity({ components: { a: { ...at("disc", 0), properties: { radius: { rest: 10 }, opacity: { rest: 0.25 } } } } }));
  assert.equal(faint.ops, undefined);
  assert.equal(faint.covers[0]! % 2, 0.25);
});

test("a blend is laid on what is beneath; those apart with the same blend at once, those over each other in turn", () => {
  const over = (xs: readonly number[]) => shape(drawn(entity({ components: { back: at("disc", 0), ...discs("multiply", xs) } })).ops);
  assert.deepEqual(over([0]), ["mesh", ["multiply", 1, ["mesh"]]]);
  assert.deepEqual(over([-60, 0, 60]), ["mesh", ["multiply", 1, ["mesh"]]], "apart");
  assert.deepEqual(over([0, 5]), ["mesh", ["multiply", 1, ["mesh"]], ["multiply", 1, ["mesh"]]], "over each other");
  assert.equal(drawn(entity({ components: discs("add", [0, 5]) })).ops, undefined, "adding reads nothing");
});

test("a group is one picture once it is blended or faint, and passes through when told to", () => {
  const petals = pathName("petals");
  const crowded = again({ ...FACE, arrangements: { petals: { ...FACE.arrangements!.petals!, count: 9 } } } as EntityDefinition);
  assert.equal(drawn(crowded).ops, undefined);
  const different = withBlend(crowded, petals, "difference", LIBRARY);
  assert.equal(blendOf(different, petals, LIBRARY), "difference");
  assert.deepEqual(shape(drawn(different).ops), ["mesh", ["difference", 1, ["mesh"]]]);
  const faint = withProperty(crowded, `${petals}.opacity`, { rest: 0.5, range: { min: 0, max: 1 } }, LIBRARY);
  assert.deepEqual(shape(drawn(faint).ops), ["mesh", ["normal", 0.5, ["mesh"]]]);
  assert.equal(drawn(withBlend(faint, petals, THROUGH, LIBRARY)).ops, undefined, "each copy faint on its own");
  assert.equal(blendOf(withBlend(different, petals, undefined, LIBRARY), petals, LIBRARY), undefined);
});

test("what a group holds blends on its own, each copy", () => {
  const held = controlName.each("petals", [], "petal");
  const first = withBlend(FACE, held, "screen", LIBRARY);
  assert.equal(blendOf(first, held, LIBRARY), "screen");
  assert.ok(Object.values(again(first).components!).filter((use) => use.blend === "screen").length >= 3);
});

test("a picture is made only for what needs one: a group that covers whole is drawn straight on, a blend over nothing is itself, one shape is met where it goes", () => {
  const group = (more: object, inside: object) => ({ components: { g: { kind: "pivot", properties: {}, ...more }, ...inside } });
  const only = (definition: object) => {
    const laid = drawn(entity({ ...definition })).ops!.filter(isLaid);
    assert.equal(laid.length, 1);
    return laid[0]!;
  };
  const beam = { d: at("disc", 0, { parent: "g", blend: "screen" }) };
  const kept = only(group({ blend: "normal" }, beam));
  assert.equal(flatOf(kept, false)?.length, 1, "a blend by itself in a group");
  const two = only(group({ blend: "normal" }, { ...beam, e: at("disc", 5, { parent: "g", blend: "screen" }) }));
  assert.equal(flatOf(two, false), undefined, "the second reads the first");
  const faint = only(group({ blend: "normal", properties: { opacity: { rest: 0.5 } } }, { d: at("disc", 0, { parent: "g" }), e: at("disc", 5, { parent: "g" }) }));
  assert.equal(flatOf(faint, false), undefined, "faded as one");
  assert.ok(isSimple(faint), "but one pass makes its picture, so it can share one");
  const [first, second] = drawn(entity({ components: { back: at("disc", 0), ...discs("multiply", [0, 5]) } })).ops!.filter(isLaid);
  assert.ok(first!.sole && second!.sole, "each one shape");
  assert.equal(flatOf(first!, false), undefined);
  assert.equal(flatOf(first!, true)?.length, 1, "over nothing it is itself");
  assert.notEqual(only({ components: { back: at("disc", 0), g: { kind: "pivot", properties: {}, blend: "multiply" }, d: at("disc", 0, { parent: "g" }), e: at("disc", 5, { parent: "g" }) } }).sole, true, "two that overlap are a picture first");
});

test("past the most a frame may read, the rest are laid on as they are, and none is lost", () => {
  const many = drawn(entity({ components: discs("multiply", Array.from({ length: MOST_READS + 10 }, (_, k) => k * 0.1)) }));
  const count = (ops: readonly Op[]): number => ops.reduce((n, op) => n + (isLaid(op) ? Number(op.blend === "multiply") + count(op.ops) : 0), 0);
  assert.equal(count(many.ops!), MOST_READS);
  assert.equal(many.count, MOST_READS + 10);
});

test("every mode has a formula, and the ones people know give what they should", () => {
  assert.deepEqual(Object.keys(REFERENCE).filter((mode) => mode !== "add").sort(), MODES.filter((mode) => mode !== "add").sort());
  assert.equal(Object.keys(BLENDS).length, 18);
  const near = (mode: string, b: Rgb, s: Rgb, want: Rgb) => REFERENCE[mode]!(b, s).forEach((v, k) => assert.ok(Math.abs(v - want[k]!) < 1e-6, `${mode}: ${v} for ${want[k]}`));
  const [grey, white, black]: Rgb[] = [[0.5, 0.5, 0.5], [1, 1, 1], [0, 0, 0]];
  near("multiply", grey!, grey!, [0.25, 0.25, 0.25]);
  near("screen", grey!, grey!, [0.75, 0.75, 0.75]);
  near("difference", [1, 0.2, 0], white!, [0, 0.8, 1]);
  near("exclusion", grey!, white!, grey!);
  near("exclusion", [0.2, 0.4, 0.6], black!, [0.2, 0.4, 0.6]);
  near("luminosity", [1, 0, 0], grey!, [0.5 + 0.7 * 0.5 / 0.7, 0.5 - 0.3 * 0.5 / 0.7, 0.5 - 0.3 * 0.5 / 0.7]);
});

test("a scene kept before layers is opened with the order it was drawn in", () => {
  const old = entity({ components: { shine: at("glow", 0), body: at("disc", 0), hoop: at("ring", 0), top: at("disc", 0, { layer: 9 }) } });
  const now = asDrawn(old);
  assert.deepEqual(names(now), ["top", "shine", "body", "hoop"]);
  assert.ok(Object.values(now.components!).every((use) => !("layer" in use)));
  assert.equal(asDrawn(now), now, "once");
  assert.equal(asDrawn(entity({ components: { hoop: at("ring", 0), body: at("disc", 0) } })).order, undefined, "none to write where the list is it");
  const placed = (definition: EntityDefinition) => ({ definition, racks: [], position: { x: 0, y: 0 } });
  const scene = sceneAsDrawn({ inputs: DEFAULT_INPUTS, entities: { sun: placed(entity({ components: { d: at("glow", 0) } })), hoop: placed(entity({ components: { r: at("ring", 0) } })) } });
  assert.deepEqual(Object.keys(scene.entities), ["hoop", "sun"]);
});

test("saved as a component, groups keep who is in front, and a group's place, blend and opacity stay with what uses it", () => {
  const two = entity({ arrangements: { a: { count: 1, each: { one: { use: "circle" } } }, b: { count: 1, each: { one: { use: "circle" } } } }, order: ["b", "a"] });
  assert.deepEqual(Object.keys(partFrom(two, [], ["a", "b"], LIBRARY).makes.each), ["b", "a"]);
  const inRow = wrappedIn(two, "b", [], "row", LIBRARY);
  assert.deepEqual(inRow.definition.order, [inRow.group, "a"], "and put inside a layout, it is where it was");
  assert.deepEqual(pathSplit({ x: 3, wide: 2, opacity: 0.5, blend: "screen" }), { place: { x: 3, opacity: 0.5, blend: "screen" }, shape: { wide: 2 } });
});

test("a filter laid out in copies is drawn: its path stands for it, and is no filter itself", () => {
  const steps = [{ use: "ring", knobs: { radius: 40 } }];
  const definition = again(entity({ components: { back: at("disc", 0) }, arrangements: { contrast: { count: 12, steps, each: { contrast: { use: "contrast" } } } } }));
  assert.ok(drawn(definition).count > 0);
});
