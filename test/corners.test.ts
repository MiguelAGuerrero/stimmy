// The free polygon (src/library/corners.ts): even until a corner is moved,
// and drawn from corners kept in a buffer of their own.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { cornerAt, cornerCount, CORNERS_LEAST, CORNERS_MOST, cornersTo, evenCorner, LIBRARY, SIDE_CURVES, sideOf, sideOffset, sideReach } from "../src/library/index.ts";
import { arrange, createScene, stepScene, type EntityDefinition } from "../src/scene/index.ts";
import { drawScene } from "../web/render/draw.ts";
import { CORNER_ROW, packFrame, ROW, SHAPES } from "../web/render/shapes.ts";
import { fitted } from "../web/ui/compose.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

const near = (a: number, b: number, what = "") => assert.ok(Math.abs(a - b) < 1e-3, `${what} ${a}, not ${b}`);
const STILL = Object.fromEntries(Array.from({ length: CORNERS_MOST }, (_, k) => [[`x${k + 1}`, 0], [`y${k + 1}`, 0], [`bend${k + 1}`, 0], [`curve${k + 1}`, 0]]).flat().concat([["bend", 0.5], ["curve", 0]]));
const LOOK = { "fill.l": 0.5, "fill.c": 0.1, "fill.h": 0, alpha: 1 };

test("an even shape's corners are all as far out, and it sits on a flat side, whatever its count", () => {
  for (let count = CORNERS_LEAST; count <= CORNERS_MOST; count++) {
    const all = Array.from({ length: count }, (_, k) => evenCorner(count, k + 1));
    for (const at of all) near(Math.hypot(at.x, at.y), 1);
    near(all[0]!.y, all[count - 1]!.y, `${count} corners: its foot`);
    assert.ok(all[0]!.y > 0 && all[0]!.x < 0, "from the lower left");
    assert.ok(all.every((at) => at.y <= all[0]!.y + 1e-9), "nothing is lower");
  }
  assert.deepEqual([cornerCount(1), cornerCount(4.4), cornerCount(20)], [3, 4, 8]);
});

test("corners put at places are found there", () => {
  const places = [{ x: -1, y: 0.5 }, { x: 0, y: -1 }, { x: 1.2, y: 0.5 }, { x: 0, y: 0.1 }];
  const set = cornersTo(places);
  assert.equal(set.corners, 4);
  places.forEach((place, k) => {
    const at = cornerAt(4, k + 1, set[`x${k + 1}`]!, set[`y${k + 1}`]!);
    near(at.x, place.x);
    near(at.y, place.y);
  });
});

test("its corners are written sized, stretched and y up, its turn left to the row's frame, those it lacks repeating the last, and its square holds one dragged far out", () => {
  const out = new Float32Array(CORNER_ROW);
  const values = { ...LOOK, ...STILL, radius: 10, corners: 4, stretch: 2, angle: 90 };
  SHAPES.free!.corners!(values, out, 0);
  const s = 10 * Math.SQRT1_2;
  // The lower left, twice as far across.
  near(out[0]!, -2 * s);
  near(out[1]!, -s);
  for (let k = 4; k < CORNERS_MOST; k++) assert.deepEqual([out[k * 2], out[k * 2 + 1]], [out[6], out[7]]);
  const row = new Float32Array(ROW);
  SHAPES.free!.pack({ ...values, x2: -2 }, 0, 0, row, 0);
  packFrame(values, row, 0);
  near(row[2]!, 10 * Math.hypot(2 * (Math.SQRT1_2 + 2), Math.SQRT1_2) + 2);
});

