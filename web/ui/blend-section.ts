// The Blend section of a level (docs/layers-plan.md): how much of what is
// chosen shows, and a strip of the scene in small in every blend mode, live,
// one touched to blend it so. The page draws the pictures (render/previews.ts).

import { BLENDS, THROUGH } from "../../src/library/index.ts";
import type { ComponentUse, EntityDefinition } from "../../src/scene/index.ts";
import { el } from "./dom.ts";

/** Where its parent is, as it is: what holds others and moves none of them. */
const NOWHERE: ComponentUse["properties"] = { x: { rest: 0 }, y: { rest: 0 }, angle: { rest: 0 }, scale: { rest: 1 } };

/**
 * `live`, an entity as it runs, blended as `next` is: the same made with another blend, both written out.
 *
 * To be blended as one, a group's copy is held by a component of its own, which one that is not has no need of, and
 * what it holds is placed in that. The values that run are of what `live` has, so its components stay where they are:
 * one `next` has besides holds them and moves nothing, and one it has not is left, without its blend.
 */
export function reblended(live: EntityDefinition, next: EntityDefinition): EntityDefinition {
  const [had, now] = [live.components ?? {}, next.components ?? {}];
  const components: Record<string, ComponentUse> = {};
  /** `name`, which only `next` has, there before what it holds. */
  const held = (name: string | undefined): void => {
    if (name === undefined || Object.hasOwn(had, name) || Object.hasOwn(components, name)) return;
    held(now[name]!.parent);
    const { anchor: _anchor, around: _around, ...use } = now[name]!;
    components[name] = { ...use, properties: { ...use.properties, ...NOWHERE } };
  };
  for (const [name, use] of Object.entries(had)) {
    const { blend: _was, ...rest } = use;
    const to = now[name];
    held(to?.parent);
    const parent = to?.parent !== undefined && !Object.hasOwn(had, to.parent) ? to.parent : use.parent;
    components[name] = { ...rest, ...(parent === undefined ? {} : { parent }), ...(to?.blend === undefined ? {} : { blend: to.blend }) };
  }
  return { ...next, components };
}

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
