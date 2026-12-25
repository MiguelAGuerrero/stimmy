// A drawer's grip, tapped or pulled: put away towards the edge the drawer
// stands at, and brought back from there. Beside the scene, on a phone on its
// side, that is to the right, and the drawer goes with the finger.

/** How far a finger goes before it is a pull and not a tap, and how far a pull goes to count, in CSS pixels. */
const PULLS = 6;
const COUNTS = 24;

/** Whether a pull of `by` px towards the edge changes a drawer that is `away` or not. */
export const pulled = (by: number, away: boolean): boolean => (away ? by <= -COUNTS : by >= COUNTS);

export interface Pulled {
  /** What goes away. */
  readonly pad: HTMLElement;
  readonly away: () => boolean;
  readonly put: (away: boolean) => void;
  /** Whether it stands at the right edge rather than along the foot. */
  readonly sideways: () => boolean;
  /** Whether the grip does this now: always, unless told. */
  readonly when?: () => boolean;
}

export function pullable(grip: HTMLElement, { pad, away, put, sideways, when = () => true }: Pulled): void {
  let from: { readonly x: number; readonly y: number; readonly id: number } | undefined;
  let moved = false;
  const by = (event: PointerEvent) => (sideways() ? event.clientX - from!.x : event.clientY - from!.y);
  const end = () => {
    from = undefined;
    pad.style.translate = "";
  };
  grip.addEventListener("pointerdown", (event) => {
    if (from !== undefined || !event.isPrimary || !when()) return;
    from = { x: event.clientX, y: event.clientY, id: event.pointerId };
    moved = false;
    grip.setPointerCapture(event.pointerId);
  });
  grip.addEventListener("pointermove", (event) => {
    if (from?.id !== event.pointerId) return;
    if (Math.abs(by(event)) >= PULLS) moved = true;
    if (moved && sideways() && !away()) pad.style.translate = `${Math.max(0, by(event))}px`;
  });
  grip.addEventListener("pointerup", (event) => {
    if (from?.id !== event.pointerId) return;
    // Let go without a pull, it was a tap: no click comes from a grip that takes every touch itself (surfaces.ts).
    const change = !moved || pulled(by(event), away());
    end();
    if (change) put(!away());
  });
  grip.addEventListener("pointercancel", (event) => {
    if (from?.id === event.pointerId) end();
  });
  grip.addEventListener("click", (event) => {
    // The keyboard's: a finger's or a mouse's was told as it let go.
    if (event.detail === 0 && when()) put(!away());
  });
}
