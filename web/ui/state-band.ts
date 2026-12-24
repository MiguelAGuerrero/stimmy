// The drawer marked with the state whose view is open (docs/mockups/state-view.html,
// docs/mockups/nested-states.html): its colour and name, the states beside it to
// go to, Try to play the thing as it is kept, and × to leave.

import { statesInside, type Chart } from "../../src/scene/index.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import { stateColour } from "./state-chart.ts";
import { heldAt, type Held } from "./state-lens.ts";

export interface BandHooks {
  readonly go: (held: Held) => void;
  readonly try: (on: boolean) => void;
  readonly leave: () => void;
}
export interface StateBand {
  readonly element: HTMLElement;
  /** Show the view open, or nothing. */
  show(view?: { readonly chart: Chart; readonly held: Held; readonly trying: boolean }): void;
}

export function createStateBand(hooks: BandHooks): StateBand {
  const element = el("div", "state-band");
  element.hidden = true;
  return {
    element,
    show(view) {
      element.hidden = view === undefined;
      element.parentElement?.classList.toggle("in-state", view !== undefined);
      if (view === undefined) return void element.replaceChildren();
      const { chart, held, trying } = view;
      const open = held.inner ?? held.outer;
      const colour = stateColour(chart, open);
      element.style.setProperty("--c", colour);
      element.parentElement?.style.setProperty("--state", colour);
      const chip = (id: string) => {
        const it = el("button", "state-chip", chart.states[id]!.name);
        it.type = "button";
        it.style.setProperty("--c", stateColour(chart, id));
        if (id === held.outer || id === held.inner) it.setAttribute("aria-current", "true");
        it.addEventListener("click", () => hooks.go(id === held.inner ? heldAt(held.on, chart, held.outer) : heldAt(held.on, chart, id)));
        return it;
      };
      const inner = statesInside(chart, held.outer);
      const states = el("div", "state-chips scroll-x", ...statesInside(chart).map(chip), ...(inner.length === 0 ? [] : [el("span", "state-in", icon("chev")), ...inner.map(chip)]));
      const play = el("button", "state-try", "Try");
      play.type = "button";
      play.setAttribute("aria-pressed", String(trying));
      play.addEventListener("click", () => hooks.try(!trying));
      const leave = el("button", "state-leave", icon("x"));
      leave.type = "button";
      leave.setAttribute("aria-label", `Leave ${chart.states[open]!.name}`);
      leave.addEventListener("click", hooks.leave);
      element.replaceChildren(states, play, leave);
    },
  };
}
