// A property's row, linked where it is (docs/mockups/nested-links.html): the
// same at every level of a group and on every shape.
//
//   the row    its name, its slider, its number, and a link button
//   picking    the button pressed: what could move it, under it, as chips or the
//              page's own strip of them (the tray)
//   linked     each motion that moves it, under it: how far, and unlink
//   played by  what plays each of a motion's inputs, under its amount: pressed,
//              all that could, one of them to be chosen
//   over time  what it does to the value, on an example (web/ui/over-time.ts)
//   ago        a link reads what drives it as it was, up to 2 seconds ago: a row
//              under it while it does, or while its amount is being linked
//   amount     each amount links the same way, what changes it under it, set in
//   armed      a driver picked up from the tray first: the button says Link here
//
// Only DOM: what a link is, and what one does, is web/ui/links.ts and the page's.

import { el } from "./dom.ts";
import { icon, type IconName } from "./icons.ts";
import { LONGEST_AGO } from "./links.ts";
import { amountScale, numberControl, type NumberControl } from "./number.ts";
import { timeline, type Moved, type Run } from "./over-time.ts";
import { reveal } from "./shell.ts";

/** A motion that could move a property, as its chip shows it. */
export interface RowMotion {
  readonly key: string;
  readonly label: string;
  readonly icon: IconName;
  readonly colour: string;
}

/** One of a motion's inputs that something plays: a drive is pushed by one and shoved by another. */
export interface RowInput {
  readonly port: string;
  /** "played by", "pushed by". */
  readonly label: string;
  /** What plays it now; what it does with nothing playing it where none does. */
  readonly by: readonly RowMotion[];
  /** What could, one with no key for nothing. */
  readonly choices: () => readonly RowMotion[];
}

/** A motion that moves a property now. */
export interface RowTag extends RowMotion {
  /** How far it moves it, and the most the slider gives either way; a colour is mixed instead, 0 to 1. */
  readonly amount: number;
  readonly span: number;
  /** Where the slider stops growing, if it does. */
  readonly most?: number;
  readonly mixes: boolean;
  /** The amount now, while something changes it. */
  readonly now?: () => number | undefined;
  /** How long ago what drives it is read, in seconds. */
  readonly ago?: number;
  /** What plays it, input by input. */
  readonly inputs?: readonly RowInput[];
  /** What it does to the property over time: the motion run on an example, what it moves, and what each thing that plays it is called. */
  readonly over?: { readonly run: () => Run; readonly moved: Moved; readonly called: (from: string) => RowMotion };
}

/** What the page knows and does about links, for the chosen entity. Each edit gives a message if it was refused. */
export interface RowLinks {
  /** Whether the property can be linked: it is one the entity has. */
  readonly has: (property: string) => boolean;
  readonly tags: (property: string) => readonly RowTag[];
  /** What else moves it (a mapping, a parameter), by name. */
  readonly others: (property: string) => readonly string[];
  readonly motions: (property: string) => readonly RowMotion[];
  /** What could move it as one strip to put under its row (the tray), in place of `motions` as chips. */
  readonly strip?: (property: string) => HTMLElement;
  /** The colour of the driver in hand, when it could move this property. */
  readonly armed: (property: string) => string | undefined;
  /** Link the motion `key` to it, or with none the driver in hand. */
  readonly link: (property: string, key?: string) => string | undefined;
  readonly setAmount: (property: string, tag: string, amount: number) => string | undefined;
  readonly unlink: (property: string, tag: string) => string | undefined;
  /** Read what drives the link `tag` as it was `seconds` ago. */
  readonly setAgo?: (property: string, tag: string, seconds: number) => string | undefined;
  /** `by` alone plays the input `port` of the motion `tag`; "", nothing does. */
  readonly playBy?: (tag: string, port: string, by: string) => string | undefined;
  /** Open a motion's own settings. */
  readonly open: (tag: string) => void;
  /** The colour of the driver in hand, when it could play the motion `tag` itself, as a touch shoves a drive. */
  readonly plays?: (tag: string) => string | undefined;
  /** The driver in hand plays the motion `tag`. */
  readonly play?: (tag: string) => string | undefined;
  /** The same for each link's amount, named by `amountKey`: what changes it, and what could. */
  readonly amounts?: RowLinks;
}

/** What names the amount of `tag` on `property` where a property is named. */
export const amountKey = (property: string, tag: string): string => `${property}\n${tag}`;
/** The property and the tag an amount's name holds; undefined for a property's. */
export const amountOf = (key: string): { readonly property: string; readonly tag: string } | undefined => {
  const at = key.indexOf("\n");
  return at < 0 ? undefined : { property: key.slice(0, at), tag: key.slice(at + 1) };
};

