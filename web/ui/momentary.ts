// Momentary or latched: one gesture rule for every effect (docs/loops-plan.md,
// "The next stage"; mockup docs/mockups/dj.html, 1).
//
//   press        the effect is on at once
//   quick tap    it stays on (latched), as a click always did
//   held, lifted it was on only while the finger was down: lifting undoes it
//
// A key's click (Enter, Space) latches. The effect says how to undo itself:
// `apply` returns the undo, or nothing when it could not act.

/** How long a press must last to count as held: lifting then undoes the effect. */
export const HELD_FOR = 300;

export type Undo = () => void;

/** Make `button` momentary or latched: `apply` acts and returns how to undo it. */
export function momentary(button: HTMLButtonElement, apply: () => Undo | undefined, heldFor = HELD_FOR): void {
  let pressed: { id: number; at: number; undo: Undo | undefined } | undefined;
  /** Until when a click is the tail of a press already acted on (the page's ms). */
  let swallowUntil = -Infinity;
  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || button.disabled || pressed !== undefined) return;
    pressed = { id: event.pointerId, at: event.timeStamp, undo: apply() };
    swallowUntil = Infinity;
    button.setPointerCapture?.(event.pointerId);
    const press = pressed;
    window.setTimeout(() => {
      if (pressed === press && press.undo !== undefined) button.classList.add("holding");
    }, heldFor);
  });
  const lift = (event: PointerEvent) => {
    if (pressed === undefined || event.pointerId !== pressed.id) return;
    const { at, undo } = pressed;
    pressed = undefined;
    swallowUntil = event.timeStamp + 500;
    button.classList.remove("holding");
    if (undo !== undefined && event.timeStamp - at >= heldFor) undo();
  };
  button.addEventListener("pointerup", lift);
  button.addEventListener("pointercancel", lift);
  button.addEventListener("click", (event) => {
    // A press already acted; a key's click (or one with no press) latches.
    if (event.timeStamp < swallowUntil) return;
    apply();
  });
}
