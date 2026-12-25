// The editor's shell: which panels show, in Edit and in Play, on a desktop and
// on a phone (docs/editor-plan.md).
//
//   desktop   docked panels (docs/mockups/desktop-layout.html): the layers on
//             the left, the scene in the centre, what is chosen on the right
//             (both the focus bar's, ui/focus.ts), and a dock along the bottom,
//             a row of tabs until one is opened. The splits between them can be
//             dragged. A tablet on its side has no room for three: the layers
//             are a tab of the panel on the right.
//   phone     the Scene view under a top bar, and the focus bar at its foot
//             (ui/focus.ts). There are no tabs: a panel opens as a drawer in
//             the bar's place, asked for where it is wanted (the Sounds from a
//             voice), and its ‹ goes back.
//   debug     the Graph and the Timeline open from the scene's menu, not from
//             tabs of their own (step 206). On a desktop each has a tab only
//             while it is open: the Graph beside the View, the Timeline in the
//             dock. On a phone the Graph covers the scene and the Timeline is a
//             drawer.
//   play      the scene and its pad, with a button back to Edit. The Sounds can
//             stand over the pad there, to bring one in, and Play goes on.
//
// It only shows and hides; the page builds what goes in each panel, and is told
// whenever what shows changes. In the page:
//   [data-panel="name"]   a panel (dock, timeline, console, project, sounds, graph)
//   [data-mode-toggle]    the Edit/Play button
//   [data-centre="name"]  a tab of the centre (scene, graph), desktop
//   [data-dock="name"]    a tab of the bottom dock (timeline, while open; console, project, sounds), desktop
//   [data-dock-fold]      folds the dock to its tabs, or opens it again; the open tab pressed folds it too
//   [data-close]          closes the panel it is in: back to the scene
//   [data-split="side"]   a handle that resizes the left, right or bottom split

import { backCloses } from "./sheet-back.ts";
import { PHONE, WIDE } from "../room.ts";
import { icon } from "./icons.ts";

export type Mode = "edit" | "play";
/** What can be shown. The Scene view is a panel too: on a desktop the Graph tab hides it. */
export type Panel = "scene" | "graph" | DockPanel;
/** What the scene's menu opens under Debug: on a phone the Timeline's drawer holds the Console under it. */
type DebugPanel = "graph" | "timeline";
type DockPanel = "timeline" | "console" | "project" | "sounds";
const DOCK: readonly string[] = ["timeline", "console", "project", "sounds"];
const isDock = (name: string): name is DockPanel => DOCK.includes(name);
/** Where the device keeps whether the dock is open. */
const DOCK_KEPT = "stimmy.dock";

export interface Shell {
  readonly mode: Mode;
  /** Whether a panel is on screen now. */
  showing(panel: Panel): boolean;
  /** The part of the screen a drawer covers over the scene, if one is open (phones only): none of it, at its foot, where the drawer is beside the scene. */
  covering(): DOMRect | undefined;
  setMode(mode: Mode): void;
  /** In Play, the Sounds over the pad, or put away: Play goes on, and what loops keeps looping. */
  overPad(on: boolean): void;
  /** On a phone, open a panel's drawer, or, with null, put it away: back to the scene. On a larger screen, only the Sounds' tab. */
  open(drawer: "sounds" | null): void;
  /** The Graph or the Timeline opened, or put away. */
  debug(name: DebugPanel): void;
}

/** The phone layout: narrow, or short (a phone on its side, 36.H1). */
export { PHONE };
/** Splits, in CSS pixels: where each starts, and how far each may go. */
/** The least the scene keeps across, or down, when splits are dragged, in CSS pixels. */
const SCENE_LEAST = 240;
const SPLITS = {
  left: { variable: "--left", start: 240, min: 180, max: 480 },
  right: { variable: "--right", start: 340, min: 300, max: 640 },
  bottom: { variable: "--bottom", start: 240, min: 120, max: 640 },
} as const;

