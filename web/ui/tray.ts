// The tray (docs/mockups/links.html): what could move a value, found by name
// right under the row whose link was pressed (step 301), never over the scene:
// a field, and under it what there is, what was linked last before the rest; typed in,
// only what is called so. A row is a driver: the motions already on the
// selected entity (to share one), the library's motions, the scene's inputs and
// the sounds. A tap links the row waiting (web/main.ts), and so does Enter the
// first. With none waiting one can be armed (a motion in hand, picked up
// elsewhere), and the page outlines what it can move; touching a shape or a
// property links it (web/ui/links.ts). An input then a motion arms the motion
// played by that input (hold, then trembles: a tremble while held).

import { el } from "./dom.ts";
import { icon, type IconName } from "./icons.ts";
import { found, type Driver } from "./links.ts";
import { reveal } from "./shell.ts";
import { DESK } from "../room.ts";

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

/** What each group is called over its rows. */
const GROUPS: Readonly<Record<TrayChip["group"], string>> = { here: "Already here", used: "Recent", own: "Yours", motion: "Motions", input: "Inputs", formula: "Formulas", sound: "Sounds", copy: "From copy to copy" };

export function createTray(hooks: TrayHooks): Tray {
  const element = el("section", "tray");
  element.setAttribute("aria-label", "What moves it");
  const field = el("input", "tray-field");
  Object.assign(field, { type: "search", placeholder: "Find a motion or an input", autocomplete: "off", autocapitalize: "off", spellcheck: false, enterKeyHint: "done" });
  field.setAttribute("aria-label", "Find what moves it");
  field.setAttribute("role", "combobox");
  field.setAttribute("aria-expanded", "true");
  field.setAttribute("aria-controls", "tray-list");
  const list = el("div", "tray-list");
  list.id = "tray-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "What moves it");
  element.append(el("label", "tray-find", icon("find"), field), list);
  /** Whose row it is under. */
  let at: string | undefined;
  /** Being typed in: put in the page again, it would lose the keyboard. */
  let typing = false;
  field.addEventListener("focus", () => (typing = true));
  field.addEventListener("blur", () => {
    if (element.isConnected) typing = false;
  });

  let armed: Armed | undefined;
  /** The row Enter takes: the first of what was found, or where the arrows are; none until something is typed. */
  let on = -1;
  const set = (next: Armed | undefined) => {
    armed = next;
    render();
    hooks.armed(next);
  };
  const options = () => [...list.querySelectorAll<HTMLButtonElement>(".tray-chip")];
  const pointed = () => {
    options().forEach((option, k) => {
      option.setAttribute("aria-selected", String(k === on));
      if (k === on) field.setAttribute("aria-activedescendant", option.id);
    });
    if (on < 0) field.removeAttribute("aria-activedescendant");
  };
  field.addEventListener("input", () => {
    on = field.value.trim() === "" ? -1 : 0;
    render();
    element.closest<HTMLElement>(".row-pick")?.scrollTo(0, element.offsetTop);
  });
  field.addEventListener("keydown", (event) => {
    const all = options();
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      on = Math.max(0, Math.min(all.length - 1, on + (event.key === "ArrowDown" ? 1 : -1)));
      pointed();
      const now = all[on];
      if (now !== undefined) reveal(now);
    } else if (event.key === "Enter") {
      event.preventDefault();
      all[on]?.click();
    } else if (event.key === "Escape" && field.value !== "") {
      event.stopPropagation();
      event.preventDefault();
      field.value = "";
      on = -1;
      render();
    }
  });

  function tap(chip: TrayChip): void {
    if (armed?.chip.key === chip.key) return set(undefined);
    // An input armed, then a motion: the motion, played by that input.
    if (chip.driver.kind === "motion" && armed !== undefined && armed.driver.kind === "input") {
      const by = armed.driver.input;
      const label = `${chip.label}, played by ${armed.chip.label}`;
      return set({ chip, driver: { ...chip.driver, by, shape: armed.driver.shape }, label });
    }
    set({ chip, driver: chip.driver, label: chip.label });
  }

  function render(): void {
    const chips = found(hooks.chips(), field.value);
    const asked = field.value.trim() !== "";
    list.replaceChildren();
    let last: TrayChip["group"] | undefined;
    chips.forEach((chip, k) => {
      // What is typed is found in the order it is likely, whatever it is.
      if (!asked && chip.group !== last) {
        const name = el("p", "tray-group", GROUPS[chip.group]);
        name.setAttribute("role", "presentation");
        list.append(name);
      }
      last = chip.group;
      const about = chip.driver.kind === "motion" ? chip.title : "";
      const button = el("button", "tray-chip", icon(chip.icon), el("span", "", chip.label, ...(about === "" ? [] : [el("small", "", about)])));
      button.type = "button";
      button.id = `tray-${k}`;
      button.tabIndex = -1;
      button.dataset.driver = chip.key;
      button.style.setProperty("--c", chip.colour);
      button.setAttribute("role", "option");
      button.setAttribute("aria-label", chip.label);
      button.ariaDescription = chip.title;
      button.addEventListener("click", () => tap(chip));
      list.append(button);
    });
    if (chips.length === 0) list.append(el("p", "tray-none", asked ? `Nothing named “${field.value.trim()}”` : "Nothing here can move it"));
    pointed();
  }

  return {
    element,
    render: () => {
      if (element.isConnected) render();
    },
    under: (row) => {
      const again = row === at && typing;
      if (row !== at) {
        at = row;
        field.value = "";
        on = -1;
      }
      render();
      // On a phone the keyboard would cover what was linked last: it comes when the field is touched.
      if (again || matchMedia(DESK).matches) requestAnimationFrame(() => field.focus({ preventScroll: true }));
      return element;
    },
    arm: (key) => {
      const chip = hooks.chips().find((c) => c.key === key);
      if (chip !== undefined) tap(chip);
    },
    disarm: () => {
      typing = false;
      at = undefined;
      if (armed !== undefined) set(undefined);
    },
    get current() {
      return armed;
    },
  };
}
