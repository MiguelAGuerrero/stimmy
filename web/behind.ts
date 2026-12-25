// The scene left open behind the launcher. Going back to the launcher from a
// scene does not load the page again: the launcher is laid over the scene,
// which is held as it was (nothing steps, draws or sounds), and touching its
// card goes back to it. Another scene is still another page (scenes/index.ts).
//
// The address says which of the two shows, as when they were two pages: the
// browser's back and forward go between them.

/** The scene running in this page, as main.ts gives it. */
export interface Behind {
  /** Its name now: a built-in one edited becomes one of the person's own. */
  readonly name: () => string;
  /** Whether there still is one of that name: it may be deleted from its card, or in another window. */
  readonly kept: () => boolean;
  /** Hold it: let go of everything, and neither step, draw nor sound. */
  readonly leave: () => void;
  /** Go on from where it was held, in the editor or played. */
  readonly back: (mode: "edit" | "play") => void;
}

let behind: Behind | undefined;
let openLauncher: ((container: HTMLElement) => () => void) | undefined;
/** Puts the launcher away, while it is over the scene. */
let close: (() => void) | undefined;

/** The scene has started. `asked`: the scene the address names. */
export function keepBehind(scene: Behind, asked: () => string | undefined): void {
  behind = scene;
  // Ready before it is asked for. Not arrived, the way back loads the page, as it can.
  void import("./ui/launcher.ts").then((it) => (openLauncher = it.openLauncher), () => {});
  window.addEventListener("popstate", () => {
    const name = asked();
    if (name === undefined ? cover() : name === scene.name() && uncover()) return;
    location.reload();
  });
  // Gone back to by the browser from another scene, with the launcher over this one: the scenes may have changed since.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && close !== undefined) location.reload();
  });
  // The editor's keys are not for a scene that is held.
  const launcher = document.querySelector<HTMLElement>("#launcher")!;
  for (const type of ["keydown", "keyup"]) {
    window.addEventListener(type, (event) => {
      if (close !== undefined && !(event.target instanceof Node && launcher.contains(event.target))) event.stopImmediatePropagation();
    }, { capture: true });
    // The launcher's own go no further than it.
    launcher.addEventListener(type, (event) => close !== undefined && event.stopPropagation());
  }
}

function cover(): boolean {
  if (close !== undefined) return true;
  if (behind === undefined || openLauncher === undefined) return false;
  behind.leave();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  document.documentElement.dataset.at = "over";
  close = openLauncher(document.querySelector<HTMLElement>("#launcher")!);
  return true;
}

function uncover(mode: "edit" | "play" = "edit"): boolean {
  if (behind === undefined || !behind.kept()) return false;
  if (close === undefined) return true;
  close();
  close = undefined;
  document.documentElement.dataset.at = "scene";
  behind.back(mode);
  return true;
}

/** Show the launcher over the scene, at `url`; whether it could be, with no page to load. */
export function coverAt(url: URL): boolean {
  if (close !== undefined) return true;
  if (!cover()) return false;
  window.history.pushState(null, "", url);
  return true;
}

/** Go back to `name` at `url`, if it is the scene held behind the launcher, in `mode`; whether it was. */
export function uncoverAt(name: string, url: URL, mode: "edit" | "play"): boolean {
  if (close === undefined || behind?.name() !== name || !behind.kept()) return false;
  window.history.pushState(null, "", url);
  return uncover(mode);
}
