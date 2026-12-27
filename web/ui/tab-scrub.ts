// The drawer's views on a phone, chosen as the list's rows are
// (./layers-panel.ts): the row follows the finger sideways, and the view that
// comes to its middle is opened, there and then. Let go moving, it carries a
// little and comes to rest on one. A touch on a view brings it to the middle
// too. With none open, the row rests from its start, all there is room for in
// sight. The buttons are the focus bar's, made again whenever it draws: where
// the row was is kept here, and it goes on from there.

/** The one of `centres` nearest `at`: the view in the middle. */
export function nearest(centres: readonly number[], at: number): number {
  let best = -1;
  centres.forEach((centre, k) => {
    if (best < 0 || Math.abs(centre - at) < Math.abs(centres[best]! - at)) best = k;
  });
  return best;
}

/** Where the middle of a row `wide` rests over what runs from `start` to `end`, with none open: from its start, or all of it in the middle where it fits. */
export function restsAt(start: number, end: number, wide: number): number {
  return end - start <= wide ? (start + end) / 2 : start + wide / 2;
}

/** How far a finger goes before which way it goes is decided, how long the row takes to come to rest in ms, and the most room given beside a name, in CSS pixels. */
const SETS_OFF = 8;
const GLIDE = 200;
const ROOM = 20;

/** `row` scrubbed while `on` matches. Returns what to call once its buttons are made again; elsewhere that does `otherwise`. */
export function scrubTabs(row: HTMLElement, on: MediaQueryList, otherwise: () => void): () => void {
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  /** What of the row is in its middle, in px along it. */
  let middle = 0;
  /** What was last laid out: another set of views starts where it rests, and does not glide there. */
  let laid = "";
  let gliding = 0;
  let drag: { readonly id: number; readonly x: number; readonly y: number; from: number; way?: "along" | "across"; speed: number; seen: { t: number; at: number } } | undefined;
  let dragged = false;

  const tabs = () => [...row.children] as HTMLElement[];
  const pressed = (all: readonly HTMLElement[]) => all.findIndex((tab) => tab.getAttribute("aria-pressed") === "true");
  const spans = (all: readonly HTMLElement[]) => {
    const zero = row.getBoundingClientRect().left + row.clientLeft - row.scrollLeft;
    return all.map((tab) => {
      const { left, right } = tab.getBoundingClientRect();
      return { start: left - zero, end: right - zero, centre: (left + right) / 2 - zero };
    });
  };
  const centresOf = (all: readonly HTMLElement[]) => spans(all).map(({ centre }) => centre);
  const place = (at: number) => {
    middle = at;
    row.scrollLeft = at - row.clientWidth / 2;
    const its = spans(tabs());
    const [first, last] = [its[0], its.at(-1)];
    if (first === undefined || last === undefined) return;
    // It fades at a side only where a view lies past it.
    row.style.setProperty("--more-left", first.start < row.scrollLeft - 1 ? "28px" : "0px");
    row.style.setProperty("--more-right", last.end > row.scrollLeft + row.clientWidth + 1 ? "28px" : "0px");
  };
  const glide = (to: number) => {
    cancelAnimationFrame(gliding);
    const [from, began] = [middle, performance.now()];
    if (calm.matches || Math.abs(to - from) < 1) return place(to);
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - began) / GLIDE));
      place(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) gliding = requestAnimationFrame(step);
    };
    gliding = requestAnimationFrame(step);
  };
  /** The room beside each name: what fills the row, as far as that goes. */
  const room = (all: readonly HTMLElement[]) => {
    row.style.setProperty("--tab-room", "0px");
    const its = spans(all);
    const spare = row.clientWidth - (its.at(-1)!.end - its[0]!.start) - 8;
    row.style.setProperty("--tab-room", `${Math.min(ROOM, Math.max(0, spare / all.length / 2))}px`);
  };
  const settle = () => {
    const all = tabs();
    if (!on.matches || all.length === 0 || row.clientWidth === 0) return;
    const now = `${row.clientWidth} ${all.map((tab) => tab.dataset.value ?? tab.textContent).join("|")}`;
    const same = now === laid;
    if (!same) {
      laid = now;
      room(all);
    }
    const k = pressed(all);
    const its = spans(all);
    if (drag?.way === "along") {
      // Drawn again under the finger: the same views stay where they were; others go on from the one open.
      if (!same && k >= 0) {
        drag.from += its[k]!.centre - middle;
        middle = its[k]!.centre;
      }
      return place(middle);
    }
    const to = k >= 0 ? its[k]!.centre : restsAt(its[0]!.start, its.at(-1)!.end, row.clientWidth);
    if (same) return glide(to);
    cancelAnimationFrame(gliding);
    place(to);
  };
  const open = (k: number) => {
    const all = tabs();
    if (all[k] === undefined || k === pressed(all)) return;
    all[k].click();
    settle();
  };

  row.addEventListener("click", (event) => {
    // A drag is not a touch on what it ended over; what is opened as it goes, or by a key, has no `detail`.
    if (!dragged || event.detail === 0) return;
    event.stopPropagation();
    event.preventDefault();
  }, true);
  row.addEventListener("pointerdown", (event) => {
    if (drag !== undefined) return;
    dragged = false;
    if (!on.matches || (event.pointerType === "mouse" && event.button !== 0)) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: middle, speed: 0, seen: { t: performance.now(), at: middle } };
    const ended = new AbortController();
    const { signal } = ended;
    // Heard on the window: the button it began on is made again as views open.
    window.addEventListener("pointermove", (e) => {
      if (drag === undefined || e.pointerId !== drag.id) return;
      const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
      if (drag.way === undefined) {
        if (Math.hypot(dx, dy) < SETS_OFF) return;
        drag.way = Math.abs(dx) > Math.abs(dy) ? "along" : "across";
        dragged = true;
        if (drag.way === "along") {
          cancelAnimationFrame(gliding);
          row.setPointerCapture(e.pointerId);
          // From where it set off, so it does not jump as it starts.
          drag.from = middle + dx;
        }
      }
      if (drag.way !== "along") return;
      const centres = centresOf(tabs());
      if (centres.length === 0) return;
      place(Math.max(centres[0]! - ROOM, Math.min(centres.at(-1)! + ROOM, drag.from - dx)));
      const now = performance.now();
      if (now - drag.seen.t > 16) {
        drag.speed = 0.6 * drag.speed + 0.4 * ((middle - drag.seen.at) / (now - drag.seen.t));
        drag.seen = { t: now, at: middle };
      }
      open(nearest(centres, middle));
    }, { signal });
    const up = (e: PointerEvent) => {
      if (drag === undefined || e.pointerId !== drag.id) return;
      ended.abort();
      const { way, speed, seen } = drag;
      drag = undefined;
      if (way !== "along") return;
      const carried = e.type === "pointerup" && performance.now() - seen.t < 80 ? speed * 180 : 0;
      open(nearest(centresOf(tabs()), middle + carried));
      settle();
    };
    window.addEventListener("pointerup", up, { signal });
    window.addEventListener("pointercancel", up, { signal });
  });
  new ResizeObserver(settle).observe(row);
  on.addEventListener("change", () => {
    laid = "";
    settle();
  });
  return () => void requestAnimationFrame(on.matches ? settle : otherwise);
}
