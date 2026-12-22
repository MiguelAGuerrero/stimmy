// Pick: a touch in the scene goes to the component under it, rather than
// playing a tap (docs/mockups/inspector-drill.html, 5). Turned on by the pick
// button in the Inspector's crumbs (ui/drill.ts).
//
// While it is on, a banner says so along the scene's top, with Done. A touch
// finds every component under the finger: one goes straight to it; several
// (the circle's disc, glow and halo sit on each other) are listed by the
// finger, nearest edge first, each outlined in the scene, and a choice goes
// there. The touch never reaches the scene's gestures.
//
// What is where comes from the page (`spots`): each component's centre on
// screen and its reach, from the entity's layout, as the renderer draws it.

import { el } from "./dom.ts";
import { icon, componentIcon } from "./icons.ts";

/** A component on screen: whose, which, where its centre is in the view's px, and how far it reaches. */
export interface Spot {
  readonly entity: string;
  readonly component: string;
  /** What the editor calls the entity. */
  readonly label: string;
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly reach: number;
}

/** A finger is this much bigger than a point, in px. */
const SLOP = 12;

/**
 * The components under (x, y): those whose reach, and a finger's slop, take
 * them there, nearest edge first, so a ring is found by touching it and a
 * disc by touching inside it.
 */
export function spotsAt(x: number, y: number, spots: readonly Spot[]): Spot[] {
  const near = spots
    .map((spot) => ({ spot, d: Math.hypot(x - spot.x, y - spot.y) }))
    .filter(({ spot, d }) => spot.reach > 0 && d <= spot.reach + SLOP);
  near.sort((a, b) => Math.abs(a.d - a.spot.reach) - Math.abs(b.d - b.spot.reach));
  return near.map(({ spot }) => spot);
}

export interface PickHooks {
  /** Every component in the scene as it shows now. */
  readonly spots: () => readonly Spot[];
  /** Go to this component. */
  readonly choose: (spot: Spot) => void;
  /** Pick was turned on or off. */
  readonly changed: (on: boolean) => void;
  /** How far down the view shows, in its px: above any drawer. */
  readonly bottom: () => number;
  /** What a touch passes through to, never a pick: the tray, whose driver answers armed lanes. */
  readonly through?: (target: Node) => boolean;
}

export interface Pick {
  readonly on: boolean;
  set(on: boolean): void;
  /**
   * Aim a driver from the tray (web/ui/tray.ts): the banner says `text`,
   * everything that can be touched is outlined, and a touch gives `choose`
   * the component, in place of going there. Undefined puts it down.
   */
  aim(aim: Aim | undefined): void;
}

export interface Aim {
  readonly text: string;
  readonly choose: (spot: Spot) => void;
  /** Its name may be changed: the name now, and to change it. */
  readonly rename?: { readonly name: string; readonly set: (name: string) => void };
  /** It may be deleted. */
  readonly remove?: () => void;
  /** Cancel was pressed. */
  readonly cancel: () => void;
  /** What is outlined while it is aimed, if not every shape. */
  readonly targets?: () => readonly Spot[];
  /** A touch at (x, y) on the page, first: true if it went to something else (a group stepped into). */
  readonly into?: (clientX: number, clientY: number) => boolean;
}

