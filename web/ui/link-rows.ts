// A property's row, linked where it is (docs/mockups/nested-links.html): the
// same at every level of a group and on every shape.
//
//   the row    its name, its slider, its number, and a link button
//   picking    the button pressed: the motions that suit it, as chips, under it
//   linked     each motion that moves it, under it: how far, and ✕
//   armed      a driver picked up from the tray first: the button says Link here
//
// Only DOM: what a link is, and what one does, is web/ui/links.ts and the page's.

import { el } from "./dom.ts";
import { icon, type IconName } from "./icons.ts";
import { numberControl, type NumberControl } from "./number.ts";

/** A motion that could move a property, as its chip shows it. */
export interface RowMotion {
  readonly key: string;
  readonly label: string;
  readonly icon: IconName;
  readonly colour: string;
}

/** A motion that moves a property now. */
export interface RowTag extends RowMotion {
  /** How far it moves it, and the most the slider gives either way; a colour is mixed instead, 0 to 1. */
  readonly amount: number;
  readonly span: number;
  readonly mixes: boolean;
}

/** What the page knows and does about links, for the chosen entity. Each edit gives a message if it was refused. */
export interface RowLinks {
  /** Whether the property can be linked: it is one the entity has. */
  readonly has: (property: string) => boolean;
  readonly tags: (property: string) => readonly RowTag[];
  /** What else moves it (a mapping, a parameter), by name. */
  readonly others: (property: string) => readonly string[];
  readonly motions: (property: string) => readonly RowMotion[];
  /** The colour of the driver in hand, when it could move this property. */
  readonly armed: (property: string) => string | undefined;
  /** Link the motion `key` to it, or with none the driver in hand. */
  readonly link: (property: string, key?: string) => string | undefined;
  readonly setAmount: (property: string, tag: string, amount: number) => string | undefined;
  readonly unlink: (property: string, tag: string) => string | undefined;
  /** Open a motion's own settings. */
  readonly open: (tag: string) => void;
  /** The colour of the driver in hand, when it could play the motion `tag` itself, as a touch shoves a drive. */
  readonly plays?: (tag: string) => string | undefined;
  /** The driver in hand plays the motion `tag`. */
  readonly play?: (tag: string) => string | undefined;
}

/** What draws the row again shows: which property's motions are open. */
export interface Picking {
  readonly property: string | undefined;
  set(property: string | undefined): void;
}

export interface LinkedRow {
  readonly element: HTMLElement;
  /** Show its value now, while something moves it. */
  readonly now?: (value: number) => void;
}

/** The row of what is only played (a drive's push, a pulse's beat): a name, with nothing of its own to set. */
export function playedControl(label: string): NumberControl {
  const rail = el("div", "num-rail");
  return { element: el("div", "num", el("div", "num-head", el("span", "knob-name", label))), rail, fraction: () => 0, setNow: () => {} };
}

/**
 * `control`, the slider of `property`, with its links. `label` names it for a
 * screen reader; `round` brings a value that goes on and on back onto its
 * track; `live`, whether an amount changes the picture as it is dragged.
 */
export function linkedRow(property: string, label: string, control: NumberControl, links: RowLinks, picking: Picking, live: boolean, round: (value: number) => number = (v) => v): LinkedRow {
  const box = el("div", "linked-row", control.element);
  box.dataset.property = property;
  const tags = links.tags(property);
  const others = links.others(property);
  const armed = links.armed(property);
  const why = el("p", "num-why");
  const done = (refused: string | undefined) => (why.textContent = refused ?? "");
  const button = el("button", "row-link");
  button.type = "button";
  if (armed !== undefined) {
    button.classList.add("here");
    button.textContent = "Link";
    button.style.setProperty("--c", armed);
    button.setAttribute("aria-label", `Link here: ${label}`);
    button.addEventListener("click", () => done(links.link(property)));
    box.classList.add("can");
  } else {
    const open = picking.property === property;
    button.append(icon("link"));
    button.setAttribute("aria-label", `Link ${label}`);
    button.setAttribute("aria-expanded", String(open));
    button.addEventListener("click", () => picking.set(open ? undefined : property));
    if (open) {
      const chips = el("div", "row-motions");
      for (const motion of links.motions(property)) {
        const chip = el("button", "focus-chip row-motion", icon(motion.icon), motion.label);
        chip.type = "button";
        chip.style.setProperty("--c", motion.colour);
        chip.addEventListener("click", () => done(links.link(property, motion.key)));
        chips.append(chip);
      }
      box.append(chips);
    }
  }
  control.element.append(button);
  for (const tag of tags) {
    const named = el("button", "row-tag-name", icon(tag.icon), el("span", "", tag.label));
    named.type = "button";
    named.setAttribute("aria-label", `Open ${tag.label}`);
    named.addEventListener("click", () => links.open(tag.key));
    const amount = numberControl({
      label: `${tag.label} on ${label}`,
      key: `row-amount:${tag.key}:${property}`,
      value: tag.amount,
      scale: tag.mixes ? { min: 0, max: 1 } : { min: -tag.span, max: tag.span },
      zero: !tag.mixes,
      head: [named],
      set: (value, final) => (final || live ? links.setAmount(property, tag.key, value) : undefined),
    });
    const plays = links.plays?.(tag.key);
    if (plays !== undefined) {
      // On the property itself, the driver would move it; here, it plays what moves it.
      const here = el("button", "row-link here", "Link");
      here.type = "button";
      here.style.setProperty("--c", plays);
      here.setAttribute("aria-label", `Link here: ${tag.label}`);
      here.addEventListener("click", () => done(links.play!(tag.key)));
      amount.element.append(here);
    } else {
      const cut = el("button", "row-link cut", icon("x"));
      cut.type = "button";
      cut.setAttribute("aria-label", `Unlink ${tag.label} from ${label}`);
      cut.addEventListener("click", () => done(links.unlink(property, tag.key)));
      amount.element.append(cut);
    }
    amount.element.classList.add("row-tag");
    amount.element.style.setProperty("--c", tag.colour);
    box.append(amount.element);
  }
  if (others.length > 0) box.append(el("div", "row-others", ...others.map((name) => el("span", "", name))));
  box.append(why);
  return { element: box, ...(tags.length + others.length === 0 ? {} : { now: (value: number) => control.setNow(round(value)) }) };
}
