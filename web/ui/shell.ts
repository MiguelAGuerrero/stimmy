// The editor's shell: which panels show, in Edit and in Play, on a desktop and
// on a phone (docs/editor-plan.md).
//
//   desktop   docked panels: the Hierarchy on the left, the Inspector on the
//             right, the Scene view in the centre with the Graph as a second
//             tab, and a dock along the bottom with its own tabs. The splits
//             between them can be dragged.
//   phone     the Scene view under a top bar, and a tab bar along the bottom.
//             A tab opens its panel as a drawer over the lower half of the
//             scene, which stays visible and touchable above it; the Graph
//             opens over the whole of it.
//   play      the scene alone, with a faint button back to Edit.
//
// It only shows and hides; the page builds what goes in each panel, and is told
// whenever what shows changes. In the page:
//   [data-panel="name"]   a panel (hierarchy, inspector, dock, devices, timeline, console, project, graph)
//   [data-mode-toggle]    the Edit/Play button
//   [data-centre="name"]  a tab of the centre (scene, graph), desktop
//   [data-dock="name"]    a tab of the bottom dock (devices, timeline, console, project), desktop
//   [data-drawer="name"]  a tab of the tab bar (hierarchy, inspector, devices, graph, timeline), phone.
//                         On a phone the Timeline drawer holds the Console under it,
//                         and the Project panel is not shown
//   [data-close]          closes the panel it is in: back to the scene
//   [data-split="side"]   a handle that resizes the left, right or bottom split

export type Mode = "edit" | "play";
/** What can be shown. The Scene view is a panel too: on a desktop the Graph tab hides it. */
export type Panel = "scene" | "graph" | "hierarchy" | "inspector" | DockPanel;
type DockPanel = "devices" | "timeline" | "console" | "project" | "sounds";
const DOCK: readonly string[] = ["devices", "timeline", "console", "project", "sounds"];
const isDock = (name: string): name is DockPanel => DOCK.includes(name);

export interface Shell {
  readonly mode: Mode;
  /** Whether a panel is on screen now. */
  showing(panel: Panel): boolean;
  /** The part of the screen a drawer covers over the scene, if one is open (phones only). */
  covering(): DOMRect | undefined;
  setMode(mode: Mode): void;
  /** Bring a dock panel to the front: its dock tab, or on a phone its drawer. */
  open(panel: "devices" | "timeline"): void;
}

/** The phone layout: narrow, or short (a phone on its side, 36.H1). */
export const PHONE = "(max-width: 799px), (max-height: 500px)";
/** Splits, in CSS pixels: where each starts, and how far each may go. */
/** The least the scene keeps across, or down, when splits are dragged, in CSS pixels. */
const SCENE_LEAST = 240;
const SPLITS = {
  left: { variable: "--left", start: 230, min: 140, max: 420 },
  right: { variable: "--right", start: 340, min: 260, max: 640 },
  bottom: { variable: "--bottom", start: 240, min: 120, max: 640 },
} as const;

/** Attach the shell to the page. `onChange` is called whenever what shows changes, not on attaching. */
export function attachShell(root: HTMLElement, initial: Mode, onChange: () => void): Shell {
  const phone = window.matchMedia(PHONE);
  const panel = (name: string) => root.querySelector<HTMLElement>(`[data-panel="${name}"]`)!;
  let mode: Mode = initial;
  /** The centre's tab and the dock's tab, on a desktop. */
  let centre: "scene" | "graph" = "scene";
  let dock: DockPanel = "devices";
  /** The open drawer on a phone, if any. */
  let drawer: Panel | null = null;

  const showing = (name: Panel): boolean => {
    if (mode === "play") return name === "scene";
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
    root.dataset.mode = mode;
    for (const name of ["hierarchy", "inspector", "graph", ...DOCK] as Panel[]) panel(name).hidden = !showing(name);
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
    // A tab list's selected tab is its one stop for Tab; arrows move between them.
    for (const list of root.querySelectorAll<HTMLElement>(".tabs[role=tablist]")) {
      for (const tab of list.querySelectorAll<HTMLElement>("[role=tab]")) tab.tabIndex = tab.getAttribute("aria-selected") === "true" ? 0 : -1;
    }
    const toggle = root.querySelector<HTMLButtonElement>("[data-mode-toggle]")!;
    toggle.textContent = mode === "edit" ? "Play mode" : "Edit";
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
      const tabs = [...list.querySelectorAll<HTMLElement>("[role=tab]")];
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
      if (name === "graph") centre = drawer === "graph" ? "graph" : "scene";
      if (name === "devices" || name === "timeline" || name === "sounds") dock = name;
      apply();
    });
  }
  const close = () => {
    const was = drawer;
    if (phone.matches) drawer = null;
    else centre = "scene";
    apply();
    // Focus goes back to the button that opened the drawer, if it was inside.
    if (was !== null && phone.matches) root.querySelector<HTMLElement>(`[data-drawer="${was}"]`)?.focus();
  };
  for (const button of root.querySelectorAll("[data-close]")) button.addEventListener("click", close);
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || mode === "play") return;
    if ((phone.matches && drawer !== null) || (!phone.matches && centre === "graph")) close();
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
    const room = side === "bottom"
      ? window.innerHeight - top - SCENE_LEAST
      : window.innerWidth - SCENE_LEAST - current(side === "left" ? "right" : "left");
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
    handle.setAttribute("aria-label", side === "left" ? "Hierarchy width" : side === "right" ? "Inspector width" : "Dock height");
    handle.setAttribute("aria-valuemin", String(split.min));
    handle.setAttribute("aria-valuemax", String(split.max));
    handle.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", (event) => {
      if (!handle.hasPointerCapture(event.pointerId)) return;
      setSplit(side, side === "left" ? event.clientX : side === "right" ? window.innerWidth - event.clientX : window.innerHeight - event.clientY);
    });
    handle.addEventListener("keydown", (event) => {
      // Growing the panel: right for the left split, left for the right one, up for the dock.
      const grow = side === "left" ? "ArrowRight" : side === "right" ? "ArrowLeft" : "ArrowUp";
      const shrink = side === "left" ? "ArrowLeft" : side === "right" ? "ArrowRight" : "ArrowDown";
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
      const box = panel(isDock(drawer) ? "dock" : drawer).getBoundingClientRect();
      // A drawer put away (a sound previewing over the whole scene) covers nothing.
      return box.height === 0 ? undefined : box;
    },
    setMode(next) {
      mode = next;
      apply();
    },
    open(name) {
      dock = name;
      if (phone.matches) {
        drawer = name;
        centre = "scene";
      }
      apply();
    },
  };
}
