// The editor's shell: which panels show, in Edit and in Play, on a desktop and
// on a phone (docs/editor-plan.md).
//
//   desktop   docked panels: the Inspector on the right, the scene's entities
//             pinned at its top (the Hierarchy, merged in), the Scene view in the centre,
//             and a dock along the bottom with its own tabs. The splits
//             between them can be dragged.
//   phone     the Scene view under a top bar, and a tab bar along the bottom.
//             A tab opens its panel as a drawer over the foot of the
//             scene, which stays visible and touchable above it.
//   debug     the Graph and the Timeline open from the Inspector's Debug
//             section, not from tabs of their own (step 206). On a desktop each
//             has a tab only while it is open: the Graph beside the View, the
//             Timeline in the dock. On a phone the Graph covers the scene and
//             the Timeline is a drawer, and closing either goes back to Debug.
//   play      the scene and its pad, with a button back to Edit. The Sounds can
//             stand over the pad there, to bring one in, and Play goes on.
//
// It only shows and hides; the page builds what goes in each panel, and is told
// whenever what shows changes. In the page:
//   [data-panel="name"]   a panel (inspector, dock, timeline, console, project, sounds, graph)
//   [data-mode-toggle]    the Edit/Play button
//   [data-centre="name"]  a tab of the centre (scene, graph), desktop
//   [data-dock="name"]    a tab of the bottom dock (timeline, while open; console, project, sounds), desktop
//   [data-scene-tab]      the tab bar's Scene, phone: back to the scene from a drawer; there already, up to its top (the page does it)
//   [data-drawer="name"]  a tab of the tab bar (sounds), phone
//   [data-debug="name"]   a button in the Debug section: opens or closes the graph or the timeline.
//                         On a phone the Timeline drawer holds the Console under it,
//                         and the Project panel is not shown
//   [data-close]          closes the panel it is in: back to the scene, or to Debug from what Debug opened on a phone
//   [data-split="side"]   a handle that resizes the right or bottom split

import { icon } from "./icons.ts";

export type Mode = "edit" | "play";
/** What can be shown. The Scene view is a panel too: on a desktop the Graph tab hides it. */
export type Panel = "scene" | "graph" | "inspector" | DockPanel;
/** What the Inspector's Debug section opens. */
type DebugPanel = "graph" | "timeline";
type DockPanel = "timeline" | "console" | "project" | "sounds";
const DOCK: readonly string[] = ["timeline", "console", "project", "sounds"];
const isDock = (name: string): name is DockPanel => DOCK.includes(name);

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
  open(drawer: "inspector" | "sounds" | null): void;
}

