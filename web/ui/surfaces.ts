// Surfaces held or dragged with a finger (pads, dials, lanes, the canvas)
// never start the browser's own text selection. On a phone a long press can
// select the nearest text that may be, however far off, and takes the finger
// away from what it was holding; refusing the menu is not enough there, only
// refusing the touch itself is. Such a surface is told by its CSS: it takes
// every way a finger goes (`touch-action: none`). Its pointer events go on as
// they were; what is lost is the click after a touch, so nothing on one may
// live by it.

/** Where text is typed or read: it is selected as anywhere. */
const TEXT = "input, textarea, [contenteditable]:not([contenteditable=\"false\"]), #console, .selectable";
const CONTROL = "button, a, input, select, textarea, label, summary, [role=button]";
/** Rows and Mix's buttons, which take a finger's drag and live by the click too. */
const CLICKED = ".layer-rows.scrub, .mix button";

/** Whether a touch on `target` is all the surface's own. */
export function heldSurface(target: Element): boolean {
  const control = target.closest(CONTROL);
  if (control !== null) return !control.matches(CLICKED) && getComputedStyle(control).touchAction === "none";
  if (target.closest(CLICKED) !== null) return false;
  for (let on: Element | null = target; on !== null; on = on.parentElement) if (getComputedStyle(on).touchAction === "none") return true;
  return false;
}

export function attachSurfaces(): void {
  document.addEventListener("selectstart", (event) => {
    const from = event.target instanceof Element ? event.target : (event.target as Node | null)?.parentElement;
    if (from?.closest?.(TEXT) == null) event.preventDefault();
  });
  document.addEventListener("touchstart", (event) => {
    if (!event.cancelable || !(event.target instanceof Element) || !heldSurface(event.target)) return;
    event.preventDefault();
    // As the click would have: a field left for the surface puts the keyboard away.
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.matches(TEXT) && !active.contains(event.target)) active.blur();
  }, { passive: false });
}