const entity = (kinds: string[]): EntityDefinition => ({
  components: Object.fromEntries(kinds.map((kind, k) => [`c${k}`, { kind }])),
  properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} },
});
const world = (kinds: string[]) => createScene({ inputs: DEFAULT_INPUTS, entities: { a: { definition: entity(kinds), racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);

test("only a scene with a free polygon keeps corners, each in its row's place", () => {
  const stage = new THREE.Scene();
  const drawing = drawScene(stage);
  const corners = () => (stage.children[0] as THREE.Mesh).geometry.getAttribute("shapeCorners0") as THREE.InterleavedBufferAttribute | undefined;
  drawing.sync(world(["disc", "polygon"]));
  assert.equal(corners(), undefined);
  drawing.sync(world(["disc", "free"]));
  assert.equal(drawing.count, 2);
  const data = corners()!.data.array;
  assert.ok(data.slice(0, CORNER_ROW).every((v) => v === 0), "the disc has none");
  near(data[CORNER_ROW]!, 40 * evenCorner(5, 1).x);
  drawing.sync(world(["disc"]));
  assert.equal(corners(), undefined, "gone with the last of them");
  assert.equal(stage.children.length, 1);
});

test("a line and every straight shape fill a path, sized to it, and take a link on a property of theirs", () => {
  for (const [use, kind, size] of [["straight line", "line", "length"], ["triangle", "free", "radius"], ["box", "free", "radius"], ["square", "free", "radius"], ["rectangle", "free", "radius"], ["polygon", "free", "radius"], ["sharp star", "polygon", "radius"], ["solid ring", "disc", "radius"]] as const) {
    const held = fitted({ use }, 20, LIBRARY);
    const made = Object.values(arrange("g", { count: 5, steps: [{ use: "ring" }], each: { it: held } }, LIBRARY)).filter((c) => c.kind === kind);
    assert.equal(made.length, 5, use);
    for (const copy of made) assert.equal(copy.properties![size]!.rest, 7, `${use}: sized to its room`);
  }
  // A corner linked on every copy: a tap moves it.
  const definition: EntityDefinition = {
    ...entity([]),
    arrangements: { g: { count: 3, steps: [{ use: "ring" }], each: { it: { use: "triangle" } } } },
    racks: { move: { behaviour: "pulse", in: { beat: "hit" }, on: "g › it (each)", moves: [{ to: "g › it (each).y2", scale: -1 }] } },
  };
  const scene = createScene({ inputs: DEFAULT_INPUTS, entities: { a: { definition, racks: ["move"], position: { x: 0, y: 0 } } } }, LIBRARY);
  const drawing = drawScene(new THREE.Scene());
  drawing.sync(scene);
  const before = drawing.lit.top;
  for (let k = 0; k < 20; k++) stepScene(scene, k === 0 ? [{ input: "hit", value: 1 }] : [], 1 / 120);
  drawing.sync(scene);
  assert.ok(drawing.lit.top > before + 1, `the top corner went up: ${before} to ${drawing.lit.top}`);
});

test("every curve starts and ends on its corners, and is held within what its shape says it reaches", () => {
  const [a, b] = [{ x: -1, y: 0.4 }, { x: 0.8, y: -0.9 }];
  SIDE_CURVES.forEach((name, curve) => {
    for (const bend of [-1, -0.4, 0, 0.4, 1]) {
      const side = { curve, bend };
      near(sideOffset(side, 0), 0, name);
      near(sideOffset(side, 1), 0, name);
      let most = 0;
      for (let j = 0; j <= 2000; j++) {
        const [t, out] = [j / 2000, sideOffset(side, j / 2000)];
        most = Math.max(most, Math.hypot(a.x + (b.x - a.x) * t + (b.y - a.y) * out, a.y + (b.y - a.y) * t - (b.x - a.x) * out));
      }
      const reach = sideReach(a, b, side);
      assert.ok(reach > most - 0.01 && reach < most * 1.05 + 0.01, `${name} bent ${bend}: ${reach}, for ${most}`);
    }
  });
  near(sideOffset({ curve: SIDE_CURVES.indexOf("round"), bend: 1 }, 0.5), 0.5, "a half circle");
  near(sideOffset({ curve: SIDE_CURVES.indexOf("easeIn"), bend: 1 }, 0.5), 0.125 - 0.5, "behind a steady climb");
});

test("a side follows the shape's curve until it has its own, and is written with the corner it ends at", () => {
  const values = { ...LOOK, ...STILL, radius: 10, corners: 4, curve: 1, bend: 0.25, curve2: 1, curve3: 4, bend4: -2 };
  assert.deepEqual([1, 2, 3, 4].map((n) => sideOf(values, n)), [{ curve: 1, bend: 0.25 }, { curve: 0, bend: 0.25 }, { curve: 3, bend: 0.25 }, { curve: 1, bend: -1 }]);
  const out = new Float32Array(CORNER_ROW);
  SHAPES.free!.corners!(values, out, 0);
  assert.deepEqual([...out.slice(CORNERS_MOST * 2)], [3, 4.25, 0.25, 12.25, 0, 0, 0, 0]);
});
