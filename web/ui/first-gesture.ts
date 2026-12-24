// What a scene does, shown before it is touched: a soft finger taps twice and
// holds, and the scene answers as it would to a person, without sound
// (docs/mockups/first-gesture.html). It comes once, in a session's first scene
// (web/session.ts), and goes at the first touch or key.
//
// It plays the hand itself (web/ui/hand.ts), under an owner of its own, and
// not through web/acts.ts: nothing records it as something the person did.

import { strengthOf, type Bindings } from "../bindings.ts";
import { HOLD_AFTER, measureTouch, type GestureOptions } from "./gestures.ts";
import type { Hand } from "./hand.ts";

/** Whose touches these are, in the hand. */
export const SHOWN_BY = "first gesture";
/** Seconds a scene is left as it is before the finger comes, and seconds it is there before it first presses. */
const WAITS = 1.2;
const COMES = 0.4;
/** When it is down in a round, in seconds from its first press. */
const TAPS = [[0, 0.18], [0.75, 0.93]] as const;
const HOLD = [2.1, 5.3] as const;
/** Seconds a ring takes to go out from a tap. */
const RIPPLE = 0.5;
/** Seconds after it lets go in which what the scene still does is not heard either. */
const SETTLES = 2.5;

/** What the thing under it answers: it shows nothing that does nothing. */
export interface Answers {
  readonly tap: boolean;
  readonly hold: boolean;
}

export interface Moment {
  readonly shown: boolean;
  /** Which press it is in the middle of, counted from the first. */
  readonly press?: { readonly number: number; readonly holds: boolean };
  /** How far through its hold it is, 0 to 1. */
  readonly held: number;
  /** How far a tap's ring has gone out, 0 to 1, while one does. */
  readonly ripple?: number;
  /** Whether the scene is doing what it was shown, and is not to be heard. */
  readonly quiet: boolean;
}

const GONE: Moment = { shown: false, held: 0, quiet: false };

/** The finger `t` seconds after the scene was opened. */
export function momentAt(t: number, answers: Answers): Moment {
  const at = t - WAITS - COMES;
  if (!(answers.tap || answers.hold)) return GONE;
  const presses = [...(answers.tap ? TAPS : []), ...(answers.hold ? [HOLD] : [])];
  const [starts, ends] = [presses[0]![0], presses.at(-1)![1]];
  const now = presses.findIndex(([from, to]) => at >= from && at < to);
  const holds = now >= 0 && presses[now] === HOLD;
  const lifted = answers.tap ? TAPS.map(([, to]) => (at - to) / RIPPLE).find((gone) => gone >= 0 && gone < 1) : undefined;
  return {
    shown: at >= starts - COMES && at < ends + 0.5,
    ...(now < 0 ? {} : { press: { number: now, holds } }),
    held: holds ? Math.min(1, (at - HOLD[0]) / (HOLD[1] - HOLD[0] - 0.2)) : 0,
    ...(lifted === undefined ? {} : { ripple: lifted }),
    quiet: at >= starts && at < ends + SETTLES,
  };
}

export interface FirstGestureOptions extends Pick<GestureOptions, "hit" | "place"> {
  readonly touch: Bindings["touch"];
  /** Where to press, in CSS pixels from the canvas's top left, if anything there answers. */
  readonly aim: () => { readonly x: number; readonly y: number } | undefined;
  /** That point, as `hit` and `place` see it. */
  readonly point: (at: { readonly x: number; readonly y: number }) => { x: number; y: number };
  readonly answers: (entity: string) => Answers;
  /** Reduce Motion: nothing grows or shrinks. */
  readonly calm: () => boolean;
  /** Told whether what the scene does now is the finger's doing, not to be heard; `atOnce` where a person's touch ends it. */
  readonly quiet: (quiet: boolean, atOnce?: boolean) => void;
}

export interface FirstGesture {
  /** `dt` seconds of the scene shown in Play went by. */
  step(dt: number): void;
  /** The person has touched it: gone. */
  stop(): void;
  /** The scene is opened, to be shown. */
  start(): void;
}

export function createFirstGesture(element: HTMLElement, hand: Hand, options: FirstGestureOptions): FirstGesture {
  const NOTHING: Answers = { tap: false, hold: false };
  let t = 0;
  let over = true;
  let quiet = false;
  let at: { readonly x: number; readonly y: number } | undefined;
  let answers = NOTHING;
  let aimed = false;
  /** The press under way, and how to let it go. */
  let pressed: { readonly number: number; readonly down: number; readonly lift: () => void; readonly hold?: () => void; held: boolean } | undefined;

  const letGo = () => {
    pressed?.lift();
    pressed = undefined;
  };
  const press = (number: number, holds: boolean) => {
    letGo();
    const landed = options.point(at!);
    const entity = options.hit(landed.x, landed.y);
    if (entity === undefined) return void (pressed = { number, down: t, lift: () => {}, held: false });
    const { tap, hold } = options.touch;
    const place = options.place(entity);
    const on = { x: (landed.x - place.x) / place.scale, y: (landed.y - place.y) / place.scale };
    const value = strengthOf(options.touch.strength, measureTouch({ landed, entity: place }));
    // A tap is given as short as it can be: a real one that comes on top of it is then a tap of its own.
    hand.set(entity, tap, SHOWN_BY, true, value, on);
    hand.set(entity, tap, SHOWN_BY, false);
    pressed = { number, down: t, held: false, lift: () => hand.set(entity, hold, SHOWN_BY, false), ...(holds ? { hold: () => hand.set(entity, hold, SHOWN_BY, true, value, on) } : {}) };
  };
  const hush = (now: boolean, atOnce?: boolean) => {
    if (now !== quiet) options.quiet((quiet = now), atOnce);
  };
  const draw = (now: Moment) => {
    element.dataset.shown = String(now.shown);
    element.dataset.pressed = String(now.press !== undefined);
    element.style.setProperty("--held", String(now.held));
    element.style.setProperty("--ripple", String(options.calm() ? 1 : now.ripple ?? 1));
  };

  return {
    step(dt) {
      if (over) return;
      // A page that was away takes up where it was.
      t += Math.min(dt, 0.1);
      // Where it goes, settled as it comes: the scene may have moved since it opened.
      if (!aimed && t >= WAITS) {
        aimed = true;
        at = options.aim();
        const landed = at === undefined ? undefined : options.point(at);
        const entity = landed === undefined ? undefined : options.hit(landed.x, landed.y);
        answers = entity === undefined ? NOTHING : options.answers(entity);
        if (at !== undefined) element.style.translate = `${at.x}px ${at.y}px`;
      }
      const now = at === undefined ? GONE : momentAt(t, answers);
      hush(now.quiet);
      if (now.press === undefined) letGo();
      else if (now.press.number !== pressed?.number) press(now.press.number, now.press.holds);
      else if (!pressed.held && pressed.hold !== undefined && t - pressed.down >= HOLD_AFTER) {
        pressed.held = true;
        pressed.hold();
      }
      draw(now);
    },
    stop() {
      if (over) return;
      over = true;
      letGo();
      hush(false, true);
      draw(GONE);
    },
    start() {
      [t, over, at, aimed] = [0, false, undefined, false];
    },
  };
}
