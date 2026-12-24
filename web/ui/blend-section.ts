// The Blend section of a level (docs/layers-plan.md): how much of what is
// chosen shows, and a strip of the scene in small in every blend mode, live,
// one touched to blend it so. The page draws the pictures (render/previews.ts).

import { BLENDS, THROUGH } from "../../src/library/index.ts";
import { el } from "./dom.ts";

/** A tile of a strip: a picture of the scene in small, and what it is. */
export function previewTile(label: string, on: boolean | undefined, run: () => void): { element: HTMLButtonElement; canvas: HTMLCanvasElement } {
  const canvas = el("canvas", "");
  const element = el("button", `played-tile${on === true ? " on" : ""}`, el("span", "tile-face loads", canvas), label);
  element.type = "button";
  if (on !== undefined) element.setAttribute("aria-pressed", String(on));
  element.addEventListener("click", run);
  return { element, canvas };
}

export interface BlendChoice {
  /** The mode, or undefined for what it is without one. */
  readonly blend: string | undefined;
  readonly canvas: HTMLCanvasElement;
}

/** `now`, the mode it is in, `plain` when it says none; `holds`, it may let what it holds blend for itself. */
export function blendStrip(now: string | undefined, plain: string, holds: boolean, choose: (blend: string | undefined) => void): { element: HTMLElement; choices: BlendChoice[] } {
  const choices: BlendChoice[] = [];
  const element = el("div", "played-tiles blend-strip scroll-x");
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", "Blend");
  let family: string | undefined;
  const tile = (mode: string, label: string, of: string) => {
    if (family !== undefined && family !== of) element.append(el("span", "focus-pattern-rule"));
    family = of;
    const on = (now ?? plain) === mode;
    const blend = mode === plain ? undefined : mode;
    const { element: button, canvas } = previewTile(label, on, () => choose(blend));
    choices.push({ blend, canvas });
    element.append(button);
  };
  if (holds) tile(THROUGH, "Pass through", "through");
  for (const [mode, { label, family }] of Object.entries(BLENDS)) tile(mode, label, family);
  return { element, choices };
}

/** The mode it is in brought into sight, unless the strip has been moved. */
export function showChosen(strip: HTMLElement): void {
  const on = strip.querySelector<HTMLElement>(".on");
  if (on !== null && strip.scrollLeft === 0) strip.scrollLeft = on.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - on.offsetWidth) / 2;
}
