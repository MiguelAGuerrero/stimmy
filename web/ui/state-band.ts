// The drawer's one header row while a state's view is open (docs/mockups/state-view.html,
// docs/mockups/nested-states.html), in place of its trail (step 345): back, what of
// the thing is open where that is not the state itself, the states to go to, the
// values beside the one open, and Try, to play the thing as it is kept.

import { statesInside, type Chart } from "../../src/scene/index.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import { stateColour } from "./state-chart.ts";
import { heldAt, type Held } from "./state-lens.ts";

export interface BandHooks {
  readonly go: (held: Held) => void;
  readonly try: (on: boolean) => void;
  readonly back: () => void;
}
export interface BandView {
  readonly chart: Chart;
  readonly held: Held;
  readonly trying: boolean;
  /** What is open, gone into from the state's own view. */
  readonly within?: string | undefined;
  /** More of the header: the values beside the one open, and what is done to the state. */
  readonly beside: readonly HTMLElement[];
}
export interface StateBand {
  readonly element: HTMLElement;
  /** Show the view open, or nothing. */
  show(view?: BandView): void;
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
      const { chart, held, trying, within, beside } = view;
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
      const back = el("button", "focus-back", icon("back"));
      back.type = "button";
      back.setAttribute("aria-label", within === undefined ? `Leave ${chart.states[open]!.name}` : "Back");
      back.addEventListener("click", hooks.back);
      const play = el("button", "chart-bin state-try", icon("play"));
      play.type = "button";
      play.setAttribute("aria-label", "Try");
      play.setAttribute("aria-pressed", String(trying));
      play.addEventListener("click", () => hooks.try(!trying));
      element.replaceChildren(back, ...(within === undefined ? [] : [el("b", "state-within", within)]), states, play, ...beside);
      // The one open in view, however many there are.
      const now = [...states.querySelectorAll<HTMLElement>("[aria-current]")].at(-1);
      if (now !== undefined) states.scrollLeft = now.offsetLeft - states.offsetLeft - (states.clientWidth - now.offsetWidth) / 2;
    },
  };
}
