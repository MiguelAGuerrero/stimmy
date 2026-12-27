// A view with nothing in it: what is not there yet, in a few words, and the
// one thing to press that puts it there. Every panel says it the same way
// (the owner: "provision a reasonable message and CTA").

import { el } from "./dom.ts";
import { icon, type IconName } from "./icons.ts";

export interface EmptyAction {
  readonly label: string;
  readonly icon: IconName;
  readonly run: () => void;
}

/** `message` over a button for `action`, if there is one thing to do about it; `other` is a quieter way beside it. */
export function emptyView(message: string, action?: EmptyAction, other?: HTMLElement): HTMLElement {
  const view = el("div", "empty-view", el("p", "", message));
  if (action !== undefined) {
    const b = el("button", "", icon(action.icon), action.label);
    b.type = "button";
    b.addEventListener("click", action.run);
    view.append(other === undefined ? b : el("div", "empty-ways", b, other));
  }
  return view;
}

/** The same words, in the same place, where the ways to fill the view are already in it, under them. */
export const emptyLine = (message: string): HTMLElement => el("p", "empty-line", message);
