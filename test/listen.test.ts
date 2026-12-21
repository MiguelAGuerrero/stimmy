import { test } from "node:test";
import assert from "node:assert/strict";
import type { Act } from "../web/acts.ts";
import { canKeep, FASTEST, FULL_WITHIN, hear, keep, levelAt, LISTEN_SPAN, loopOf, periodFor, phraseOf, phraseStart, ontoBeat, pulseOf, QUIETEST, retime, SLOWEST, startListening } from "../web/sources/listen.ts";
import { alignAdaptive, toleranceAt } from "../web/sources/tempo.ts";
import { advance, play } from "../web/sources/loop.ts";

const tap = (down: boolean, owner = "pointer 1"): Act => ({ target: { entity: "circle", input: "hit" }, down, owner });
/** Taps at each beat given, each let go a tenth of a beat later. */
const taps = (listening: ReturnType<typeof startListening>, beats: number[]) => {
  for (const b of beats) {
    hear(listening, tap(true), b);
    hear(listening, tap(false), b + 0.1);
  }
};

test("listening keeps what the person did, never a loop's acts or an effect's, and forgets past its span", () => {
  const listening = startListening();
  hear(listening, tap(true, "loop 1 pointer 1"), 0);
  hear(listening, { ...tap(true), effect: true }, 0);
  assert.equal(listening.acts.length, 0);
  assert.equal(canKeep(listening, 0), false);
  taps(listening, [1]);
  taps(listening, [1 + LISTEN_SPAN + 1]);
  assert.deepEqual(listening.acts.map((it) => it.at), [LISTEN_SPAN + 2, LISTEN_SPAN + 2.1]);
});

test("the phrase begins after the last silence of two beats or more", () => {
  const listening = startListening();
  taps(listening, [0, 1, 5, 6, 7]);
  assert.equal(phraseStart(listening, 7.5), 5);
});

test("Keep in time ends the loop there; kept late, it ends one pulse after the last start; what was kept is forgotten", () => {
  const inTime = startListening();
  taps(inTime, [0, 1, 2, 3]);
  const loop = keep(inTime, 4)!;
  assert.equal(loop.length, 4);
  assert.deepEqual(loop.acts.filter((a) => a.down).map((a) => a.at), [0, 1, 2, 3]);
  assert.equal(inTime.acts.length, 0);
  assert.equal(keep(inTime, 4), undefined);

  const late = startListening();
  taps(late, [0, 1, 2, 3]);
  // Pressed a while after the phrase: its silence is not kept.
  assert.equal(keep(late, 6.5)!.length, 4);

  const one = startListening();
  taps(one, [2]);
  // One start: its pulse is a beat, so pressed at once it still loops a beat.
  assert.equal(keep(one, 2.3)!.length, 1);
});

test("an orb plays full in the middle, quieter towards the edge, and never quieter than the quietest", () => {
  assert.equal(levelAt(0), 1);
  assert.equal(levelAt(FULL_WITHIN), 1);
  assert.ok(levelAt(0.7) < 1 && levelAt(0.7) > QUIETEST);
  assert.ok(Math.abs(levelAt(1) - QUIETEST) < 1e-9);
  assert.ok(Math.abs(levelAt(3) - QUIETEST) < 1e-9);
});

test("a loop's gain makes its starts weaker, and never fades it out", () => {
  const listening = startListening();
  taps(listening, [0, 1]);
  const playing = play(keep(listening, 2)!, 1, 0);
  playing.gain = 0.5;
  const starts = [...advance(playing, 1.99), ...advance(playing, 1.99), ...advance(playing, 1.99)].filter((a) => a.down);
  assert.ok(starts.length >= 4);
  assert.ok(starts.every((a) => a.value === 0.5));
  assert.equal(playing.faded, false);
});

test("rehearsing: the phrase is read without being forgotten, and its handles cut where the loop starts and ends", () => {
  const listening = startListening();
  taps(listening, [0, 1, 2, 3]);
  const phrase = phraseOf(listening, 4)!;
  assert.equal(listening.acts.length, 8);
  assert.deepEqual([phrase.from, phrase.end], [0, 4]);
  // The start moved past the first tap: the loop begins at the second, never with silence.
  const later = loopOf(phrase, 0.5, 4)!;
  assert.deepEqual(later.acts.filter((a) => a.down).map((a) => a.at), [0, 1, 2]);
  assert.equal(later.length, 3);
  // The end moved in: the last tap is left out.
  assert.deepEqual(loopOf(phrase, 0, 3)!.acts.filter((a) => a.down).length, 3);
  // No start between the handles: nothing.
  assert.equal(loopOf(phrase, 3.5, 4), undefined);
});

test("the first loop follows the phrase's pulse: played off the app's beat, it loops with no gap and no overlap (the owner's report)", () => {
  const listening = startListening();
  const pad = (b: number) => hear(listening, { target: { source: "sound:x" }, down: true, owner: "pad" }, b);
  // Four pads a third of a beat apart at a beat a second: the grid alone made one beat, the fourth on the first.
  for (const b of [10, 10.33, 10.66, 10.99]) pad(b);
  const now = 11.4;
  const pulse = pulseOf(phraseOf(listening, now)!)!;
  assert.ok(Math.abs(pulse - 0.33) < 1e-9);
  const period = periodFor(pulse, 1);
  assert.ok(60 / period >= SLOWEST && 60 / period <= FASTEST);
  // Re-timed to the new beat, and moved so the phrase begins on one.
  retime(listening, now, period / 1);
  retime(listening, now, 1, ontoBeat(phraseOf(listening, now)!.from));
  const phrase = phraseOf(listening, now)!;
  const loop = loopOf(phrase, phrase.from, phrase.end, { place: (t, v) => alignAdaptive(t, v, toleranceAt(period)), beat: 1 })!;
  const starts = loop.acts.filter((a) => a.down).map((a) => +a.at.toFixed(3));
  // Each pulse half a beat: four of them, two whole beats, each start in its own place.
  assert.equal(loop.length, 2);
  assert.deepEqual(starts, [0, 0.5, 1, 1.5]);
});
