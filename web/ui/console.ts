// The Console, after Unity's Console and Unreal's Output Log: the scene's
// events, newest first, each with who announced it, what it carried and what
// its routes did. A filter keeps one entity's (or template's) events.
//
// Events are kept as they come, whether or not it shows; the list is brought
// up to date only while it shows, a row added per new event and a row removed
// per event no longer kept (`createLog`).

import { el } from "./dom.ts";
import { emptyView } from "./empty-view.ts";
import { icon } from "./icons.ts";

export interface ConsoleEntry {
  /** The scene's time when it was announced. */
  readonly time: number;
  /** Who announced it: an entity's or a template's name in the scene, for the filter. */
  readonly from: string;
  /** Who, as the editor names them ("ring 2"). */
  readonly who: string;
  readonly event: string;
  /** What it carried, as text. */
  readonly carried: string;
  /** What its routes did, as text; empty if nothing. */
  readonly did: string;
}

export interface Console {
  add(entry: ConsoleEntry): void;
  /** Bring the list up to date. Call while it shows. */
  update(): void;
}

/** The most events kept, and shown. */
const KEEP = 200;

/**
 * The Console's bookkeeping, apart from the page: the last `keep` entries,
 * and since the list was last brought up to date, which were added and which
 * evicted.
 */
export interface Log<T> {
  add(entry: T): void;
  /** The entries kept, oldest first. */
  readonly entries: readonly T[];
  /** What changed since the last call: entries added (oldest first) and evicted, each once. */
  take(): { added: T[]; evicted: T[] };
  clear(): void;
}

export function createLog<T>(keep: number): Log<T> {
  const entries: T[] = [];
  /** How many of `entries`, from the end, were added since the last `take`. */
  let fresh = 0;
  let evicted: T[] = [];
  return {
    entries,
    add(entry) {
      entries.push(entry);
      fresh++;
      if (entries.length > keep) {
        const gone = entries.shift()!;
        // An entry evicted before it was ever taken was never shown.
        if (fresh > entries.length) fresh--;
        else evicted.push(gone);
      }
    },
    take() {
      const added = fresh === 0 ? [] : entries.slice(entries.length - fresh);
      const out = { added, evicted };
      fresh = 0;
      evicted = [];
      return out;
    },
    clear() {
      entries.length = 0;
      fresh = 0;
      evicted = [];
    },
  };
}

/** `sources`: what the filter offers, as scene names and labels. `time` formats the scene's time; `play` puts the scene in Play, where events come from. */
export function createConsole(container: HTMLElement, sources: readonly { name: string; label: string }[], time: (seconds: number) => string, play: () => void): Console {
  const log = createLog<ConsoleEntry>(KEEP);
  /** The row showing each entry, if it shows. */
  const rows = new Map<ConsoleEntry, HTMLElement>();
  let filter = "";

  // Whose events: everyone, or one entity, as a segmented switch; Clear as an icon.
  const choose = el("div", "segmented");
  choose.setAttribute("role", "radiogroup");
  choose.setAttribute("aria-label", "Show the events of");
  const options = [{ name: "", label: "all" }, ...sources];
  const buttons = options.map((source) => {
    const button = el("button", "", source.label);
    button.type = "button";
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", String(source.name === filter));
    button.addEventListener("click", () => {
      filter = source.name;
      for (const [i, other] of buttons.entries()) other.setAttribute("aria-checked", String(options[i]!.name === filter));
      rebuild();
    });
    choose.append(button);
    return button;
  });
  const clear = el("button", "icon-button clear", icon("reset"));
  clear.type = "button";
  clear.setAttribute("aria-label", "Clear the events");
  clear.title = "Clear";
  const list = el("ol", "log");
  list.setAttribute("aria-label", "Events, newest first");
  const empty = el("div", "console-empty");
  /** What is said of nothing: no events at all, or none of the one source picked. */
  const showEmpty = (none: boolean) => {
    empty.hidden = !none;
    if (!none) return;
    const of = options.find((source) => source.name === filter);
    empty.replaceChildren(filter === "" || of === undefined ? emptyView("No events yet", { label: "Play the scene", icon: "play", run: play })
      : emptyView(`No events from ${of.label} yet`, { label: "Show all", icon: "console", run: () => buttons[0]!.click() }));
  };
  showEmpty(true);
  container.replaceChildren(el("div", "console-bar", choose, clear), empty, list);

  /** A cell, with its whole text as a title in case it is cut short. */
  const cell = (tag: "span" | "b", className: string, text: string) => {
    const node = el(tag, className, text);
    if (text !== "") node.title = text;
    return node;
  };
  const row = (entry: ConsoleEntry) => {
    const li = el(
      "li",
      "",
      cell("span", "at", time(entry.time)),
      cell("span", "who", entry.who),
      cell("b", "", entry.event),
      cell("span", "carried", entry.carried),
      cell("span", "did", entry.did === "" ? "" : `→ ${entry.did}`),
    );
    rows.set(entry, li);
    return li;
  };
  const keeps = (entry: ConsoleEntry) => filter === "" || entry.from === filter;
  const rebuild = () => {
    log.take();
    rows.clear();
    const kept = log.entries.filter(keeps);
    list.replaceChildren(...kept.reverse().map(row));
    showEmpty(kept.length === 0);
  };
  clear.addEventListener("click", () => {
    log.clear();
    rebuild();
  });

  return {
    add(entry) {
      log.add(entry);
    },
    update() {
      const { added, evicted } = log.take();
      if (added.length === 0 && evicted.length === 0) return;
      for (const entry of evicted) {
        rows.get(entry)?.remove();
        rows.delete(entry);
      }
      for (const entry of added) if (keeps(entry)) list.prepend(row(entry));
      if (empty.hidden !== list.childElementCount > 0) showEmpty(list.childElementCount === 0);
    },
  };
}
