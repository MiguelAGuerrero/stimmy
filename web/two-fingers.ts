// Two fingers on one thing, as one act: how far apart they have gone since the
// second came down, and how far round. What a pinch and a twist give a scene
// that asks (`TWO_FINGERS`, web/vocabulary.ts); each finger is still a tap, a
// hold and a drag of its own.

import type { Place } from "./ui/hand.ts";

export interface Two {
  /** -1 to 1: 1, four times as far apart as they were; -1, a quarter. */
  readonly pinch: number;
  /** -1 to 1: 1, half a turn clockwise. */
  readonly twist: number;
}

/** Closer than this, in scene pixels, two fingers say nothing of how far apart they are. */
const LEAST = 20;
const share = (v: number) => Math.min(1, Math.max(-1, v));

/** Follows the fingers on each thing, told where each is, by whose it is: the first two there are the two. */
export function createTwoFingers(): (thing: string, fingers: ReadonlyMap<string, Place>) => Two | undefined {
  const pairs = new Map<string, { readonly who: string; readonly apart: number; way: number; round: number }>();
  return (thing, fingers) => {
    if (fingers.size < 2) {
      pairs.delete(thing);
      return undefined;
    }
    const [[a, one], [b, other]] = [...fingers] as [[string, Place], [string, Place]];
    const [x, y] = [other.x - one.x, other.y - one.y];
    const [who, apart, way] = [`${a}\u0000${b}`, Math.max(LEAST, Math.hypot(x, y)), Math.atan2(y, x)];
    let pair = pairs.get(thing);
    if (pair?.who !== who) pairs.set(thing, (pair = { who, apart, way, round: 0 }));
    // Added up a little at a time, so past half a turn it goes on.
    const by = way - pair!.way;
    pair!.round += Math.atan2(Math.sin(by), Math.cos(by));
    pair!.way = way;
    return { pinch: share(Math.log2(apart / pair!.apart) / 2), twist: share(pair!.round / Math.PI) };
  };
}
