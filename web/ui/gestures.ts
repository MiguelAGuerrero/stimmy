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

import { strengthOf, type Strength } from "../bindings.ts";
import type { Hand, Place } from "./hand.ts";

/** Seconds a finger stays down before its tap becomes a hold. */
export const HOLD_AFTER = 0.25;
/** CSS pixels a finger slides up for its `rise` to reach 1. */
export const RISE_SPAN = 160;
/** The least change of strength worth telling: a finger's tremble is not an act. */
const STRENGTH_STEP = 0.02;

/** Where a touch is: where it landed, where it is now, and the entity's centre and reach, in CSS pixels. */
export interface TouchGeometry {
  readonly landed: { readonly x: number; readonly y: number };
  readonly now: { readonly x: number; readonly y: number };
  readonly entity: { readonly x: number; readonly y: number; readonly reach: number };
}

/**
 * The properties a touch has, each measured from its geometry. A binding's
 * strength names them (web/bindings.ts); none is read anywhere else, so a new
 * one is a new entry here and nothing more.
 */
export const TOUCH_PROPERTIES: Readonly<Record<string, { readonly label: string; readonly measure: (touch: TouchGeometry) => number }>> = {
  /** 1 where it landed on the entity's centre, 0 at its edge. */
  centre: {
    label: "near the centre",
    measure: ({ landed, entity }) => 1 - Math.min(1, Math.hypot(landed.x - entity.x, landed.y - entity.y) / Math.max(1, entity.reach)),
  },
  /** How far it has slid up since it landed: 1 at RISE_SPAN up, −1 at RISE_SPAN down. */
  rise: {
    label: "slid up",
    measure: ({ landed, now }) => Math.max(-1, Math.min(1, (landed.y - now.y) / RISE_SPAN)),
  },
};

/** Every touch property, measured. */
export function measureTouch(touch: TouchGeometry): Record<string, number> {
  return Object.fromEntries(Object.entries(TOUCH_PROPERTIES).map(([name, property]) => [name, property.measure(touch)]));
}

export interface GestureOptions {
  /** The entity under a point, in CSS pixels from the element's top left, if any. */
  readonly hit: (x: number, y: number) => string | undefined;
  /** Told the entity a finger came down on, before it is tapped. */
  readonly onTouch?: (entity: string) => void;
  /** Where an entity is and how far it reaches, in CSS pixels from the element's top left, and how many of them a pixel of the scene is. */
  readonly place: (entity: string) => { x: number; y: number; reach: number; scale: number };
  /** The inputs a tap and a hold give, and how strong a touch is (web/bindings.ts). */
  readonly touch: { readonly tap: string; readonly hold: string; readonly strength?: Strength };
}

/** Turn pointers on `element` into taps and holds of the entity under them. */
export function attachGestures(element: HTMLElement, hand: Hand, options: GestureOptions): void {
  interface Finger {
    entity: string;
    timer: ReturnType<typeof setTimeout>;
    /** The input it gives now: the tap's, then the hold's. */
    input: string;
    landed: { x: number; y: number };
    place: { x: number; y: number; reach: number };
    /** Where it landed, from the entity's middle: what a group's who and order read (src/scene/reach.ts). */
    on: Place;
    /** The strength last given. */
    value: number;
  }
  const fingers = new Map<number, Finger>();
  const owner = (id: number) => `pointer ${id}`;
  const at = (event: PointerEvent) => {
    const rect = element.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const strength = (finger: Pick<Finger, "landed" | "place">, now: { x: number; y: number }) =>
    strengthOf(options.touch.strength, measureTouch({ landed: finger.landed, now, entity: finger.place }));

  element.addEventListener("pointerdown", (event) => {
    const landed = at(event);
    const entity = options.hit(landed.x, landed.y);
    // Only the main button, a finger or a pen: a right or middle click is not a tap (28.14).
    if (entity === undefined || event.button !== 0) return;
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    options.onTouch?.(entity);
    const { tap, hold } = options.touch;
    const place = options.place(entity);
    const id = event.pointerId;
    const on = { x: (landed.x - place.x) / place.scale, y: (landed.y - place.y) / place.scale };
    const finger: Finger = { entity, input: tap, landed, place, on, value: strength({ landed, place }, landed), timer: setTimeout(() => {
      hand.set(entity, tap, owner(id), false);
      finger.input = hold;
      hand.set(entity, hold, owner(id), true, finger.value, on);
    }, HOLD_AFTER * 1000) };
    hand.set(entity, tap, owner(id), true, finger.value, on);
    fingers.set(id, finger);
  });

  // A finger that moves changes its strength: what it holds is given again at the new value.
  element.addEventListener("pointermove", (event) => {
    const finger = fingers.get(event.pointerId);
    if (finger === undefined) return;
    const value = strength(finger, at(event));
    if (Math.abs(value - finger.value) < STRENGTH_STEP) return;
    finger.value = value;
    hand.set(finger.entity, finger.input, owner(event.pointerId), true, value, finger.on);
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
