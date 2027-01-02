// The launcher: what the app opens on, before any scene (web/start.ts). The
// scene last opened, the person's own with New scene first, then the presets
// (the built-in scenes), each a card with a still of it (render/stills.ts).
// On each picture are two ways in, Play and Edit; the card itself is Edit.
// Opening one is going to its address (scenes/index.ts); the scene's own way
// back here is Scenes (`goHome`). A card of the person's own has a ⋯: Edit,
// Rename, Export to a file, and Delete with its Undo. Import, beside their heading,
// brings scenes from files (scenes/file.ts).

import { openSoundStore, type SoundStore } from "../audio/store.ts";
import { LIBRARY } from "../library.ts";
import { forgetStill, keepStill, stillArea, stillShort } from "../opening.ts";
import { arrived, missing } from "../render/arrived.ts";
import { imagesIn, wantImage } from "../render/images.ts";
import { createStills } from "../render/stills.ts";
import { BUILT_IN, lastScene, pickScene, readMine, rooted, SCENES } from "../scenes/index.ts";
import { fileName, keepBrought, readSceneFile, writeSceneFile } from "../scenes/file.ts";
import { deleteMine, mineScenes, newMine, renameMine, restoreMine, takeDeleted, unreadScenes } from "../scenes/mine.ts";
import { el } from "./dom.ts";
import { watched } from "./motion.ts";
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
  let waiting = new Map<HTMLCanvasElement, string>();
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
  /** Open a scene from what shows it: `shown` holds its picture. */
  const open = (name: string, shown: HTMLElement, mode: "edit" | "play" = "edit") => pickScene(name, undefined, shown.querySelector("canvas")!, mode);
  /** The two ways into a scene, side by side: played at once, or edited. */
  const ways = (name: string, shown: () => HTMLElement) => {
    const way = (mode: "edit" | "play", says: string) => {
      const made = button("launch-way", () => open(name, shown(), mode), el("span", "", icon(mode)));
      made.dataset.way = says;
      return made;
    };
    return el("div", "launch-ways", way("play", "Play"), way("edit", "Edit"));
  };
  /** Say which scene each of its two ways opens. */
  const named = (holder: HTMLElement, label: string) => {
    for (const way of holder.querySelectorAll<HTMLElement>(".launch-way")) way.setAttribute("aria-label", `${way.dataset.way} ${label}`);
  };
  const card = (name: string) => {
    const { label } = SCENES[name]!;
    const opens = button("launch-card", () => open(name, holder), still(name), el("span", "launch-name", label));
    opens.dataset.scene = name;
    const holder: HTMLElement = el("div", "launch-held", opens, ways(name, (): HTMLElement => holder));
    named(holder, label);
    return holder;
  };
  /** The menu open, closed by a touch anywhere else, Escape, or another opened. */
  let closeMenu = () => {};
  /** One of the person's own: its card, with ⋯ for what can be done to it. */
  const own = (name: string) => {
    const holder = card(name);
    holder.classList.add("launch-own");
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
      reveal(menu);
      menu.querySelector("button")!.focus({ preventScroll: true });
    }, icon("more"));
    more.setAttribute("aria-haspopup", "menu");
    more.setAttribute("aria-expanded", "false");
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
    const menu = el("div", "launch-menu",
      item("edit", "Rename", () => rename(name, holder, more)),
      item("export", "Export", () => void exportOwn(name)),
      remove);
    menu.setAttribute("role", "menu");
    menu.hidden = true;
    holder.append(more, menu);
    holder.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || menu.hidden) return;
      closeMenu();
      more.focus();
    });
    called(holder, SCENES[name]!.label);
    return holder;
  };
  /** Show what a scene of one's own is called, on its card. */
  const called = (holder: HTMLElement, label: string) => {
    holder.querySelector(".launch-name")!.textContent = label;
    holder.querySelector(".launch-more")!.setAttribute("aria-label", `More for ${label}`);
    named(holder, label);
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
      if (name === last) {
        const row = container.querySelector<HTMLElement>(".launch-last")!;
        row.querySelector("b")!.textContent = label;
        named(row, label);
      }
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
    const moved = watched(holder.parentElement!);
    for (const it of shown) it.hidden = true;
    moved();
    if (was === undefined) return say(`${label} was already deleted`);
    const entry = was;
    say(`${label} deleted`, button("", () => {
      try {
        // Its number taken since, in another window: read afresh.
        if (restoreMine(name, entry) !== name) return location.reload();
      } catch (error) {
        return say(`${label} could not be brought back: ${error instanceof Error ? error.message : String(error)}`);
      }
      const back = watched(holder.parentElement!);
      for (const it of shown) it.hidden = false;
      back();
      note.hidden = true;
    }, "Undo"));
  };
  /** The sounds kept on this device, opened when first asked for; none where they cannot be. */
  let store: Promise<SoundStore | undefined> | undefined;
  const soundStore = () => (store ??= openSoundStore().catch(() => undefined));
  /** Give a scene of one's own as a file: to the share sheet on a phone that has one for files, or else downloaded. */
  const exportOwn = async (name: string) => {
    const { label } = SCENES[name]!;
    try {
      const entry = mineScenes()[name];
      if (entry === undefined) return say(`${label} was already deleted`);
      const { text, missing: gone } = await writeSceneFile(entry, await (await soundStore())?.list() ?? []);
      const file = new File([text], fileName(label), { type: "application/json" });
      if (!(await give(file))) return;
      say(`${label} exported${gone === 0 ? "" : `, without ${gone === 1 ? "a sound" : `${gone} sounds`} no longer on this device`}`);
    } catch (error) {
      say(`${label} could not be exported: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  /** Bring scenes from files, each one's card put first. */
  const importFiles = async (files: readonly File[]) => {
    const brought: { readonly name: string; readonly label: string }[] = [];
    const refused: string[] = [];
    for (const file of files) {
      try {
        const sounds = await soundStore();
        const it = await keepBrought(readSceneFile(await file.text(), await sounds?.list() ?? []), sounds, Object.values(SCENES).map(({ label }) => label));
        // A name freed by a scene deleted is used again.
        forgetStill(it.name);
        brought.push(it);
        readMine();
        // The first ones may be drawing still: these are drawn beside them.
        waiting = new Map();
        fresh.after(own(it.name));
        void drawStills(waiting, away.signal);
      } catch (error) {
        refused.push(`${file.name} could not be imported: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    const [one] = brought;
    say([...(one === undefined ? [] : [`${brought.map(({ label }) => label).join(", ")} imported`]), ...refused].join(". "), ...(one === undefined || brought.length > 1 ? [] : [button("", () => pickScene(one.name), "Open")]));
  };
  const section = (title: string, tools: readonly HTMLElement[], ...cards: HTMLElement[]) => el("section", "", el("div", "launch-title", el("h2", "", title), ...tools), el("div", "launch-grid", ...cards));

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

  const picker = Object.assign(el("input", ""), { type: "file", accept: ".json,application/json", multiple: true, hidden: true });
  picker.addEventListener("change", () => {
    const files = [...picker.files ?? []];
    picker.value = "";
    if (files.length > 0) void importFiles(files);
  });
  const bring = button("launch-import", () => picker.click(), icon("import"), "Import");

  const last = lastScene();
  /** The scene last opened, in a row of its own. */
  const lately = (name: string) => {
    const { label } = SCENES[name]!;
    const row: HTMLElement = el("div", "launch-last",
      button("launch-again", () => open(name, row), still(name), el("span", "", el("small", "", "Last opened"), el("b", "", label))),
      ways(name, (): HTMLElement => row));
    named(row, label);
    return row;
  };
  const again = last === undefined ? [] : [lately(last)];
  container.replaceChildren(
    el("div", "sheet-scroll", el("div", "launch-page", el("div", "launch-head", el("h1", "", "stimmy"), button("launch-session", () => (location.href = location.pathname), icon("play"), "Session")), note, ...again,
      section("Your scenes", [bring, picker], fresh, ...mineByChanged(mineScenes()).filter((name) => Object.hasOwn(SCENES, name)).map(own)),
      section("Presets", [], ...Object.keys(BUILT_IN).map(card)))),
  );
  container.hidden = false;
  const away = new AbortController();
  document.addEventListener("pointerdown", (event) => {
    if (!(event.target instanceof Element) || event.target.closest(".launch-menu, .launch-more") === null) closeMenu();
  }, { signal: away.signal });

  // A scene was deleted just before: said here, with Undo to bring it back and open it.
  const deleted = takeDeleted();
  if (deleted !== undefined) say(`${deleted.entry.label} deleted`, button("", () => pickScene(restoreMine(deleted.name, deleted.entry)), "Undo"));

  // Some of the person's own cannot be read: nothing of them is lost, and it is said that they are not all here.
  const unread = unreadScenes();
  if (unread > 0 && deleted === undefined) say(unread === 1 ? "A scene of yours could not be read. It is still kept." : `${unread} of your scenes could not be read. They are still kept.`);

  if (waiting.size > 0) void drawStills(waiting, away.signal);
  return () => {
    away.abort();
    container.hidden = true;
    container.replaceChildren();
  };
}

/** Hand `file` over: shared where a finger is what the device is used by, or else downloaded. Whether it was, not called off. */
async function give(file: File): Promise<boolean> {
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] }) === true) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return false;
      // Refused, as too long after the touch: downloaded.
    }
  }
  const link = Object.assign(el("a", ""), { href: URL.createObjectURL(file), download: file.name });
  link.click();
  // Once the browser has surely begun to read it.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return true;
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
  const next = async () => {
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
      const scene = rooted(SCENES[name]!.scene);
      const images = imagesIn(scene);
      if (images.length > 0) {
        await Promise.all(images.map(wantImage));
        if (away.aborted) return;
      }
      const all = stills.draw(scene, canvas);
      arrived(canvas);
      if (Object.hasOwn(BUILT_IN, name)) drawnStills.set(name, canvas);
      keepStill(name, all, area);
    } catch (error) {
      // Kept by an older version, or damaged: opened, it says why (main.ts).
      console.warn(`no still of ${name}:`, error);
      missing(canvas);
    }
    setTimeout(() => void next(), 16);
  };
  const watch = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      // Scrolled past before its turn: the ones in view now go first.
      if (isIntersecting) seen.add(target as HTMLCanvasElement);
      else seen.delete(target as HTMLCanvasElement);
    }
    if (!drawing) void next();
  }, { rootMargin: "200px" });
  away.addEventListener("abort", done, { once: true });
  for (const canvas of waiting.keys()) watch.observe(canvas);
}
