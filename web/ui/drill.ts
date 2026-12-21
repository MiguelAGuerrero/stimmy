// The phone Inspector, a level at a time (docs/mockups/inspector-drill.html):
//
//   entity      its parts as tiles: Position, each component, Mappings, Inputs, Events
//   part        one of Position, Mappings, Inputs, Events
//   component   one component: its properties, each on a slider, and its behaviours
//   property    one property alone
//
// A crumb bar along the drawer's top says where it is: `circle ▾ › disc ▾ › size ▾`.
// A crumb's name goes up to that level; its ▾ is a menu of its neighbours (the
// scene's entities as a tree; the entity's components and parts; the
// component's properties), so a sibling is two taps away. ‹ › step through the
// components. The pick button (ui/pick.ts) goes from a touch in the scene to
// the component under it.
//
// The level is kept by entity, so a rebuild, or coming back to an entity,
// keeps the place. A desktop shows the whole Inspector and no crumbs.

import { el } from "./dom.ts";
import { icon, type IconName } from "./icons.ts";

export type Part = "position" | "mappings" | "inputs" | "events";

export type Level =
  | { readonly at: "entity" }
  | { readonly at: "part"; readonly part: Part }
  | { readonly at: "component"; readonly component: string }
  | { readonly at: "property"; readonly component: string; readonly property: string };

const ENTITY: Level = { at: "entity" };
const levels = new Map<string, Level>();

/** Where the Inspector is for `entity`: its entity level unless it was taken further. */
export function levelOf(entity: string): Level {
  return levels.get(entity) ?? ENTITY;
}

export function setLevel(entity: string, level: Level): void {
  levels.set(entity, level);
}

/** The component the Inspector is on for `entity`, if it is on one (or on one of its properties). */
export function componentInView(entity: string): string | undefined {
  const level = levelOf(entity);
  return level.at === "component" || level.at === "property" ? level.component : undefined;
}

export const PARTS: readonly { readonly part: Part; readonly label: string; readonly icon: IconName }[] = [
  { part: "position", label: "Position", icon: "move" },
  { part: "mappings", label: "Mappings", icon: "map" },
  { part: "inputs", label: "Inputs", icon: "param" },
  { part: "events", label: "Events", icon: "event" },
];

export interface CrumbItem {
  readonly key: string;
  readonly label: string;
  readonly icon: IconName;
  /** A short value beside it in a menu ("80.9"). */
  readonly note?: string;
}

export interface Crumbs {
  /** The entity: its label, and the scene's tree to fill its menu with. */
  readonly entity: { readonly label: string; readonly icon: IconName; readonly tree: (into: HTMLElement) => void };
  readonly components: readonly CrumbItem[];
  /** A component's properties. */
  readonly properties: (component: string) => readonly CrumbItem[];
  readonly level: Level;
  readonly go: (level: Level) => void;
  /** The pick button: whether it is on, and a press. */
  readonly pick?: { readonly on: boolean; readonly toggle: () => void };
}

/** Close any open crumb menu. */
let closeMenu: (() => void) | undefined;
export function closeCrumbMenu(): void {
  closeMenu?.();
}

