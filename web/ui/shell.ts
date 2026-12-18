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

/** Below this width the page is laid out for a phone. */
export const PHONE = "(max-width: 799px)";
/** Splits, in CSS pixels: where each starts, and how far each may go. */
const SPLITS = {
  left: { variable: "--left", min: 140, max: 420 },
  right: { variable: "--right", min: 260, max: 640 },
  bottom: { variable: "--bottom", min: 120, max: 640 },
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
    press("[data-drawer]", (value) => value === drawer);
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
  for (const button of root.querySelectorAll<HTMLElement>("[data-drawer]")) {
    button.addEventListener("click", () => {
      const name = button.dataset.drawer as Panel;
      drawer = drawer === name ? null : name;
      // The desktop's tabs follow, so turning the phone round keeps the same panel in front.
      if (name === "graph") centre = drawer === "graph" ? "graph" : "scene";
      if (name === "devices" || name === "timeline" || name === "sounds") dock = name;
      apply();
    });
  }
  const close = () => {
    if (phone.matches) drawer = null;
    else centre = "scene";
    apply();
  };
  for (const button of root.querySelectorAll("[data-close]")) button.addEventListener("click", close);
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || mode === "play") return;
    if ((phone.matches && drawer !== null) || (!phone.matches && centre === "graph")) close();
  });
  phone.addEventListener("change", () => apply());

  // Dragging a split sets the size of the panel on its side.
  for (const handle of root.querySelectorAll<HTMLElement>("[data-split]")) {
    const split = SPLITS[handle.dataset.split as keyof typeof SPLITS];
    handle.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", (event) => {
      if (!handle.hasPointerCapture(event.pointerId)) return;
      const side = handle.dataset.split;
      const size = side === "left" ? event.clientX : side === "right" ? window.innerWidth - event.clientX : window.innerHeight - event.clientY;
      root.style.setProperty(split.variable, `${Math.round(Math.min(Math.max(size, split.min), split.max))}px`);
    });
  }

  apply(false);
  return {
    get mode() {
      return mode;
    },
    showing,
    covering() {
      if (mode === "play" || !phone.matches || drawer === null || drawer === "graph") return undefined;
      return panel(isDock(drawer) ? "dock" : drawer).getBoundingClientRect();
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
