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
  /** Where on the screen the choices next shown were asked for, down from the top (and across, for a card): they open by it, until they close. */
  at(y: number | undefined, x?: number): void;
  /** What asked for the choices open: an action of the column, a place on the scene, or the drawer. */
  readonly asked: "action" | "scene" | "drawer";
  /** Whether an action's choices are open. */
  readonly choosing: boolean;
  /** Show these actions, and the choices of the one open, named `label`; `keep`, whether the strip stays where it was swiped to. */
  show(actions: readonly CanvasAction[], choices?: { readonly label: string; readonly content: readonly Node[]; readonly keep: boolean; readonly close: () => void; readonly card?: boolean }): void;
}

export function canvasActions(): CanvasActions {
  const column = el("div", "canvas-actions");
  column.setAttribute("role", "toolbar");
  column.setAttribute("aria-orientation", "vertical");
  column.setAttribute("aria-label", "Actions");
  const strip = el("div", "canvas-choices");
  strip.setAttribute("role", "group");
  let choosing = false;
  let anchor: number | undefined;
  let across: number | undefined;
  /** Whether what is open was asked for by an action of the column: its choices are beside it then, and not when the drawer asked. */
  let byAction = false;
  // Whatever is touched last says where: the column, or anywhere else (a choice in the strip changes nothing).
  document.addEventListener("pointerdown", (event) => {
    if (!(event.target instanceof Node) || strip.contains(event.target)) return;
    byAction = column.contains(event.target);
    if (byAction) anchor = undefined;
  }, true);
  column.hidden = strip.hidden = true;
  return {
    column,
    strip,
    get choosing() {
      return choosing;
    },
    at(y, x) {
      anchor = y;
      across = x;
    },
    get asked() {
      return byAction ? "action" : anchor !== undefined ? "scene" : "drawer";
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
      // Beside what was pressed: the action in the column, or the place on the scene `anchor` names; along the foot otherwise.
      const pressed = byAction ? column.querySelector<HTMLElement>('[aria-expanded="true"]') : null;
      const view = strip.offsetParent?.getBoundingClientRect();
      const card = choices.card === true;
      strip.classList.toggle("card", card);
      const y = view === undefined ? undefined : pressed !== null ? pressed.getBoundingClientRect().top - view.top : anchor === undefined ? undefined : anchor - view.top + 26;
      strip.classList.toggle("beside", y !== undefined);
      strip.classList.toggle("by-action", pressed !== null);
      strip.style.top = strip.style.left = "";
      if (y === undefined || view === undefined) return;
      // A card by a place on the scene is under it, or over it where there is more room: as tall as fits there, never on it.
      const [under, over] = [view.height - y - 6, y - 58];
      const above = card && pressed === null && under < 150 && over > under;
      strip.style.setProperty("--room", `${Math.max(110, card && pressed === null ? (above ? over : under) : view.height - 12)}px`);
      const [w, h] = [strip.offsetWidth, strip.offsetHeight];
      const top = above ? y - 52 - h : y;
      strip.style.top = `${Math.max(6, Math.min(top, view.height - h - 6))}px`;
      if (pressed !== null) strip.style.left = `${column.getBoundingClientRect().right - view.left + 6}px`;
      else if (card && across !== undefined) strip.style.left = `${Math.max(6, Math.min(across - view.left - w / 2, view.width - w - 6))}px`;
    },
  };
}