/** The phone layout: narrow, or short (a phone on its side, 36.H1). */
export const PHONE = "(max-width: 799px), (max-height: 500px)";
/** Splits, in CSS pixels: where each starts, and how far each may go. */
/** The least the scene keeps across, or down, when splits are dragged, in CSS pixels. */
const SCENE_LEAST = 240;
const SPLITS = {
  right: { variable: "--right", start: 360, min: 260, max: 640 },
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
  // A bar stuck along the area's top (the Inspector's filters) is room taken: its `scroll-margin-top` says how much.
  const top = view.top + area.clientTop + (parseFloat(getComputedStyle(element).scrollMarginTop) || 0);
  const bottom = top + area.clientHeight;
  if (box.top < top) area.scrollTop -= top - box.top;
  else if (box.bottom > bottom) area.scrollTop += Math.min(box.bottom - bottom, box.top - top);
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
  pinSheets(root);
  const panel = (name: string) => root.querySelector<HTMLElement>(`[data-panel="${name}"]`)!;
  let mode: Mode = initial;
  /** The centre's tab and the dock's tab, on a desktop. */
  let centre: "scene" | "graph" = "scene";
  let dock: DockPanel = "sounds";
  /** The dock's tab to go back to when the Timeline closes. */
  let dockBefore: DockPanel = dock;
  /** The open drawer on a phone, if any. */
  let drawer: Panel | null = null;
  /** In Play, whether the Sounds stand over the pad. */
  let overPad = false;

  const showing = (name: Panel): boolean => {
    if (mode === "play") return name === "scene" || (name === "sounds" && overPad);
    if (phone.matches) {
      if (name === "scene") return drawer !== "graph";
      if (name === "console") return drawer === "timeline";
      return drawer === name;
    }
    if (name === "scene" || name === "graph") return centre === name;
    if (isDock(name)) return dock === name;
    return true;
  };

  /** Show what the state says, and tell the page unless this is the first time. */
  const apply = (notify = true) => {
    if (mode !== "play") overPad = false;
    root.dataset.mode = mode;
    root.toggleAttribute("data-over-pad", overPad);
    for (const name of ["inspector", "graph", ...DOCK] as Panel[]) panel(name).hidden = !showing(name);
    panel("dock").hidden = !DOCK.some((name) => showing(name as Panel));
    const press = (selector: string, on: (value: string) => boolean) => {
      for (const button of root.querySelectorAll<HTMLElement>(selector)) {
        const value = button.dataset.centre ?? button.dataset.dock ?? button.dataset.drawer!;
        button.setAttribute("aria-selected", String(on(value)));
      }
    };
    press("[data-centre]", (value) => value === centre);
    press("[data-dock]", (value) => value === dock);
    // The phone's tab bar opens and closes drawers: disclosure buttons, not tabs (36.M4).
    for (const button of root.querySelectorAll<HTMLElement>("[data-drawer]")) {
      const open = button.dataset.drawer === drawer;
      button.setAttribute("aria-expanded", String(open));
      button.classList.toggle("open", open);
    }
    // The Scene tab is where one is whenever nothing but the scene, or its properties, is over it.
    root.querySelector<HTMLElement>("[data-scene-tab]")?.classList.toggle("open", drawer === null || drawer === "inspector");
    // What Debug opens has a tab only while it is open; the View alone needs no tabs.
    root.querySelector<HTMLElement>('[role=tablist]:has([data-centre])')!.hidden = centre !== "graph";
    root.querySelector<HTMLElement>('[data-dock="timeline"]')!.hidden = dock !== "timeline";
    for (const button of root.querySelectorAll<HTMLElement>("[data-debug]")) button.setAttribute("aria-pressed", String(showing(button.dataset.debug as DebugPanel)));
    // A tab list's selected tab is its one stop for Tab; arrows move between them.
    for (const list of root.querySelectorAll<HTMLElement>(".tabs[role=tablist]")) {
      for (const tab of list.querySelectorAll<HTMLElement>("[role=tab]")) tab.tabIndex = tab.getAttribute("aria-selected") === "true" ? 0 : -1;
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
      dock = button.dataset.dock as typeof dock;
      apply();
    });
  }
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
  /** On a phone, the panel a drawer button opens. */
  const drawerPanel = (name: Panel) => panel(isDock(name) ? "dock" : name);
  for (const button of root.querySelectorAll<HTMLElement>("[data-drawer]")) {
    button.setAttribute("aria-controls", drawerPanel(button.dataset.drawer as Panel).id);
    button.addEventListener("click", (event) => {
      const name = button.dataset.drawer as Panel;
      drawer = drawer === name ? null : name;
      // Opened from the keyboard, focus goes into the drawer.
      if (drawer !== null && event.detail === 0) requestAnimationFrame(() => {
        const opened = drawerPanel(name);
        if (opened.tabIndex < 0) opened.tabIndex = -1;
        opened.focus({ preventScroll: true });
      });
      // The desktop's tabs follow, so turning the phone round keeps the same panel in front.
      centre = "scene";
      if (name === "sounds") dock = name;
      apply();
    });
  }
  /** Where a debug view was opened from on a phone, to go back to. */
  let debugFrom: "inspector" | null = "inspector";
  /** Put away what Debug opened. On a phone, back to Debug, where its button is. */
  const closeDebug = (name: DebugPanel) => {
    if (name === "graph") centre = "scene";
    else dock = dockBefore;
    // On a phone, back to where it was opened from: the Scene drawer's Debug section, or the scene (from the scene's menu).
    if (phone.matches) drawer = debugFrom;
    apply();
    root.querySelector<HTMLElement>(`[data-debug="${name}"]`)?.focus({ preventScroll: true });
  };
  for (const button of root.querySelectorAll<HTMLElement>("[data-debug]")) {
    const name = button.dataset.debug as DebugPanel;
    button.addEventListener("click", (event) => {
      if (showing(name)) return closeDebug(name);
      if (name === "graph") centre = "graph";
      else {
        if (dock !== "timeline") dockBefore = dock;
        dock = "timeline";
      }
      if (phone.matches) {
        debugFrom = drawer === "inspector" ? "inspector" : null;
        for (const back of root.querySelectorAll<HTMLElement>(".dock-back, .graph-sheet [data-close]")) if (back.textContent === "Debug" || back.textContent === "Scene") back.textContent = debugFrom === null ? "Scene" : "Debug";
        drawer = name;
      }
      apply();
      // On a phone the button is now hidden: from the keyboard, focus goes to the way back.
      if (phone.matches && event.detail === 0) panel(name === "graph" ? "graph" : "dock").querySelector<HTMLElement>("[data-close]")?.focus();
    });
  }
  const close = () => {
    const was = drawer;
    if (phone.matches && (was === "graph" || was === "timeline")) return closeDebug(was);
    if (!phone.matches && centre === "graph") return closeDebug("graph");
    drawer = null;
    apply();
    // Focus goes back to the button that opened the drawer, if it was inside.
    if (was !== null && phone.matches) root.querySelector<HTMLElement>(`[data-drawer="${was}"]`)?.focus();
  };
  for (const button of root.querySelectorAll("[data-close]")) button.addEventListener("click", close);
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (overPad) return root.querySelector<HTMLElement>(".import-back")?.click();
    if (mode === "play") return;
    // A sheet over its drawer (an open sound) closes first, back to the drawer.
    const over = phone.matches ? root.querySelector<HTMLElement>("[data-covers] .back") : null;
    if (over !== null && over.offsetParent !== null) return over.click();
    if ((phone.matches && drawer !== null) || (!phone.matches && centre === "graph")) close();
  });
  phone.addEventListener("change", () => apply());

  // Dragging a split sets the size of the panel on its side. Each is held
  // inside its own range and inside the window, leaving the scene room (36.M1).
  const sizes: Record<keyof typeof SPLITS, number | undefined> = { right: undefined, bottom: undefined };
  const current = (side: keyof typeof SPLITS) => sizes[side] ?? SPLITS[side].start;
  const setSplit = (side: keyof typeof SPLITS, size: number) => {
    const split = SPLITS[side];
    const top = parseFloat(getComputedStyle(root).getPropertyValue("--top")) || 48;
    // What the window leaves once the other side and the scene's least are taken.
    const room = side === "bottom"
      ? window.innerHeight - top - SCENE_LEAST
      : window.innerWidth - SCENE_LEAST;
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
    handle.setAttribute("aria-label", side === "right" ? "Scene panel width" : "Dock height");
    handle.setAttribute("aria-valuemin", String(split.min));
    handle.setAttribute("aria-valuemax", String(split.max));
    handle.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", (event) => {
      if (!handle.hasPointerCapture(event.pointerId)) return;
      setSplit(side, side === "right" ? window.innerWidth - event.clientX : window.innerHeight - event.clientY);
    });
    handle.addEventListener("keydown", (event) => {
      // Growing the panel: left for the Inspector, up for the dock.
      const grow = side === "right" ? "ArrowLeft" : "ArrowUp";
      const shrink = side === "right" ? "ArrowRight" : "ArrowDown";
      if (event.key !== grow && event.key !== shrink) return;
      event.preventDefault();
      setSplit(side, current(side) + (event.key === grow ? 16 : -16));
    });
  }
  // A phone turned on its side and back can keep the tab bar as wide as it was,
  // its second tab past the edge (iOS): the bar is laid out afresh, at once and
  // when the turn has ended.
  const tabs = root.querySelector<HTMLElement>("#tabbar")!;
  const layTabs = () => {
    tabs.style.display = "none";
    void tabs.offsetWidth;
    tabs.style.display = "";
  };
  let turned = 0;
  const turn = () => {
    layTabs();
    window.clearTimeout(turned);
    turned = window.setTimeout(layTabs, 500);
  };
  window.addEventListener("resize", turn);
  // Turned while it was away, too.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) turn();
  });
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
      if (!phone.matches && next === "sounds" && dock !== next) {
        dock = next;
        apply();
      }
      if (!phone.matches || drawer === next) return;
      drawer = next;
      centre = "scene";
      if (next === "sounds") dock = next;
      apply();
    },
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