/** Fill `bar` with the crumbs for `data`. Its menus open over `holder`, the drawer. */
export function renderCrumbs(bar: HTMLElement, holder: HTMLElement, data: Crumbs): void {
  closeCrumbMenu();
  bar.replaceChildren();
  const { level, go } = data;
  const component = level.at === "component" || level.at === "property" ? data.components.find((c) => c.key === level.component) : undefined;
  const part = level.at === "part" ? PARTS.find((p) => p.part === level.part) : undefined;
  const property = level.at === "property" && component !== undefined ? data.properties(component.key).find((p) => p.key === level.property) : undefined;

  /** A menu under `anchor`, filled by `fill`, closed by a choice, a touch elsewhere or Escape. */
  const menu = (anchor: HTMLElement, title: string, fill: (list: HTMLElement, done: () => void) => void) => {
    closeCrumbMenu();
    const box = el("div", "crumb-menu sheet");
    box.setAttribute("role", "menu");
    const list = el("div", "sheet-scroll");
    box.append(el("p", "crumb-menu-title", title), list);
    const done = () => {
      box.remove();
      anchor.classList.remove("open");
      anchor.setAttribute("aria-expanded", "false");
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", escape, true);
      if (closeMenu === done) closeMenu = undefined;
    };
    const outside = (event: PointerEvent) => {
      if (!box.contains(event.target as Node) && !anchor.contains(event.target as Node)) done();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      done();
      anchor.focus();
    };
    fill(list, done);
    const at = anchor.getBoundingClientRect();
    const frame = holder.getBoundingClientRect();
    box.style.left = `${Math.max(Math.min(at.left - frame.left, frame.width - 268), 8)}px`;
    box.style.top = `${at.bottom - frame.top + 4}px`;
    holder.append(box);
    anchor.classList.add("open");
    anchor.setAttribute("aria-expanded", "true");
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", escape, true);
    closeMenu = done;
    list.querySelector<HTMLElement>("[aria-current='true'], button")?.focus({ preventScroll: true });
  };
  const item = (list: HTMLElement, done: () => void, entry: CrumbItem, current: boolean, then: () => void, className = "") => {
    const button = el("button", `crumb-item ${className}`.trim(), icon(entry.icon), el("span", "", entry.label), ...(entry.note === undefined ? [] : [el("small", "", entry.note)]));
    button.type = "button";
    button.setAttribute("role", "menuitem");
    if (current) button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => {
      done();
      then();
    });
    list.append(button);
  };

  /** A crumb: its name goes to its level (or, where it is now, opens its menu); its ▾ opens its menu. */
  const crumb = (label: string, iconName: IconName, here: boolean, to: Level, title: string, fill: (list: HTMLElement, done: () => void) => void) => {
    const button = el("button", here ? "crumb here" : "crumb", icon(iconName), el("span", "crumb-label", label), icon("down", "crumb-down"));
    button.type = "button";
    button.setAttribute("aria-haspopup", "menu");
    button.setAttribute("aria-expanded", "false");
    button.title = here ? `${label}: its neighbours` : `Back to ${label}`;
    button.addEventListener("click", (event) => {
      const onArrow = (event.target as Element).closest(".crumb-down") !== null;
      if (here || onArrow) menu(button, title, fill);
      else go(to);
    });
    bar.append(button);
  };
  const sep = () => bar.append(el("span", "crumb-sep", icon("chev")));

  // The entity: its menu is the scene's tree.
  crumb(data.entity.label, data.entity.icon, level.at === "entity", ENTITY, "Entities", (list) => data.entity.tree(list));

  // A component or a part: its menu, the entity's components, then its parts.
  const siblings = (list: HTMLElement, done: () => void) => {
    // Many components: a search at the top narrows them as it is typed.
    if (data.components.length > 12) {
      const input = el("input", "search");
      Object.assign(input, { type: "search", placeholder: `Find among ${data.components.length}`, autocomplete: "off", spellcheck: false });
      input.setAttribute("aria-label", "Find a component");
      input.addEventListener("input", () => {
        const text = input.value.trim().toLowerCase();
        for (const button of list.querySelectorAll<HTMLElement>(".crumb-item.component")) button.hidden = text !== "" && !(button.textContent ?? "").toLowerCase().includes(text);
      });
      list.append(el("label", "search-box", icon("zoomIn"), input));
    }
    for (const c of data.components) item(list, done, c, component?.key === c.key && level.at !== "property", () => go({ at: "component", component: c.key }), "component");
    list.append(el("div", "crumb-rule"));
    for (const p of PARTS) item(list, done, { key: p.part, label: p.label, icon: p.icon }, part?.part === p.part, () => go({ at: "part", part: p.part }));
  };
  if (component !== undefined) {
    sep();
    crumb(component.label, component.icon, level.at === "component", { at: "component", component: component.key }, `Parts of ${data.entity.label}`, siblings);
  } else if (part !== undefined) {
    sep();
    crumb(part.label, part.icon, true, level, `Parts of ${data.entity.label}`, siblings);
  }
  if (component !== undefined && property !== undefined) {
    sep();
    crumb(property.label, property.icon, true, level, `Properties of ${component.label}`, (list, done) => {
      for (const p of data.properties(component.key)) item(list, done, p, p.key === property.key, () => go({ at: "property", component: component.key, property: p.key }));
    });
  }
  bar.append(el("span", "crumb-grow"));
  // ‹ › through the components.
  if (level.at === "component" && data.components.length > 1) {
    const at = data.components.findIndex((c) => c.key === level.component);
    for (const [step, name, label] of [[-1, "back", "Previous component"], [1, "chev", "Next component"]] as const) {
      const next = data.components[(at + step + data.components.length) % data.components.length]!;
      const button = el("button", "crumb-step", icon(name));
      button.type = "button";
      button.setAttribute("aria-label", `${label}: ${next.label}`);
      button.title = next.label;
      button.addEventListener("click", () => go({ at: "component", component: next.key }));
      bar.append(button);
    }
  }
  if (data.pick !== undefined) {
    const pick = el("button", data.pick.on ? "crumb-tool on" : "crumb-tool", icon("pick"));
    pick.type = "button";
    pick.setAttribute("aria-pressed", String(data.pick.on));
    pick.setAttribute("aria-label", "Pick in the scene: touch a component to inspect it");
    pick.title = "Pick in the scene";
    pick.addEventListener("click", data.pick.toggle);
    bar.append(pick);
  }
}
