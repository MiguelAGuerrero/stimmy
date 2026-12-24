// The finger that shows what a scene does before it is touched.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createFirstGesture, momentAt, SHOWN_BY } from "../web/ui/first-gesture.ts";
import { createHand } from "../web/ui/hand.ts";
import { BINDINGS } from "../web/bindings.ts";

const BOTH = { tap: true, hold: true };
const { tap, hold } = BINDINGS.touch;
/** Seconds it is there for, and more. */
const ALL = 11;

function shown(answers = BOTH) {
  const hand = createHand();
  const quiet: boolean[] = [];
  const element = { dataset: {}, style: { setProperty() {} } } as unknown as HTMLElement;
  const finger = createFirstGesture(element, hand, { touch: BINDINGS.touch, hit: () => "it", place: () => ({ x: 0, y: 0, reach: 100, scale: 2 }), aim: () => ({ x: 20, y: 0 }), point: (at) => ({ ...at }), answers: () => answers, calm: () => false, quiet: (now) => quiet.push(now) });
  finger.start();
  /** The taps begun and the frames held over `seconds`. */
  const run = (seconds: number) => {
    let [taps, held, was] = [0, 0, false];
    for (let k = 0; k < seconds * 60; k++) {
      finger.step(1 / 60);
      const now = hand.read("it", tap).length > 0;
      if (now && !was) taps++;
      was = now;
      if (hand.read("it", hold).length > 0) held++;
    }
    return { taps, held: held / 60 };
  };
  return { hand, quiet, element, finger, run };
}

test("it waits, taps twice, holds, once", () => {
  const { run, quiet } = shown();
  assert.deepEqual(run(1.5), { taps: 0, held: 0 });
  const { taps, held } = run(ALL);
  assert.equal(taps, 3, "two taps, and the one a hold begins with");
  assert.ok(held > 2.8 && held < 3.1);
  assert.deepEqual(quiet, [true, false], "unheard while it is shown and as it settles");
  assert.deepEqual(run(ALL * 2), { taps: 0, held: 0 }, "then the scene is left alone");
});

test("a touch ends it at once, whatever it was doing, until it is started again", () => {
  const { run, finger, hand, quiet, element } = shown();
  run(4.5);
  assert.deepEqual(hand.read("it", hold)[0], { owner: SHOWN_BY, value: hand.read("it", hold)[0]!.value, place: { x: 10, y: 0 } });
  finger.stop();
  hand.read("it", hold);
  assert.deepEqual(hand.read("it", hold), []);
  assert.equal(quiet.at(-1), false);
  assert.equal(element.dataset.shown, "false");
  assert.deepEqual(run(ALL), { taps: 0, held: 0 });
  finger.start();
  assert.equal(run(ALL).taps, 3);
});

test("it shows only what does something", () => {
  assert.equal(shown({ tap: true, hold: false }).run(ALL).held, 0);
  assert.equal(shown({ tap: false, hold: true }).run(ALL).taps, 1);
  for (let t = 0; t < ALL; t += 0.1) assert.equal(momentAt(t, { tap: false, hold: false }).shown, false);
});
