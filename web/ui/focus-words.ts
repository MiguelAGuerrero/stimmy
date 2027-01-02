// What the focus bar (focus.ts) works out from what it is given and nothing of
// its own: what a level is called, what a card is the key of, a layer's id.

import { HANDED, isEntryUse, isHole, type ArrangementRoot, type ComponentKind, type EntityDefinition, type Made } from "../../src/scene/index.ts";
import { oklchToHex } from "../render/colour.ts";
import { propertyLabel } from "./components.ts";
import { madeAt } from "./compose.ts";
import { el } from "./dom.ts";
import type { Focus } from "./focus.ts";
import { located, madeInSlot, SHAPE_NAMES, slotName } from "./focus-places.ts";
import { groupedRound, type LayerAt } from "./layer-edits.ts";
import { amountOf } from "./link-rows.ts";

/** The path the bar is on: the group itself (`[]`), or one nested in its copies. */
export const levelOf = (root: ArrangementRoot, inner: readonly string[]): ArrangementRoot | undefined => {
  if (inner.length === 0) return root;
  const made = madeAt(root, inner);
  return made === undefined || isHole(made) ? undefined : made as ArrangementRoot;
};

/** The colours of a shape, by what each is of. */
export const coloursIn = (kind: ComponentKind, properties: Readonly<Record<string, { readonly rest: number }>>): Record<string, string> => Object.fromEntries((kind.colours ?? []).flatMap((colour) => {
  const [l, c, h] = ["l", "c", "h"].map((channel) => properties[`${colour}.${channel}`]?.rest);
  return l === undefined || c === undefined || h === undefined ? [] : [[colour, oklchToHex({ l, c, h })]];
}));

/** The crumbs down to a shape or group of the entity's own: the scene, the entity, and each shape it is nested in. */
/**
 * What a component is called: a group made round a shape (`apart`) by the shape's name, and the shape in it by what
 * it is, a disc a circle (the owner, step 294: "that disc would be then a group with the circle, halo, and glow").
 */
export const partLabel = (definition: EntityDefinition, component: string): string => {
  const round = groupedRound(definition, component);
  if (round !== undefined) return round;
  const use = definition.components?.[component];
  if (use?.parent !== undefined && groupedRound(definition, use.parent) === component) return SHAPE_NAMES[use.kind] ?? use.kind;
  // The group still, its shape taken out of it.
  if (use?.kind === "pivot" && use.made === undefined && component.endsWith(" group") && definition.components?.[component.slice(0, -6)] === undefined) return component.slice(0, -6);
  return component;
};

/** Whose a value is, the layout's or its own: a choice of the two. */
export const whose = ({ from, own, setOwn }: { readonly from: string; readonly own: boolean; readonly setOwn: (own: boolean) => void }): HTMLElement => el("div", "slot-chips", ...([[from, false], ["own", true]] as const).map(([label, its]) => {
  const b = el("button", `focus-chip${its === own ? " on" : ""}`, label);
  b.type = "button";
  b.setAttribute("aria-pressed", String(its === own));
  b.addEventListener("click", () => {
    if (its !== own) setOwn(its);
  });
  return b;
}));

/** The value a link asked for is on: itself, or whose amount it is. */
export const ownerOf = (property: string): string => amountOf(property)?.property ?? property;

/** The chip of `view` that lets go of the value `key` (a group's, set; or a shape's own, over its group's), for the value's own page. */
export const letGo = (view: HTMLElement, key: string): HTMLElement[] => {
  const name = key.slice(key.indexOf(".") + 1).replace(HANDED, "").replace(/\.[lch]$/, "");
  const its = [...view.querySelectorAll<HTMLElement>(".hands-said > [data-of]")].find((it) => it.dataset.of === name);
  if (its === undefined) return [];
  its.classList.add("let-go");
  return [its];
};

/** A value a group hands down, as its rows are named: "fill colour hue", "stroke width". */
export const handedLabel = (key: string, spec: { readonly label?: string }): string => propertyLabel(key, spec, { fill: "fill colour", stroke: "stroke colour", shadow: "shadow colour" });

/** How what is at `keys` takes the room it is in: fitted, filling it or at its own size; how much of it, where in it, and how much its copies grow. */
/** The thing held the focus is on: its group, and the names down to it. */
export const keysOf = (at: Focus): { readonly group: string; readonly keys: readonly string[] } | undefined =>
  at.at === "group" ? { group: at.group, keys: at.inner ?? [] } : at.at === "held" && at.over === undefined ? { group: at.group, keys: [...(at.inner ?? []), at.key] } : undefined;

/** A layer's row in the drawer's list, by where it is. */
export const layerId = ({ in: place, key }: LayerAt): string => JSON.stringify([place?.group ?? "", ...(place?.inner ?? []), key]);

/** The components that are a layer's: a shape's with what is nested in it, or a group's own. */
export const mineOf = (definition: EntityDefinition, { in: place, key }: LayerAt) => {
  const root = definition.arrangements?.[place?.group ?? key];
  const way = place === undefined ? [] : [...place.inner, key];
  const inTemplate = place === undefined || root === undefined || !isEntryUse(levelOf(root, place.inner) as Made) ? undefined : madeInSlot(place, key);
  return (name: string): boolean => {
    if (root === undefined || (place === undefined && definition.components?.[name]?.made === undefined)) {
      for (let up: string | undefined = name; up !== undefined; up = definition.components?.[up]?.parent) if (up === key) return true;
      return false;
    }
    const group = place?.group ?? key;
    if (definition.components?.[name]?.made !== group) return false;
    if (place === undefined) return true;
    if (inTemplate !== undefined) return inTemplate.test(name);
    const found = located(root, group, name);
    const down = found === undefined ? [] : [...found.inner, ...(found.key === undefined ? [] : [found.key])];
    return way.every((one, k) => down[k] === one);
  };
};

/** A place in the tree, whichever way it was come to: a step or a view is its group's, a copy what it is a copy of. */
export const placeKey = (definition: EntityDefinition, entity: string, to: Focus): string => {
  const at = (...keys: readonly string[]) => `${entity} ${JSON.stringify(keys)}`;
  switch (to.at) {
    case "none":
      return at();
    case "adding":
      return to.into === undefined ? at() : at("part", to.into);
    case "effect":
      return at("effect", to.effect);
    case "part": {
      const made = definition.components?.[to.component]?.made;
      const root = made === undefined ? undefined : definition.arrangements?.[made];
      const found = root === undefined ? undefined : located(root, made!, to.component);
      if (found !== undefined) return at("group", made!, ...found.inner, ...(found.key === undefined ? [] : [found.key]));
      return at(to.own === true ? "own" : "part", to.component);
    }
    case "held":
      return at("group", to.group, ...(to.inner ?? []), to.key);
    case "filling":
      return at("group", to.group, ...(to.inner ?? []), ...(to.replace === undefined ? [] : [to.replace]));
    default:
      return at("group", to.group, ...(to.inner ?? []));
  }
};

/** A row's second line: its blend, when it has one, and its opacity, when it is not whole. */
export const laidOnAs = (blend: string | undefined, opacity = 1): string => [blend, opacity < 1 ? `${Math.round(opacity * 100)}%` : undefined].filter((it) => it !== undefined).join(" · ");

export const saidOf = (key: string): string => slotName(key) ?? key;
