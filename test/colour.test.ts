import { test } from "node:test";
import assert from "node:assert/strict";
import { colourChange, hexToOklch, hueTowards, oklchToLinear } from "../web/render/colour.ts";

const close = (actual: number[], expected: number[], tolerance = 1e-3) =>
  actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]!) < tolerance, `${actual} is not ${expected}`));

test("named colours round-trip through OKLCH", () => {
  close(oklchToLinear(hexToOklch("#ff0000")), [1, 0, 0]);
  close(oklchToLinear(hexToOklch("#ffffff")), [1, 1, 1]);
  const red = hexToOklch("#ff0000");
  close([red.l, red.c, red.h], [0.628, 0.258, 29.23], 1e-2);
});

test("the page's resting blue is the blue it used before", () => {
  close(oklchToLinear({ l: 0.812, c: 0.086, h: 258.2 }), [0.35, 0.55, 0.95], 5e-3);
});

test("hue turns the short way round", () => {
  assert.equal(hueTowards(350, 10), 20);
  assert.equal(hueTowards(10, 350), -20);
  close([hueTowards(258.2, 29.23)], [131.03]);
  close([colourChange({ l: 0.5, c: 0.1, h: 300 }, { l: 0.6, c: 0.2, h: 20 }).h], [80]);
});

test("a hue past 360 reads around the circle", () => {
  close(oklchToLinear({ l: 0.628, c: 0.258, h: 389.23 }), oklchToLinear({ l: 0.628, c: 0.258, h: 29.23 }));
});

test("a colour too vivid for the screen loses chroma, not lightness or hue", () => {
  const rgb = oklchToLinear({ l: 0.7, c: 0.37, h: 150 });
  assert.ok(rgb.every((v) => v >= 0 && v <= 1));
  const back = hexToOklch("#" + rgb.map((v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, "0")).join(""));
  close([back.l], [0.7], 1e-2);
  close([back.h], [150], 1);
  assert.ok(back.c < 0.37);
});
