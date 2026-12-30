// The library's moving layouts (docs/patterns.md): what each does with what is
// put in it, one inside another, and as it is moved on by hand.

import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY } from "../src/library/index.ts";
import { arrange, slotsOfEntry, type ArrangementRoot, type Made } from "../src/scene/index.ts";

const PATTERNS = ["orbits", "droste", "scroll", "cascade", "mirror", "depth", "strips"];
const dot: Made = { kind: "disc", properties: { radius: 5 } };
const use = (name: string, it: Made, knobs: Record<string, number> = {}): Made => ({ use: name, knobs, fill: name === "depth" ? { far: it, middle: it, close: it } : { it } });
const seen = (root: Made, kind = "disc") => Object.values(arrange("g", root as ArrangementRoot, LIBRARY)).filter((made) => made.kind === kind);

test("each has a slot, filled until something else is put there", () => {
  for (const name of PATTERNS) {
    assert.ok(slotsOfEntry(name, LIBRARY).length > 0, name);
    assert.deepEqual(slotsOfEntry(name, LIBRARY, true), [], `${name}: none bare`);
  }
});

test("any of them goes in any other", () => {
  for (const outer of PATTERNS) for (const inner of PATTERNS) {
    const few = (name: string) => (name === "cascade" ? { columns: 2, rows: 2 } : name === "mirror" || name === "depth" ? {} : { many: 3 }) as Record<string, number>;
    const [one, other]: number[] = [seen(use(outer, dot, few(outer))).length, seen(use(inner, dot, few(inner))).length];
    assert.equal(seen(use(outer, use(inner, dot, few(inner)), few(outer))).length, one! * other!, `${inner} in ${outer}`);
  }
});

test("moved on by a whole one, orbits, a droste and a line going by are as they were", () => {
  const places = (name: string, along: number) => seen(use(name, dot, { many: 4, along })).map(({ properties }) => ["x", "y", "scale"].map((key) => (Math.round((properties?.[key]?.rest ?? 0) * 1000) / 1000 + 0).toString()).join(" "));
  assert.deepEqual(places("orbits", 1), places("orbits", 0));
  assert.deepEqual(places("droste", 1), places("droste", 0));
  assert.deepEqual(places("scroll", 4), places("scroll", 0));
  for (const name of ["orbits", "droste", "scroll"]) assert.notDeepEqual(places(name, 0.3), places(name, 0), name);
});

test("in depth, what is close goes by faster than what is far", () => {
  const across = (side: number) => Object.entries(arrange("g", use("depth", dot, { side }) as ArrangementRoot, LIBRARY)).filter(([, { kind }]) => kind === "disc").map(([, made]) => made.properties?.x?.rest ?? 0);
  const [from, to] = [across(0), across(60)];
  const went = from.map((x, k) => Math.abs(to[k]! - x));
  assert.deepEqual(went.map(Math.round), [20, 30, 60]);
});