// ---- Sheets ------------------------------------------------------------------
//
// Every panel, drawer and sheet scrolls by one contract (web/index.html, "Sheets"):
//   .sheet         a flex column that never scrolls itself; a header and a footer keep their size
//   .sheet-scroll  its one scroll area: down only, never sideways, its end never scrolling the page
//   .scroll-x      wide content that scrolls sideways in its own box (a wave, the device chain)
//   .scroll-pan    a surface panned both ways (the Graph)
// A new panel opts in with the classes; a sheet that is one only on a phone
// takes them with `sheet()`. The shell keeps every scroll area from being moved
// sideways by focus or a script, and `reveal()` brings a thing into view
// without scrolling anything else.

/**
 * Make `element` a sheet whose scroll area is `scroll` (null when its body is
 * a sheet itself), or, with `on` false, stop it being one.
 */
export function sheet(element: HTMLElement, scroll: HTMLElement | null, on = true): void {
  element.classList.toggle("sheet", on);
  scroll?.classList.toggle("sheet-scroll", on);
}

/** The scroll area `element` is in: the nearest box around it that scrolls down. */
const scrollAreaOf = (element: HTMLElement): HTMLElement | undefined => {
  for (let box = element.parentElement; box !== null && box !== document.body; box = box.parentElement) {
    const { overflowY } = getComputedStyle(box);
    if ((overflowY === "auto" || overflowY === "scroll") && box.scrollHeight > box.clientHeight) return box;
  }
  return undefined;
};

/**
 * Bring `element` into view in its own scroll area, up or down only. Unlike
 * `scrollIntoView`, no other box moves: not a box around it, not the page, and
 * nothing sideways.
 */
export function reveal(element: HTMLElement): void {
  const area = scrollAreaOf(element);
  if (area === undefined) return;
  const box = element.getBoundingClientRect();
  const view = area.getBoundingClientRect();
  // A bar stuck along the area's top is room taken: its `scroll-margin-top` says how much.
  const top = view.top + area.clientTop + (parseFloat(getComputedStyle(element).scrollMarginTop) || 0);
  const bottom = top + area.clientHeight;
  if (box.top < top) area.scrollTop -= top - box.top;
  else if (box.bottom > bottom) area.scrollTop += Math.min(box.bottom - bottom, box.top - top);
}

/** Bring `element` into view in the row it is in, sideways only, and only where some of it is out of sight: one just pressed stays under the finger. */
export function revealAcross(row: HTMLElement, element: HTMLElement): void {
  const [box, view] = [element.getBoundingClientRect(), row.getBoundingClientRect()];
  // A little of what is beside it, so that there is more is seen.
  const beside = Math.min(40, Math.max(0, (view.width - box.width) / 2));
  if (box.left < view.left) row.scrollLeft -= view.left + beside - box.left;
  else if (box.right > view.right) row.scrollLeft += box.right + beside - view.right;
}

/**
 * Keep every sheet's scroll area where a finger would: a scroll area clips
 * sideways, but focus or a script can still move it, leaving its content
 * shifted part off screen. Whatever moves one sideways, it goes back.
 */
function pinSheets(root: HTMLElement): void {
  root.addEventListener("scroll", (event) => {
    const box = event.target;
    if (!(box instanceof HTMLElement) || box.scrollLeft === 0) return;
    if (box.matches(".sheet-scroll") || (box.closest(".sheet-scroll, .sheet") !== null && getComputedStyle(box).overflowX === "hidden")) box.scrollLeft = 0;
  }, { capture: true, passive: true });
}

