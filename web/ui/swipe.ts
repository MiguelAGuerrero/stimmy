// A swipe across a drawer, between its levels: to the right up a level, as ‹
// does, and to the left back to the one left. What is shown goes aside with
// the finger, and not at all where there is nowhere to go (the owner: "lock
// the drag for only when there is something next"). The focus bar (./focus.ts)
// and Import (./sound-library.ts) both go this way; the layers' list has a
// drag of its own (./layers-panel.ts), which looks the same.

import { carriedOff } from "./layers-panel.ts";

/** Which way it goes between levels: 1 into one, -1 back out. */
export type Way = 1 | -1;

export interface Swipes {
  /** What goes aside. */
  readonly slide: () => HTMLElement;
  /** What a swipe never begins on, beside a row scrolled along and anything with a drag of its own: a selector. */
  readonly not: string;
  /** Whether there is a level that way, asked as the finger moves. */
  readonly can: (way: Way) => boolean;
  /** Go there, let go of `from` px aside: what is drawn next arrives beside what left (`arrive`). */
  readonly go: (way: Way, from: number) => void;
}

/** Whether a touch on `target` is for something with a drag of its own (a place's pad, a turn's dial): it, or what it is in up to `within`, takes every way a finger goes. */
function dragsItself(target: Element, within: Element): boolean {
  for (let on: Element | null = target; on !== null && on !== within; on = on.parentElement) if (getComputedStyle(on).touchAction === "none") return true;
  return false;
}

export function swipes(element: HTMLElement, { slide, not, can, go }: Swipes): void {
  let swipe: { readonly id: number; readonly x: number; readonly y: number } | undefined;
  let shift = 0;
  let across = false;
  const aside = (x: number, smooth: boolean) => {
    shift = x;
    const { style } = slide();
    style.transition = smooth ? "transform 0.18s ease-out" : "none";
    style.transform = x === 0 ? "" : `translateX(${x}px)`;
  };
  element.addEventListener("touchstart", (event) => {
    swipe = undefined;
    const [touch] = event.touches;
    if (event.touches.length !== 1 || touch === undefined || !(event.target instanceof Element)) return;
    if (event.target.closest(not) !== null || dragsItself(event.target, element)) return;
    const strip = event.target.closest<HTMLElement>(".scroll-x, .played-tiles");
    if (strip !== null && strip.scrollLeft > 0) return;
    swipe = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
  }, { passive: true });
  element.addEventListener("touchmove", (event) => {
    const from = swipe;
    const touch = [...event.changedTouches].find((t) => t.identifier === from?.id);
    if (from === undefined || touch === undefined) return;
    const [dx, dy] = [touch.clientX - from.x, touch.clientY - from.y];
    if (!across && (Math.abs(dx) < 8 || Math.abs(dy) > Math.abs(dx))) return;
    across = true;
    // From where it began to go aside, so it does not jump as it starts.
    aside(can(dx > 0 ? -1 : 1) ? dx - Math.sign(dx) * 8 : 0, false);
  }, { passive: true });
  element.addEventListener("touchcancel", () => {
    swipe = undefined;
    across = false;
    aside(0, true);
  });
  element.addEventListener("touchend", (event) => {
    const from = swipe;
    swipe = undefined;
    const followed = across;
    across = false;
    const touch = [...event.changedTouches].find((t) => t.identifier === from?.id);
    if (from === undefined || touch === undefined) return aside(0, true);
    const [dx, dy] = [touch.clientX - from.x, touch.clientY - from.y];
    const way = dx > 0 ? -1 : 1;
    if (Math.abs(dx) < (followed ? 24 : 64) || Math.abs(dy) > Math.abs(dx) / 2 || !can(way)) return aside(0, true);
    // One move: it goes on off the way it was dragged, from where it was let go, and what is next comes in beside it.
    const at = shift;
    carriedOff(slide(), at, way);
    aside(0, false);
    go(way, at);
  });
}
