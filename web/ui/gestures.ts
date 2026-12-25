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
// until the finger lifts (web/bindings.ts). A finger that moves drags as well
// (step 218): the same event a sound's marks give (web/sources/path.ts), with
// where it is on the entity and how fast it goes, until it lifts. Lifted while it
// still goes, it is a flick too (step 473): how fast it went, and which way. A second tap
// where the first was, soon after, is a double tap too (step 475).

import { strengthOf, type Bindings } from "../bindings.ts";
import { FULL_SPEED } from "../sources/path.ts";
import type { Hand, Place, Way } from "./hand.ts";

/** Seconds a finger stays down before its tap becomes a hold. */
export const HOLD_AFTER = 0.25;
/** CSS pixels a finger moves before it drags: less is a tremble. */
export const DRAG_AFTER = 8;
/** The least change of place worth telling, as a share of the way to the edge. */
const PLACE_STEP = 0.01;
/** Seconds of a finger's movement its speed is measured over; still for longer, it has none. */
const SPEED_OVER = 0.08;
/** How fast a finger goes as it lifts, in CSS pixels a second: below the first it is no flick, at the second a full one. The finger's own pace, whatever the size of what it is on. */
export const FLICK_FROM = 300;
export const FULL_FLICK = 2000;

/** Where a touch is: where it landed, and the entity's centre and reach, in CSS pixels. */
export interface TouchGeometry {
  readonly landed: { readonly x: number; readonly y: number };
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
};

/** Every touch property, measured. */
export function measureTouch(touch: TouchGeometry): Record<string, number> {
  return Object.fromEntries(Object.entries(TOUCH_PROPERTIES).map(([name, property]) => [name, property.measure(touch)]));
}

/** What a finger drags over: its middle and how far its edges are from it, in CSS pixels. */
export interface DragFrame {
  readonly x: number;
  readonly y: number;
  readonly across: number;
  readonly up: number;
  /** How many of them a pixel of the scene is, where it is on the scene: then `Way.at` is given. */
  readonly scale?: number;
}

/**
 * One finger's drag, from where it landed (`x`, `y`): `give` is told where it
 * is each time it moves, and once more when it comes to rest, its speed 0.
 * Nothing is given until it has moved DRAG_AFTER. Times are in seconds.
 */
export function startDrag(frame: DragFrame, x: number, y: number, at: number, give: (way: Way) => void) {
  const clamp = (v: number) => Math.min(1, Math.max(-1, v));
  let trail = [{ x, y, at }];
  let last: Way | undefined;
  let rest: ReturnType<typeof setTimeout> | undefined;
  const tell = (way: Way) => give((last = way));
  return {
    move(nowX: number, nowY: number, now: number): void {
      if (last === undefined && Math.hypot(nowX - x, nowY - y) < DRAG_AFTER) return;
      trail = [...trail.filter((p, i) => now - p.at <= SPEED_OVER || i === trail.length - 1), { x: nowX, y: nowY, at: now }];
      const from = trail[0]!;
      const speed = Math.hypot((nowX - from.x) / frame.across, (nowY - from.y) / frame.up) / Math.max(now - from.at, 1 / 60) / FULL_SPEED;
      const way: Way = { across: clamp((nowX - frame.x) / frame.across), up: clamp((frame.y - nowY) / frame.up), speed: Math.min(1, speed), ...(frame.scale === undefined ? {} : { at: { x: (nowX - frame.x) / frame.scale, y: (nowY - frame.y) / frame.scale } }) };
      clearTimeout(rest);
      rest = setTimeout(() => {
        if (last !== undefined && last.speed > 0) tell({ ...last, speed: 0 });
      }, SPEED_OVER * 1000);
      if (last !== undefined && Math.max(Math.abs(way.across - last.across), Math.abs(way.up - last.up), Math.abs(way.speed - last.speed)) < PLACE_STEP && Math.hypot((way.at?.x ?? 0) - (last.at?.x ?? 0), (way.at?.y ?? 0) - (last.at?.y ?? 0)) < 1) return;
      tell(way);
    },
    /** The finger lifted, or was taken away (no time given): nothing more is given. What is said is how it was going, if it was a flick: `speed` how fast, `across` and `up` which way, 1 long together. */
    end(now?: number): Way | undefined {
      clearTimeout(rest);
      if (last === undefined || now === undefined) return undefined;
      const from = trail.find((p) => now - p.at <= SPEED_OVER);
      const to = trail.at(-1)!;
      if (from === undefined || from === to) return undefined;
      const [dx, up] = [to.x - from.x, from.y - to.y];
      const far = Math.hypot(dx, up);
      const speed = far / Math.max(now - from.at, 1 / 60);
      return speed < FLICK_FROM ? undefined : { across: dx / far, up: up / far, speed: Math.min(1, speed / FULL_FLICK) };
    },
  };
}

