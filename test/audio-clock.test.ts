// The page's clock told on the audio's (web/audio/clock.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { createAudioClock } from "../web/audio/clock.ts";

test("read in jumps and at uneven moments, it is even", () => {
  const clock = createAudioClock();
  /** The audio is 3 seconds behind the page, and tells its time a block of 10 ms at a time. */
  const audio = (page: number) => Math.floor((page - 3) / 0.01) * 0.01;
  const off: number[] = [];
  for (let k = 0; k < 600; k++) {
    const page = 10 + k / 60 + 0.004 * ((k * 7) % 5) / 5;
    clock.sample(audio(page), page);
    if (k > 60) off.push(clock.at(page)! - (page - 3));
  }
  assert.ok(Math.max(...off) - Math.min(...off) < 0.001, `${Math.min(...off)} to ${Math.max(...off)}`);
});

test("stopped and started again, it is where the audio is", () => {
  const clock = createAudioClock();
  assert.equal(clock.at(1), undefined);
  clock.sample(1, 10);
  clock.sample(1.2, 25);
  assert.ok(Math.abs(clock.at(25)! - 1.2) < 1e-9);
});
