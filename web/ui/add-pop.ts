// Add beside the button that asked for it, where there are panels beside the
// scene (the owner: "the adding of components and the panel to add them are so
// far apart. They should really be co-located next to each other"): a card over
// the page, what is chosen still in its own panel. On a phone Add is the
// drawer's (ui/focus.ts).

import { kindsIn, showKind } from "./add-columns.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";

export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}
/** Where the card goes: its left edge, and the edge it hangs from or stands on. */
export interface Spot {
  readonly left: number;
  readonly top?: number;
  readonly bottom?: number;
  /** The most it may be high. */
  readonly room: number;
}

/** Between the card and the button, and the card and the window's edges. */
const GAP = 8;
/** Lower than this, more room is looked for: under the button, over it, or up the window. */
const ENOUGH = 420;

/** Where a card so `wide` goes by `button`: to its right from a panel at the left, its top at the button's; else under it, or over it where there is more room. */
export function spotBy(button: Box, wide: number, view: { readonly width: number; readonly height: number }): Spot {
  if (button.right < view.width / 3) {
    const top = Math.max(GAP, Math.min(button.top, view.height - GAP - ENOUGH));
    return { left: button.right + GAP, top, room: view.height - GAP - top };
  }
  const middle = (button.left + button.right) / 2;
  // By the window's right edge its own edge is the button's.
  const left = Math.max(GAP, Math.min(middle - wide / 2, view.width - GAP - wide));
  const [under, over] = [view.height - button.bottom - 2 * GAP, button.top - 2 * GAP];
  return under >= ENOUGH || under >= over ? { left, top: button.bottom + GAP, room: under } : { left, bottom: view.height - button.top + GAP, room: over };
}

const boxOf = (it: Element): Box => {
  const { left, right, top, bottom } = it.getBoundingClientRect();
  return { left, right, top, bottom };
};

/** The button last pressed, where it was: what it does may take it out of the page. */
let pressed: { readonly box: Box; readonly at: number } | undefined;
/** The button pressed just now, if one was. */
export const pressedNow = (): Box | undefined => (pressed !== undefined && performance.now() - pressed.at < 1000 ? pressed.box : undefined);
/** A press before the page was opened again counts as one now. */
export const pressedBefore = (box: Box): void => void (pressed = { box, at: performance.now() });

export interface AddPop {
  /** Shown with `panel` (`addPanel`, ui/components.ts; or a picker with tabs of its own), what is added going into what `to` names; drawn again, it stays where it is. */
  readonly show: (panel: HTMLElement, to: string, voice?: HTMLElement) => void;
  readonly hide: () => void;
  /** Put away with nothing added. */
  readonly close: () => void;
  readonly shown: () => boolean;
}

/** `usual`, the button it opens by when none was pressed; `closed`, it was put away with nothing added, by a press elsewhere or not. */
export function createAddPop(usual: () => HTMLElement | null, closed: (elsewhere: boolean) => void): AddPop {
  const pop = el("div", "add-pop sheet");
  pop.setAttribute("role", "dialog");
  pop.ariaLabel = "Add";
  pop.tabIndex = -1;
  let by: Box | undefined;
  let kind: string | undefined;
  const marked = () => usual()?.setAttribute("aria-expanded", String(pop.isConnected));
  const place = () => {
    const button = by ?? (usual() === null ? undefined : boxOf(usual()!));
    if (button === undefined) return;
    const { left, top, bottom, room } = spotBy(button, pop.offsetWidth, { width: innerWidth, height: innerHeight });
    Object.assign(pop.style, { left: `${left}px`, top: top === undefined ? "auto" : `${top}px`, bottom: bottom === undefined ? "auto" : `${bottom}px`, maxHeight: `${room}px` });
  };
  const hide = () => {
    pop.remove();
    marked();
  };
  const close = () => {
    hide();
    closed(false);
    usual()?.focus({ preventScroll: true });
  };
  window.addEventListener("click", (event) => {
    const button = (event.target as Element | null)?.closest?.("button");
    if (button != null) pressed = { box: boxOf(button), at: performance.now() };
  }, { capture: true });
  // A press anywhere else puts it away and does what it does; its own button's puts it away by itself.
  window.addEventListener("pointerdown", (event) => {
    const on = event.target as Node;
    if (!pop.isConnected || pop.contains(on) || usual()?.contains(on) === true) return;
    hide();
    closed(true);
  }, { capture: true });
  // Moved or sized, the window has the button elsewhere.
  window.addEventListener("resize", () => {
    if (!pop.isConnected) return;
    by = undefined;
    place();
  });
  pop.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
  });
  return {
    show(panel, to, voice) {
      const opening = !pop.isConnected;
      const scrolled = pop.querySelector(".sheet-scroll")?.scrollTop ?? 0;
      if (opening) {
        kind = undefined;
        const from = pressedNow();
        const own = usual();
        // The usual button is asked where it is as the window changes.
        by = from !== undefined && own !== null && Math.abs(from.left - own.getBoundingClientRect().left) < 1 && Math.abs(from.top - own.getBoundingClientRect().top) < 1 ? undefined : from;
      }
      const shut = el("button", "add-pop-close", icon("x"));
      shut.type = "button";
      shut.title = shut.ariaLabel = "Close";
      shut.addEventListener("click", close);
      const tabs = el("div", "canvas-views");
      const body = el("div", "add-pop-body sheet-scroll", panel);
      const kinds = kindsIn(panel);
      const turn = (name: string | undefined) => {
        const now = kinds.find((it) => it.name === name) ?? kinds[0]!;
        kind = now.name;
        panel.querySelector(".add-grid")?.remove();
        showKind(panel, now.items);
        for (const tab of tabs.children) tab.setAttribute("aria-pressed", String(tab.textContent === now.name));
      };
      tabs.append(...kinds.map(({ name }) => {
        const tab = el("button", "level-action add-tab", name);
        tab.type = "button";
        tab.addEventListener("click", () => {
          turn(name);
          body.scrollTop = 0;
        });
        return tab;
      }));
      if (kinds.length > 0) turn(kind);
      pop.replaceChildren(el("div", "add-pop-head", el("h2", "", "Add ", el("small", "", `to ${to}`)), ...(voice === undefined ? [] : [voice]), shut), ...(kinds.length > 0 ? [tabs] : []), body);
      if (opening) document.body.append(pop);
      marked();
      place();
      body.scrollTop = scrolled;
      if (opening) pop.focus({ preventScroll: true });
    },
    hide,
    close,
    shown: () => pop.isConnected,
  };
}
