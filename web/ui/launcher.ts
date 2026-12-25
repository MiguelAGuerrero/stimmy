// The launcher: what the app opens on, before any scene (web/start.ts). The
// scene last opened, the person's own with New scene first, then the presets
// (the built-in scenes), each a card with a still of it (render/stills.ts).
// Opening one is going to its address (scenes/index.ts); the scene's own way
// back here is Scenes (`goHome`). Each card has a ⋯: how a built-in scene is
// played; for the person's own, Rename, and Delete with its Undo.

import { LIBRARY } from "../library.ts";
import { forgetStill, keepStill, stillArea, stillShort } from "../opening.ts";
import { arrived, missing } from "../render/arrived.ts";
import { createStills } from "../render/stills.ts";
import { BUILT_IN, lastScene, pickScene, readMine, rooted, SCENES } from "../scenes/index.ts";
import { deleteMine, mineScenes, newMine, renameMine, restoreMine, takeDeleted } from "../scenes/mine.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import { reveal } from "./shell.ts";

/** The person's own scenes, the one last changed first. */
export function mineByChanged(all: Readonly<Record<string, { readonly changed: number }>>): string[] {
  return Object.entries(all).sort(([, a], [, b]) => (b.changed || 0) - (a.changed || 0)).map(([name]) => name);
}

/** The presets' stills drawn in this page: a preset does not change, so opened again the launcher has them at once. */
const drawnStills = new Map<string, HTMLCanvasElement>();

