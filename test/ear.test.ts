import { test } from "node:test";
import assert from "node:assert/strict";
import { createEar, createListener, type Sounding } from "../web/sources/ear.ts";
import { hash } from "../src/core/index.ts";

const RATE = 16000;
const made = (seconds: number, at: (t: number, n: number) => number) => Float32Array.from({ length: seconds * RATE }, (_, n) => at(n / RATE, n));
const tone = (hertz: number) => made(0.5, (t) => 0.5 * Math.sin(2 * Math.PI * hertz * t));
const heard = (samples: Float32Array, at = 0.2) => createEar(samples, RATE).at(at);

test("the ear: a higher tone is higher, and neither is rough", () => {
  const [low, mid, high] = [90, 500, 3000].map((hertz) => heard(tone(hertz)));
  assert.ok(low!.high < mid!.high - 0.2 && mid!.high < high!.high - 0.2, `${low!.high} ${mid!.high} ${high!.high}`);
  for (const one of [low, mid, high]) assert.ok(one!.rough < 0.15, `${one!.rough}`);
});

test("the ear: noise is rough, and silence is nothing", () => {
  assert.ok(heard(made(0.5, (_, n) => hash(n) - 0.5)).rough > 0.7);
  assert.ok(heard(made(0.5, () => 0)).loud < 0.01);
});

test("the ear: a sound that rises is higher all the way up", () => {
  let phase = 0;
  const ear = createEar(made(3, (t) => 0.5 * Math.sin((phase += (2 * Math.PI * 100 * 40 ** (t / 3)) / RATE))), RATE);
  const highs = [0.3, 0.8, 1.3, 1.8, 2.3, 2.8].map((t) => ear.at(t).high);
  highs.slice(1).forEach((high, k) => assert.ok(high > highs[k]! + 0.05, highs.join(" ")));
});

test("the listener: a landing tells of the sound it is in, two at once one after the other", () => {
  const listen = createListener();
  const pad: Sounding = { lands: 0, loud: 1, high: 0.3, rough: 0 };
  const hat: Sounding = { lands: 0.6, loud: 0.2, high: 1, rough: 0.9 };
  const kick: Sounding = { lands: 0.9, loud: 0.8, high: 0.05, rough: 0.1 };
  assert.equal(listen([pad]).heard.high, 0.3);
  const [one, two, then] = [listen([pad, hat, kick]), listen([pad]), listen([pad])];
  assert.deepEqual([one.lands, one.heard.high, two.lands, two.heard.high, then.lands], [0.9, 0.05, 0.6, 1, 0]);
  assert.equal(listen([]).heard.loud, 0);
});
