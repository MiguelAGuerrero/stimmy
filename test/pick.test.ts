// Pick (web/ui/pick.ts): which components a touch finds, and in what order.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spotsAt, type Spot } from "../web/ui/pick.ts";

const spot = (component: string, reach: number, x = 0, y = 0): Spot => ({ entity: "circle", component, label: "circle", kind: "disc", x, y, reach });

test("a touch finds every component it lands on, nearest edge first", () => {
  const spots = [spot("disc", 80), spot("glow", 0), spot("halo", 104), spot("small", 25, 200, 0)];
  // On the halo's edge, past the disc's: the halo alone.
  assert.deepEqual(spotsAt(100, 0, spots).map((s) => s.component), ["halo"]);
  // Just past the disc's edge, within a finger: both, the nearer edge (the disc's) first.
  assert.deepEqual(spotsAt(91, 0, spots).map((s) => s.component), ["disc", "halo"]);
  // Inside the disc, near its middle: the disc first.
  assert.deepEqual(spotsAt(5, 0, spots).map((s) => s.component), ["disc", "halo"]);
  // A component with no reach (a glow's own, a voice) is never found.
  assert.ok(!spotsAt(0, 0, spots).some((s) => s.component === "glow"));
  // Outside everything but a finger's width from the small circle's edge.
  assert.deepEqual(spotsAt(200 + 25 + 10, 0, spots).map((s) => s.component), ["small"]);
  assert.deepEqual(spotsAt(400, 400, spots), []);
});

test("a component is found once, at its nearest: a table's copies all touch their group's path", () => {
  const copies = [spot("flower (path)", 10, 0, 0), spot("flower (path)", 10, 6, 0), spot("disc", 30), spot("flower (path)", 10, -4, 0)];
  assert.deepEqual(spotsAt(2, 0, copies).map((s) => s.component), ["flower (path)", "disc"]);
  const other = { ...spot("flower (path)", 10, 0, 0), entity: "other" };
  assert.equal(spotsAt(2, 0, [...copies, other]).length, 3, "another entity's component of the same name is its own");
});
