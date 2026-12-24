// The motions a thing can be given, a picture each under what plays it: what
// its Motions view is while nothing moves it, and what + Add opens there once
// something does. One touched is on
// the thing at once (web/main.ts, `motions`).

import { el } from "./dom.ts";
import { emptyLine } from "./empty-view.ts";
import { icon, type IconName } from "./icons.ts";

/** A motion to pick. */
export interface MotionTile {
  readonly key: string;
  readonly label: string;
  readonly icon: IconName;
  readonly colour: string;
  /** What it does, for a screen reader and a pointer held on it. */
  readonly about: string;
}

/** The tiles of `groups`, each under its name; one with none is left out; `message` over them where nothing moves the thing yet. */
export function motionPicker(groups: readonly { readonly name: string; readonly tiles: readonly MotionTile[] }[], pick: (key: string) => void, message?: string): HTMLElement {
  return el("div", "motion-picker", ...(message === undefined ? [] : [emptyLine(message)]), ...groups.filter(({ tiles }) => tiles.length > 0).map(({ name, tiles }) => {
    const row = el("div", "motion-tiles", ...tiles.map((tile) => {
      const button = el("button", "motion-tile", icon(tile.icon), el("small", "", tile.label));
      button.type = "button";
      button.dataset.motion = tile.key;
      button.style.setProperty("--c", tile.colour);
      button.title = button.ariaDescription = tile.about;
      button.setAttribute("aria-label", `Add ${tile.label}`);
      button.addEventListener("click", () => pick(tile.key));
      return button;
    }));
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", name);
    return el("section", "", el("h4", "sub-h", name), row);
  }));
}