/** Seconds from one landing to the next that make a double tap, and how far apart in CSS pixels, a thumb's width. */
const TWICE_WITHIN = 0.35;
const TWICE_NEAR = 40;
/**
 * Tells a double tap: `landed` is told each landing, of what it is on and where,
 * and says whether it is the second of two, the first let go of near where it
 * landed. A third begins again. Times are in seconds.
 */
export function createDoubles() {
  let first: { readonly on: string; readonly x: number; readonly y: number; readonly at: number; up: boolean } | undefined;
  const near = (x: number, y: number) => first !== undefined && Math.hypot(x - first.x, y - first.y) <= TWICE_NEAR;
  return {
    landed(on: string, x: number, y: number, at: number): boolean {
      const twice = first?.up === true && first.on === on && at - first.at <= TWICE_WITHIN && near(x, y);
      first = twice ? undefined : { on, x, y, at, up: false };
      return twice;
    },
    lifted(x: number, y: number): void {
      if (first === undefined) return;
      if (near(x, y)) first.up = true;
      else first = undefined;
    },
  };
}

/** Give a double tap, if the hand has one: a moment, over as it begins. */
export function giveDouble(hand: Hand, entity: string, input: string | undefined, owner: string, value: number, place?: Place, at?: number): void {
  if (input === undefined) return;
  hand.set(entity, input, owner, true, value, place, undefined, at);
  hand.set(entity, input, owner, false, undefined, undefined, undefined, at);
}
/** Give a flick, if the hand has one: a moment, over as it begins, as strong as it was fast. */
export function giveFlick(hand: Hand, entity: string, input: string | undefined, owner: string, way: Way | undefined, place?: Place, at?: number): void {
  if (input === undefined || way === undefined) return;
  hand.set(entity, input, owner, true, way.speed, place, way, at);
  hand.set(entity, input, owner, false, undefined, undefined, undefined, at);
}

export interface GestureOptions {
  /** A point of the element, as `hit` and `place` see it: where the view is turned, turned back. */
  readonly point?: (at: { readonly x: number; readonly y: number }) => { x: number; y: number };
  /** The entity under a point, in CSS pixels from the element's top left, if any. */
  readonly hit: (x: number, y: number) => string | undefined;
  /** Where there is none: what follows a finger from anywhere, if anything does. It is dragged, and not tapped or held. */
  readonly beside?: (x: number, y: number) => string | undefined;
  /** Told the entity a finger came down on, before it is tapped. */
  readonly onTouch?: (entity: string) => void;
  /** Where an entity is and how far it reaches, in CSS pixels from the element's top left, and how many of them a pixel of the scene is. */
  readonly place: (entity: string) => { x: number; y: number; reach: number; scale: number };
  /** The inputs a tap, a hold, a drag and a flick give, and how strong a touch is (web/bindings.ts). */
  readonly touch: Bindings["touch"];
}

