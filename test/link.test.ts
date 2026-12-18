import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, type Patch } from "../src/core/index.ts";

const oculus: Patch = {
  properties: { radius: { rest: 1 }, glow: { rest: 0 } },
  links: [
    { from: "loudness", to: "radius", scale: 0.5 },
    { from: "loudness", to: "glow", scale: 1 },
    { from: "charge", to: "radius", scale: -0.25 },
  ],
};

test("a property with nothing acting on it sits at rest", () => {
  assert.deepEqual(resolve(oculus, {}), { radius: 1, glow: 0 });
});

test("an input moves a property by its value times the link's scale", () => {
  assert.deepEqual(resolve(oculus, { loudness: 0.5 }), { radius: 1.25, glow: 0.5 });
});

test("one input can drive several properties", () => {
  const values = resolve(oculus, { loudness: 1 });
  assert.equal(values.radius, 1.5);
  assert.equal(values.glow, 1);
});

test("several inputs on one property add up, and a negative scale opposes", () => {
  assert.equal(resolve(oculus, { loudness: 1, charge: 1 }).radius, 1.25);
});

test("the same inputs always give the same values", () => {
  const inputs = { loudness: 0.3, charge: 0.7 };
  assert.deepEqual(resolve(oculus, inputs), resolve(oculus, inputs));
});

test("a link to a property that does not exist is an error", () => {
  const broken: Patch = { properties: {}, links: [{ from: "a", to: "missing", scale: 1 }] };
  assert.throws(() => resolve(broken, { a: 1 }), /unknown property "missing"/);
});

const ranged: Patch = {
  properties: {
    radius: { rest: 1, range: { min: 0.25, max: 2 } },
    free: { rest: 0 },
  },
  links: [
    { from: "up", to: "radius", scale: 1 },
    { from: "down", to: "radius", scale: -1 },
    { from: "up", to: "free", scale: 1 },
  ],
};

test("a value inside the range is left alone", () => {
  assert.equal(resolve(ranged, { up: 0.5 }).radius, 1.5);
});

test("a total above the range is held at its max, below at its min", () => {
  assert.equal(resolve(ranged, { up: 5 }).radius, 2);
  assert.equal(resolve(ranged, { down: 5 }).radius, 0.25);
});

test("the range is applied after summing, so opposing inputs cancel first", () => {
  assert.equal(resolve(ranged, { up: 5, down: 4.5 }).radius, 1.5);
});

test("a property with no range is unlimited", () => {
  assert.equal(resolve(ranged, { up: 5 }).free, 5);
});

test("a rest value outside the range is held inside it", () => {
  const patch: Patch = { properties: { p: { rest: 9, range: { min: 0, max: 1 } } }, links: [] };
  assert.equal(resolve(patch, {}).p, 1);
});

test("a range with min above max throws", () => {
  const patch: Patch = { properties: { p: { rest: 0, range: { min: 1, max: 0 } } }, links: [] };
  assert.throws(() => resolve(patch, {}), /min is above its max/);
});
