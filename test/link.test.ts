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

// ---------------------------------------------------------------- blend modes (model review, point 8)

test("links blend: adds first, then multiplies, then mixes toward a value", () => {
  const patch: Patch = {
    properties: { size: { rest: 10 } },
    links: [
      { from: "mix", to: "size", scale: 1, blend: "mix", toward: 100 },
      { from: "times", to: "size", scale: 1, blend: "multiply" },
      { from: "plus", to: "size", scale: 2 },
    ],
  };
  assert.equal(resolve(patch, {}).size, 10, "at rest, nothing moves it");
  assert.equal(resolve(patch, { plus: 5 }).size, 20);
  assert.equal(resolve(patch, { plus: 5, times: 1 }).size, 40, "the sum, doubled");
  assert.equal(resolve(patch, { plus: 5, times: -1 }).size, 0);
  assert.equal(resolve(patch, { plus: 5, times: 1, mix: 0.5 }).size, 70, "halfway from 40 to 100");
  assert.equal(resolve(patch, { plus: 5, times: 1, mix: 1 }).size, 100, "all the way, whatever else");
  assert.equal(resolve(patch, { plus: 5, times: 1, mix: 3 }).size, 100, "a mix's amount is held to 0 to 1");
});

test("a mix says what it moves toward, and nothing else does", () => {
  const properties = { size: { rest: 0 } };
  assert.throws(() => resolve({ properties, links: [{ from: "x", to: "size", scale: 1, blend: "mix" }] }, {}), /a mix says what it moves toward/);
  assert.throws(() => resolve({ properties, links: [{ from: "x", to: "size", scale: 1, toward: 3 }] }, {}), /a mix says what it moves toward/);
});
