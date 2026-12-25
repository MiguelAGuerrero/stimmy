// The tray (docs/mockups/links.html): what could move a value, in a strip right
// under the row whose link was pressed (step 301), never over the scene. A chip
// is a driver: the motions already on the selected entity (to share one), the
// library's motions, the scene's inputs and the sounds. A tap links the row
// waiting (web/main.ts). With none waiting a tap arms it, and the page
// outlines what it can move; touching a shape or a property links it
// (web/ui/links.ts). An input then a motion arms the motion played by that
// input (hold, then trembles: a tremble while held). A tap on the armed chip,
// or Cancel, puts it down. The search at its start narrows the chips.

import { el } from "./dom.ts";
import { icon, type IconName } from "./icons.ts";
import type { Driver } from "./links.ts";

/** A chip: what it says, its icon and colour, and the driver it gives. */
export interface TrayChip {
  readonly key: string;
  readonly label: string;
  readonly icon: IconName;
  readonly colour: string;
  readonly title: string;
  readonly driver: Driver;
  /** Which group it is in: a rule falls between groups. */
  readonly group: "here" | "own" | "used" | "motion" | "input" | "formula" | "sound" | "copy";
}

/** What is armed: the chip, and the driver it gives (a motion may be played by an input picked first). */
export interface Armed {
  readonly chip: TrayChip;
  readonly driver: Driver;
  /** What the banner calls it: "trembles, played by hold". */
  readonly label: string;
}

export interface TrayHooks {
  /** The chips, as they are now. */
  readonly chips: () => readonly TrayChip[];
  /** Something was armed, or put down (undefined). */
  readonly armed: (armed: Armed | undefined) => void;
}

export interface Tray {
  readonly element: HTMLElement;
  /** The strip, drawn for what `row` names, to put under it: another row's starts afresh, the same row's stays as it was left. */
  under(row: string): HTMLElement;
  /** Draw the chips again (the selection or the sounds changed). */
  render(): void;
  /** Pick up the chip `key`, or put it down if it is in hand. */
  arm(key: string): void;
  /** Put down what is armed, if anything. */
  disarm(): void;
  readonly current: Armed | undefined;
}

export function createTray(hooks: TrayHooks): Tray {
  const element = el("section", "tray");
  element.setAttribute("aria-label", "Drivers: tap one, then touch a shape or a property");
  const find = el("button", "tray-find", icon("find"));
  find.type = "button";
  find.title = "Find a driver";
  find.setAttribute("aria-label", "Find a driver");
  const field = el("input", "tray-field");
  Object.assign(field, { type: "search", placeholder: "Find", autocomplete: "off", spellcheck: false });
  field.setAttribute("aria-label", "Find a driver");
  field.hidden = true;
  const strip = el("div", "tray-chips scroll-x");
  element.append(find, field, strip);
  /** Whose row it is under, and how far along it was swiped: put in the page again, it would start over. */
  let at: string | undefined;
  let along = 0;
  let restoring = false;
  strip.addEventListener("scroll", () => {
    if (element.isConnected && !restoring) along = strip.scrollLeft;
  }, { passive: true });

  let armed: Armed | undefined;
  /** An input armed just before a motion is tapped plays it. */
  let pending: TrayChip | undefined;
  const set = (next: Armed | undefined) => {
    armed = next;
    render();
    hooks.armed(next);
  };
  find.addEventListener("click", () => {
    field.hidden = !field.hidden;
    if (field.hidden) field.value = "";
    else field.focus();
    render();
  });
  field.addEventListener("input", render);
  field.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      field.value = "";
      field.hidden = true;
      render();
    }
  });

  function tap(chip: TrayChip): void {
    if (armed?.chip.key === chip.key) {
      pending = undefined;
      return set(undefined);
    }
    // An input armed, then a motion: the motion, played by that input.
    if (chip.driver.kind === "motion" && armed !== undefined && armed.driver.kind === "input") {
      const by = armed.driver.input;
      const label = `${chip.label}, played by ${armed.chip.label}`;
      pending = undefined;
      return set({ chip, driver: { ...chip.driver, by, shape: armed.driver.shape }, label });
    }
    pending = chip.driver.kind === "input" ? chip : undefined;
    set({ chip, driver: chip.driver, label: chip.label });
  }

  function render(): void {
    const text = field.value.trim().toLowerCase();
    const chips = hooks.chips().filter((chip) => text === "" || chip.label.toLowerCase().includes(text) || chip.title.toLowerCase().includes(text));
    strip.replaceChildren();
    let last: TrayChip["group"] | undefined;
    for (const chip of chips) {
      if (last !== undefined && chip.group !== last) strip.append(el("span", "tray-rule"));
      last = chip.group;
      const on = armed?.chip.key === chip.key;
      const button = el("button", on ? "tray-chip armed" : armed !== undefined && pending === undefined ? "tray-chip dim" : "tray-chip", icon(chip.icon), el("span", "", chip.label));
      button.type = "button";
      button.dataset.driver = chip.key;
      button.style.setProperty("--c", chip.colour);
      button.ariaDescription = chip.title;
      button.setAttribute("aria-pressed", String(on));
      button.addEventListener("click", () => tap(chip));
      strip.append(button);
    }
    if (chips.length === 0) {
      const clear = el("button", "tray-chip", icon("x"), "Clear");
      clear.type = "button";
      clear.addEventListener("click", () => {
        field.value = "";
        field.focus();
        render();
      });
      strip.append(el("span", "tray-none", text === "" ? "Nothing here can move it" : `Nothing named “${text}”`), ...(text === "" ? [] : [clear]));
    }
  }
  render();

  return {
    element,
    render,
    under: (row) => {
      if (row !== at) {
        at = row;
        along = 0;
        field.value = "";
        field.hidden = true;
      }
      render();
      restoring = true;
      requestAnimationFrame(() => {
        strip.scrollLeft = along;
        restoring = false;
      });
      return element;
    },
    arm: (key) => {
      const chip = hooks.chips().find((c) => c.key === key);
      if (chip !== undefined) tap(chip);
    },
    disarm: () => {
      pending = undefined;
      if (armed !== undefined) set(undefined);
    },
    get current() {
      return armed;
    },
  };
}
