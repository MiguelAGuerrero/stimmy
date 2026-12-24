// Paths as plain curves: a line first, what goes along it only when asked (docs/implementation-steps.md, step 416).

import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY } from "../src/library/index.ts";
import { copyCentres, expandRepeats, guideOf, isCurve, linedBy, slotsOf, type Arrangement, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";
import { clearedCurve, curveOf, heldLabel, pathsIn, spreadsIn } from "../web/ui/compose.ts";
import { hasPoints, pointsOf, relaid, withoutPoint, withPoint, withPointAt } from "../web/ui/curve.ts";

const dot = { dot: { kind: "disc", properties: { radius: 4 } } } as unknown as Arrangement["each"];
const line = (root: ArrangementRoot) => guideOf(root, LIBRARY).flat();
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

test("a path is added as its line: drawn, with nothing along it and no slots", () => {
  for (const [name] of pathsIn(LIBRARY)) {
    const root = curveOf(name) as ArrangementRoot;
    assert.equal(isCurve(root, LIBRARY), true, name);
    assert.equal(slotsOf(root, LIBRARY).slots.length, 0, name);
    assert.ok(root.path!.strokeWidth! > 0, name);
    assert.ok(line(root).length > 1, name);
    assert.doesNotMatch(heldLabel(name, root, LIBRARY), /×/);
    assert.equal(isCurve({ ...root, each: dot } as ArrangementRoot, LIBRARY), false, name);
  }
  assert.deepEqual(pathsIn(LIBRARY).map(([name]) => name), ["curve", "ring", "coil", "line", "wave", "rose curve"]);
  assert.deepEqual(spreadsIn(LIBRARY).map(([name]) => name), ["seeds", "grid", "hex", "scatter", "jitter"]);
});

test("its line is the same however many go along it", () => {
  for (const [name] of pathsIn(LIBRARY)) {
    const [one, many] = [1, 40].map((count) => line({ ...curveOf(name), count, each: dot } as ArrangementRoot));
    const ends = (l: typeof one) => [l![0]!, l!.at(-1)!];
    ends(one).forEach((end, k) => assert.ok(near(end, ends(many)[k]!) < 1, name));
  }
});

test("taking everything off a path leaves its line, drawn", () => {
  const off = { ...curveOf("ring"), path: { strokeWidth: 0 }, each: dot } as Arrangement;
  assert.equal(isCurve(clearedCurve(off) as ArrangementRoot, LIBRARY), true);
  assert.ok(clearedCurve(off).path!.strokeWidth! > 0);
  assert.equal(clearedCurve({ ...off, path: { strokeWidth: 2 } }).path!.strokeWidth, 2);
});

test("a free curve goes through its points, and back to the first where its ends meet", () => {
  for (const meets of [0, 1]) for (const bend of [0, 0.5, 1]) {
    const root = { count: 200, steps: [{ use: "curve", knobs: { meets, bend } }], each: dot } as ArrangementRoot;
    const at = copyCentres(root, LIBRARY);
    for (const point of pointsOf(linedBy(root, LIBRARY)!, LIBRARY)) assert.ok(Math.min(...at.map((p) => near(p, point!))) < 4, `meets ${meets}, bend ${bend}`);
    const steps = at.slice(1).map((p, k) => near(p, at[k]!));
    assert.ok(Math.max(...steps) < 3 * (steps.reduce((a, b) => a + b) / steps.length), "no copies far apart");
    assert.equal(near(at[0]!, at.at(-1)!) < 10, meets === 1);
  }
});

test("a point is moved, put in where the line is touched, and taken away", () => {
  const root = curveOf("curve") as ArrangementRoot;
  const use = linedBy(root, LIBRARY)!;
  assert.ok(hasPoints(use, LIBRARY));
  assert.equal(hasPoints({ use: "ring" }, LIBRARY), false);
  assert.deepEqual(pointsOf(withPoint(use, 2, { x: 12.4, y: 900 }), LIBRARY)[1], { x: 12, y: 400 });
  for (const meets of [0, 1]) {
    // A square, which crosses itself nowhere.
    const its = { ...use, knobs: { meets, x1: -100, y1: -100, x2: 100, y2: -100, x3: 100, y3: 100, x4: -100, y4: 100 } };
    const drawn = line(relaid(root, LIBRARY, () => its));
    const points = pointsOf(its, LIBRARY) as { x: number; y: number }[];
    // Touched between each two, it goes between them.
    for (let k = 0; k < points.length - 1 + meets; k++) {
      const [a, b] = [points[k]!, points[(k + 1) % points.length]!];
      const added = withPointAt(its, drawn, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, LIBRARY)!;
      if (k < points.length - 1) assert.equal(added.n, k + 2, `after ${k + 1}, meets ${meets}`);
      assert.equal(pointsOf(added.use, LIBRARY).length, 5);
      assert.deepEqual(pointsOf(withoutPoint(added.use, added.n, LIBRARY), LIBRARY), points);
    }
  }
  let full = use;
  for (let k = 0; k < 4; k++) full = withPointAt(full, line(root), { x: 0, y: 0 }, LIBRARY)!.use;
  assert.equal(withPointAt(full, line(root), { x: 0, y: 0 }, LIBRARY), undefined);
});

test("what is along a path faces the way it goes; along no path, it is left as it was", () => {
  const angles = (place: string) => {
    const made = expandRepeats({ nodes: {}, links: [], components: {}, arrangements: { a: { count: 8, steps: [{ use: place }, { use: "face along" }], each: { it: { kind: "line" } } } } } as unknown as EntityDefinition, LIBRARY);
    return Object.entries(made.components!).filter(([, use]) => use.kind === "line").map(([, use]) => {
      const at = (key: string) => (use.properties?.[key] as { rest: number }).rest;
      return { x: at("x"), y: at("y"), angle: at("angle") };
    });
  };
  for (const { x, y, angle } of angles("ring")) {
    const along = (Math.atan2(y, x) * 180) / Math.PI + 90;
    assert.ok(Math.abs(((angle - along + 540) % 360) - 180) < 1, `${angle} by ${along}`);
  }
  for (const { angle } of angles("line")) assert.ok(Math.abs(angle) < 0.01);
  for (const { angle } of angles("grid")) assert.equal(angle, 0);
});
