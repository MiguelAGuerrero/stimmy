// A scene played by itself, by what a hand would do: gestures written down as
// data, given to it as a finger's are, so that nothing it shows or sounds is
// out of a person's reach. A touch of one's own ends it, and the scene goes on
// from there in the person's hands.

import { BINDINGS } from "./bindings.ts";
import type { Hand } from "./ui/hand.ts";
import { HOLD_AFTER } from "./ui/gestures.ts";

type Point = readonly [x: number, y: number];

/** One finger down, in seconds from the start and pixels from the scene's middle. */
export interface Gesture {
  readonly at: number;
  readonly lasts: number;
  readonly from: Point;
  /** Where it goes: straight there, or `round` a point, so many degrees clockwise. */
  readonly to?: Point;
  readonly round?: { readonly of: Point; readonly by: number };
  /** How hard it lands, 0 to 1. */
  readonly hard: number;
}
/** What is played, one finger at a time, and on which entity. */
export interface Performance {
  readonly on: string;
  readonly gestures: readonly Gesture[];
}

/** It is there by this share of its time, and rests before it lifts, as a careful hand does. */
const THERE = 0.8;
const OWNER = "performance";

/** Where its finger is, `t` seconds after it landed. */
export function placeAt({ from, to, round, lasts }: Gesture, t: number): Point {
  const gone = Math.min(1, t / (lasts * THERE));
  const eased = gone * gone * (3 - 2 * gone);
  if (round !== undefined) {
    const by = (round.by * eased * Math.PI) / 180;
    const [x, y] = [from[0] - round.of[0], from[1] - round.of[1]];
    return [round.of[0] + x * Math.cos(by) - y * Math.sin(by), round.of[1] + x * Math.sin(by) + y * Math.cos(by)];
  }
  return to === undefined ? from : [from[0] + (to[0] - from[0]) * eased, from[1] + (to[1] - from[1]) * eased];
}

export interface Performer {
  /** `seconds` on. False once there is no more. */
  step(seconds: number): boolean;
  stop(): void;
}

/** `place`: where the entity is and how far a finger may go on it, on the screen. */
export function perform({ on, gestures }: Performance, hand: Pick<Hand, "set">, place: () => { readonly scale: number; readonly reach: number }): Performer {
  const { tap, hold, drag } = BINDINGS.touch;
  const inputs = [tap, hold, ...(drag === undefined ? [] : [drag])];
  let [now, next, over] = [0, 0, false];
  let down: { readonly gesture: Gesture; held: boolean } | undefined;
  const give = (input: string, held: boolean, { hard, from }: Gesture) => hand.set(on, input, OWNER, held, hard, { x: from[0], y: from[1] });
  const lift = () => {
    if (down !== undefined) for (const input of inputs) give(input, false, down.gesture);
    down = undefined;
  };
  return {
    step(seconds) {
      if (over) return false;
      now += seconds;
      if (down !== undefined && now >= down.gesture.at + down.gesture.lasts) lift();
      const gesture = gestures[next];
      if (down === undefined && gesture !== undefined && now >= gesture.at) {
        next++;
        down = { gesture, held: false };
        give(tap, true, gesture);
      } else if (down !== undefined) {
        const { gesture } = down;
        const t = now - gesture.at;
        if (!down.held && t >= HOLD_AFTER) {
          down.held = true;
          give(tap, false, gesture);
          give(hold, true, gesture);
        }
        if (drag !== undefined && (gesture.to !== undefined || gesture.round !== undefined)) {
          const [x, y] = placeAt(gesture, t);
          const { scale, reach } = place();
          const clamp = (v: number) => Math.min(1, Math.max(-1, v));
          hand.set(on, drag, OWNER, true, 1, { x: gesture.from[0], y: gesture.from[1] }, { across: clamp((x * scale) / reach), up: clamp((-y * scale) / reach), speed: 0.5, at: { x, y } });
        }
      }
      over = down === undefined && next >= gestures.length;
      return !over;
    },
    stop() {
      lift();
      over = true;
    },
  };
}