/** What names an input of the `k`th motion on `property`, where a property is named: by its place, as a motion may be renamed. */
const inputKey = (property: string, k: number, port: string): string => `${property}\n?${k} ${port}`;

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
  const nows: (() => void)[] = [];
  const others = links.others(property);
  const armed = links.armed(property);
  const why = el("p", "num-why");
  const done = (refused: string | undefined) => (why.textContent = refused ?? "");
  const { button, chips } = linkButton(property, label, links, picking, done);
  if (armed !== undefined) box.classList.add("can");
  if (chips !== undefined) box.append(chips);
  control.element.append(button);
  for (const [k, tag] of tags.entries()) {
    const named = el("button", "row-tag-name", icon(tag.icon), el("span", "", tag.label));
    named.type = "button";
    named.setAttribute("aria-label", `Open ${tag.label}`);
    named.addEventListener("click", () => links.open(tag.key));
    const over = tag.over === undefined ? undefined : timeline(tag.over.run(), tag.over.moved, tag.amount, `${tag.label} on ${label}`, tag.over.called);
    const amount = numberControl({
      label: `${tag.label} on ${label}`,
      key: `row-amount:${tag.key}:${property}`,
      value: tag.amount,
      scale: tag.mixes ? { min: 0, max: 1 } : amountScale(tag.span, tag.most),
      zero: !tag.mixes,
      head: [named],
      set: (value, final) => {
        over?.set(value);
        return final || live ? links.setAmount(property, tag.key, value) : undefined;
      },
    });
    const plays = links.plays?.(tag.key);
    if (plays !== undefined) {
      // On the property itself the driver would move it, and on the amount change how far; on the motion's name, it plays the motion.
      const here = el("button", "row-link here row-play", icon("link"), el("span", "", tag.label));
      here.type = "button";
      here.style.setProperty("--c", plays);
      here.setAttribute("aria-label", `Link here: ${tag.label}`);
      here.addEventListener("click", () => done(links.play!(tag.key)));
      named.replaceWith(here);
    }
    const wires = amountRows(property, tag.key, `${tag.label} on ${label}`, links, picking, live, done);
    if (wires !== undefined) amount.element.append(wires.button);
    const cut = el("button", "row-link cut", icon("unlink"));
    cut.type = "button";
    cut.setAttribute("aria-label", `Unlink ${tag.label} from ${label}`);
    cut.addEventListener("click", () => done(links.unlink(property, tag.key)));
    amount.element.append(cut);
    if (tag.now !== undefined) nows.push(() => amount.setNow(tag.now!()));
    amount.element.classList.add("row-tag");
    amount.element.dataset.tag = tag.key;
    amount.element.style.setProperty("--c", tag.colour);
    const late = (tag.ago ?? 0) > 0 || picking.property === amountKey(property, tag.key) ? agoRow(property, tag, label, links, done) : undefined;
    // Only there to be set as the amount is linked, it opens with what could change it.
    const pick = (tag.ago ?? 0) > 0 ? undefined : wires?.rows.find((row) => row.classList.contains("row-pick"));
    if (late !== undefined) pick?.prepend(late);
    const played = inputsRow(property, k, tag, label, links, picking, done);
    if (over !== undefined) {
      over.element.classList.add("row-tag", "row-over");
      over.element.style.setProperty("--c", tag.colour);
    }
    box.append(amount.element, ...(played === undefined ? [] : [played]), ...(over === undefined ? [] : [over.element]), ...(late === undefined || pick !== undefined ? [] : [late]), ...(wires?.rows ?? []));
  }
  if (others.length > 0) box.append(el("div", "row-others", ...others.map((name) => el("span", "", name))));
  box.append(why);
  return { element: box, ...(tags.length + others.length === 0 ? {} : {
    now: (value: number) => {
      control.setNow(round(value));
      for (const now of nows) now();
    },
  }) };
}

/** How far along the choices open were swiped: drawn again, they would start over. */
let swiped = { key: "", along: 0 };

/** What plays each input of `tag`, a button each; pressed, what could play it instead. */
function inputsRow(property: string, k: number, tag: RowTag, label: string, links: RowLinks, picking: Picking, done: (refused: string | undefined) => void): HTMLElement | undefined {
  const { inputs = [] } = tag;
  if (inputs.length === 0 || links.playBy === undefined) return undefined;
  const row = el("div", "row-tag row-inputs");
  row.style.setProperty("--c", tag.colour);
  const faces = el("div", "row-by");
  row.append(faces);
  for (const { port, label: what, by, choices } of inputs) {
    const key = inputKey(property, k, port);
    const open = picking.property === key;
    const names = by.map((one) => one.label).join(" + ");
    const face = el("button", "focus-chip", el("small", "", what), ...by.slice(0, 1).map((one) => icon(one.icon)), el("span", "", names));
    face.type = "button";
    face.setAttribute("aria-label", `${tag.label} on ${label}: ${what} ${names}`);
    face.setAttribute("aria-expanded", String(open));
    face.addEventListener("click", () => {
      swiped = { key: "", along: 0 };
      picking.set(open ? undefined : key);
    });
    faces.append(face);
    if (!open) continue;
    const strip = el("div", "row-choices scroll-x");
    strip.setAttribute("role", "group");
    strip.setAttribute("aria-label", what);
    for (const one of choices()) {
      const chip = el("button", "focus-chip row-motion", icon(one.icon), one.label);
      chip.type = "button";
      chip.style.setProperty("--c", one.colour);
      chip.setAttribute("aria-pressed", String(by.some((now) => now.key === one.key)));
      chip.addEventListener("click", () => done(links.playBy!(tag.key, port, one.key)));
      strip.append(chip);
    }
    const first = swiped.key !== key;
    if (first) swiped = { key, along: 0 };
    const { along } = swiped;
    requestAnimationFrame(() => {
      if (first && strip.isConnected) reveal(strip);
      strip.scrollLeft = along;
      strip.addEventListener("scroll", () => {
        if (strip.isConnected) swiped = { key, along: strip.scrollLeft };
      }, { passive: true });
    });
    row.append(strip);
  }
  return row;
}

