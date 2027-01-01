// The sounds curves land on (web/sources/on-sound.ts), for the library the page
// runs on: a motion that lands on one is built with its landings as the sound
// is now, and built again when that changes.

import type { Json, OnSound } from "../src/scene/index.ts";
import { AT_REST, landingsOn, muchOf, overAt, secondsInto, type Followed, type Timing } from "./sources/on-sound.ts";

let timings: (id: string) => Timing | undefined = () => undefined;
/** Where a sound's hits are asked for: undefined while they are being found, or where it is gone. */
export const readTimings = (from: (id: string) => Timing | undefined): void => void (timings = from);

const followed = new Map<string, { hits: readonly number[]; over: number }>();
/** What is known of a sound something lands on. */
export const followedSound = (id: string): Followed | undefined => followed.get(id);
/** The timing of a sound was changed: what was built on it is to be built again. */
export const forgetSound = (id: string): void => void followed.delete(id);

export function landsOn(id: string, knobs: Readonly<Record<string, Json>>): OnSound {
  const timing = timings(id);
  const landings = timing === undefined ? [] : landingsOn(knobs, timing);
  followed.set(id, { hits: timing?.hits.map(({ at }) => at) ?? [], over: Math.max(followed.get(id)?.over ?? 0, overAt(landings)) });
  return { beat: secondsInto(id), tempo: muchOf(id), landings: [...landings, AT_REST] };
}
