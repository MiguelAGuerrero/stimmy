// A swipe across a drawer, between its levels: to the right up a level, as ‹
// does, and to the left back to the one left. What is shown goes aside with
// the finger, and not at all where there is nowhere to go (the owner: "lock
// the drag for only when there is something next"). What a finger does is
// decided once, as it sets off: up or down it is the drawer's scrolling, and on
// a control that is dragged sideways it is the control's, however it goes on
// from there (the owner: "controls don't get the drag event over the drawer").
// The focus bar (./focus.ts)
// and Import (./sound-library.ts) both go this way; the layers' list has a
// drag of its own (./layers-panel.ts), which looks the same.

import { carriedOff } from "./layers-panel.ts";
import { travels } from "./motion.ts";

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

/**
 * Whether a finger going sideways on `target` is a control's: it, or what it is in up to `within`, says so by its
 * `touch-action` leaving out sideways (`none` for a slider or a pad, `pan-y` for a picture or a tile in a list that
 * scrolls). A drawer's own says it of the browser, not of a control (web/index.html, "Sheets").
 */
function takesSideways(target: Element, within: Element): boolean {
  for (let on: Element | null = target; on !== null && on !== within; on = on.parentElement) {
    if (!on.matches(".sheet, .sheet-scroll") && !/auto|manipulation|pan-x|pan-left|pan-right/.test(getComputedStyle(on).touchAction)) return true;
  }
  return false;
}

/** How far a finger goes before which way it goes is decided, and how far aside goes to another level once let go of, in CSS pixels. */
const SETS_OFF = 8;
const GOES = 24;

export function swipes(element: HTMLElement, { slide, not, can, go }: Swipes): void {
  /** The finger followed: which way it was found to go, once it has set off sideways, and what stops hearing of it. */
  let swipe: { readonly id: number; readonly x: number; readonly y: number; readonly strip: HTMLElement | null; way?: Way; readonly ended: AbortController } | undefined;
  let shift = 0;
  const aside = (x: number, smooth: boolean) => {
    shift = x;
    const { style } = slide();
    style.transition = travels("transform", smooth);
    style.transform = x === 0 ? "" : `translateX(${x}px)`;
  };
  /** No longer followed: what it had taken aside goes back. */
  const drop = () => {
    swipe?.ended.abort();
    swipe = undefined;
    if (shift !== 0) aside(0, true);
  };
  const its = (event: TouchEvent) => [...event.changedTouches].find((touch) => touch.identifier === swipe?.id);
  const end = (event: TouchEvent) => {
    const [from, touch, at] = [swipe, its(event), shift];
    if (from === undefined || touch === undefined) return;
    const { way } = from;
    const [dx, dy] = [touch.clientX - from.x, touch.clientY - from.y];
    if (way === undefined || -way * dx < GOES || Math.abs(dy) > Math.abs(dx) / 2 || !can(way)) return drop();
    from.ended.abort();
    swipe = undefined;
    // One move: it goes on off the way it was dragged, from where it was let go, and what is next comes in beside it.
    carriedOff(slide(), at, way);
    aside(0, false);
    go(way, at);
  };
  element.addEventListener("touchstart", (event) => {
    drop();
    const [touch] = event.touches;
    const { target } = event;
    if (event.touches.length !== 1 || touch === undefined || !(target instanceof HTMLElement || target instanceof SVGElement)) return;
    if (target.closest(not) !== null || takesSideways(target, element)) return;
    const strip = target.closest<HTMLElement>(".scroll-x, .played-tiles");
    if (strip !== null && strip.scrollLeft > 0) return;
    const ended = new AbortController();
    swipe = { id: touch.identifier, x: touch.clientX, y: touch.clientY, strip, ended };
    // Heard where it began: what is drawn again under a finger is out of the drawer, and its end would never reach it.
    target.addEventListener("touchend", end as EventListener, { signal: ended.signal });
    target.addEventListener("touchcancel", drop, { signal: ended.signal });
  }, { passive: true });
  element.addEventListener("touchmove", (event) => {
    const [from, touch] = [swipe, its(event)];
    if (from === undefined || touch === undefined) return;
    const [dx, dy] = [touch.clientX - from.x, touch.clientY - from.y];
    if (from.way === undefined) {
      if (Math.hypot(dx, dy) < SETS_OFF) return;
      const way = dx > 0 ? -1 : 1;
      // Up or down, nowhere to go, or along a row that goes on that way: not a swipe, whatever it does next.
      const along = way === 1 && from.strip !== null && from.strip.scrollWidth > from.strip.clientWidth;
      if (Math.abs(dy) >= Math.abs(dx) || !can(way) || along) return drop();
      from.way = way;
    }
    // Sideways, it does not scroll as well.
    if (event.cancelable) event.preventDefault();
    // From where it set off, so it does not jump as it starts, and never past its place the other way.
    aside(-from.way * Math.max(0, -from.way * dx - SETS_OFF), false);
  }, { passive: false });
}
