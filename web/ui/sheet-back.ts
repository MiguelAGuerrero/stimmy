// The browser's back on a sheet (Mix, the loop editor, Import, a drawer on a
// phone, the synthesizer, the sequence editor): it closes the sheet, as the
// sheet's own Back does, and the scene stays. While any sheet is open there is
// one entry for them in the browser's history, at the same address, however
// many follow one another; once all are closed any other way, that entry is
// gone back over, unseen by what else listens (web/behind.ts).

import { icon } from "./icons.ts";

/** What the sheets' entry is known by, kept with it by the browser. */
interface Marked { readonly sheet?: boolean }
const onSheet = () => (window.history.state as Marked | null)?.sheet === true;

export interface SheetBack {
  /** The sheet has opened, or is open still. */
  opened(): void;
  /** It has closed, however it was closed. */
  closed(): void;
}

/** The sheets open, the one on top last: how to close each. */
const open: (() => void)[] = [];
/** The address as it was when the last sheet closed: its scene may have been given another name since it opened. */
let leaving: string | undefined;
let listening = false;

function enter(): void {
  // Loaded again with a sheet open, the page is on its entry still.
  if (!onSheet()) window.history.pushState({ sheet: true } satisfies Marked, "", location.href);
}
function listen(): void {
  if (listening) return;
  listening = true;
  window.addEventListener("popstate", (event) => {
    if (leaving !== undefined) {
      event.stopImmediatePropagation();
      if (location.href !== leaving) window.history.replaceState(null, "", leaving);
      leaving = undefined;
      // One opened as the entry was being gone back over.
      if (open.length > 0) enter();
    } else if (!onSheet()) {
      open.at(-1)?.();
      // Only a level up in it, or another under it: there is something to go back from still.
      if (open.length > 0) enter();
    }
  }, { capture: true });
}

/** `close` closes the sheet, or goes up a level in it; closed, it calls `closed`. */
export function backCloses(close: () => void): SheetBack {
  listen();
  return {
    opened() {
      if (open.includes(close)) return;
      open.push(close);
      if (leaving === undefined) enter();
    },
    closed() {
      const at = open.indexOf(close);
      if (at < 0) return;
      open.splice(at, 1);
      // One sheet may give way to another: they share the entry.
      setTimeout(() => {
        // The launcher may have been gone to and come back from over it: that entry is not the sheets'.
        if (open.length > 0 || leaving !== undefined || !onSheet()) return;
        leaving = location.href;
        window.history.back();
      });
    },
  };
}

/** The one way out every sheet has, first in its header: ‹. */
export function backButton(): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "sheet-back";
  button.title = button.ariaLabel = "Back";
  button.append(icon("back"));
  return button;
}