/** Show the launcher in `container`. Returns what puts it away. */
export function openLauncher(container: HTMLElement): () => void {
  readMine();
  /** The stills still to be drawn, by card. */
  const waiting = new Map<HTMLCanvasElement, string>();
  const still = (name: string) => {
    const canvas = el("canvas", "");
    // What is seen in its place if it cannot be drawn.
    const place = el("span", "launch-still loads", canvas, icon("scene"));
    place.setAttribute("aria-hidden", "true");
    const drawn = drawnStills.get(name);
    if (drawn === undefined || stillShort(name)) waiting.set(canvas, name);
    if (drawn !== undefined) {
      [canvas.width, canvas.height] = [drawn.width, drawn.height];
      canvas.getContext("2d")!.drawImage(drawn, 0, 0);
      arrived(canvas, false);
    }
    return place;
  };
  const button = (className: string, run: () => void, ...children: (Node | string)[]) => {
    const made = el("button", className, ...children);
    made.type = "button";
    made.addEventListener("click", run);
    return made;
  };
  const card = (name: string) => {
    const { label, about } = SCENES[name]!;
    const made = button("launch-card", () => pickScene(name, undefined, made.querySelector("canvas")!), still(name), el("span", "launch-name", label));
    made.dataset.scene = name;
    made.title = about;
    return made;
  };
  /** The menu open, closed by a touch anywhere else, Escape, or another opened. */
  let closeMenu = () => {};
  /** A scene's card with ⋯ on it, which opens `menu`. */
  const withMore = (name: string, menu: HTMLElement) => {
    const opens = card(name);
    const more = button("launch-more", () => {
      const was = !menu.hidden;
      closeMenu();
      if (was) return;
      menu.hidden = false;
      more.setAttribute("aria-expanded", "true");
      closeMenu = () => {
        menu.hidden = true;
        more.setAttribute("aria-expanded", "false");
        closeMenu = () => {};
      };
      // At the end of its card, unless that puts it off the screen.
      menu.style.right = "";
      menu.style.right = `${Math.min(0, menu.getBoundingClientRect().left - 12)}px`;
      reveal(menu);
      (menu.querySelector("button") ?? menu).focus({ preventScroll: true });
    }, icon("more"));
    more.setAttribute("aria-expanded", "false");
    menu.classList.add("launch-menu");
    menu.hidden = true;
    const holder = el("div", "launch-own", opens, more, menu);
    holder.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || menu.hidden) return;
      closeMenu();
      more.focus();
    });
    called(holder, SCENES[name]!.label);
    return { holder, more };
  };
  /** A built-in scene: ⋯ says how it is played. */
  const preset = (name: string) => {
    const said = el("div", "", el("p", "launch-about", SCENES[name]!.about));
    said.tabIndex = -1;
    said.setAttribute("role", "note");
    return withMore(name, said).holder;
  };
  /** One of the person's own: ⋯ has what can be done to it. */
  const own = (name: string) => {
    const item = (glyph: Parameters<typeof icon>[0], label: string, run: () => void) => {
      const made = button("", () => {
        closeMenu();
        run();
      }, icon(glyph), label);
      made.setAttribute("role", "menuitem");
      return made;
    };
    const remove = item("trash", "Delete", () => removeOwn(name, holder));
    remove.classList.add("launch-delete");
    const menu = el("div", "",
      item("edit", "Rename", () => rename(name, holder, more)),
      remove);
    menu.setAttribute("role", "menu");
    const { holder, more } = withMore(name, menu);
    more.setAttribute("aria-haspopup", "menu");
    return holder;
  };
  /** Show what a scene is called, on its card. */
  const called = (holder: HTMLElement, label: string) => {
    holder.querySelector(".launch-name")!.textContent = label;
    holder.querySelector(".launch-more")!.setAttribute("aria-label", `More for ${label}`);
  };
  /** Its name typed where it is shown: kept by Enter or a touch elsewhere, left by Escape. */
  const rename = (name: string, holder: HTMLElement, more: HTMLElement) => {
    const now = SCENES[name]!.label;
    const field = Object.assign(el("input", "launch-field"), { type: "text", value: now, enterKeyHint: "done", autocomplete: "off" });
    field.setAttribute("aria-label", "Name of this scene");
    let done = false;
    const finish = (keep: boolean) => {
      if (done) return;
      done = true;
      let label = field.value.trim();
      field.remove();
      if (!keep || label === "" || label === now) return;
      try {
        label = renameMine(name, label, Object.keys(SCENES).filter((it) => it !== name).map((it) => SCENES[it]!.label));
      } catch (error) {
        return say(`The name could not be kept: ${error instanceof Error ? error.message : String(error)}`);
      }
      SCENES[name] = { ...SCENES[name]!, label };
      called(holder, label);
      if (name === last) container.querySelector(".launch-last b")!.textContent = label;
    };
    field.addEventListener("blur", () => finish(true));
    field.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== "Escape") return;
      // The key is the field's alone: it does not go on to press ⋯, which has the focus next.
      event.preventDefault();
      event.stopPropagation();
      finish(event.key === "Enter");
      more.focus();
    });
    holder.append(field);
    field.focus();
    field.select();
  };
  /** Delete a scene of one's own, its card gone from the page; Undo puts both back. */
  const removeOwn = (name: string, holder: HTMLElement) => {
    const { label } = SCENES[name]!;
    let was: ReturnType<typeof deleteMine>;
    try {
      was = deleteMine(name);
    } catch (error) {
      return say(`${label} could not be deleted: ${error instanceof Error ? error.message : String(error)}`);
    }
    const shown = name === last ? [holder, container.querySelector<HTMLElement>(".launch-last")!] : [holder];
    for (const it of shown) it.hidden = true;
    if (was === undefined) return say(`${label} was already deleted`);
    const entry = was;
    say(`${label} deleted`, button("", () => {
      try {
        // Its number taken since, in another window: read afresh.
        if (restoreMine(name, entry) !== name) return location.reload();
      } catch (error) {
        return say(`${label} could not be brought back: ${error instanceof Error ? error.message : String(error)}`);
      }
      for (const it of shown) it.hidden = false;
      note.hidden = true;
    }, "Undo"));
  };
  const section = (title: string, ...cards: HTMLElement[]) => el("section", "", el("h2", "", title), el("div", "launch-grid", ...cards));

  const note = el("p", "launch-note");
  note.setAttribute("role", "status");
  note.hidden = true;
  const say = (text: string, ...actions: HTMLElement[]) => {
    note.replaceChildren(el("span", "", text), ...actions);
    note.hidden = false;
  };
  const fresh = button("launch-card launch-new", () => {
    try {
      const name = newMine();
      // A name freed by a scene deleted is used again.
      forgetStill(name);
      pickScene(name, { add: true });
    } catch (error) {
      say(`No new scene could be kept: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, el("span", "launch-still", icon("add")), el("span", "launch-name", "New scene"));

  const last = lastScene();
  const again = last === undefined ? [] : [button("launch-last", () => pickScene(last, undefined, container.querySelector(".launch-last canvas")!), still(last), el("span", "", el("small", "", "Last opened"), el("b", "", SCENES[last]!.label)), icon("chev"))];
  container.replaceChildren(
    el("div", "sheet-scroll", el("div", "launch-page", el("div", "launch-head", el("h1", "", "stimmy"), button("launch-session", () => (location.href = location.pathname), icon("play"), "Session")), note, ...again,
      section("Your scenes", fresh, ...mineByChanged(mineScenes()).filter((name) => Object.hasOwn(SCENES, name)).map(own)),
      section("Presets", ...Object.keys(BUILT_IN).map(preset)))),
  );
  container.hidden = false;
  const away = new AbortController();
  document.addEventListener("pointerdown", (event) => {
    if (!(event.target instanceof Element) || event.target.closest(".launch-menu, .launch-more") === null) closeMenu();
  }, { signal: away.signal });

  // A scene was deleted just before: said here, with Undo to bring it back and open it.
  const deleted = takeDeleted();
  if (deleted !== undefined) say(`${deleted.entry.label} deleted`, button("", () => pickScene(restoreMine(deleted.name, deleted.entry)), "Undo"));

  if (waiting.size > 0) void drawStills(waiting, away.signal);
  return () => {
    away.abort();
    container.hidden = true;
    container.replaceChildren();
  };
}

/** Of these places down the page, in the order they came, the one to draw first: the first in view, or else the nearest to it. */
export function firstToDraw(places: readonly { readonly top: number; readonly bottom: number }[], height: number): number {
  const away = places.map(({ top, bottom }) => Math.max(0, -bottom, top - height));
  return away.indexOf(Math.min(...away));
}

/** Draw the stills as their cards come into view, one at a time, so the page answers a touch between them. */
async function drawStills(waiting: Map<HTMLCanvasElement, string>, away: AbortSignal): Promise<void> {
  let stills: Awaited<ReturnType<typeof createStills>>;
  const area = stillArea();
  try {
    stills = await createStills(LIBRARY, area);
  } catch (error) {
    // The names are enough to open one by.
    for (const canvas of waiting.keys()) missing(canvas);
    return console.warn("no stills:", error);
  }
  // Put away while the renderer was being made.
  if (away.aborted) return stills.dispose();
  /** In view or nearly, and not drawn yet. */
  const seen = new Set<HTMLCanvasElement>();
  let drawing = false;
  let disposed = false;
  /** All drawn, or put away: the renderer's GPU context is given back, once. */
  const done = () => {
    if (disposed) return;
    disposed = true;
    watch.disconnect();
    stills.dispose();
  };
  const next = () => {
    if (away.aborted) return;
    const near = [...seen];
    const canvas = near[firstToDraw(near.map((it) => it.getBoundingClientRect()), innerHeight)];
    if (canvas === undefined) {
      drawing = false;
      if (waiting.size === 0) done();
      return;
    }
    drawing = true;
    const name = waiting.get(canvas)!;
    waiting.delete(canvas);
    seen.delete(canvas);
    watch.unobserve(canvas);
    try {
      const all = stills.draw(rooted(SCENES[name]!.scene), canvas);
      arrived(canvas);
      if (Object.hasOwn(BUILT_IN, name)) drawnStills.set(name, canvas);
      keepStill(name, all, area);
    } catch (error) {
      // Kept by an older version, or damaged: opened, it says why (main.ts).
      console.warn(`no still of ${name}:`, error);
      missing(canvas);
    }
    setTimeout(next, 16);
  };
  const watch = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      // Scrolled past before its turn: the ones in view now go first.
      if (isIntersecting) seen.add(target as HTMLCanvasElement);
      else seen.delete(target as HTMLCanvasElement);
    }
    if (!drawing) next();
  }, { rootMargin: "200px" });
  away.addEventListener("abort", done, { once: true });
  for (const canvas of waiting.keys()) watch.observe(canvas);
}
