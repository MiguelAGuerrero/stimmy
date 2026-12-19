// Bindings: which input each means of the hand gives, as data. A tap and a
// hold on an entity, and a key, each name the input they give, so the page
// is written for none in particular (docs/signals-plan.md, step 4). After
// Unreal's Input Mapping Contexts and Unity's Action Maps: what a finger or a
// key means is set here, not in the code that reads it.
//
// A touch is aimed: it gives its input to the entity under the finger. A key
// is aimed at the selected entity.

export interface Bindings {
  /** A touch on an entity: a tap gives `tap` at once; held past HOLD_AFTER, it gives `hold` until it lifts. */
  readonly touch: { readonly tap: string; readonly hold: string };
  /** Keys, by `KeyboardEvent.key` in lower case, and the input each holds while it is down. */
  readonly keys: Readonly<Record<string, string>>;
}

/** The defaults: a tap is a beat (`hit`), a hold a held note; F holds and J taps. */
export const BINDINGS: Bindings = {
  touch: { tap: "hit", hold: "note" },
  keys: { f: "note", j: "hit" },
};

/** Every input the hand gives under `bindings`, each once: these are pads, not sliders. */
export function played(bindings: Bindings): string[] {
  return [...new Set([bindings.touch.tap, bindings.touch.hold, ...Object.values(bindings.keys)])];
}
