// Bindings: which input each means of the hand gives, as data. A tap and a
// hold on an entity, and a key, each name the input they give, so the page
// is written for none in particular (docs/signals-plan.md, step 4). After
// Unreal's Input Mapping Contexts and Unity's Action Maps: what a finger or a
// key means is set here, not in the code that reads it.
//
// A touch is aimed: it gives its input to the entity under the finger. A key
// is aimed at the selected entity.

/**
 * One term of a strength: the touch property `of` (web/ui/gestures.ts,
 * TOUCH_PROPERTIES), mapped in a line so that 0 gives `from` and 1 gives `to`
 * (and -1, for a property that goes both ways, gives `2·from − to`).
 */
export interface StrengthTerm {
  readonly of: string;
  readonly from: number;
  readonly to: number;
}

/**
 * How strong a touch is, from its properties: the terms added, kept within 0
 * and 1. None: always 1. The strength is the value the touch's input carries,
 * so what it does is the listener's own (a pulse as high as its beat).
 */
export type Strength = readonly StrengthTerm[];

/** A strength from properties measured now. A property not measured counts as 0. */
export function strengthOf(strength: Strength | undefined, properties: Readonly<Record<string, number>>): number {
  if (strength === undefined || strength.length === 0) return 1;
  let sum = 0;
  for (const term of strength) sum += term.from + (term.to - term.from) * (properties[term.of] ?? 0);
  return Math.min(1, Math.max(0, sum));
}

export interface Bindings {
  /**
   * A touch on an entity: a tap gives `tap` at once; held past HOLD_AFTER, it
   * gives `hold` until it lifts. Both carry `strength`, worked out from the
   * touch's properties as it lands. Moved, it gives `drag` too, with where it
   * is and how fast it goes, until it lifts; and `flick` if it was still going
   * then, as strong as it was fast. Tapped again where it was, soon after, it
   * gives `double` as well as `tap`.
   */
  readonly touch: { readonly tap: string; readonly hold: string; readonly drag?: string; readonly flick?: string; readonly double?: string; readonly strength?: Strength };
  /** Keys, by `KeyboardEvent.key` in lower case, and the input each holds while it is down. */
  readonly keys: Readonly<Record<string, string>>;
}

/**
 * The defaults: a tap is a beat (`hit`), a hold a held note, a
 * finger that moves a drag; F holds and J taps. A touch is strongest at an
 * entity's centre and softer toward its edge.
 */
export const BINDINGS: Bindings = {
  touch: {
    tap: "hit",
    hold: "note",
    drag: "drag",
    flick: "flick",
    double: "doubleTap",
    strength: [{ of: "centre", from: 0.4, to: 1 }],
  },
  keys: { f: "note", j: "hit" },
};

/** Every input the hand gives under `bindings`, each once: these are pads, not sliders. */
export function played(bindings: Bindings): string[] {
  const { tap, hold, drag, flick, double } = bindings.touch;
  return [...new Set([tap, hold, drag, flick, double, ...Object.values(bindings.keys)])].filter((input) => input !== undefined);
}
