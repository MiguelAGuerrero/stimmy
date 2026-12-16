import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, type Patch } from "../src/link.ts";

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