/** Attach pick to `view`, the scene's box: its banner, its outlines and its list sit over it. */
export function attachPick(view: HTMLElement, hooks: PickHooks): Pick {
  let on = false;
  const said = el("span", "", "Inspect");
  const banner = el("div", "pick-banner", icon("pick"), said);
  const done = el("button", "pick-done", "Done");
  let aimed: Aim | undefined;
  done.type = "button";
  // What is one's own is renamed and deleted here, where it is in hand.
  const tools = el("div", "pick-tools");
  banner.append(tools, done);
  banner.hidden = true;
  const layer = el("div", "pick-layer");
  layer.setAttribute("aria-hidden", "true");
  const list = el("div", "pick-list");
  list.setAttribute("role", "menu");
  list.setAttribute("aria-label", "Under your finger");
  list.hidden = true;
  view.append(layer, banner, list);

  const outline = (spot: Spot, first: boolean) => {
    const ring = el("i", first ? "pick-ring first" : "pick-ring");
    const size = 2 * spot.reach + 6;
    ring.style.width = ring.style.height = `${size}px`;
    ring.style.transform = `translate(${spot.x - size / 2}px, ${spot.y - size / 2}px)`;
    layer.append(ring);
  };
  const clear = () => {
    layer.replaceChildren();
    list.hidden = true;
    list.replaceChildren();
  };
  const set = (next: boolean) => {
    if (next === on) return;
    on = next;
    banner.hidden = !on;
    view.classList.toggle("picking", on);
    clear();
    hooks.changed(on);
  };
  done.addEventListener("click", () => {
    if (aimed !== undefined) return aimed.cancel();
    set(false);
  });
  /** Every target, outlined faintly, while a driver is aimed. */
  const targets = () => {
    for (const spot of aimed?.targets?.() ?? hooks.spots()) {
      if (spot.reach <= 0) continue;
      const ring = el("i", "pick-ring target");
      const size = 2 * spot.reach + 6;
      ring.style.width = ring.style.height = `${size}px`;
      ring.style.transform = `translate(${spot.x - size / 2}px, ${spot.y - size / 2}px)`;
      layer.append(ring);
    }
  };
  const tool = (name: "edit" | "trash", label: string, run: () => void) => {
    const button = el("button", "pick-tool", icon(name));
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", run);
    return button;
  };
  const toolsOf = (next: Aim | undefined): HTMLElement[] => {
    const { rename, remove } = next ?? {};
    const out: HTMLElement[] = [];
    if (rename !== undefined) out.push(tool("edit", "Rename", () => {
      const field = el("input", "pick-name");
      Object.assign(field, { type: "text", value: rename.name, maxLength: 40, autocomplete: "off", spellcheck: false });
      field.setAttribute("aria-label", "Name");
      const form = el("form", "pick-rename", field);
      const finish = () => {
        const name = field.value.trim();
        if (aimed === next && name !== "") rename.set(name);
      };
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        finish();
      });
      said.replaceChildren(form);
      field.focus();
      field.select();
    }));
    if (remove !== undefined) out.push(tool("trash", "Delete", remove));
    return out;
  };
  const aim = (next: Aim | undefined) => {
    aimed = next;
    banner.classList.toggle("aiming", next !== undefined);
    said.textContent = next?.text ?? "Inspect";
    done.textContent = next === undefined ? "Done" : "Cancel";
    tools.replaceChildren(...toolsOf(next));
    on = next !== undefined;
    banner.hidden = !on;
    view.classList.toggle("picking", on);
    clear();
    if (next !== undefined) targets();
  };
  /** Go to `spot`: outlined a moment, so the eye finds what was picked. */
  let fade = 0;
  const chosen = (spot: Spot) => {
    clear();
    outline(spot, true);
    if (aimed !== undefined) aimed.choose(spot);
    else hooks.choose(spot);
    clearTimeout(fade);
    fade = window.setTimeout(() => layer.replaceChildren(), 700);
  };

  view.addEventListener("pointerdown", (event) => {
    if (!on || banner.contains(event.target as Node) || list.contains(event.target as Node) || hooks.through?.(event.target as Node) === true) return;
    // The touch is a pick, not a tap: the scene's gestures never hear of it.
    event.stopPropagation();
    event.preventDefault();
    clear();
    if (aimed?.into?.(event.clientX, event.clientY) === true) return targets();
    const box = view.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left, event.clientY - box.top];
    const hits = spotsAt(x, y, hooks.spots());
    if (hits.length === 0) {
      if (aimed !== undefined) targets();
      return;
    }
    if (hits.length === 1) return chosen(hits[0]!);
    hits.forEach((spot, i) => outline(spot, i === 0));
    for (const spot of hits.slice(0, 6)) {
      const item = el("button", "pick-item", icon(componentIcon(spot.kind)), el("span", "", spot.component), el("small", "", spot.label));
      item.type = "button";
      item.setAttribute("role", "menuitem");
      item.addEventListener("click", () => chosen(spot));
      list.append(item);
    }
    list.hidden = false;
    // By the finger: below it if there is room above the drawer, else above it.
    const width = 220;
    const height = list.offsetHeight;
    const bottom = Math.min(hooks.bottom(), box.height);
    list.style.left = `${Math.max(Math.min(x - width / 2, box.width - width - 8), 8)}px`;
    // Never over the banner along the top.
    list.style.top = `${y + 28 + height <= bottom ? y + 28 : Math.max(y - 28 - height, 60)}px`;
  }, { capture: true });

  return {
    get on() {
      return on;
    },
    set: (next: boolean) => {
      if (aimed !== undefined) aim(undefined);
      set(next);
    },
    aim,
  };
}