/** Attach the shell to the page. `onChange` is called whenever what shows changes, not on attaching. */
export function attachShell(root: HTMLElement, initial: Mode, onChange: () => void): Shell {
  const phone = window.matchMedia(PHONE);
  const wide = window.matchMedia(WIDE);
  pinSheets(root);
  const panel = (name: string) => root.querySelector<HTMLElement>(`[data-panel="${name}"]`)!;
  let mode: Mode = initial;
  /** The centre's tab and the dock's tab, on a desktop. */
  let centre: "scene" | "graph" = "scene";
  let dock: DockPanel = "sounds";
  /** On a desktop, whether the dock is open under its tabs: folded, the scene has its room (kept on the device). */
  let unfolded = (() => {
    try {
      return localStorage.getItem(DOCK_KEPT) === "open";
    } catch {
      return false;
    }
  })();
  const unfold = (on: boolean) => {
    unfolded = on;
    try {
      localStorage.setItem(DOCK_KEPT, on ? "open" : "folded");
    } catch {
      // Kept for the visit alone.
    }
  };
  /** The dock as it was, to go back to when the Timeline closes. */
  let dockBefore: { readonly tab: DockPanel; readonly unfolded: boolean } = { tab: dock, unfolded };
  /** The open drawer on a phone, if any. */
  let drawer: Panel | null = null;
  /** In Play, whether the Sounds stand over the pad. */
  let overPad = false;

  const back = backCloses(() => void putAway());

  const showing = (name: Panel): boolean => {
    if (mode === "play") return name === "scene" || (name === "sounds" && overPad);
    if (phone.matches) {
      if (name === "scene") return drawer !== "graph";
      if (name === "console") return drawer === "timeline";
      return drawer === name;
    }
    if (name === "scene" || name === "graph") return centre === name;
    return unfolded && dock === name;
  };

  /** Show what the state says, and tell the page unless this is the first time. */
  const apply = (notify = true) => {
    if (mode !== "play") overPad = false;
    // The browser's back closes what is over the scene, as Escape does.
    if (overPad || (mode === "edit" && phone.matches && drawer !== null)) back.opened();
    else back.closed();
    root.dataset.mode = mode;
    root.toggleAttribute("data-over-pad", overPad);
    for (const name of ["graph", ...DOCK] as Panel[]) panel(name).hidden = !showing(name);
    // On a desktop its tabs stay, folded or not.
    const folded = mode === "edit" && !phone.matches && !unfolded;
    panel("dock").hidden = !folded && !DOCK.some((name) => showing(name as Panel));
    root.toggleAttribute("data-dock-folded", folded);
    const fold = root.querySelector<HTMLButtonElement>("[data-dock-fold]")!;
    fold.setAttribute("aria-expanded", String(!folded));
    fold.title = fold.ariaLabel = folded ? "Open the dock" : "Fold the dock";
    const press = (selector: string, on: (value: string) => boolean) => {
      for (const button of root.querySelectorAll<HTMLElement>(selector)) {
        const value = button.dataset.centre ?? button.dataset.dock!;
        button.setAttribute("aria-selected", String(on(value)));
      }
    };
    press("[data-centre]", (value) => value === centre);
    press("[data-dock]", (value) => unfolded && value === dock);
    // What Debug opens has a tab only while it is open; the View alone needs no tabs.
    root.querySelector<HTMLElement>('[role=tablist]:has([data-centre])')!.hidden = centre !== "graph";
    root.querySelector<HTMLElement>('[data-dock="timeline"]')!.hidden = dock !== "timeline";
    // A tab list's selected tab is its one stop for Tab; arrows move between them.
    for (const list of root.querySelectorAll<HTMLElement>(".tabs[role=tablist]")) {
      const tabs = [...list.querySelectorAll<HTMLElement>("[role=tab]:not([hidden])")];
      const stop = tabs.find((tab) => tab.getAttribute("aria-selected") === "true") ?? tabs[0];
      for (const tab of tabs) tab.tabIndex = tab === stop ? 0 : -1;
    }
    const toggle = root.querySelector<HTMLButtonElement>("[data-mode-toggle]")!;
    toggle.replaceChildren(icon(mode === "edit" ? "full" : "edit"), mode === "edit" ? "Play" : "Edit");
    toggle.setAttribute("aria-label", mode === "edit" ? "Play: show only the scene" : "Edit: show the editor");
    if (notify) onChange();
  };

  root.querySelector("[data-mode-toggle]")!.addEventListener("click", () => {
    mode = mode === "edit" ? "play" : "edit";
    apply();
  });
  for (const button of root.querySelectorAll<HTMLElement>("[data-centre]")) {
    button.addEventListener("click", () => {
      centre = button.dataset.centre as typeof centre;
      apply();
    });
  }
  for (const button of root.querySelectorAll<HTMLElement>("[data-dock]")) {
    button.addEventListener("click", () => {
      const name = button.dataset.dock as typeof dock;
      unfold(!(unfolded && dock === name));
      dock = name;
      apply();
    });
  }
  root.querySelector("[data-dock-fold]")!.addEventListener("click", () => {
    unfold(!unfolded);
    apply();
  });
  // Arrow keys, Home and End move between a tab list's tabs, choosing as they go.
  for (const list of root.querySelectorAll<HTMLElement>(".tabs[role=tablist]")) {
    list.addEventListener("keydown", (event) => {
      const tabs = [...list.querySelectorAll<HTMLElement>("[role=tab]:not([hidden])")];
      const at = tabs.indexOf(document.activeElement as HTMLElement);
      if (at < 0) return;
      const to = event.key === "ArrowRight" ? (at + 1) % tabs.length
        : event.key === "ArrowLeft" ? (at - 1 + tabs.length) % tabs.length
        : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
      if (to < 0) return;
      event.preventDefault();
      tabs[to]!.click();
      tabs[to]!.focus();
    });
  }
  /** Put away what the scene's menu opened. */
  const closeDebug = (name: DebugPanel) => {
    if (name === "graph") centre = "scene";
    else {
      dock = dockBefore.tab;
      unfold(dockBefore.unfolded);
    }
    drawer = null;
    apply();
  };
  const debug = (name: DebugPanel) => {
    if (showing(name)) return closeDebug(name);
    if (name === "graph") centre = "graph";
    else {
      if (dock !== "timeline") dockBefore = { tab: dock, unfolded };
      dock = "timeline";
      unfold(true);
    }
    if (phone.matches) drawer = name;
    apply();
    // On a phone it covers what opened it: from the keyboard, focus goes to the way back.
    if (phone.matches) panel(name === "graph" ? "graph" : "dock").querySelector<HTMLElement>("[data-close]")?.focus({ preventScroll: true });
  };
  const close = () => {
    const was = drawer;
    if (phone.matches && (was === "graph" || was === "timeline")) return closeDebug(was);
    if (!phone.matches && centre === "graph") return closeDebug("graph");
    drawer = null;
    apply();
  };
  for (const button of root.querySelectorAll("[data-close]")) button.addEventListener("click", close);
  /** Out of what is over the scene, a level at a time; whether there was any. */
  function putAway(): boolean {
    if (overPad) {
      root.querySelector<HTMLElement>(".import-back")?.click();
      return true;
    }
    if (mode === "play") return false;
    // A sheet over its drawer (an open sound) closes first, back to the drawer.
    const over = phone.matches ? root.querySelector<HTMLElement>("[data-covers] .back") : null;
    if (over !== null && over.offsetParent !== null) {
      over.click();
      return true;
    }
    if (!((phone.matches && drawer !== null) || (!phone.matches && centre === "graph"))) return false;
    close();
    return true;
  }
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.defaultPrevented && putAway()) event.preventDefault();
  });
  phone.addEventListener("change", () => apply());

  // Dragging a split sets the size of the panel on its side. Each is held
  // inside its own range and inside the window, leaving the scene room (36.M1).
  const sizes: Record<keyof typeof SPLITS, number | undefined> = { left: undefined, right: undefined, bottom: undefined };
  const current = (side: keyof typeof SPLITS) => sizes[side] ?? SPLITS[side].start;
  const setSplit = (side: keyof typeof SPLITS, size: number) => {
    const split = SPLITS[side];
    const top = parseFloat(getComputedStyle(root).getPropertyValue("--top")) || 48;
    // What the window leaves once the other side and the scene's least are taken.
    const room = side === "bottom" ? window.innerHeight - top - SCENE_LEAST
      : window.innerWidth - SCENE_LEAST - (!wide.matches ? 0 : current(side === "left" ? "right" : "left"));
    const clamped = Math.round(Math.max(split.min, Math.min(size, split.max, room)));
    sizes[side] = clamped;
    root.style.setProperty(split.variable, `${clamped}px`);
    const handle = root.querySelector<HTMLElement>(`[data-split="${side}"]`);
    handle?.setAttribute("aria-valuenow", String(clamped));
  };
  for (const handle of root.querySelectorAll<HTMLElement>("[data-split]")) {
    const side = handle.dataset.split as keyof typeof SPLITS;
    const split = SPLITS[side];
    // A separator the keyboard can move: arrows by 16 px (36.L2).
    handle.removeAttribute("aria-hidden");
    handle.tabIndex = 0;
    handle.setAttribute("role", "separator");
    handle.setAttribute("aria-orientation", side === "bottom" ? "horizontal" : "vertical");
    handle.setAttribute("aria-label", { left: "Layers width", right: "Panel width", bottom: "Dock height" }[side]);
    handle.setAttribute("aria-valuemin", String(split.min));
    handle.setAttribute("aria-valuemax", String(split.max));
    handle.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", (event) => {
      if (!handle.hasPointerCapture(event.pointerId)) return;
      // A folded dock dragged by its edge is opened.
      if (side === "bottom" && !unfolded) {
        unfold(true);
        apply();
      }
      setSplit(side, side === "left" ? event.clientX : side === "right" ? window.innerWidth - event.clientX : window.innerHeight - event.clientY);
    });
    handle.addEventListener("keydown", (event) => {
      // Growing the panel: away from its own edge.
      const [grow, shrink] = { left: ["ArrowRight", "ArrowLeft"], right: ["ArrowLeft", "ArrowRight"], bottom: ["ArrowUp", "ArrowDown"] }[side];
      if (event.key !== grow && event.key !== shrink) return;
      event.preventDefault();
      setSplit(side, current(side) + (event.key === grow ? 16 : -16));
    });
  }
  // A smaller window re-clamps every split that was set.
  window.addEventListener("resize", () => {
    for (const side of Object.keys(sizes) as (keyof typeof SPLITS)[]) if (sizes[side] !== undefined) setSplit(side, sizes[side]!);
  });

  apply(false);
  return {
    get mode() {
      return mode;
    },
    showing,
    covering() {
      if (mode === "play" || !phone.matches || drawer === null || drawer === "graph") return undefined;
      // A sheet in the drawer that stands over more than it (an open sound) says so with data-covers.
      const holder = panel(isDock(drawer) ? "dock" : drawer);
      const box = (holder.querySelector<HTMLElement>("[data-covers]") ?? holder).getBoundingClientRect();
      // A drawer put away (a sound previewing over the whole scene) covers nothing.
      if (box.height === 0) return undefined;
      // Beside the scene (a phone on its side), it is open and covers nothing: its top is the screen's foot.
      return box.left > 0 ? new DOMRect(box.left, window.innerHeight, box.width, 0) : box;
    },
    open(next) {
      // On a larger screen the Sounds are a tab of the dock.
      if (!phone.matches && next === "sounds" && !showing(next)) {
        dock = next;
        unfold(true);
        apply();
      }
      if (!phone.matches || drawer === next) return;
      drawer = next;
      centre = "scene";
      if (next === "sounds") dock = next;
      apply();
    },
    debug,
    overPad(on) {
      if (mode !== "play" || overPad === on) return;
      overPad = on;
      apply();
    },
    setMode(next) {
      mode = next;
      apply();
    },
  };
}
