// Gestures: taps and holds performed on an entity itself, in place of buttons.
//
// A finger that comes down on an entity taps it at once, so the pulse is felt
// with no delay. If the finger is still down after HOLD_AFTER seconds, the tap
// ends and a hold begins, lasting until the finger lifts. So every hold starts
// with a tap, which counts toward the rhythm (the owner's choice, decision 14
// in docs/scene-plan.md). Each finger is separate: one can hold while another
// taps.
//
// Gestures are one means of speaking the vocabulary (web/vocabulary.ts): a
// tap gives the input bound to a tap, and a hold the input bound to a hold,
// until the finger lifts (web/bindings.ts).

import type { Hand } from "./hand.ts";

/** Seconds a finger stays down before its tap becomes a hold. */
export const HOLD_AFTER = 0.25;

export interface GestureOptions {
  /** The entity under a point, in CSS pixels from the element's top left, if any. */
  readonly hit: (x: number, y: number) => string | undefined;
  /** Told the entity a finger came down on, before it is tapped. */
  readonly onTouch?: (entity: string) => void;
  /** The inputs a tap and a hold give (web/bindings.ts). */
  readonly touch: { readonly tap: string; readonly hold: string };
}

/** Turn pointers on `element` into taps and holds of the entity under them. */
export function attachGestures(element: HTMLElement, hand: Hand, options: GestureOptions): void {
  const fingers = new Map<number, { entity: string; timer: ReturnType<typeof setTimeout> }>();
  const owner = (id: number) => `pointer ${id}`;

  element.addEventListener("pointerdown", (event) => {
    const rect = element.getBoundingClientRect();
    const entity = options.hit(event.clientX - rect.left, event.clientY - rect.top);
    // Only the main button, a finger or a pen: a right or middle click is not a tap (28.14).
    if (entity === undefined || event.button !== 0) return;
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    options.onTouch?.(entity);
    const { tap, hold } = options.touch;
    hand.set(entity, tap, owner(event.pointerId), true);
    const timer = setTimeout(() => {
      hand.set(entity, tap, owner(event.pointerId), false);
      hand.set(entity, hold, owner(event.pointerId), true);
    }, HOLD_AFTER * 1000);
    fingers.set(event.pointerId, { entity, timer });
  });

  const lift = (event: PointerEvent) => {
    const finger = fingers.get(event.pointerId);
    if (finger === undefined) return;
    clearTimeout(finger.timer);
    hand.set(finger.entity, options.touch.tap, owner(event.pointerId), false);
    hand.set(finger.entity, options.touch.hold, owner(event.pointerId), false);
    fingers.delete(event.pointerId);
  };
  element.addEventListener("pointerup", lift);
  element.addEventListener("pointercancel", lift);
  // The window losing focus lets go of everything (the hand's releaseAll): a
  // finger's pending hold must not begin afterwards (28.15).
  window.addEventListener("blur", () => {
    for (const finger of fingers.values()) clearTimeout(finger.timer);
    fingers.clear();
  });
  // A long press would otherwise open the browser's menu on some phones.
  element.addEventListener("contextmenu", (event) => event.preventDefault());
}
