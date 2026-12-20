import { test } from "node:test";
import assert from "node:assert/strict";
import { momentary } from "../web/ui/momentary.ts";

// A stand-in button: an EventTarget with the few parts momentary reads.
const fakeButton = () => {
  const target = new EventTarget() as EventTarget & { disabled: boolean; classList: { add(): void; remove(): void } };
  target.disabled = false;
  target.classList = { add() {}, remove() {} };
  return target;
};
const send = (target: EventTarget, type: string, at: number, extra: Record<string, unknown> = {}) => {
  const event = new Event(type);
  Object.defineProperty(event, "timeStamp", { value: at });
  for (const [k, v] of Object.entries({ button: 0, pointerId: 1, detail: 1, ...extra })) Object.defineProperty(event, k, { value: v });
  target.dispatchEvent(event);
};
(globalThis as { window?: unknown }).window ??= { setTimeout: () => 0 };

test("momentary or latched: a quick tap keeps the effect, a hold undoes it on lifting, a key latches", () => {
  const button = fakeButton();
  let on = 0;
  momentary(button as unknown as HTMLButtonElement, () => {
    on++;
    return () => on--;
  }, 300);
  // A quick tap: on at the press, kept; its click does not act again.
  send(button, "pointerdown", 1000);
  assert.equal(on, 1);
  send(button, "pointerup", 1100);
  send(button, "click", 1101);
  assert.equal(on, 1);
  // Held: on while down, back off on lifting.
  send(button, "pointerdown", 3000);
  assert.equal(on, 2);
  send(button, "pointerup", 3500);
  send(button, "click", 3501);
  assert.equal(on, 1);
  // A key's click, with no press: latched.
  send(button, "click", 9000, { detail: 0 });
  assert.equal(on, 2);
});

test("an effect that could not act has nothing to undo", () => {
  const button = fakeButton();
  let tried = 0;
  momentary(button as unknown as HTMLButtonElement, () => (tried++, undefined), 300);
  send(button, "pointerdown", 0);
  assert.doesNotThrow(() => send(button, "pointerup", 1000));
  send(button, "click", 1001);
  assert.equal(tried, 1);
});
