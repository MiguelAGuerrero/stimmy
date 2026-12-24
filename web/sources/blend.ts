// How the moments of a voice meet (docs/voice-blend-plan.md), as data on what
// it plays (`Play.blend`, web/sources/voice.ts). A voice with none plays as
// voices did before there was any: each moment as loud as its part is, and cut
// as the touch lets go. The sound and its parts are never rewritten.
//
// Measuring the moments, and what comes of a blend, are in web/sources/blended.ts.

import type { Slot } from "./voice.ts";

/** Each is 0 to 1; `fade` is in seconds. */
export interface Blend {
  /** How far each moment's loudness is brought to the others'. */
  readonly match: number;
  /** Seconds one moment runs on under the next, and the next takes from the loudness it met to its own. */
  readonly fade: number;
  /** How loud a part that outlasts its moment (a hit still ringing) stays under the next: 1 as it is, 0 gone. */
  readonly over: number;
  /** How far each moment is brought to the held one's key, where a pitch is heard. */
  readonly pitch: number;
  /** How far their brightness is brought together. */
  readonly tone: number;
  /** One room round them all. */
  readonly room: number;
  /** A fade of its own, by the moment it leads into. */
  readonly joins?: Readonly<Partial<Record<Slot, number>>>;
}
export const BLENDED = ["match", "fade", "over", "pitch", "tone", "room"] as const;
export type Blended = (typeof BLENDED)[number];
export const BLENDED_LABELS: Readonly<Record<Blended, string>> = { match: "Even out", fade: "Fades", over: "Overlap", pitch: "Match pitch", tone: "Match tone", room: "Room" };

/** Nothing done, to start changing from. */
export const UNBLENDED: Blend = { match: 0, fade: 0, over: 1, pitch: 0, tone: 0, room: 0 };
/** Touch-ups to choose from, lightest first. */
export const TOUCHUPS = {
  Even: { match: 0.9, fade: 0.08, over: 0.6, pitch: 0, tone: 0, room: 0 },
  Smooth: { match: 0.8, fade: 0.3, over: 0.4, pitch: 1, tone: 0.4, room: 0.08 },
  Melt: { match: 0.9, fade: 0.7, over: 0.5, pitch: 1, tone: 0.8, room: 0.4 },
} as const satisfies Readonly<Record<string, Blend>>;
/** What a voice made now starts with. */
export const FIRST_TOUCHUP: Blend = TOUCHUPS.Smooth;

/** The shortest a fade is: less is a click. */
export const LEAST_FADE = 0.05;
export const MOST_FADE = 1;
export const fadeInto = (slot: Slot, blend: Blend): number => blend.joins?.[slot] ?? blend.fade;

const JOINED = ["touch", "hold", "go"] as const satisfies readonly Slot[];
/** The touch-up a blend is, by name; undefined once it is changed by hand. */
export function touchupOf(blend: Blend): string | undefined {
  if (Object.keys(blend.joins ?? {}).length > 0) return undefined;
  return Object.entries(TOUCHUPS).find(([, it]) => BLENDED.every((which) => it[which] === blend[which]))?.[0];
}

/** A blend read from a scene, made safe; undefined where there is none. */
export function checkBlend(value: unknown): Blend | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const given = value as Record<string, unknown>;
  const number = (v: unknown, otherwise: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : otherwise);
  const joins = (typeof given.joins === "object" && given.joins !== null ? given.joins : {}) as Record<string, unknown>;
  const own = JOINED.flatMap((slot) => (typeof joins[slot] === "number" && Number.isFinite(joins[slot]) ? [[slot, number(joins[slot], 0)]] : []));
  return { ...(Object.fromEntries(BLENDED.map((which) => [which, number(given[which], UNBLENDED[which])])) as Record<Blended, number>), ...(own.length === 0 ? {} : { joins: Object.fromEntries(own) }) };
}
