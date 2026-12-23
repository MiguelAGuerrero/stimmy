// What can be done to what is chosen, on the canvas (docs/mockups/fixed-drawer.html):
// a column of actions at its left edge, always in the same place, and the
// choices of the one pressed in a strip along its foot, where the tray is.
// The drawer keeps to values. Only DOM: which actions there are, and what one
// does, is the focus bar's (web/ui/focus.ts).

import { el } from "./dom.ts";
import { icon, type IconName } from "./icons.ts";

export interface CanvasAction {
  readonly name: string;
  readonly icon: IconName;
  readonly run: () => void;
  /** Its choices are open. */
  readonly on?: boolean;
  /** It is so of what is chosen. */
  readonly pressed?: boolean;
  readonly disabled?: boolean;
  readonly danger?: true;
}

export interface CanvasActions {
  readonly column: HTMLElement;
  readonly strip: HTMLElement;
  /** Whether an action's choices are open. */
  readonly choosing: boolean;
  /** Show these actions, and the choices of the one open, named `label`; `keep`, whether the strip stays where it was swiped to. */
  show(actions: readonly CanvasAction[], choices?: { readonly label: string; readonly content: readonly Node[]; readonly keep: boolean; readonly close: () => void }): void;
}

export function canvasActions(): CanvasActions {
  const column = el("div", "canvas-actions");
  column.setAttribute("role", "toolbar");
  column.setAttribute("aria-orientation", "vertical");
  column.setAttribute("aria-label", "Actions");
  const strip = el("div", "canvas-choices");
  strip.setAttribute("role", "group");
  let choosing = false;
  column.hidden = strip.hidden = true;
  return {
    column,
    strip,
    get choosing() {
      return choosing;
    },
    show(actions, choices) {
      const focused = column.contains(document.activeElement) ? document.activeElement?.getAttribute("aria-label") : undefined;
      column.hidden = actions.length === 0;
      column.replaceChildren(...actions.map((action) => {
        const b = el("button", `canvas-action${action.danger === true ? " danger" : ""}`, icon(action.icon));
        b.type = "button";
        b.title = b.ariaLabel = action.name;
        if (action.pressed !== undefined) b.setAttribute("aria-pressed", String(action.pressed));
        b.disabled = action.disabled === true;
        if (action.on !== undefined) b.setAttribute("aria-expanded", String(action.on));
        b.addEventListener("click", action.run);
        return b;
      }));
      if (focused !== undefined) [...column.querySelectorAll("button")].find((b) => b.ariaLabel === focused)?.focus();
      choosing = choices !== undefined;
      strip.hidden = !choosing;
      if (choices === undefined) return strip.replaceChildren();
      const was = choices.keep ? strip.querySelector(".scroll-x")?.scrollLeft ?? 0 : 0;
      const close = el("button", "canvas-close", icon("x"));
      close.type = "button";
      close.title = close.ariaLabel = "Close";
      close.addEventListener("click", choices.close);
      const row = el("div", "canvas-choice-row scroll-x", ...choices.content);
      strip.setAttribute("aria-label", choices.label);
      strip.replaceChildren(close, row);
      row.scrollLeft = was;
    },
  };
}