/** How long ago the link `tag` reads what drives it. */
function agoRow(property: string, tag: RowTag, label: string, links: RowLinks, done: (refused: string | undefined) => void): HTMLElement | undefined {
  const { setAgo } = links;
  if (setAgo === undefined || tag.ago === undefined) return undefined;
  const row = numberControl({
    label: `${tag.label} on ${label}: seconds ago`,
    key: `row-ago:${tag.key}:${property}`,
    value: tag.ago,
    scale: { min: 0, max: LONGEST_AGO },
    home: 0,
    head: [el("span", "row-tag-name", icon("ago"), el("span", "", "sec ago"))],
    set: (value, final) => {
      if (value < 0 || value > LONGEST_AGO) return `0 to ${LONGEST_AGO}`;
      return final ? setAgo(property, tag.key, value) : undefined;
    },
  });
  if (tag.ago > 0) {
    const cut = el("button", "row-link cut", icon("unlink"));
    cut.type = "button";
    cut.setAttribute("aria-label", `${tag.label} on ${label} as it is now`);
    cut.addEventListener("click", () => done(setAgo(property, tag.key, 0)));
    row.element.append(cut);
  }
  row.element.classList.add("row-tag", "row-wire");
  row.element.style.setProperty("--c", tag.colour);
  return row.element;
}

/** The button that links `key` (a property, or an amount), and while it is pressed what could move it, as chips. */
function linkButton(key: string, label: string, links: RowLinks, picking: Picking, done: (refused: string | undefined) => void): { button: HTMLButtonElement; chips?: HTMLElement } {
  const armed = links.armed(key);
  const button = el("button", "row-link");
  button.type = "button";
  if (armed !== undefined) {
    button.classList.add("here");
    button.textContent = "Link";
    button.style.setProperty("--c", armed);
    button.setAttribute("aria-label", `Link here: ${label}`);
    button.addEventListener("click", () => done(links.link(key)));
    return { button };
  }
  const open = picking.property === key;
  button.append(icon("link"));
  button.setAttribute("aria-label", `Link ${label}`);
  button.setAttribute("aria-expanded", String(open));
  button.addEventListener("click", () => picking.set(open ? undefined : key));
  if (!open) return { button };
  if (links.strip !== undefined) return { button, chips: el("div", "row-pick", links.strip(key)) };
  const chips = el("div", "row-motions");
  for (const motion of links.motions(key)) {
    const chip = el("button", "focus-chip row-motion", icon(motion.icon), motion.label);
    chip.type = "button";
    chip.style.setProperty("--c", motion.colour);
    chip.addEventListener("click", () => done(links.link(key, motion.key)));
    chips.append(chip);
  }
  return { button, chips };
}

/**
 * What goes with the amount of `tag` on `property`, for its row: the button
 * that links it, and under it the chips and a row for each thing that changes
 * it, by how much.
 */
export function amountRows(property: string, tag: string, label: string, all: RowLinks, picking: Picking, live: boolean, done: (refused: string | undefined) => void): { button: HTMLButtonElement; rows: HTMLElement[] } | undefined {
  const links = all.amounts;
  const key = amountKey(property, tag);
  if (links === undefined || !links.has(key)) return undefined;
  const { button, chips } = linkButton(key, label, links, picking, done);
  const rows = links.tags(key).map((wire) => {
    const named = el("button", "row-tag-name", icon(wire.icon), el("span", "", wire.label));
    named.type = "button";
    named.setAttribute("aria-label", `Open ${wire.label}`);
    named.addEventListener("click", () => links.open(wire.key));
    const amount = numberControl({
      label: `${wire.label} on ${label}`,
      key: `row-amount:${wire.key}:${key}`,
      value: wire.amount,
      scale: amountScale(wire.span, wire.most),
      zero: true,
      head: [named],
      set: (value, final) => (final || live ? links.setAmount(key, wire.key, value) : undefined),
    });
    const cut = el("button", "row-link cut", icon("unlink"));
    cut.type = "button";
    cut.setAttribute("aria-label", `Unlink ${wire.label} from ${label}`);
    cut.addEventListener("click", () => done(links.unlink(key, wire.key)));
    amount.element.append(cut);
    amount.element.classList.add("row-tag", "row-wire");
    amount.element.style.setProperty("--c", wire.colour);
    return amount.element;
  });
  return { button, rows: [...(chips === undefined ? [] : [chips]), ...rows] };
}
