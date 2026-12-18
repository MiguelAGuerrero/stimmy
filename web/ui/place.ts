// Keeping the editor's place when a panel is rebuilt: the focused control
// (found again by its `data-key`, or its aria-label), and the scroll of the
// panel and of every scrolling part inside it. Only for a rebuild of the same
// thing: a panel built for another entity starts afresh (finding 28.1).
//
// A panel that is hidden reads every scroll as 0, and can't be scrolled: its
// place is remembered from when it last showed, and put back when it shows
// again (39.L2).

interface Place {
  top: number;
  /** For each selector, the scroll of each element it matches, in order. */
  lefts: number[][];
}

const remembered = new WeakMap<HTMLElement, Place>();

const showing = (element: HTMLElement) => element.getClientRects().length > 0;

/** Note where `container` is, then call the returned function after rebuilding it to go back there. */
export function keepPlace(container: HTMLElement, key: string, scrollers: readonly string[] = []): () => void {
  const same = container.dataset.place === key;
  container.dataset.place = key;
  if (!same) {
    remembered.delete(container);
    return () => {};
  }
  const active = document.activeElement;
  const focused = active instanceof HTMLElement && container.contains(active) ? (active.dataset.key ?? active.getAttribute("aria-label")) : null;
  // The panel's body scrolls, not the container it fills.
  const scroller = container.closest<HTMLElement>(".body") ?? container;
  const place: Place = showing(container)
    ? {
        top: scroller.scrollTop,
        lefts: scrollers.map((selector) => [...container.querySelectorAll<HTMLElement>(selector)].map((element) => element.scrollLeft)),
      }
    : (remembered.get(container) ?? { top: 0, lefts: [] });
  const apply = () => {
    scroller.scrollTop = place.top;
    scrollers.forEach((selector, i) => {
      [...container.querySelectorAll<HTMLElement>(selector)].forEach((element, j) => {
        const left = place.lefts[i]?.[j];
        if (left !== undefined) element.scrollLeft = left;
      });
    });
    remembered.set(container, place);
  };
  return () => {
    if (focused !== null) {
      const selector = `[data-key="${CSS.escape(focused)}"], [aria-label="${CSS.escape(focused)}"]`;
      container.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    }
    if (showing(container)) return apply();
    remembered.set(container, place);
    // Put back once the panel shows again.
    const watch = new ResizeObserver(() => {
      if (!showing(container)) return;
      watch.disconnect();
      if (container.dataset.place === key) apply();
    });
    watch.observe(container);
  };
}

/** Remember where a showing panel is scrolled, so a rebuild while it is hidden can put it back. */
export function notePlace(container: HTMLElement, scrollers: readonly string[] = []): void {
  if (!showing(container)) return;
  const scroller = container.closest<HTMLElement>(".body") ?? container;
  remembered.set(container, {
    top: scroller.scrollTop,
    lefts: scrollers.map((selector) => [...container.querySelectorAll<HTMLElement>(selector)].map((element) => element.scrollLeft)),
  });
}
