// The Console, after Unity's Console and Unreal's Output Log: the scene's
// events, newest first, each with who announced it, what it carried and what
// its routes did. A filter keeps one entity's (or template's) events.
//
// Events are kept as they come, whether or not it shows; the list is brought
// up to date only while it shows, a row added per new event.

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

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** `sources`: what the filter offers, as scene names and labels. `time` formats the scene's time. */
export function createConsole(container: HTMLElement, sources: readonly { name: string; label: string }[], time: (seconds: number) => string): Console {
  const entries: ConsoleEntry[] = [];
  /** How many entries the list has seen, whether or not the filter showed them. */
  let shown = 0;
  let filter = "";

  const choose = el("select", "field");
  choose.setAttribute("aria-label", "Show the events of");
  choose.add(new Option("every entity", ""));
  for (const source of sources) choose.add(new Option(source.label, source.name));
  const clear = el("button", "clear", "Clear");
  clear.type = "button";
  const list = el("ol", "log");
  list.setAttribute("aria-label", "Events, newest first");
  const empty = el("p", "hint", "No events yet. Tap a circle.");
  container.replaceChildren(el("div", "console-bar", el("label", "", "Show ", choose), clear), empty, list);

  const row = (entry: ConsoleEntry) =>
    el(
      "li",
      "",
      el("span", "at", time(entry.time)),
      el("span", "who", entry.who),
      el("b", "", entry.event),
      el("span", "carried", entry.carried),
      el("span", "did", entry.did === "" ? "" : `→ ${entry.did}`),
    );
  const rebuild = () => {
    const kept = entries.filter((e) => filter === "" || e.from === filter);
    list.replaceChildren(...kept.reverse().map(row));
    shown = entries.length;
    empty.hidden = kept.length > 0;
  };
  choose.addEventListener("change", () => {
    filter = choose.value;
    rebuild();
  });
  clear.addEventListener("click", () => {
    entries.length = 0;
    rebuild();
  });

  return {
    add(entry) {
      entries.push(entry);
      if (entries.length > KEEP) {
        entries.shift();
        shown = Math.max(shown - 1, 0);
      }
    },
    update() {
      if (shown === entries.length) return;
      for (const entry of entries.slice(shown)) if (filter === "" || entry.from === filter) list.prepend(row(entry));
      shown = entries.length;
      while (list.childElementCount > KEEP) list.lastElementChild!.remove();
      empty.hidden = list.childElementCount > 0;
    },
  };
}
