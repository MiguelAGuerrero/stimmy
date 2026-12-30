// What a formula's words are measured in, and what it comes to: the unit of
// each name it may read, so `time` says it is seconds, and its result in the
// property's own unit with how fast that is changing, "= 12.4°, +1° each second".

import { COPY_WORDS, PARENT_WORDS, type PropertyKind } from "../../src/scene/index.ts";

/** What a property is measured in; "" for what is only a number. */
export type Unit = "px" | "°" | "s" | "px/s" | "";

/** What a property is measured in: by its type, or as its kind says it. */
export function unitOf({ type, about = "", choices, whole }: Pick<PropertyKind, "type" | "about" | "choices" | "whole">): Unit {
  if (choices !== undefined || whole === true) return "";
  // What it says of itself first: a library entry's knob has its type only guessed from its range.
  if (type === "angle" || /\bin degrees\b|^(how many )?degrees\b/.test(about)) return "°";
  if (/^pixels a second/.test(about)) return "px/s";
  if (/\bin pixels\b|^pixels\b/.test(about)) return "px";
  if (/\bin seconds\b|^seconds\b/.test(about)) return "s";
  if (/^how many\b/.test(about)) return "";
  return type === "length" ? "px" : "";
}

const SHARE = "0 to 1";
const WORDS: Readonly<Record<string, string>> = {
  time: "seconds", beat: "beats", tempo: "beats a minute", hold: SHARE, tap: SHARE, drag: SHARE, "tap.ago": "seconds", "tap.x": "px", "tap.y": "px", "tap.far": "px",
  "finger.on": SHARE, "finger.x": "px", "finger.y": "px", "finger.far": "px", near: SHARE,
  age: "seconds", life: "seconds", throw: "0, 1, 2 …", along: SHARE,
  sum: "all, added", most: "the strongest", least: "the weakest", arrives: "as it gets here",
  "sent.ago": "seconds", "sent.strength": SHARE, "sent.far": "px", "sent.dx": "px", "sent.dy": "px", "sent.mine": "0 or 1", "sent.kin": "0 or 1",
};
/** What the word `name` gives, in a word or two: what it is measured in, or the numbers it goes through; `count` copies read it. */
export function meantBy(name: string, count = 0): string | undefined {
  const [index, many, share] = COPY_WORDS;
  if (name === index) return `0 to ${Math.max(0, count - 1)}`;
  if (name === many) return String(count);
  if (name === share || name === PARENT_WORDS[2]) return SHARE;
  if (name === PARENT_WORDS[0]) return "0, 1, 2 …";
  if (name === PARENT_WORDS[1]) return "how many";
  return WORDS[name];
}
/** The words told in seconds, as they run. */
export const isSeconds = (name: string): boolean => WORDS[name] === "seconds";

const digits = (value: number): string => {
  const size = Math.abs(value);
  return String(+value.toFixed(size < 9.995 ? 2 : size < 99.95 ? 1 : 0) + 0);
};
/** `value` in `unit`: "12.4°", "60 px", "0.5". */
export const inUnit = (value: number, unit: Unit | ""): string => `${digits(value)}${unit === "" || unit === "°" ? unit : ` ${unit}`}`;
/** All of `values` in one: one number where they are the same, else from the least to the most. */
export function rangeOf(values: readonly number[], unit: Unit): string {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  return digits(low) === digits(high) ? inUnit(low, unit) : `${digits(low)} to ${inUnit(high, unit)}`;
}

/** Seconds of the scene a speed is told over. */
const OVER = 0.5;
/**
 * How fast values are changing, each second of the scene's own time: told as
 * they come, so a scene paused keeps what it was. Undefined until there is
 * enough to tell, where nothing changes, and where copies change differently.
 */
export class Pace {
  #heard: { readonly at: number; readonly values: readonly number[] }[] = [];
  /** Forget what came: what is written changed. */
  clear(): void {
    this.#heard = [];
  }
  hear(at: number, values: readonly number[]): void {
    const last = this.#heard.at(-1);
    if (last !== undefined && at === last.at) return;
    // Its clock begun again, or other copies than before: nothing to compare with.
    if (last !== undefined && (at < last.at || last.values.length !== values.length)) this.clear();
    this.#heard.push({ at, values: [...values] });
    while (this.#heard.length > 2 && at - this.#heard[1]!.at >= OVER) this.#heard.shift();
  }
  get now(): number | undefined {
    const [first, last] = [this.#heard[0], this.#heard.at(-1)];
    if (first === undefined || last === undefined || last.at - first.at < OVER / 2) return undefined;
    const each = last.values.map((value, i) => (value - first.values[i]!) / (last.at - first.at));
    const [low, high] = [Math.min(...each), Math.max(...each)];
    const most = Math.max(Math.abs(low), Math.abs(high));
    return most < 0.005 || high - low > 0.05 * most ? undefined : (low + high) / 2;
  }
}
/** A speed as it is said: "+1° each second". */
export const paceSaid = (pace: number, unit: Unit): string => `${pace > 0 ? "+" : ""}${inUnit(pace, unit)} each second`;
