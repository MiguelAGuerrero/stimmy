// Keeping the editor's place when a panel is rebuilt: the focused control
// (found again by its aria-label), and the scroll of the panel and of any
// scrolling parts inside it. Only for a rebuild of the same thing: a panel
// built for another entity starts afresh (finding 28.1).

/** Note where `container` is, then call the returned function after rebuilding it to go back there. */
export function keepPlace(container: HTMLElement, key: string, scrollers: readonly string[] = []): () => void {
  const same = container.dataset.place === key;
  container.dataset.place = key;
  if (!same) return () => {};
  const active = document.activeElement;
  const focused = active instanceof HTMLElement && container.contains(active) ? active.getAttribute("aria-label") : null;
  const top = container.scrollTop;
  const lefts = scrollers.map((selector) => container.querySelector<HTMLElement>(selector)?.scrollLeft ?? 0);
  return () => {
    if (focused !== null) container.querySelector<HTMLElement>(`[aria-label="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
    container.scrollTop = top;
    scrollers.forEach((selector, i) => {
      const scroller = container.querySelector<HTMLElement>(selector);
      if (scroller !== null) scroller.scrollLeft = lefts[i]!;
    });
  };
}
