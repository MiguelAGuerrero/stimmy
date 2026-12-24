// The browser's back on a sheet that fills the screen (the synthesizer, the
// sequence editor): it closes the sheet, as the sheet's own Back does, and the
// scene stays. While the sheet is open it has an entry of its own in the
// browser's history, at the same address; closed any other way, that entry is
// gone back over, unseen by what else listens (web/behind.ts).

/** What an entry of a sheet's is known by, kept with it by the browser. */
interface Marked { readonly sheet?: boolean }
const onSheet = () => (window.history.state as Marked | null)?.sheet === true;

export interface SheetBack {
  /** The sheet has opened. */
  opened(): void;
  /** It has closed, however it was closed. */
  closed(): void;
}

/** `close` closes the sheet; it calls `closed`. */
export function backCloses(close: () => void): SheetBack {
  let open = false;
  /** The address as it was when the sheet closed: its scene may have been given another name since it opened. */
  let leaving: string | undefined;
  window.addEventListener("popstate", (event) => {
    if (leaving !== undefined) {
      event.stopImmediatePropagation();
      if (location.href !== leaving) window.history.replaceState(null, "", leaving);
      leaving = undefined;
    } else if (open && !onSheet()) {
      open = false;
      close();
    }
  }, { capture: true });
  return {
    opened() {
      if (open) return;
      open = true;
      // Loaded again with a sheet open, the page is on its entry still.
      if (!onSheet()) window.history.pushState({ sheet: true } satisfies Marked, "", location.href);
    },
    closed() {
      if (!open) return;
      open = false;
      // The launcher may have been gone to and come back from over it: that entry is not the sheet's.
      if (!onSheet()) return;
      leaving = location.href;
      window.history.back();
    },
  };
}