/** Turn pointers on `element` into taps, holds and drags of the entity under them. */
export function attachGestures(element: HTMLElement, hand: Hand, options: GestureOptions): void {
  interface Finger {
    entity: string;
    /** Where it landed on it. */
    on: Place;
    timer: ReturnType<typeof setTimeout>;
    drag: ReturnType<typeof startDrag>;
  }
  const fingers = new Map<number, Finger>();
  const doubles = createDoubles();
  const owner = (id: number) => `pointer ${id}`;
  const at = (event: PointerEvent) => {
    const rect = element.getBoundingClientRect();
    const there = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    return options.point?.(there) ?? there;
  };

  element.addEventListener("pointerdown", (event) => {
    const landed = at(event);
    const touched = options.hit(landed.x, landed.y);
    const entity = touched ?? options.beside?.(landed.x, landed.y);
    // Only the main button, a finger or a pen: a right or middle click is not a tap (28.14).
    if (entity === undefined || event.button !== 0) return;
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    if (touched !== undefined) options.onTouch?.(entity);
    const { tap, hold, drag } = options.touch;
    const place = options.place(entity);
    const id = event.pointerId;
    const on = { x: (landed.x - place.x) / place.scale, y: (landed.y - place.y) / place.scale };
    const value = strengthOf(options.touch.strength, measureTouch({ landed, entity: place }));
    fingers.set(id, {
      entity,
      on,
      timer: setTimeout(() => {
        if (touched === undefined) return;
        const held = event.timeStamp + HOLD_AFTER * 1000;
        hand.set(entity, tap, owner(id), false, undefined, undefined, undefined, held);
        hand.set(entity, hold, owner(id), true, value, on, undefined, held);
      }, HOLD_AFTER * 1000),
      drag: startDrag({ x: place.x, y: place.y, across: place.reach, up: place.reach, scale: place.scale }, landed.x, landed.y, event.timeStamp / 1000, (way) => {
        if (drag !== undefined) hand.set(entity, drag, owner(id), true, 1, on, way);
      }),
    });
    if (touched === undefined) return;
    hand.set(entity, tap, owner(id), true, value, on, undefined, event.timeStamp);
    // Over the tap, which is given at once and never waits to know.
    if (doubles.landed(entity, landed.x, landed.y, event.timeStamp / 1000)) giveDouble(hand, entity, options.touch.double, owner(id), value, on, event.timeStamp);
  });

  element.addEventListener("pointermove", (event) => {
    const { x, y } = at(event);
    fingers.get(event.pointerId)?.drag.move(x, y, event.timeStamp / 1000);
  });

  const lift = (event: PointerEvent, flicks: boolean) => {
    const finger = fingers.get(event.pointerId);
    if (finger === undefined) return;
    clearTimeout(finger.timer);
    const { x, y } = at(event);
    doubles.lifted(x, y);
    const { tap, hold, drag, flick } = options.touch;
    giveFlick(hand, finger.entity, flick, owner(event.pointerId), finger.drag.end(flicks ? event.timeStamp / 1000 : undefined), finger.on, event.timeStamp);
    for (const input of [tap, hold, drag]) if (input !== undefined) hand.set(finger.entity, input, owner(event.pointerId), false, undefined, undefined, undefined, event.timeStamp);
    fingers.delete(event.pointerId);
  };
  element.addEventListener("pointerup", (event) => lift(event, true));
  element.addEventListener("pointercancel", (event) => lift(event, false));
  // The window losing focus lets go of everything (the hand's releaseAll): a
  // finger's pending hold must not begin afterwards (28.15).
  window.addEventListener("blur", () => {
    for (const finger of fingers.values()) {
      clearTimeout(finger.timer);
      finger.drag.end();
    }
    fingers.clear();
  });
  // A long press would otherwise open the browser's menu on some phones.
  element.addEventListener("contextmenu", (event) => event.preventDefault());
}
